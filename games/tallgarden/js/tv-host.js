// Tallgarden — Host da TV (PeerJS, QR Code em iframe, controle remoto, narração ao vivo, log e som procedural)
import {
  PLANNING_SECONDS,
  ROLE_ORDER,
  ROLES,
  translateWorldMemoryMark
} from './data.js';
import {
  addPlayer,
  advanceActIfReady,
  allActionsReady,
  beginPlanning,
  createGameState,
  fillWithBots,
  getActObjectiveText,
  removePlayer,
  resolveTurn,
  startMatch,
  submitAction
} from '../game-state.js';
import {
  buildActionAck,
  buildHostError,
  buildLobbyDelta,
  buildTurnPrompt,
  buildTurnSummary,
  buildWelcomeMessage,
  translatePeerError,
  validateActionPayload,
  validateJoinPayload
} from './protocol.js';
import { createTallgardenRenderer } from './renderer.js';
import {
  playActTransition,
  playDiceRoll,
  playExplosion,
  playHeal,
  playHit,
  playTabooAlert,
  playUiTick
} from './sound.js';

const PEER_PREFIX = 'tallgarden-sala-';
const CHRONICLE_KEY = 'tallgarden_chronicle_v1';
const loadedScripts = new Map();

function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loadedScripts.delete(src);
      reject(new Error(`Falha ao carregar ${src}`));
    };
    document.head.appendChild(s);
  });
  loadedScripts.set(src, p);
  return p;
}

export function buildInviteUrl(roomCode) {
  if (typeof window === 'undefined') return `?sala=${encodeURIComponent(roomCode)}`;
  const { origin, pathname, protocol, hostname } = window.location;
  const isManualHost =
    protocol === 'file:' ||
    !origin ||
    origin === 'null' ||
    /(?:googleusercontent|gstatic)\.com$/i.test(hostname || '');
  if (isManualHost) {
    return `?sala=${encodeURIComponent(roomCode)}`;
  }
  return `${origin}${pathname}?sala=${encodeURIComponent(roomCode)}`;
}

function makeBlocks(current, max, slots = 6) {
  const safeMax = Math.max(1, max);
  const filled = Math.max(0, Math.min(slots, Math.round((current / safeMax) * slots)));
  return `[${'■'.repeat(filled)}${'□'.repeat(slots - filled)}]`;
}

function normalizeLogText(str) {
  return String(str || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function buildVisibleLogChips(turnLog = [], activeHeadline = '', activeBannerText = '') {
  const normHeadline = normalizeLogText(activeHeadline);
  const normBanner = normalizeLogText(activeBannerText);
  const bannerIsTaboo = normBanner.includes('tabu');
  const seen = new Set();
  const filtered = [];

  for (let i = turnLog.length - 1; i >= 0; i -= 1) {
    const item = turnLog[i];
    if (!item || !item.text) continue;
    const norm = normalizeLogText(item.text);
    if (!norm || seen.has(norm)) continue;
    // Não duplica no último chip a manchete já exibida logo acima
    if (normHeadline && norm === normHeadline) continue;
    // Não duplica o banner central [!] TABU VIOLADO enquanto ele está ativo na tela
    if (bannerIsTaboo && norm.includes('tabu violado')) continue;
    if (normBanner && norm === normBanner) continue;

    seen.add(norm);
    filtered.push(item);
    if (filtered.length >= 3) break;
  }

  return filtered.reverse();
}

export function areAllPlayersReady(state) {
  if (!state || !Array.isArray(state.players) || state.players.length === 0) return false;
  return state.players.every(p => p.isBot || !p.connected || Boolean(state.pendingActions?.[p.id]));
}

export function formatPlanningTimerLabel(secondsLeft, allReady = false) {
  const sec = Math.max(0, Math.ceil(Number(secondsLeft) || 0));
  return allReady ? `RESOLVENDO EM ${sec}s` : `${sec}s`;
}

function showToast(msg) {
  const el = document.getElementById('tg-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function loadSavedChronicle() {
  try {
    const raw = window.localStorage.getItem(CHRONICLE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveChronicle(chronicle) {
  try {
    if (chronicle) {
      window.localStorage.setItem(CHRONICLE_KEY, JSON.stringify(chronicle));
    } else {
      window.localStorage.removeItem(CHRONICLE_KEY);
    }
  } catch {
    // Fallback silencioso se localStorage bloqueado na TV
  }
}

export const TV = {
  state: null,
  roomCode: '',
  peer: null,
  conns: new Map(), // playerId -> DataConnection
  renderer: null,
  planningTimer: null,
  planningLeft: PLANNING_SECONDS,
  introTimer: null,
  turnLog: [],

  generateRoomCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  },

  async startHost(options = {}) {
    this.cleanup();

    const seed = options.seed || Math.floor(1000 + Math.random() * 9000);
    const chronicle = options.chronicle !== undefined ? options.chronicle : loadSavedChronicle();
    this.roomCode = this.generateRoomCode();
    this.state = createGameState(seed, chronicle);
    this.state.phase = 'LOBBY';
    this.turnLog = [];

    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.remove('hidden');

    const canvas = document.getElementById('tallgarden-canvas');
    if (canvas) {
      this.renderer = createTallgardenRenderer(canvas, {
        onAtlasReady: () => {
          if (this.state?.phase === 'LOBBY') this.renderLobby();
          else if (this.state) this.renderHud();
        },
        onEvent: (evt, meta) => this.handleLiveEvent(evt, meta)
      });
      this.renderer.setState(this.state);
      this.renderer.start();
    }

    this.showTvSubscreen('lobby');
    this.renderLobby();
    await this.renderQrCode();
    this.initPeer();
    document.getElementById('btn-add-bots')?.focus();
  },

  showTvSubscreen(which) {
    document.getElementById('tv-lobby')?.classList.toggle('hidden', which !== 'lobby');
    document.getElementById('tv-stage')?.classList.toggle('hidden', which !== 'stage');
    document.getElementById('tv-epilogue')?.classList.toggle('hidden', which !== 'epilogue');
    document.getElementById('tv-tension-wrap')?.classList.toggle('hidden', which !== 'stage');
    document.getElementById('tv-taboo-badge')?.classList.toggle('hidden', which !== 'stage');
    document.getElementById('tv-act-goal')?.classList.toggle('hidden', which !== 'stage');
  },

  pushTurnLog(text, kind = 'normal', activeBannerOverride = '') {
    if (!text) return;
    this.turnLog.push({ text, kind });
    if (this.turnLog.length > 8) {
      this.turnLog = this.turnLog.slice(-8);
    }
    this.renderTurnLog(activeBannerOverride);
  },

  renderTurnLog(activeBannerOverride = '') {
    const logEl = document.getElementById('tv-turn-log');
    if (!logEl) return;
    const headline = document.getElementById('tv-narration')?.textContent || '';
    const activeBanner = activeBannerOverride || this.renderer?.getActiveBannerText?.() || '';
    const visible = buildVisibleLogChips(this.turnLog, headline, activeBanner);

    logEl.textContent = '';
    for (const item of visible) {
      const chip = document.createElement('span');
      chip.className = `log-chip${item.kind === 'roll' ? ' log-roll' : item.kind === 'alert' ? ' log-alert' : ''}`;
      chip.textContent = item.text;
      logEl.appendChild(chip);
    }
  },

  handleLiveEvent(evt, meta = {}) {
    if (!evt || !this.state) return;
    const narration = document.getElementById('tv-narration');
    const activeBanner = meta?.activeBannerText || '';

    if (evt.type === 'ROLL_D20') {
      playDiceRoll(evt.outcome);
      const sign = evt.mod >= 0 ? `+${evt.mod}` : `${evt.mod}`;
      const total = evt.roll + evt.mod;
      const outTxt = evt.outcome === 'CRIT_SUCCESS'
        ? 'CRÍTICO!'
        : evt.outcome === 'CRIT_FAIL'
          ? 'FALHA CRÍTICA!'
          : evt.outcome === 'SUCCESS'
            ? 'SUCESSO'
            : 'FALHOU';
      const rollSummary = `${evt.actorName} • ${evt.verb} → ${evt.targetName}: D20 ${evt.roll}${sign}=${total} vs CD ${evt.dc} (${outTxt})`;
      if (narration) narration.textContent = rollSummary;
      this.pushTurnLog(`D20 ${evt.actorName}: ${total} vs CD ${evt.dc} (${outTxt})`, evt.outcome === 'CRIT_FAIL' ? 'alert' : 'roll', activeBanner);
      return;
    }

    if (evt.type === 'NARRATION' && evt.text) {
      this.state.lastNarration = evt.text;
      if (narration) narration.textContent = evt.text;
      this.pushTurnLog(evt.text, 'normal', activeBanner);
      return;
    }

    if (evt.type === 'DAMAGE') {
      playHit();
      this.renderHud();
      return;
    }

    if (evt.type === 'HEAL') {
      playHeal();
      this.renderHud();
      return;
    }

    if (evt.type === 'EXPLOSION') {
      playExplosion();
      return;
    }

    if (evt.type === 'TABOO_ALERT') {
      playTabooAlert();
      this.renderTopbarAndNarration();
      this.pushTurnLog(`[!] TABU VIOLADO: [${String(evt.tag).toUpperCase()}]!`, 'alert', activeBanner);
      return;
    }

    if (evt.type === 'ZONE_REVEAL') {
      playActTransition();
      this.pushTurnLog(`Penumbra aberta: ${evt.zoneName || 'Anexo'}`, 'roll', activeBanner);
      return;
    }

    if (evt.type === 'BANNER' && evt.text) {
      this.pushTurnLog(evt.text, 'alert', activeBanner);
      return;
    }

    if (evt.type === 'TAG_ADD' || evt.type === 'TAG_REMOVE') {
      this.renderHud();
    }
  },

  async renderQrCode() {
    const box = document.getElementById('tv-qr-box');
    const caption = document.getElementById('tv-qr-caption');
    const manualUrl = document.getElementById('tv-manual-url');
    if (!box) return;
    box.textContent = '';

    const url = buildInviteUrl(this.roomCode);
    if (caption) {
      caption.textContent = url.startsWith('http')
        ? 'ESCANEIE NO CELULAR PARA ENTRAR'
        : `DIGITE NO CELULAR O CÓDIGO #${this.roomCode}`;
    }
    if (manualUrl) {
      manualUrl.textContent = url.startsWith('http')
        ? `${url.replace(/\?.*$/, '')} • CÓDIGO #${this.roomCode}`
        : `Abra Tallgarden no celular e digite #${this.roomCode}`;
    }

    try {
      await loadScriptOnce('./vendor/qrcode.min.js');
      if (typeof window.QRCode === 'function') {
        // eslint-disable-next-line no-new
        new window.QRCode(box, {
          text: url,
          width: 182,
          height: 182,
          colorDark: '#000000',
          colorLight: '#FFFFFF',
          correctLevel: window.QRCode.CorrectLevel?.M || 0
        });
        return;
      }
    } catch {
      // Fallback em texto
    }
    const fallback = document.createElement('strong');
    fallback.textContent = `SALA #${this.roomCode}`;
    box.appendChild(fallback);
  },

  async initPeer() {
    const statusEl = document.getElementById('tv-peer-status');
    if (statusEl) statusEl.textContent = 'CONECTANDO SERVIDOR DA SALA...';

    try {
      await loadScriptOnce('./vendor/peerjs.min.js');
    } catch {
      if (statusEl) statusEl.textContent = 'MODO LOCAL (SEM PEERJS) — JOGUE COM BOTS';
      return;
    }

    if (typeof window.Peer !== 'function') {
      if (statusEl) statusEl.textContent = 'MODO LOCAL — JOGUE COM BOTS';
      return;
    }

    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    try {
      this.peer = new window.Peer(peerId);
    } catch {
      if (statusEl) statusEl.textContent = 'MODO LOCAL — JOGUE COM BOTS';
      return;
    }

    this.peer.on('open', () => {
      if (statusEl) statusEl.textContent = `SALA ONLINE • CÓDIGO #${this.roomCode}`;
    });

    this.peer.on('connection', conn => {
      this.bindPhoneConnection(conn);
    });

    this.peer.on('error', err => {
      if (err?.type === 'unavailable-id') {
        this.roomCode = this.generateRoomCode();
        this.renderLobby();
        this.renderQrCode();
        this.peer?.destroy();
        this.initPeer();
        return;
      }
      if (statusEl) statusEl.textContent = translatePeerError(err);
    });
  },

  bindPhoneConnection(conn) {
    let boundPlayerId = null;

    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'ping') {
        conn.send({ type: 'pong', payload: { ts: msg.payload?.ts || Date.now() } });
        return;
      }

      if (msg.type === 'join') {
        const valid = validateJoinPayload(msg.payload);
        if (!valid.ok) {
          conn.send(buildHostError('INVALID_JOIN', valid.error));
          return;
        }
        const res = addPlayer(this.state, {
          id: conn.peer || `p_${Date.now()}`,
          name: valid.data.name,
          roleId: valid.data.roleId,
          isBot: false
        });
        if (!res.ok) {
          conn.send(buildHostError('JOIN_REJECTED', res.error));
          return;
        }
        boundPlayerId = res.player.id;
        this.conns.set(boundPlayerId, conn);
        playUiTick();
        conn.send(buildWelcomeMessage(this.state, res.player));

        if (this.state.phase === 'LOBBY') {
          this.renderLobby();
          this.broadcastLobby();
        } else {
          const prompt = buildTurnPrompt(this.state, boundPlayerId);
          if (prompt) conn.send(prompt);
          this.renderHud();
        }
        return;
      }

      if (msg.type === 'leave' && boundPlayerId) {
        removePlayer(this.state, boundPlayerId);
        this.conns.delete(boundPlayerId);
        boundPlayerId = null;
        if (this.state.phase === 'LOBBY') {
          this.renderLobby();
          this.broadcastLobby();
        } else {
          this.renderHud();
        }
        return;
      }

      if (msg.type === 'submit_action' && boundPlayerId) {
        const valid = validateActionPayload(msg.payload, this.state, boundPlayerId);
        if (!valid.ok) {
          conn.send(buildHostError('INVALID_ACTION', valid.error));
          const prompt = buildTurnPrompt(this.state, boundPlayerId);
          if (prompt) conn.send(prompt);
          return;
        }
        const res = submitAction(this.state, boundPlayerId, valid.data);
        if (!res.ok) {
          conn.send(buildHostError('ACTION_ERR', res.error));
          return;
        }
        playUiTick();
        conn.send(buildActionAck(valid.data.act, valid.data.turn, valid.data.targetId, valid.data.verb));
        this.renderHud();
        if (allActionsReady(this.state)) {
          this.executeTurnResolution();
        }
      }
    });

    conn.on('close', () => {
      if (!boundPlayerId) return;
      this.conns.delete(boundPlayerId);
      removePlayer(this.state, boundPlayerId);
      if (this.state.phase === 'LOBBY') {
        this.renderLobby();
        this.broadcastLobby();
      } else {
        this.renderHud();
      }
    });
  },

  broadcastLobby() {
    const msg = buildLobbyDelta(this.state);
    for (const conn of this.conns.values()) {
      try {
        conn.send(msg);
      } catch {
        // Ignora conexão fechada
      }
    }
  },

  sendPromptsToPhones() {
    for (const [playerId, conn] of this.conns.entries()) {
      const msg = buildTurnPrompt(this.state, playerId);
      if (msg) {
        try {
          conn.send(msg);
        } catch {
          // Ignora
        }
      }
    }
  },

  sendSummariesToPhones() {
    for (const [playerId, conn] of this.conns.entries()) {
      const msg = buildTurnSummary(this.state, playerId, this.state.lastNarration);
      if (msg) {
        try {
          conn.send(msg);
        } catch {
          // Ignora
        }
      }
    }
  },

  rerollSeed() {
    if (!this.state || this.state.phase !== 'LOBBY') return;
    playUiTick();
    this.state.seed = Math.floor(1000 + Math.random() * 9000);
    this.renderLobby();
    this.broadcastLobby();
  },

  addBots() {
    if (!this.state || this.state.phase !== 'LOBBY') return;
    playUiTick();
    fillWithBots(this.state);
    this.renderLobby();
    this.broadcastLobby();
    document.getElementById('btn-start-episode')?.focus();
  },

  renderLobby() {
    const badge = document.getElementById('tv-room-badge');
    const title = document.getElementById('tv-act-title');
    const seedLine = document.getElementById('tv-seed-line');
    const seatsEl = document.getElementById('tv-seats');
    const startBtn = document.getElementById('btn-start-episode');

    if (badge) badge.textContent = `SALA #${this.roomCode}`;
    if (title) title.textContent = 'TALLGARDEN • LOBBY';
    if (seedLine) seedLine.textContent = `SALA #${this.roomCode} • SEED #${this.state.seed}`;
    if (startBtn) startBtn.disabled = false;

    if (!seatsEl) return;
    seatsEl.textContent = '';

    for (let i = 0; i < 4; i += 1) {
      const player = this.state.players[i];
      const roleId = player ? player.roleId : ROLE_ORDER[i];
      const role = ROLES[roleId];

      const card = document.createElement('div');
      card.className = 'seat-card';
      card.style.setProperty('--role-color', role.color || '#f7c948');

      const left = document.createElement('div');
      left.className = 'seat-left';

      const img = document.createElement('img');
      img.className = 'seat-portrait';
      img.alt = role.name;
      const portraitUrl = this.renderer?.atlas.getPortraitDataUrl(role.sprite);
      if (portraitUrl) img.src = portraitUrl;

      const stack = document.createElement('div');
      stack.className = 'seat-meta-stack';

      const nameEl = document.createElement('span');
      nameEl.className = 'seat-name';
      nameEl.textContent = player
        ? `${player.name} • ${role.name}`
        : `ASSENTO ${i + 1} • ${role.name}`;

      const sumEl = document.createElement('span');
      sumEl.className = 'seat-summary';
      sumEl.textContent = role.summary || '';

      stack.appendChild(nameEl);
      stack.appendChild(sumEl);
      left.appendChild(img);
      left.appendChild(stack);

      const status = document.createElement('span');
      status.className = player ? 'badge-inv' : 'deco-pill';
      status.textContent = player ? (player.isBot ? '[BOT PRONTO]' : '[CONECTADO]') : '[LIVRE / BOT]';

      card.appendChild(left);
      card.appendChild(status);
      seatsEl.appendChild(card);
    }
  },

  startEpisode() {
    if (!this.state) return;
    if (this.state.players.length === 0) fillWithBots(this.state);

    playActTransition();
    startMatch(this.state);
    this.turnLog = [];
    this.renderTurnLog();
    this.renderer?.setState(this.state);
    this.showTvSubscreen('stage');
    this.renderTopbarAndNarration();
    this.renderHud();
    this.sendPromptsToPhones();

    const timerPill = document.getElementById('tv-timer-pill');
    if (timerPill) timerPill.classList.add('hidden');

    const actionBtn = document.getElementById('btn-tv-action');
    if (actionBtn) {
      actionBtn.textContent = '[▶ COMEÇAR ATO I]';
      actionBtn.disabled = false;
      actionBtn.focus();
    }

    clearTimeout(this.introTimer);
    this.introTimer = setTimeout(() => {
      if (this.state?.phase === 'INTRO') {
        this.enterPlanningPhase();
      }
    }, 5200);
  },

  handleStageActionButton() {
    if (!this.state) return;
    if (this.state.phase === 'INTRO') {
      clearTimeout(this.introTimer);
      this.enterPlanningPhase();
      return;
    }
    if (this.state.phase === 'PLANNING') {
      this.executeTurnResolution();
    }
  },

  enterPlanningPhase() {
    clearTimeout(this.introTimer);
    clearInterval(this.planningTimer);
    beginPlanning(this.state);
    this.planningLeft = PLANNING_SECONDS;

    this.renderer?.setState(this.state);
    this.renderTopbarAndNarration();
    this.renderHud();
    this.sendPromptsToPhones();

    const timerPill = document.getElementById('tv-timer-pill');
    const actionBtn = document.getElementById('btn-tv-action');
    // Com apenas bots, dá 10s confortáveis para o jogador ler o cenário na TV (ou Enter imediato)
    const allBots = this.state.players.every(p => p.isBot);
    if (allBots) {
      this.planningLeft = 10;
    }

    const syncTimerText = () => {
      if (!timerPill) return;
      timerPill.textContent = formatPlanningTimerLabel(this.planningLeft, areAllPlayersReady(this.state));
    };

    if (timerPill) {
      timerPill.classList.remove('hidden');
      syncTimerText();
    }
    if (actionBtn) {
      actionBtn.textContent = '[▶ RESOLVER TURNO]';
      actionBtn.disabled = false;
      actionBtn.focus();
    }

    this.planningTimer = setInterval(() => {
      this.planningLeft -= 1;
      syncTimerText();
      if (this.planningLeft <= 0) {
        this.executeTurnResolution();
      }
    }, 1000);
  },

  executeTurnResolution() {
    if (!this.state || this.state.phase !== 'PLANNING') return;
    clearInterval(this.planningTimer);

    const timerPill = document.getElementById('tv-timer-pill');
    const actionBtn = document.getElementById('btn-tv-action');
    if (timerPill) timerPill.classList.add('hidden');
    if (actionBtn) {
      actionBtn.textContent = '[RESOLVENDO...]';
      actionBtn.disabled = true;
    }

    const events = resolveTurn(this.state);
    this.renderTopbarAndNarration();
    this.renderHud();

    const onAnimDone = () => {
      if (!this.state) return;
      const result = advanceActIfReady(this.state);
      this.sendSummariesToPhones();
      if (result.finished || this.state.phase === 'EPILOGUE') {
        playActTransition();
        this.renderEpilogue();
        return;
      }
      if (result.transitioned) {
        playActTransition();
        this.turnLog = [];
        this.renderTurnLog();
        showToast(`ATO ${this.state.act}: ${this.state.room.name}`);
      }
      this.enterPlanningPhase();
    };

    if (this.renderer) {
      this.renderer.playEvents(events, onAnimDone);
    } else {
      onAnimDone();
    }
  },

  renderTopbarAndNarration() {
    const title = document.getElementById('tv-act-title');
    const tensionWrap = document.getElementById('tv-tension-wrap');
    const tensionBar = document.getElementById('tv-tension-bar');
    const tensionVal = document.getElementById('tv-tension-val');
    const tabooBadge = document.getElementById('tv-taboo-badge');
    const actGoal = document.getElementById('tv-act-goal');
    const narration = document.getElementById('tv-narration');

    if (title && this.state.room) {
      title.textContent = `ATO ${this.state.act}/3 • ${this.state.room.name} • TURNO ${this.state.turnInAct}/4`;
    }
    if (tensionWrap) {
      tensionWrap.classList.toggle('tension-high', this.state.tension >= 65);
    }
    if (tensionBar) tensionBar.textContent = makeBlocks(this.state.tension, 100, 10);
    if (tensionVal) tensionVal.textContent = `${this.state.tension}%`;
    if (tabooBadge && this.state.episode) {
      tabooBadge.textContent = `[!] TABU: [${String(this.state.episode.taboo).toUpperCase()}]`;
    }
    if (actGoal) {
      actGoal.textContent = getActObjectiveText(this.state);
    }
    if (narration) {
      narration.textContent = this.state.lastNarration || 'Escolha seu próximo movimento no celular.';
    }
    this.renderTurnLog();
  },

  renderHud() {
    const container = document.getElementById('tv-hud-cards');
    if (!container || !this.state) return;
    container.textContent = '';

    for (const player of this.state.players) {
      const hero = this.state.entities[player.entityId];
      const role = ROLES[player.roleId];
      const ready = Boolean(this.state.pendingActions[player.id]) || player.isBot;

      const card = document.createElement('div');
      card.className = `hud-card${ready && this.state.phase === 'PLANNING' ? ' hud-ready' : ''}`;
      card.style.setProperty('--role-color', role.color || '#f7c948');

      const img = document.createElement('img');
      img.className = 'hud-portrait';
      img.alt = role.name;
      const portraitUrl = this.renderer?.atlas.getPortraitDataUrl(role.sprite);
      if (portraitUrl) img.src = portraitUrl;

      const info = document.createElement('div');
      info.className = 'hud-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'hud-name';
      nameEl.textContent = `${player.name} • ${role.name}`;

      const hp = hero ? hero.hp : 0;
      const maxHp = hero ? hero.maxHp : role.maxHp;
      const hpEl = document.createElement('span');
      hpEl.className = `hud-hp${hp <= Math.ceil(maxHp * 0.35) ? ' hp-low' : ''}`;
      hpEl.textContent = `PV: ${hp}/${maxHp} ${makeBlocks(hp, maxHp, 6)}`;

      const statusEl = document.createElement('span');
      statusEl.className = 'hud-status';
      if (hp <= 0) {
        statusEl.textContent = '✕ CAÍDO';
      } else if (this.state.phase === 'PLANNING') {
        statusEl.textContent = ready ? '✓ PRONTO' : 'PLANEJANDO...';
      } else {
        const tagText = hero?.tags?.length ? `[${hero.tags.join('] [').toUpperCase()}]` : 'EM CENA';
        statusEl.textContent = tagText;
      }

      info.appendChild(nameEl);
      info.appendChild(hpEl);
      info.appendChild(statusEl);
      card.appendChild(img);
      card.appendChild(info);
      container.appendChild(card);
    }
  },

  renderEpilogue() {
    clearInterval(this.planningTimer);
    clearTimeout(this.introTimer);
    this.showTvSubscreen('epilogue');

    const ep = this.state.epilogue;
    if (!ep) return;

    saveChronicle(ep.nextChronicle);

    const kicker = document.getElementById('epilogue-kicker');
    const title = document.getElementById('epilogue-title');
    const secretsEl = document.getElementById('epilogue-secrets');
    const memoryEl = document.getElementById('epilogue-memory');
    const teaserEl = document.getElementById('epilogue-teaser');

    if (kicker) kicker.textContent = ep.defeated ? 'DERROTA EM TALLGARDEN' : `FIM DO EPISÓDIO • SEED #${ep.seed}`;
    if (title) title.textContent = ep.episodeTitle;
    if (teaserEl) teaserEl.textContent = ep.teaser;

    if (secretsEl) {
      secretsEl.textContent = '';
      for (const p of ep.players) {
        const li = document.createElement('li');
        const mark = p.secretDone ? '[✓]' : '[✕]';
        const titleSuffix = p.epithet ? ` ("${p.epithet}")` : '';
        li.textContent = `${mark} ${p.name}${titleSuffix}: ${p.secretText}`;
        secretsEl.appendChild(li);
      }
    }

    if (memoryEl) {
      memoryEl.textContent = '';
      const translatedMarks = Array.isArray(ep.worldMemoryLog)
        ? ep.worldMemoryLog
        : (ep.worldMemory || []).map(translateWorldMemoryMark).filter(Boolean);
      const items = [...ep.history, ...translatedMarks];
      if (items.length === 0) items.push('Nenhuma marca permanente registrada.');
      for (const line of items) {
        const li = document.createElement('li');
        li.textContent = `• ${line}`;
        memoryEl.appendChild(li);
      }
    }

    document.getElementById('btn-continue-season')?.focus();
  },

  continueSeason() {
    const ep = this.state?.epilogue;
    if (!ep) return this.startHost();
    saveChronicle(ep.nextChronicle);
    return this.startHost({ seed: ep.nextSeed, chronicle: ep.nextChronicle });
  },

  newEpisodeFromScratch() {
    saveChronicle(null);
    return this.startHost({ chronicle: null });
  },

  cleanup() {
    clearInterval(this.planningTimer);
    clearTimeout(this.introTimer);
    this.planningTimer = null;
    this.introTimer = null;

    if (this.renderer) {
      this.renderer.stop();
      this.renderer = null;
    }

    for (const conn of this.conns.values()) {
      try {
        conn.close();
      } catch {
        // Ignora
      }
    }
    this.conns.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignora
      }
      this.peer = null;
    }
  }
};
