import {
  applyRefereeBribe,
  createFightSim,
  resolveHijackChoices,
  startGenreHijack,
  stepFightSim,
  triggerSecretEnding
} from './arena-sim.js';
import {
  CARD_MODIFIERS,
  ROUND_CARDS,
  drawCardOffers,
  getCardById,
  parseCardChoiceId
} from './cards.js';
import { MAX_PLAYERS, createBotPlayer, createRandomRooster, getColorById } from './data.js';
import { createShuffleDeck } from './deck.js';
import { createDialogueDirector } from './dialogue.js';
import {
  CRAB_BET_OPTIONS,
  HIJACK_TYPES,
  RPS_OPTIONS,
  buildRapVerseOptions,
  getRapVerseText,
  isHijackEligible
} from './minigames.js';
import {
  buildStateSyncPayload,
  parseClientMessage,
  sanitizeName,
  sanitizeRooster,
  translatePeerError
} from './protocol.js';
import { drawArena, renderRoosterThumb } from './rooster-render.js';
import { SECRET_ENDINGS, computeTournamentAwards } from './secret-endings.js';
import { RinhaSound } from './sound.js';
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
  audience: [],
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
  matchCounter: 0,
  lastHud: null,
  decks: null,
  activePrompt: null,
  promptTimer: null,
  promptSeq: 0,
  cheerCooldowns: new Map(),
  cheerSideToggle: false,
  tournamentStats: null,
  matchBets: {},
  lastBetResults: {},
  bribesUsed: new Set(),
  lastAwards: [],

  ensureDecks() {
    if (!this.decks) {
      this.decks = {
        cards: createShuffleDeck(ROUND_CARDS),
        mods: createShuffleDeck(CARD_MODIFIERS),
        hijacks: createShuffleDeck(HIJACK_TYPES),
        endings: createShuffleDeck(SECRET_ENDINGS),
        dialogue: createDialogueDirector()
      };
    }
    return this.decks;
  },

  resetTournamentStats() {
    this.tournamentStats = {
      slipsByPlayer: {},
      wrongBetsByPlayer: {},
      refHitsByPlayer: {},
      wallSplatsByPlayer: {},
      closestWin: null,
      mostWallSplats: null
    };
    this.matchBets = {};
    this.lastBetResults = {};
    this.bribesUsed = new Set();
    this.lastAwards = [];
    this.matchCounter = 0;
  },

  toggleMute() {
    const isMuted = RinhaSound.toggleMute();
    const btn = document.getElementById('btn-tv-mute');
    if (btn) {
      btn.textContent = isMuted ? '🔇' : '🔊';
      btn.setAttribute('aria-label', isMuted ? 'Ativar som' : 'Silenciar som');
    }
    return isMuted;
  },

  getNonFightingHumanCount(match = this.activeMatch) {
    const activeIds = new Set([match?.fighterA?.id, match?.fighterB?.id].filter(Boolean));
    const benchHumans = this.players.filter(p => !p.isBot && p.connected && !activeIds.has(p.id)).length;
    const audienceHumans = this.audience.filter(a => a.connected).length;
    return benchHumans + audienceHumans;
  },

  getAllConnectedParticipants() {
    return [...this.players, ...this.audience];
  },

  findParticipantByConn(conn) {
    return (
      this.players.find(p => p.conn === conn || p.peerId === conn.peer) ||
      this.audience.find(a => a.conn === conn || a.peerId === conn.peer) ||
      null
    );
  },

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
    RinhaSound.unlockAudio();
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
      this.handleJoin(conn, msg.name, msg.role || 'fighter');
      return;
    }

    const participant = this.findParticipantByConn(conn);
    if (!participant) return;

    if (msg.type === 'leave') {
      this.handlePlayerLeave(participant);
      return;
    }

    if (msg.type === 'cheer') {
      this.handleCheer(participant, msg.emoji);
      return;
    }

    if (msg.type === 'prompt_choice') {
      this.handlePromptChoice(participant, msg.promptId, msg.choiceId);
      return;
    }

    if (msg.type === 'bracket_bet') {
      this.handleBracketBet(participant, msg.matchId, msg.fighterId);
      return;
    }

    if (msg.type === 'bribe_referee') {
      this.handleBribeReferee(participant, msg.matchId, msg.targetId || null);
      return;
    }

    if (participant.role === 'audience') return;
    const player = participant;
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

  handleJoin(conn, rawName, role = 'fighter') {
    const cleanName = sanitizeName(rawName, role === 'audience' ? 'Torcedor' : 'Galo');
    if (role === 'audience') {
      const existingAud = this.audience.find(a => a.name.toLowerCase() === cleanName.toLowerCase());
      if (existingAud) {
        existingAud.conn = conn;
        existingAud.peerId = conn.peer;
        existingAud.connected = true;
        this.sendToPlayer(existingAud);
        showToast(`👀 ${existingAud.name} voltou para a plateia!`);
        return;
      }
      const aud = {
        id: 'aud-' + Math.random().toString(36).slice(2, 8),
        peerId: conn.peer,
        conn,
        name: cleanName,
        role: 'audience',
        isBot: false,
        ready: true,
        connected: true,
        rooster: null
      };
      this.audience.push(aud);
      this.sendToPlayer(aud);
      showToast(`👀 ${cleanName} entrou na plateia!`);
      return;
    }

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
      conn.send({
        type: 'join_error',
        suggestAudience: true,
        message: 'Torneio já começou na TV. Entre na Plateia para torcer e subornar o Juiz!'
      });
      return;
    }

    if (this.players.length >= MAX_PLAYERS) {
      conn.send({
        type: 'join_error',
        suggestAudience: true,
        message: 'Arena lotada (máx. 8 galos). Entre na Plateia!'
      });
      return;
    }

    const id = 'p-' + Math.random().toString(36).slice(2, 8);
    const player = {
      id,
      peerId: conn.peer,
      conn,
      name: cleanName,
      role: 'fighter',
      isBot: false,
      ready: false,
      connected: true,
      cards: [],
      rooster: createRandomRooster(cleanName, id)
    };

    this.players.push(player);
    this.renderLobby();
    this.renderWorkshop();
    this.broadcastSync();
    showToast(`🐓 ${cleanName} entrou na roda!`);
  },

  handleCheer(sender, emoji) {
    if (this.phase !== 'fight' || !sender) return;
    const now = Date.now();
    const last = this.cheerCooldowns.get(sender.id) || 0;
    if (now - last < 950) return;
    this.cheerCooldowns.set(sender.id, now);

    const layer = typeof document !== 'undefined' ? document.getElementById('tv-cheer-layer') : null;
    if (!layer) return;
    while (layer.children.length >= 8) {
      layer.removeChild(layer.firstChild);
    }
    const bubble = document.createElement('div');
    this.cheerSideToggle = !this.cheerSideToggle;
    bubble.className = `tv-cheer-bubble ${this.cheerSideToggle ? 'is-left' : 'is-right'}`;
    bubble.textContent = `${emoji} ${sender.name}`;
    layer.appendChild(bubble);
    RinhaSound.playEvent('cheer');
    setTimeout(() => {
      if (bubble.parentNode === layer) layer.removeChild(bubble);
    }, 2150);
  },

  handleBracketBet(sender, matchId, fighterId) {
    if (this.phase !== 'bracket' || !this.activeMatch || this.activeMatch.id !== matchId) return;
    if (fighterId !== this.activeMatch.fighterA?.id && fighterId !== this.activeMatch.fighterB?.id) return;
    this.matchBets[sender.id] = fighterId;
    this.updateBracketBetSummary();
    this.sendToPlayer(sender);
  },

  updateBracketBetSummary() {
    if (this.phase !== 'bracket' || !this.activeMatch) return;
    const sub = document.getElementById('tv-bracket-subtitle');
    if (!sub) return;
    const entries = Object.values(this.matchBets);
    if (!entries.length) return;
    const cA = entries.filter(id => id === this.activeMatch.fighterA?.id).length;
    const cB = entries.filter(id => id === this.activeMatch.fighterB?.id).length;
    sub.textContent = `🎯 Apostas: ${cA}× ${this.activeMatch.fighterA?.name} | ${cB}× ${this.activeMatch.fighterB?.name}`;
  },

  handleBribeReferee(sender, matchId, targetId = null) {
    if (this.phase !== 'fight' || !this.sim || !this.activeMatch) return;
    if (matchId && matchId !== this.activeMatch.id) return;
    const key = `${this.activeMatch.id}:${sender.id}`;
    if (this.bribesUsed.has(key)) return;
    if (applyRefereeBribe(this.sim, sender.name, targetId)) {
      this.bribesUsed.add(key);
      this.sendToPlayer(sender);
    }
  },

  openPrompt({ kind, title, subtitle = '', durationMs = 5000, eligibleIds = [], optionsByPlayer = null, options = [], onResolve }) {
    this.closePrompt();
    this.promptSeq += 1;
    const promptId = `pr-${this.promptSeq}`;
    const eligibleSet = new Set(eligibleIds);
    this.activePrompt = {
      promptId,
      kind,
      title,
      subtitle,
      durationMs,
      eligibleSet,
      optionsByPlayer,
      options,
      choices: {},
      onResolve
    };
    this.broadcastSync();

    // Se nenhum humano elegível está conectado, resolve imediatamente
    const connectedHumans = this.getAllConnectedParticipants().filter(
      p => !p.isBot && p.connected && eligibleSet.has(p.id)
    );
    if (connectedHumans.length === 0) {
      this.finishPrompt();
      return;
    }

    this.promptTimer = setTimeout(() => this.finishPrompt(), durationMs);
  },

  handlePromptChoice(sender, promptId, choiceId) {
    const pr = this.activePrompt;
    if (!pr || pr.promptId !== promptId) return;
    if (!pr.eligibleSet.has(sender.id)) return;
    if (pr.choices[sender.id]) return;

    const opts = pr.optionsByPlayer ? (pr.optionsByPlayer[sender.id] || []) : pr.options;
    if (!opts.some(o => o.choiceId === choiceId)) return;
    pr.choices[sender.id] = choiceId;
    this.sendToPlayer(sender);

    const connectedHumans = this.getAllConnectedParticipants().filter(
      p => !p.isBot && p.connected && pr.eligibleSet.has(p.id)
    );
    if (connectedHumans.every(p => pr.choices[p.id])) {
      this.finishPrompt();
    }
  },

  finishPrompt() {
    const pr = this.activePrompt;
    if (!pr) return;
    this.closePrompt();
    const cb = pr.onResolve;
    this.broadcastSync();
    if (typeof cb === 'function') cb(pr.choices);
  },

  closePrompt() {
    if (this.promptTimer !== null) {
      clearTimeout(this.promptTimer);
      this.promptTimer = null;
    }
    this.activePrompt = null;
  },

  handlePlayerLeave(player) {
    if (player.role === 'audience') {
      player.connected = false;
      this.audience = this.audience.filter(a => a.id !== player.id);
      return;
    }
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
    const participant = this.findParticipantByConn(conn);
    if (!participant) return;
    this.handlePlayerLeave(participant);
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

    this.ensureDecks();
    this.resetTournamentStats();
    this.closePrompt();
    for (const p of this.players) {
      if (!p.ready) p.ready = true;
      p.cards = [];
    }

    const shuffled = [...this.players].sort(() => Math.random() - 0.5);
    this.bracket = window.RinhaState.buildTournamentBracket(shuffled);
    const decks = this.ensureDecks();
    for (const m of this.bracket.rounds[0] || []) {
      if (m.fighterA && !m.fighterB && m.winnerId === m.fighterA.id) {
        const autoOffer = drawCardOffers(decks.cards, decks.mods, 1)[0];
        const parsed = parseCardChoiceId(autoOffer?.choiceId);
        if (parsed) m.fighterA.cards = [...(m.fighterA.cards || []), parsed];
      }
    }
    this.activeMatch = window.RinhaState.getNextMatch(this.bracket);
    this.setPhase('bracket');
    this.offerRoundCardsForMatch(this.activeMatch);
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

    const waitSec = this.activePrompt ? Math.ceil((this.activePrompt.durationMs || 8000) / 1000) + 2 : BRACKET_AUTO_SEC;
    this.autoShowRemaining = waitSec;
    const sub = document.getElementById('tv-bracket-subtitle');
    const txt = () => (this.activePrompt ? `🃏 Escolha sua Carta (${this.autoShowRemaining}s)...` : `Próxima luta em ${this.autoShowRemaining}s...`);
    if (sub) sub.textContent = txt();

    this.autoShowInterval = setInterval(() => {
      this.autoShowRemaining = Math.max(0, this.autoShowRemaining - 1);
      if (sub && this.autoShowRemaining > 0) sub.textContent = txt();
    }, 1000);

    this.autoShowTimer = setTimeout(() => {
      this.clearBracketAutoShow();
      if (this.phase === 'bracket' && this.autoShow && !this.paused) {
        if (this.activePrompt) this.finishPrompt();
        this.startNextMatch();
      }
    }, waitSec * 1000);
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

  offerRoundCardsForMatch(match) {
    if (!match || !match.fighterA || !match.fighterB) return;
    if (match.cardsOffered) return;
    match.cardsOffered = true;
    const decks = this.ensureDecks();
    const fighters = [match.fighterA, match.fighterB];
    const optionsByPlayer = {};
    const eligibleIds = [];

    for (const f of fighters) {
      const offers = drawCardOffers(decks.cards, decks.mods, 3);
      if (f.isBot || !f.connected) {
        const picked = parseCardChoiceId(offers[0]?.choiceId);
        if (picked) {
          f.cards = [...(f.cards || []), picked];
        }
      } else {
        optionsByPlayer[f.id] = offers;
        eligibleIds.push(f.id);
      }
    }

    if (eligibleIds.length === 0) return;
    this.clearBracketAutoShow();
    const sub = document.getElementById('tv-bracket-subtitle');
    if (sub) sub.textContent = '🃏 Lutadores escolhendo Carta na Manga no celular...';
    this.openPrompt({
      kind: 'round_card',
      title: '🃏 Carta na Manga!',
      subtitle: 'Escolha 1 efeito acumulável para a luta:',
      durationMs: 8000,
      eligibleIds,
      optionsByPlayer,
      onResolve: choices => {
        for (const id of eligibleIds) {
          const fighter = fighters.find(f => f.id === id);
          if (!fighter) continue;
          const rawChoice = choices[id] || optionsByPlayer[id]?.[0]?.choiceId;
          const parsed = parseCardChoiceId(rawChoice);
          if (parsed) fighter.cards = [...(fighter.cards || []), parsed];
        }
        if (this.phase === 'bracket' && this.autoShow && !this.paused) {
          this.scheduleBracketAutoShow();
        }
      }
    });
  },

  startNextMatch() {
    const match = window.RinhaState.getNextMatch(this.bracket);
    if (!match || !match.fighterA || !match.fighterB) return;

    this.clearBracketAutoShow();
    if (this.activePrompt) this.finishPrompt();
    this.closePrompt();
    this.matchCounter += 1;
    this.activeMatch = match;
    const decks = this.ensureDecks();
    this.sim = createFightSim(match.fighterA, match.fighterB, Math.random, {
      enableHijack: true,
      externalPromptManaged: true,
      dialogueDirector: decks.dialogue
    });
    this.lastHud = null;
    document.getElementById('fight-ko-banner')?.classList.add('hidden');
    const cheerLayer = document.getElementById('tv-cheer-layer');
    if (cheerLayer) cheerLayer.replaceChildren();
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
      const cardEmojis = (fighter?.cards || []).map(c => getCardById(c.cardId)?.emoji).filter(Boolean);
      const all = [...powers, ...cardEmojis];
      return all.length ? all.join(' ') : '🐓';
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

  drainSimEvents() {
    if (!this.sim) return;
    while (this.sim.soundEvents?.length) {
      const ev = this.sim.soundEvents.shift();
      RinhaSound.playEvent(ev.type, ev);
    }
    if (!this.tournamentStats) this.resetTournamentStats();
    while (this.sim.statEvents?.length) {
      const st = this.sim.statEvents.shift();
      if (st.type === 'slip' && st.playerId) {
        this.tournamentStats.slipsByPlayer[st.playerId] = (this.tournamentStats.slipsByPlayer[st.playerId] || 0) + 1;
      } else if (st.type === 'ref_hit' && st.playerId) {
        this.tournamentStats.refHitsByPlayer[st.playerId] = (this.tournamentStats.refHitsByPlayer[st.playerId] || 0) + 1;
      } else if (st.type === 'wall_splat' && st.playerId) {
        const count = (this.tournamentStats.wallSplatsByPlayer[st.playerId] || 0) + 1;
        this.tournamentStats.wallSplatsByPlayer[st.playerId] = count;
        if (!this.tournamentStats.mostWallSplats || count > this.tournamentStats.mostWallSplats.count) {
          this.tournamentStats.mostWallSplats = { id: st.playerId, name: st.name, count };
        }
      }
    }
  },

  triggerSecretEndingNow(endingId = null) {
    if (!this.sim || this.sim.finished) return false;
    const decks = this.ensureDecks();
    const chosenId = endingId || decks.endings.draw()?.id || 'love';
    return triggerSecretEnding(this.sim, chosenId, String(this.matchCounter || 1));
  },

  maybeOrchestrateHijack() {
    if (!this.sim || !this.activeMatch) return;
    if (
      this.sim.subState === 'combat' &&
      !this.sim.secretEnding &&
      this.sim.combatElapsed >= 18 &&
      !this.sim.secretRollDone
    ) {
      this.sim.secretRollDone = true;
      if (this.sim.rng() < 0.08) {
        this.triggerSecretEndingNow();
        return;
      }
    }
    if (this.sim.hijackEnabled && !this.sim.hijackTriggered && this.sim.subState === 'combat' && this.sim.combatElapsed >= this.sim.hijackAtSec) {
      const decks = this.ensureDecks();
      const nonFightingHumans = this.getNonFightingHumanCount(this.activeMatch);
      const spec = decks.hijacks.draw(h => isHijackEligible(h, { nonFightingHumans }));
      if (spec) {
        startGenreHijack(this.sim, spec);
      }
    }

    if (this.sim.subState === 'hijack_choice' && this.sim.hijack && !this.activePrompt) {
      const h = this.sim.hijack;
      const [a, b] = this.sim.fighters;
      if (h.id === 'rps') {
        this.openPrompt({
          kind: 'hijack_rps',
          title: '🔮 Jo-Ken-Pô Elemental!',
          subtitle: 'Escolha em segredo (8s):',
          durationMs: 8000,
          eligibleIds: [a.id, b.id],
          options: RPS_OPTIONS,
          onResolve: choices => resolveHijackChoices(this.sim, choices)
        });
      } else if (h.id === 'crabs') {
        this.openPrompt({
          kind: 'hijack_crabs',
          title: '🦀 Rinha de Caranguejos!',
          subtitle: 'Aposte em quem vence no ringue (8s):',
          durationMs: 8000,
          eligibleIds: [a.id, b.id],
          options: CRAB_BET_OPTIONS,
          onResolve: choices => resolveHijackChoices(this.sim, choices)
        });
      } else if (h.id === 'rap' && h.phase === 'choice') {
        const optsA = buildRapVerseOptions();
        const optsB = buildRapVerseOptions();
        this.openPrompt({
          kind: 'hijack_rap_verse',
          title: '🎤 Batalha de Rima!',
          subtitle: 'Mande seu melhor verso (8s):',
          durationMs: 8000,
          eligibleIds: [a.id, b.id],
          optionsByPlayer: { [a.id]: optsA, [b.id]: optsB },
          onResolve: choices => {
            resolveHijackChoices(this.sim, choices);
            const voters = this.getAllConnectedParticipants()
              .filter(p => !p.isBot && p.connected && p.id !== a.id && p.id !== b.id)
              .map(p => p.id);
            this.openPrompt({
              kind: 'hijack_rap_vote',
              title: '🎤 Quem rimou melhor?',
              subtitle: 'Vote no melhor verso (8s):',
              durationMs: 8000,
              eligibleIds: voters,
              options: [
                { choiceId: a.id, emoji: '🎤', title: a.name, subtitle: getRapVerseText(this.sim.hijack?.choiceA) },
                { choiceId: b.id, emoji: '🎤', title: b.name, subtitle: getRapVerseText(this.sim.hijack?.choiceB) }
              ],
              onResolve: votes => resolveHijackChoices(this.sim, votes)
            });
          }
        });
      }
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
      this.maybeOrchestrateHijack();
      this.drainSimEvents();
      const canvas = document.getElementById('arena-canvas');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        drawArena(ctx, canvas.width, canvas.height, this.sim);
      }
      this.updateFightHud();

      if (this.sim.finished) {
        this.rafId = null;
        this.closePrompt();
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
    const winner = this.sim.replacementFighter || this.sim.fighters.find(f => f.id === this.sim.winnerId);
    if (titleEl) {
      if (this.sim.winReason === 'secret') {
        const ending = SECRET_ENDINGS.find(e => e.id === this.sim.secretEndingId);
        titleEl.textContent = ending ? `${ending.emoji} ${ending.title}` : '✨ FINAL SECRETO!';
      } else {
        titleEl.textContent = this.sim.winReason === 'ko' ? '🏆 NOCAUTE!' : '⏱️ FIM DO TEMPO!';
      }
    }
    if (winnerEl && winner) {
      winnerEl.textContent = this.sim.replacementFighter
        ? `${winner.name} assumiu a vaga no chaveamento!`
        : `${winner.name} venceu a luta!`;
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

  computePlacementLabel(player) {
    if (!this.bracket || !player) return null;
    if (player.role === 'audience') return '👀 Plateia VIP';
    const champ = window.RinhaState.getChampion(this.bracket);
    if (champ && (champ.id === player.id || champ.coParentIds?.includes(player.id))) {
      return '🏆 Você foi Campeão!';
    }
    const rounds = this.bracket.rounds || [];
    for (let r = rounds.length - 1; r >= 0; r -= 1) {
      for (const m of rounds[r]) {
        if (m.fighterA?.id === player.id || m.fighterB?.id === player.id) {
          if (r === rounds.length - 1) return '🥈 Vice-campeão';
          if (r === rounds.length - 2) return '🥉 Eliminado na Semifinal';
          return '🐓 Eliminado nas Quartas';
        }
      }
    }
    return null;
  },

  onFightFinished() {
    if (this.paused || !this.sim || !this.activeMatch || !this.bracket) return;
    this.drainSimEvents();
    this.closePrompt();

    // Avalia apostas da plateia/espectadores na luta com feedback imediato!
    if (!this.tournamentStats) this.resetTournamentStats();
    this.lastBetResults = {};
    let betWinners = 0;
    for (const [bettorId, pickedId] of Object.entries(this.matchBets)) {
      if (pickedId === this.sim.winnerId) {
        this.lastBetResults[bettorId] = 'won';
        betWinners += 1;
      } else {
        this.lastBetResults[bettorId] = 'lost';
        this.tournamentStats.wrongBetsByPlayer[bettorId] = (this.tournamentStats.wrongBetsByPlayer[bettorId] || 0) + 1;
      }
    }
    if (betWinners > 0) {
      showToast(`🎯 ${betWinners} pessoa(s) acertaram a aposta da luta!`);
    }
    this.matchBets = {};

    // Registra menor HP vencedor ("Vitória no Sufoco")
    const winFighter = this.sim.fighters.find(f => f.id === this.sim.winnerId);
    if (winFighter && winFighter.hp > 0) {
      if (!this.tournamentStats.closestWin || winFighter.hp < this.tournamentStats.closestWin.hp) {
        this.tournamentStats.closestWin = { id: winFighter.id, name: winFighter.name, hp: winFighter.hp };
      }
    }

    window.RinhaState.recordMatchWinner(
      this.bracket,
      this.activeMatch.id,
      this.sim.winnerId,
      this.sim.replacementFighter || null
    );

    const champion = window.RinhaState.getChampion(this.bracket);
    if (champion) {
      this.lastAwards = computeTournamentAwards(this.tournamentStats, this.players, this.audience);
      RinhaSound.playChampionFanfare();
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
        const cardIcons = (champion.cards || []).map(c => getCardById(c.cardId)?.emoji).filter(Boolean);
        const winsLabel = wins === 1 ? '1 vitória no octógono' : `${Math.max(1, wins)} vitórias no octógono`;
        const parts = [winsLabel];
        if (powers.length) parts.push(`Poderes: ${powers.join(' ')}`);
        if (cardIcons.length) parts.push(`Cartas: ${cardIcons.join(' ')}`);
        subEl.textContent = parts.join(' • ');
      }
      const awardsEl = document.getElementById('champion-awards');
      if (awardsEl) {
        awardsEl.replaceChildren();
        for (const aw of this.lastAwards) {
          const pill = document.createElement('div');
          pill.className = 'award-pill';
          pill.textContent = `${aw.emoji} ${aw.title}: ${aw.winner}`;
          awardsEl.appendChild(pill);
        }
      }
      const champCanvas = document.getElementById('champion-canvas');
      if (champCanvas) renderRoosterThumb(champCanvas, champion.rooster);
      return;
    }

    this.activeMatch = window.RinhaState.getNextMatch(this.bracket);
    this.setPhase('bracket');
    this.offerRoundCardsForMatch(this.activeMatch);
    this.renderBracket();
  },

  backToLobby() {
    this.stopFightLoop();
    this.clearBracketAutoShow();
    this.closePrompt();
    this.bracket = null;
    this.activeMatch = null;
    this.setPhase('lobby');
    this.renderLobby();
  },

  buildPromptForPlayer(player) {
    const pr = this.activePrompt;
    if (!pr || !player || !pr.eligibleSet.has(player.id)) return null;
    const options = pr.optionsByPlayer ? (pr.optionsByPlayer[player.id] || []) : pr.options;
    return {
      promptId: pr.promptId,
      kind: pr.kind,
      title: pr.title,
      subtitle: pr.subtitle,
      durationMs: pr.durationMs,
      pickedChoiceId: pr.choices[player.id] || null,
      options
    };
  },

  sendToPlayer(player) {
    if (!player || player.isBot || !player.conn || !player.conn.open) return;
    const leaderId = this.getLeaderPlayer()?.id;
    const bribeKey = this.activeMatch ? `${this.activeMatch.id}:${player.id}` : '';
    const isFighting = Boolean(
      this.activeMatch &&
      (this.activeMatch.fighterA?.id === player.id || this.activeMatch.fighterB?.id === player.id)
    );
    const canBribe = this.phase === 'fight' && !isFighting && Boolean(bribeKey) && !this.bribesUsed.has(bribeKey);
    try {
      player.conn.send(buildStateSyncPayload({
        phase: this.phase,
        player,
        currentMatch: this.activeMatch,
        champion: this.bracket ? window.RinhaState.getChampion(this.bracket) : null,
        players: this.players,
        isLeader: player.id === leaderId,
        autoShowPaused: !this.autoShow,
        canStartTournament: this.players.length >= 2,
        activePrompt: this.buildPromptForPlayer(player),
        canBribe,
        betFighterId: this.matchBets[player.id] || null,
        lastBetResult: this.lastBetResults[player.id] || null,
        placement: this.phase === 'champion' ? this.computePlacementLabel(player) : null,
        awards: this.phase === 'champion' ? this.lastAwards : null
      }));
    } catch (e) {}
  },

  broadcastSync() {
    for (const p of this.getAllConnectedParticipants()) {
      this.sendToPlayer(p);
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
    this.closePrompt();
    RinhaSound.stopAll();
    if (this.focusTimer !== null) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    for (const p of this.getAllConnectedParticipants()) {
      try { p.conn?.close(); } catch (e) {}
    }
    this.audience = [];
    try { this.peer?.destroy(); } catch (e) {}
    this.peer = null;
  }
};
