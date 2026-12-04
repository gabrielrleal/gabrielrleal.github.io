import { createFightSim, stepFightSim } from './arena-sim.js';
import { MAX_PLAYERS, createBotPlayer, createRandomRooster, getColorById } from './data.js';
import {
  buildStateSyncPayload,
  parseClientMessage,
  sanitizeName,
  sanitizeRooster,
  translatePeerError
} from './protocol.js';
import { drawArena, renderRoosterThumb } from './rooster-render.js';
import {
  formatTimer,
  generateRoomCode,
  getPublicInviteUrl,
  isEmbeddedOrLocal,
  loadScriptOnce,
  showToast
} from './utils.js';

const PEER_PREFIX = 'rinha-milhoes-';

const VIEW_MAP = {
  lobby: 'tv-lobby',
  workshop: 'tv-workshop',
  bracket: 'tv-bracket',
  fight: 'tv-fight',
  champion: 'tv-champion'
};

export const TV = {
  peer: null,
  roomCode: '',
  phase: 'lobby',
  phaseCtrl: null,
  players: [],
  bracket: null,
  activeMatch: null,
  sim: null,
  rafId: null,
  lastFrameTime: 0,
  finishDelayTimer: null,
  focusTimer: null,
  botCounter: 0,
  lastHud: null,

  ensurePhaseController() {
    if (!this.phaseCtrl) {
      const State = window.RinhaState;
      this.phaseCtrl = new State.TvPhaseController(VIEW_MAP);
    }
    return this.phaseCtrl;
  },

  setPhase(nextPhase) {
    const ctrl = this.ensurePhaseController();
    this.phase = ctrl.setPhase(nextPhase);
    this.focusPrimaryCta(nextPhase);
    this.broadcastSync();
  },

  focusPrimaryCta(phase) {
    const ctaMap = {
      lobby: 'btn-fill-bots',
      workshop: 'btn-start-tournament',
      bracket: 'btn-start-match',
      champion: 'btn-rematch-workshop'
    };
    const id = ctaMap[phase];
    if (id) {
      if (this.focusTimer !== null) clearTimeout(this.focusTimer);
      this.focusTimer = setTimeout(() => {
        this.focusTimer = null;
        if (typeof document !== 'undefined') {
          document.getElementById(id)?.focus();
        }
      }, 40);
    }
  },

  startHost() {
    this.cleanup();
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.remove('hidden');

    this.roomCode = generateRoomCode();
    this.players = [];
    this.bracket = null;
    this.activeMatch = null;
    this.botCounter = 0;

    document.getElementById('tv-room-code').textContent = this.roomCode;
    document.getElementById('tv-room-code-big').textContent = this.roomCode;

    if (isEmbeddedOrLocal()) {
      document.getElementById('btn-config-url')?.classList.remove('hidden');
    }

    this.setPhase('lobby');
    this.renderLobby();
    this.renderQRCode();
    this.initPeer();
  },

  initPeer() {
    if (typeof window.Peer !== 'function') {
      showToast('PeerJS ainda carregando, usando modo local com bots.');
      return;
    }

    try {
      const peer = new window.Peer(PEER_PREFIX + this.roomCode);
      this.peer = peer;

      peer.on('open', () => {
        // Sala aberta na rede P2P
      });

      peer.on('connection', conn => {
        conn.on('data', raw => this.handleClientMessage(conn, raw));
        conn.on('close', () => this.handleDisconnect(conn));
        conn.on('error', () => this.handleDisconnect(conn));
      });

      peer.on('error', err => {
        showToast(translatePeerError(err));
      });
    } catch (err) {
      showToast(translatePeerError(err));
    }
  },

  async renderQRCode() {
    const box = document.getElementById('tv-qrcode');
    if (!box) return;
    box.replaceChildren();
    const url = getPublicInviteUrl(this.roomCode);

    try {
      await loadScriptOnce('./vendor/qrcode.min.js');
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      if (typeof window.QRCode === 'function') {
        new window.QRCode(box, {
          text: url,
          width: 172,
          height: 172,
          colorDark: '#161210',
          colorLight: '#f4ecd8'
        });
      }
    } catch (e) {
      if (typeof document === 'undefined') return;
      const fallback = document.createElement('div');
      fallback.style.color = '#161210';
      fallback.style.fontSize = '0.75rem';
      fallback.style.wordBreak = 'break-all';
      fallback.textContent = url;
      box.appendChild(fallback);
    }
  },

  handleClientMessage(conn, raw) {
    const msg = parseClientMessage(raw);
    if (!msg) return;

    if (msg.type === 'join') {
      this.handleJoin(conn, msg.name);
      return;
    }

    const player = this.players.find(p => p.conn === conn || p.peerId === conn.peer);
    if (!player) return;

    if (msg.type === 'submit_rooster') {
      const cleanName = sanitizeName(msg.rooster.name, player.name);
      player.name = cleanName;
      player.rooster = sanitizeRooster(msg.rooster, cleanName, player.id);
      player.ready = true;
      this.renderLobby();
      this.renderWorkshop();
      this.sendToPlayer(player);
      showToast(`🐓 ${player.name} está pronto pra rinha!`);
      return;
    }

    if (msg.type === 'leave') {
      this.removePlayer(player);
    }
  },

  handleJoin(conn, rawName) {
    const cleanName = sanitizeName(rawName, 'Galo');
    const existing = this.players.find(
      p => !p.isBot && p.name.toLowerCase() === cleanName.toLowerCase()
    );

    if (existing) {
      existing.conn = conn;
      existing.peerId = conn.peer;
      existing.connected = true;
      this.renderLobby();
      this.renderWorkshop();
      this.sendToPlayer(existing);
      showToast(`📱 ${existing.name} reconectou!`);
      return;
    }

    if (this.phase !== 'lobby' && this.phase !== 'workshop') {
      conn.send({ type: 'join_error', message: 'Torneio já começou na TV.' });
      return;
    }

    if (this.players.length >= MAX_PLAYERS) {
      conn.send({ type: 'join_error', message: 'Arena lotada (máx. 8 galos).' });
      return;
    }

    const id = 'p-' + Math.random().toString(36).slice(2, 8);
    const player = {
      id,
      peerId: conn.peer,
      conn,
      name: cleanName,
      isBot: false,
      ready: false,
      connected: true,
      rooster: createRandomRooster(cleanName, id)
    };

    this.players.push(player);
    this.renderLobby();
    this.renderWorkshop();
    this.sendToPlayer(player);
    showToast(`🐓 ${cleanName} entrou na roda!`);
  },

  handleDisconnect(conn) {
    const player = this.players.find(p => p.conn === conn);
    if (!player) return;
    if (this.phase === 'lobby') {
      this.removePlayer(player);
    } else {
      player.connected = false;
      this.renderLobby();
    }
  },

  removePlayer(player) {
    this.players = this.players.filter(p => p.id !== player.id);
    this.renderLobby();
    this.renderWorkshop();
  },

  fillWithBots() {
    if (this.players.length >= MAX_PLAYERS) {
      showToast('A arena já está com 8 galos!');
      return;
    }

    const target = this.players.length < 4 ? 4 : 8;

    const usedNames = new Set(this.players.map(p => p.name));
    while (this.players.length < target) {
      this.botCounter += 1;
      const bot = createBotPlayer(this.botCounter, usedNames);
      usedNames.add(bot.name);
      this.players.push(bot);
    }

    this.renderLobby();
    showToast(`🤖 Chave completa com ${this.players.length} galos!`);
    document.getElementById('btn-open-workshop')?.focus();
  },

  renderLobby() {
    document.getElementById('tv-player-count').textContent = String(this.players.length);
    const openBtn = document.getElementById('btn-open-workshop');
    if (openBtn) openBtn.disabled = this.players.length < 2;

    const hintEl = document.getElementById('tv-lobby-hint');
    if (hintEl) {
      hintEl.textContent = this.players.length < 2
        ? 'Conecte pelo menos 2 galos ou complete com Bots.'
        : `${this.players.length} galos prontos para entrar na Oficina!`;
    }

    const list = document.getElementById('tv-lobby-players');
    if (!list) return;
    list.replaceChildren();

    if (this.players.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'tv-muted';
      empty.textContent = 'Aguardando galos entrarem pelo celular ou via Bots...';
      list.appendChild(empty);
      return;
    }

    for (const p of this.players) {
      const chip = document.createElement('div');
      chip.className = 'tv-player-chip';
      const color = getColorById(p.rooster?.colorId);
      const dot = document.createElement('span');
      dot.className = 'chip-color-dot';
      dot.style.backgroundColor = color.ring;

      const thumb = document.createElement('canvas');
      thumb.width = 44;
      thumb.height = 44;
      thumb.className = 'chip-thumb';
      renderRoosterThumb(thumb, p.rooster);

      const label = document.createElement('span');
      label.textContent = p.isBot ? `🤖 ${p.name}` : p.name;
      chip.append(dot, thumb, label);
      list.appendChild(chip);
    }
  },

  openWorkshop() {
    if (this.players.length < 2) {
      showToast('Adicione pelo menos 2 galos (ou clique em Completar com Bots).');
      return;
    }

    for (const p of this.players) {
      if (!p.isBot) p.ready = false;
    }

    this.setPhase('workshop');
    this.renderWorkshop();
  },

  renderWorkshop() {
    const grid = document.getElementById('tv-workshop-list');
    if (!grid) return;
    grid.replaceChildren();

    for (const p of this.players) {
      const card = document.createElement('div');
      card.className = 'xilo-card-tarot tv-workshop-card';

      const thumb = document.createElement('canvas');
      thumb.width = 112;
      thumb.height = 112;
      thumb.className = 'rooster-thumb-lg';
      renderRoosterThumb(thumb, p.rooster);

      const name = document.createElement('div');
      name.className = 'font-serif-drama';
      name.style.fontWeight = '700';
      name.textContent = p.name;

      const status = document.createElement('span');
      status.className = `status-pill ${p.ready ? 'is-ready' : 'is-waiting'}`;
      status.textContent = p.ready ? '✅ Pronto!' : '⏳ Montando...';

      card.append(thumb, name, status);
      grid.appendChild(card);
    }
  },

  startTournament() {
    if (this.players.length < 2) {
      showToast('Precisa de pelo menos 2 galos!');
      return;
    }

    for (const p of this.players) {
      if (!p.ready) p.ready = true;
    }

    const shuffled = [...this.players].sort(() => Math.random() - 0.5);
    this.bracket = window.RinhaState.buildTournamentBracket(shuffled);
    this.activeMatch = window.RinhaState.getNextMatch(this.bracket);
    this.setPhase('bracket');
    this.renderBracket();
  },

  renderBracket() {
    const container = document.getElementById('tv-bracket-rounds');
    if (!container || !this.bracket) return;
    container.replaceChildren();

    const nextMatch = window.RinhaState.getNextMatch(this.bracket);
    this.activeMatch = nextMatch;

    const roundLabels = this.bracket.totalRounds === 1
      ? ['Grande Final']
      : this.bracket.totalRounds === 2
        ? ['Semifinais', 'Grande Final']
        : ['Quartas', 'Semifinais', 'Grande Final'];

    this.bracket.rounds.forEach((roundMatches, rIdx) => {
      const col = document.createElement('div');
      col.className = 'bracket-round-col';

      const header = document.createElement('div');
      header.className = 'bracket-round-label font-mono-code';
      header.textContent = roundLabels[rIdx] || `Rodada ${rIdx + 1}`;
      col.appendChild(header);

      for (const match of roundMatches) {
        const isNext = Boolean(nextMatch && nextMatch.id === match.id);
        const card = document.createElement('div');
        card.className = `xilo-card-bone bracket-match-card ${isNext ? 'is-next' : ''}`;

        if (isNext) {
          const ribbon = document.createElement('div');
          ribbon.className = 'bracket-next-ribbon font-mono-code';
          ribbon.textContent = 'Próxima Luta';
          card.appendChild(ribbon);
        }

        const vs = document.createElement('div');
        vs.className = 'bracket-vs font-mono-code';
        vs.textContent = 'VS';

        card.append(
          this.buildBracketFighterRow(match.fighterA, match.winnerId),
          vs,
          this.buildBracketFighterRow(match.fighterB, match.winnerId)
        );
        col.appendChild(card);
      }

      container.appendChild(col);
      if (rIdx < this.bracket.rounds.length - 1) {
        const connector = document.createElement('div');
        connector.className = 'bracket-connector';
        connector.setAttribute('aria-hidden', 'true');
        container.appendChild(connector);
      }
    });

    const btnStart = document.getElementById('btn-start-match');
    if (btnStart) {
      btnStart.disabled = !nextMatch;
    }
  },

  buildBracketFighterRow(fighter, winnerId) {
    const row = document.createElement('div');
    const isWinner = Boolean(fighter && winnerId && fighter.id === winnerId);
    const isLoser = Boolean(fighter && winnerId && fighter.id !== winnerId);
    row.className = `bracket-fighter-row ${isWinner ? 'is-winner' : ''} ${isLoser ? 'is-loser' : ''}`;

    if (!fighter) {
      const tbd = document.createElement('span');
      tbd.textContent = 'A definir...';
      tbd.style.opacity = '0.55';
      row.appendChild(tbd);
      return row;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 84;
    canvas.height = 84;
    canvas.className = 'rooster-thumb';
    renderRoosterThumb(canvas, fighter.rooster);

    const name = document.createElement('span');
    name.textContent = fighter.name;
    row.append(canvas, name);
    return row;
  },

  startNextMatch() {
    const match = window.RinhaState.getNextMatch(this.bracket);
    if (!match || !match.fighterA || !match.fighterB) return;

    this.activeMatch = match;
    this.sim = createFightSim(match.fighterA, match.fighterB);
    this.lastHud = null;
    document.getElementById('fight-ko-banner')?.classList.add('hidden');
    this.setPhase('fight');

    document.getElementById('hud-left-name').textContent = match.fighterA.name;
    document.getElementById('hud-right-name').textContent = match.fighterB.name;
    this.updateFightHud();

    this.stopFightLoop();
    this.lastFrameTime = performance.now();
    const tick = now => {
      const dt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;

      stepFightSim(this.sim, dt);
      const canvas = document.getElementById('arena-canvas');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        drawArena(ctx, canvas.width, canvas.height, this.sim);
      }
      this.updateFightHud();

      if (this.sim.finished) {
        this.rafId = null;
        this.showKoBanner();
        this.finishDelayTimer = setTimeout(() => this.onFightFinished(), 2400);
        return;
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  },

  showKoBanner() {
    if (!this.sim) return;
    const banner = document.getElementById('fight-ko-banner');
    const titleEl = document.getElementById('fight-ko-title');
    const winnerEl = document.getElementById('fight-ko-winner');
    const winner = this.sim.fighters.find(f => f.id === this.sim.winnerId);
    if (titleEl) {
      titleEl.textContent = this.sim.winReason === 'ko' ? '🏆 NOCAUTE!' : '⏱️ FIM DO TEMPO!';
    }
    if (winnerEl && winner) {
      winnerEl.textContent = `${winner.name} venceu a luta!`;
    }
    banner?.classList.remove('hidden');
  },

  updateFightHud() {
    if (!this.sim) return;
    const [a, b] = this.sim.fighters;
    const timerText = formatTimer(this.sim.timeRemaining);
    const prev = this.lastHud || {};

    if (prev.hpA !== a.hp) {
      document.getElementById('hud-left-hp').textContent = String(a.hp);
      document.getElementById('hud-left-bar').style.width = `${(a.hp / a.maxHp) * 100}%`;
    }

    if (prev.hpB !== b.hp) {
      document.getElementById('hud-right-hp').textContent = String(b.hp);
      document.getElementById('hud-right-bar').style.width = `${(b.hp / b.maxHp) * 100}%`;
    }

    const timerEl = document.getElementById('hud-timer');
    if (timerEl && (prev.timerText !== timerText || prev.suddenDeath !== this.sim.suddenDeath)) {
      timerEl.textContent = timerText;
      timerEl.classList.toggle('is-sudden', this.sim.suddenDeath);
    }

    const narEl = document.getElementById('hud-narrator');
    if (narEl && prev.narratorSeq !== this.sim.narratorSeq) {
      narEl.textContent = this.sim.narratorText;
    }

    this.lastHud = {
      hpA: a.hp,
      hpB: b.hp,
      timerText,
      suddenDeath: this.sim.suddenDeath,
      narratorSeq: this.sim.narratorSeq
    };
  },

  onFightFinished() {
    if (!this.sim || !this.activeMatch || !this.bracket) return;
    window.RinhaState.recordMatchWinner(this.bracket, this.activeMatch.id, this.sim.winnerId);

    const champion = window.RinhaState.getChampion(this.bracket);
    if (champion) {
      this.setPhase('champion');
      document.getElementById('champion-name').textContent = champion.name;
      const champCanvas = document.getElementById('champion-canvas');
      if (champCanvas) renderRoosterThumb(champCanvas, champion.rooster);
      return;
    }

    this.activeMatch = window.RinhaState.getNextMatch(this.bracket);
    this.setPhase('bracket');
    this.renderBracket();
  },

  backToLobby() {
    this.stopFightLoop();
    this.bracket = null;
    this.activeMatch = null;
    this.setPhase('lobby');
    this.renderLobby();
  },

  sendToPlayer(player) {
    if (!player || player.isBot || !player.conn || !player.conn.open) return;
    try {
      player.conn.send(buildStateSyncPayload({
        phase: this.phase,
        player,
        currentMatch: this.activeMatch,
        champion: this.bracket ? window.RinhaState.getChampion(this.bracket) : null,
        players: this.players
      }));
    } catch (e) {}
  },

  broadcastSync() {
    const champion = this.bracket ? window.RinhaState.getChampion(this.bracket) : null;
    for (const p of this.players) {
      if (p.isBot || !p.conn || !p.conn.open) continue;
      try {
        p.conn.send(buildStateSyncPayload({
          phase: this.phase,
          player: p,
          currentMatch: this.activeMatch,
          champion,
          players: this.players
        }));
      } catch (e) {}
    }
  },

  stopFightLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.finishDelayTimer !== null) {
      clearTimeout(this.finishDelayTimer);
      this.finishDelayTimer = null;
    }
  },

  cleanup() {
    this.stopFightLoop();
    if (this.focusTimer !== null) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    for (const p of this.players) {
      try { p.conn?.close(); } catch (e) {}
    }
    try { this.peer?.destroy(); } catch (e) {}
    this.peer = null;
  }
};
