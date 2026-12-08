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
const BRACKET_AUTO_SEC = 4;

const VIEW_MAP = {
  lobby: 'tv-lobby',
  workshop: 'tv-workshop',
  bracket: 'tv-bracket',
  fight: 'tv-fight',
  champion: 'tv-champion'
};

function setEmojiLabel(el, emoji, label) {
  if (!el) return;
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = emoji;
  const text = document.createElement('span');
  text.textContent = label;
  el.replaceChildren(icon, text);
}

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
  autoShow: true,
  autoShowTimer: null,
  autoShowInterval: null,
  autoShowRemaining: 0,
  paused: false,
  botCounter: 0,
  lastHud: null,

  ensurePhaseController() {
    if (!this.phaseCtrl) {
      const State = window.RinhaState;
      this.phaseCtrl = new State.TvPhaseController(VIEW_MAP);
    }
    return this.phaseCtrl;
  },

  getLeaderPlayer() {
    return (
      this.players.find(p => !p.isBot && p.connected) ||
      this.players.find(p => !p.isBot) ||
      null
    );
  },

  setPhase(nextPhase) {
    this.clearBracketAutoShow();
    const ctrl = this.ensurePhaseController();
    this.phase = ctrl.setPhase(nextPhase);
    this.focusPrimaryCta(nextPhase);
    this.broadcastSync();
  },

  focusPrimaryCta(phase) {
    const ctaMap = {
      lobby: this.players.length >= 2 ? 'btn-lobby-start' : 'btn-fill-bots',
      workshop: 'btn-start-tournament',
      bracket: 'btn-start-match',
      champion: 'btn-rematch-workshop'
    };
    const id = ctaMap[phase];
    if (id) {
      if (this.focusTimer !== null) clearTimeout(this.focusTimer);
      this.focusTimer = setTimeout(() => {
        this.focusTimer = null;
        if (typeof document === 'undefined') return;
        const exitModal = document.getElementById('modal-exit-confirm');
        if (exitModal && !exitModal.classList.contains('hidden')) return;
        document.getElementById(id)?.focus();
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
    this.autoShow = true;
    this.paused = false;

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

  async initPeer() {
    const activeRoom = this.roomCode;
    if (typeof window.Peer !== 'function') {
      try {
        await loadScriptOnce('./vendor/peerjs.min.js');
      } catch (e) {
        showToast('Não foi possível carregar PeerJS. Usando modo local com bots.');
        return;
      }
      if (typeof window === 'undefined' || !this.roomCode || this.roomCode !== activeRoom) {
        return;
      }
    }

    if (typeof window.Peer !== 'function') {
      showToast('PeerJS indisponível. Usando modo local com bots.');
      return;
    }

    try {
      const peer = new window.Peer(PEER_PREFIX + this.roomCode);
      this.peer = peer;

      peer.on('open', () => {});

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
    const isLeader = this.getLeaderPlayer()?.id === player.id;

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
      this.handlePlayerLeave(player);
      return;
    }

    if (!isLeader) return;

    if (msg.type === 'host_start_tournament') {
      if ((this.phase === 'lobby' || this.phase === 'workshop') && this.players.length >= 2) {
        this.startTournament();
      }
      return;
    }

    if (msg.type === 'host_bracket_control') {
      if (this.phase !== 'bracket') return;
      if (msg.action === 'toggle_pause') {
        this.toggleAutoShow();
      } else if (msg.action === 'start_now') {
        this.startNextMatch();
      }
      return;
    }

    if (msg.type === 'host_rematch' && this.phase === 'champion') {
      if (msg.mode === 'workshop') {
        this.openWorkshop();
      } else {
        this.backToLobby();
      }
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
      this.broadcastSync();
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
    this.broadcastSync();
    showToast(`🐓 ${cleanName} entrou na roda!`);
  },

  handlePlayerLeave(player) {
    if (this.phase === 'lobby') {
      this.removePlayer(player);
      showToast(`📱 ${player.name} saiu da sala.`);
      return;
    }
    player.connected = false;
    this.renderLobby();
    this.broadcastSync();
    showToast(`📱 ${player.name} saiu — galo segue no automático!`);
  },

  handleDisconnect(conn) {
    const player = this.players.find(p => p.conn === conn);
    if (!player) return;
    this.handlePlayerLeave(player);
  },

  removePlayer(player) {
    this.players = this.players.filter(p => p.id !== player.id);
    this.renderLobby();
    this.renderWorkshop();
    this.broadcastSync();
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
    this.broadcastSync();
    showToast(`🤖 Chave completa com ${this.players.length} galos!`);
    document.getElementById('btn-lobby-start')?.focus();
  },

  renderLobby() {
    document.getElementById('tv-player-count').textContent = String(this.players.length);

    const fillBtn = document.getElementById('btn-fill-bots');
    if (fillBtn) fillBtn.disabled = this.players.length >= MAX_PLAYERS;

    const startBtn = document.getElementById('btn-lobby-start');
    if (startBtn) startBtn.disabled = this.players.length < 2;

    const hintEl = document.getElementById('tv-lobby-hint');
    if (hintEl) {
      if (this.players.length < 2) {
        hintEl.textContent = 'Conecte pelo menos 2 galos ou complete com Bots.';
      } else {
        const waiting = this.players.filter(p => !p.isBot && !p.ready).length;
        hintEl.textContent = waiting > 0
          ? `Aguardando ${waiting} jogador(es) terminarem no celular...`
          : `${this.players.length} galos prontos! Clique em Iniciar Torneio quando quiser começar.`;
      }
    }

    const list = document.getElementById('tv-lobby-players');
    if (!list) return;
    list.replaceChildren();

    const leaderId = this.getLeaderPlayer()?.id;

    for (const p of this.players) {
      const chip = document.createElement('div');
      chip.className = 'tv-player-chip';
      const color = getColorById(p.rooster?.colorId);
      const dot = document.createElement('span');
      dot.className = 'chip-color-dot';
      dot.style.backgroundColor = color.ring;

      const thumb = document.createElement('canvas');
      thumb.width = 56;
      thumb.height = 56;
      thumb.className = 'chip-thumb';
      renderRoosterThumb(thumb, p.rooster);

      const meta = document.createElement('div');
      meta.className = 'chip-meta';

      const label = document.createElement('span');
      label.className = 'chip-name';
      const prefixIcon = p.id === leaderId ? '👑' : (p.isBot ? '🤖' : '');
      if (prefixIcon) {
        const iconSpan = document.createElement('span');
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.textContent = prefixIcon;
        label.appendChild(iconSpan);
      }
      const nameSpan = document.createElement('span');
      nameSpan.className = 'chip-name-text';
      nameSpan.textContent = p.name;
      label.appendChild(nameSpan);

      const stateTag = document.createElement('span');
      stateTag.className = `chip-status ${p.ready ? 'is-ready' : 'is-waiting'}`;
      setEmojiLabel(stateTag, p.ready ? '✅' : '⏳', p.ready ? 'Pronto' : 'Montando...');

      meta.append(label, stateTag);
      chip.append(dot, thumb, meta);
      list.appendChild(chip);
    }

    const targetSlots = this.players.length > 4 ? MAX_PLAYERS : 4;
    for (let slot = this.players.length + 1; slot <= targetSlots; slot += 1) {
      const perch = document.createElement('div');
      perch.className = 'tv-perch-slot';

      const badge = document.createElement('span');
      badge.className = 'perch-badge font-mono-code';
      badge.textContent = `#${slot}`;

      const meta = document.createElement('div');
      meta.className = 'perch-meta';

      const title = document.createElement('span');
      title.className = 'perch-title';
      title.textContent = 'Poleiro livre';

      const hint = document.createElement('span');
      hint.className = 'perch-hint';
      hint.textContent = 'Escaneie o QR ou use Bots';

      meta.append(title, hint);
      perch.append(badge, meta);
      list.appendChild(perch);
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
      setEmojiLabel(status, p.ready ? '✅' : '⏳', p.ready ? 'Pronto!' : 'Montando...');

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

  clearBracketAutoShow() {
    if (this.autoShowTimer !== null) {
      clearTimeout(this.autoShowTimer);
      this.autoShowTimer = null;
    }
    if (this.autoShowInterval !== null) {
      clearInterval(this.autoShowInterval);
      this.autoShowInterval = null;
    }
  },

  toggleAutoShow(forceValue) {
    this.autoShow = typeof forceValue === 'boolean' ? forceValue : !this.autoShow;
    this.updateBracketAutoUi();
    if (this.phase === 'bracket') {
      if (this.autoShow && !this.paused) {
        this.scheduleBracketAutoShow();
      } else {
        this.clearBracketAutoShow();
      }
      this.broadcastSync();
    }
  },

  updateBracketAutoUi() {
    const autoBtn = document.getElementById('btn-bracket-auto');
    if (autoBtn) {
      setEmojiLabel(autoBtn, this.autoShow ? '⏸️' : '▶️', this.autoShow ? 'Pausar Show' : 'Retomar Show');
    }
    const sub = document.getElementById('tv-bracket-subtitle');
    if (sub && !this.autoShow) {
      sub.textContent = 'Show Automático pausado — use Iniciar Agora ou Retomar.';
    }
  },

  scheduleBracketAutoShow() {
    this.clearBracketAutoShow();
    if (!this.autoShow || this.paused || this.phase !== 'bracket') return;
    const nextMatch = window.RinhaState.getNextMatch(this.bracket);
    if (!nextMatch) return;

    this.autoShowRemaining = BRACKET_AUTO_SEC;
    const sub = document.getElementById('tv-bracket-subtitle');
    if (sub) sub.textContent = `Próxima luta em ${this.autoShowRemaining}s...`;

    this.autoShowInterval = setInterval(() => {
      this.autoShowRemaining = Math.max(0, this.autoShowRemaining - 1);
      if (sub && this.autoShowRemaining > 0) {
        sub.textContent = `Próxima luta em ${this.autoShowRemaining}s...`;
      }
    }, 1000);

    this.autoShowTimer = setTimeout(() => {
      this.clearBracketAutoShow();
      if (this.phase === 'bracket' && this.autoShow && !this.paused) {
        this.startNextMatch();
      }
    }, BRACKET_AUTO_SEC * 1000);
  },

  renderBracket() {
    const container = document.getElementById('tv-bracket-rounds');
    if (!container || !this.bracket) return;
    container.replaceChildren();
    const isEight = this.bracket.size >= 8;
    container.classList.toggle('is-eight', isEight);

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
          this.buildBracketFighterRow(match.fighterA, match.winnerId, match, isEight),
          vs,
          this.buildBracketFighterRow(match.fighterB, match.winnerId, match, isEight)
        );
        col.appendChild(card);
      }

      container.appendChild(col);
      if (rIdx < this.bracket.rounds.length - 1) {
        const connectorCol = document.createElement('div');
        connectorCol.className = 'bracket-connector-col';
        connectorCol.setAttribute('aria-hidden', 'true');
        const forkCount = Math.max(1, Math.floor(roundMatches.length / 2));
        for (let f = 0; f < forkCount; f += 1) {
          const fork = document.createElement('div');
          fork.className = 'bracket-fork';
          connectorCol.appendChild(fork);
        }
        container.appendChild(connectorCol);
      }
    });

    const btnStart = document.getElementById('btn-start-match');
    if (btnStart) {
      btnStart.disabled = !nextMatch;
    }

    this.updateBracketAutoUi();
    if (this.autoShow && !this.paused && nextMatch) {
      this.scheduleBracketAutoShow();
    }
  },

  buildBracketFighterRow(fighter, winnerId, match = null, compact = false) {
    const row = document.createElement('div');
    const isWinner = Boolean(fighter && winnerId && fighter.id === winnerId);
    const isLoser = Boolean(fighter && winnerId && fighter.id !== winnerId);
    row.className = `bracket-fighter-row ${isWinner ? 'is-winner' : ''} ${isLoser ? 'is-loser' : ''}`;

    if (!fighter) {
      const tbd = document.createElement('span');
      tbd.textContent = match?.winnerId ? 'Folga (W.O.)' : 'A definir...';
      tbd.style.opacity = '0.62';
      row.appendChild(tbd);
      return row;
    }

    const canvas = document.createElement('canvas');
    const px = compact ? 52 : 84;
    canvas.width = px;
    canvas.height = px;
    canvas.className = compact ? 'rooster-thumb-sm' : 'rooster-thumb';
    renderRoosterThumb(canvas, fighter.rooster);

    const name = document.createElement('span');
    name.textContent = fighter.name;
    row.append(canvas, name);
    return row;
  },

  startNextMatch() {
    const match = window.RinhaState.getNextMatch(this.bracket);
    if (!match || !match.fighterA || !match.fighterB) return;

    this.clearBracketAutoShow();
    this.activeMatch = match;
    this.sim = createFightSim(match.fighterA, match.fighterB);
    this.lastHud = null;
    document.getElementById('fight-ko-banner')?.classList.add('hidden');
    this.setPhase('fight');

    document.getElementById('hud-left-name').textContent = match.fighterA.name;
    document.getElementById('hud-right-name').textContent = match.fighterB.name;
    this.renderFightHudIdentity(match.fighterA, match.fighterB);
    this.applyFightHudColors(match.fighterA, match.fighterB);
    this.updateFightHud();

    this.startFightLoop();
  },

  renderFightHudIdentity(fighterA, fighterB) {
    const leftAvatar = document.getElementById('hud-left-avatar');
    if (leftAvatar) renderRoosterThumb(leftAvatar, fighterA?.rooster, 1);
    const rightAvatar = document.getElementById('hud-right-avatar');
    if (rightAvatar) renderRoosterThumb(rightAvatar, fighterB?.rooster, -1);

    const formatPowers = fighter => {
      const stickers = Array.isArray(fighter?.rooster?.stickers) ? fighter.rooster.stickers : [];
      const powers = stickers.filter(s => s.kind === 'power').map(s => s.emoji);
      return powers.length ? powers.join(' ') : '🐓';
    };

    const leftPowers = document.getElementById('hud-left-powers');
    if (leftPowers) leftPowers.textContent = formatPowers(fighterA);
    const rightPowers = document.getElementById('hud-right-powers');
    if (rightPowers) rightPowers.textContent = formatPowers(fighterB);

    const leftTrail = document.getElementById('hud-left-trail');
    if (leftTrail) leftTrail.style.width = '100%';
    const rightTrail = document.getElementById('hud-right-trail');
    if (rightTrail) rightTrail.style.width = '100%';
  },

  applyFightHudColors(fighterA, fighterB) {
    const colorA = getColorById(fighterA?.rooster?.colorId);
    const colorB = getColorById(fighterB?.rooster?.colorId);
    const sameColor = colorA.id === colorB.id;
    const altRightColor = colorB.id === 'crimson' ? '#6ca0ff' : '#e04f54';
    const altRightTint = colorB.id === 'crimson' ? '#3b6fd8' : '#b5262a';

    const leftBar = document.getElementById('hud-left-bar');
    if (leftBar?.style?.setProperty) {
      leftBar.style.setProperty('--hp-bar-color', colorA.ring);
      leftBar.style.setProperty('--hp-bar-tint', colorA.tint);
    }
    const rightBar = document.getElementById('hud-right-bar');
    if (rightBar?.style?.setProperty) {
      rightBar.style.setProperty('--hp-bar-color', sameColor ? altRightColor : colorB.ring);
      rightBar.style.setProperty('--hp-bar-tint', sameColor ? altRightTint : colorB.tint);
    }
  },

  startFightLoop() {
    this.stopFightLoop();
    if (!this.sim || this.paused) return;

    if (this.sim.finished) {
      this.showKoBanner();
      this.finishDelayTimer = setTimeout(() => this.onFightFinished(), 1400);
      return;
    }

    this.lastFrameTime = performance.now();
    const tick = now => {
      if (this.paused) {
        this.rafId = null;
        return;
      }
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

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.stopFightLoop();
      this.clearBracketAutoShow();
      return;
    }

    if (this.phase === 'fight') {
      this.startFightLoop();
    } else if (this.phase === 'bracket' && this.autoShow) {
      this.scheduleBracketAutoShow();
    }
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
      const pctA = `${(a.hp / a.maxHp) * 100}%`;
      document.getElementById('hud-left-hp').textContent = String(a.hp);
      document.getElementById('hud-left-bar').style.width = pctA;
      const leftTrail = document.getElementById('hud-left-trail');
      if (leftTrail) leftTrail.style.width = pctA;
    }

    if (prev.hpB !== b.hp) {
      const pctB = `${(b.hp / b.maxHp) * 100}%`;
      document.getElementById('hud-right-hp').textContent = String(b.hp);
      document.getElementById('hud-right-bar').style.width = pctB;
      const rightTrail = document.getElementById('hud-right-trail');
      if (rightTrail) rightTrail.style.width = pctB;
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
    if (this.paused || !this.sim || !this.activeMatch || !this.bracket) return;
    window.RinhaState.recordMatchWinner(this.bracket, this.activeMatch.id, this.sim.winnerId);

    const champion = window.RinhaState.getChampion(this.bracket);
    if (champion) {
      this.setPhase('champion');
      document.getElementById('champion-name').textContent = champion.name;
      const subEl = document.getElementById('champion-sub');
      if (subEl) {
        let wins = 0;
        for (const round of this.bracket.rounds || []) {
          for (const m of round) {
            if (m.winnerId === champion.id && m.fighterA && m.fighterB) wins += 1;
          }
        }
        const stickers = Array.isArray(champion.rooster?.stickers) ? champion.rooster.stickers : [];
        const powers = stickers.filter(s => s.kind === 'power').map(s => s.emoji);
        const winsLabel = wins === 1 ? '1 vitória no octógono' : `${Math.max(1, wins)} vitórias no octógono`;
        subEl.textContent = powers.length
          ? `${winsLabel} • Poderes: ${powers.join(' ')}`
          : `${winsLabel} • Puro no esporão!`;
      }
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
    this.clearBracketAutoShow();
    this.bracket = null;
    this.activeMatch = null;
    this.setPhase('lobby');
    this.renderLobby();
  },

  sendToPlayer(player) {
    if (!player || player.isBot || !player.conn || !player.conn.open) return;
    const leaderId = this.getLeaderPlayer()?.id;
    try {
      player.conn.send(buildStateSyncPayload({
        phase: this.phase,
        player,
        currentMatch: this.activeMatch,
        champion: this.bracket ? window.RinhaState.getChampion(this.bracket) : null,
        players: this.players,
        isLeader: player.id === leaderId,
        autoShowPaused: !this.autoShow,
        canStartTournament: this.players.length >= 2
      }));
    } catch (e) {}
  },

  broadcastSync() {
    const champion = this.bracket ? window.RinhaState.getChampion(this.bracket) : null;
    const leaderId = this.getLeaderPlayer()?.id;
    for (const p of this.players) {
      if (p.isBot || !p.conn || !p.conn.open) continue;
      try {
        p.conn.send(buildStateSyncPayload({
          phase: this.phase,
          player: p,
          currentMatch: this.activeMatch,
          champion,
          players: this.players,
          isLeader: p.id === leaderId,
          autoShowPaused: !this.autoShow,
          canStartTournament: this.players.length >= 2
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
    this.clearBracketAutoShow();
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
