import {
  DIRECTIONAL_EMOJIS,
  FUN_EMOJIS,
  MAX_FUN_STICKERS,
  MAX_POWER_STICKERS,
  MAX_STICKERS,
  POWER_EMOJIS,
  ROOSTER_COLORS,
  ROOSTER_NAMES,
  createRandomRooster,
  getPowerByEmoji
} from './data.js';
import { clamp, sanitizeName, sanitizeRooster, translatePeerError } from './protocol.js';
import {
  STICKER_FONT_RATIO,
  STICKER_OFFSET_RATIO,
  drawRooster,
  renderRoosterThumb
} from './rooster-render.js';
import { PEER_ICE_SERVERS, loadScriptOnce, showToast } from './utils.js';

const PEER_PREFIX = 'rinha-milhoes-';
const STAGE_PX = 220;
const ROOSTER_PREVIEW_PX = 148;
const STAGE_OFFSET_SCALE = (ROOSTER_PREVIEW_PX * STICKER_OFFSET_RATIO) / STAGE_PX;
const RECONNECT_DELAYS_MS = [500, 1200, 2500, 4000, 6000];

function getIceSummary() {
  let stun = 0;
  let turn = 0;
  for (const entry of PEER_ICE_SERVERS) {
    const urls = Array.isArray(entry?.urls) ? entry.urls : [entry?.urls];
    if (urls.some(u => typeof u === 'string' && u.startsWith('stun:'))) stun += 1;
    if (urls.some(u => typeof u === 'string' && /^turns?:/i.test(u))) turn += 1;
  }
  const modes = [];
  if (stun > 0) modes.push('STUN');
  if (turn > 0) modes.push('TURN');
  return `${modes.join('+') || 'Nenhum'} (${stun} STUN, ${turn} TURN)`;
}

const RPS_WHEEL_W = 340;
const RPS_WHEEL_H = 316;
const RPS_WHEEL_NODES = Object.freeze({
  fire: { x: 170, y: 44, color: '#ef4444', bg: 'rgba(127,29,29,.94)' },
  wood: { x: 278, y: 123, color: '#22c55e', bg: 'rgba(20,83,45,.94)' },
  earth: { x: 237, y: 250, color: '#d97706', bg: 'rgba(120,53,15,.94)' },
  metal: { x: 103, y: 250, color: '#94a3b8', bg: 'rgba(51,65,85,.94)' },
  water: { x: 62, y: 123, color: '#38bdf8', bg: 'rgba(12,74,110,.94)' }
});
const RPS_WHEEL_EDGES = Object.freeze([
  ['fire', 'metal', 'derrete'],
  ['fire', 'wood', 'queima'],
  ['water', 'fire', 'apaga'],
  ['water', 'metal', 'enferruja'],
  ['earth', 'water', 'represa'],
  ['earth', 'fire', 'abafa'],
  ['wood', 'earth', 'rompe'],
  ['wood', 'water', 'absorve'],
  ['metal', 'wood', 'corta'],
  ['metal', 'earth', 'escava']
]);

function buildRpsWheelSvg(pickedId) {
  const defs = Object.entries(RPS_WHEEL_NODES)
    .map(([id, n]) => `<marker id="rps-arr-${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1L9 5L0 9z" fill="${n.color}"/></marker>`)
    .join('');

  const edges = RPS_WHEEL_EDGES.map(([fromId, toId, verb]) => {
    const a = RPS_WHEEL_NODES[fromId];
    const b = RPS_WHEEL_NODES[toId];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const x1 = +(a.x + ux * 36).toFixed(1);
    const y1 = +(a.y + uy * 36).toFixed(1);
    const x2 = +(b.x - ux * 39).toFixed(1);
    const y2 = +(b.y - uy * 39).toFixed(1);
    const mx = +((x1 + x2) / 2).toFixed(1);
    const my = +((y1 + y2) / 2).toFixed(1);
    const isWin = pickedId === fromId;
    const isLose = pickedId === toId;
    const op = pickedId ? (isWin ? 1 : isLose ? 0.32 : 0.16) : 0.9;
    const sw = isWin ? 2.8 : 1.7;
    const pw = Math.round(verb.length * 5.1 + 10);
    return `<g opacity="${op}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${a.color}" stroke-width="${sw}" marker-end="url(#rps-arr-${fromId})"/><rect x="${mx - pw / 2}" y="${my - 8}" width="${pw}" height="16" rx="8" fill="#111625" stroke="${a.color}" stroke-width="1"/><text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#f8fafc">${verb}</text></g>`;
  }).join('');

  return `<svg viewBox="0 0 ${RPS_WHEEL_W} ${RPS_WHEEL_H}" class="rps-wheel-svg" aria-hidden="true"><defs>${defs}</defs>${edges}</svg>`;
}

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerId: '',
  playerName: '',
  currentPhase: 'lobby',
  activeTab: 'powers',
  selectedStickerId: null,
  dragging: null,
  rooster: createRandomRooster('Faísca', 'local'),
  stageBound: false,
  confirmLeaveUntil: 0,
  confirmLeaveTimer: null,
  hasJoined: false,
  isEditingRooster: false,
  leaving: false,
  reconnecting: false,
  reconnectAttempt: 0,
  reconnectTimer: null,
  connectToken: 0,
  handshakeTimer: null,
  lifecycleBound: false,
  connectionStatus: 'disconnected',
  connectStage: 'Aguardando',
  lastError: '',
  diagOpen: false,
  diagEl: null,
  diagOwnerScreen: null,

  setJoinButtonsDisabled(disabled) {
    if (typeof document === 'undefined') return;
    ['btn-join-room', 'btn-join-audience'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = Boolean(disabled);
    });
  },

  clearHandshakeTimer() {
    if (this.handshakeTimer !== null) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
  },

  openPhoneMode(prefillRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    if (!prefillRoom && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      prefillRoom = params.get('sala') || params.get('room') || '';
    }

    const codeInput = document.getElementById('input-room-code');
    if (prefillRoom && codeInput) {
      codeInput.value = String(prefillRoom).toUpperCase().slice(0, 4);
    }

    const nameInput = document.getElementById('input-player-name');
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = ROOSTER_NAMES[Math.floor(Math.random() * ROOSTER_NAMES.length)];
    }

    this.leaving = false;
    this.hasJoined = false;
    this.reconnecting = false;
    this.reconnectAttempt = 0;
    this.lastError = '';
    this.connectStage = 'Aguardando';
    this.clearReconnectTimer();
    this.hideReconnectBanner();
    this.hideConnectionDiagnostics();
    this.roomCode = '';
    const pill = document.getElementById('phone-room-pill');
    if (pill) {
      pill.textContent = '----';
      pill.classList.add('hidden');
    }

    this.resetLeaveButton();
    this.setJoinButtonsDisabled(false);
    this.bindLifecycleEvents();
    this.setConnectionStatus('disconnected');
    this.showView('phone-join');
    this.initWorkshopUi();
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      if (codeInput && !codeInput.value.trim()) codeInput.focus();
      else nameInput?.focus();
    }, 60);
  },

  showView(viewId) {
    ['phone-join', 'phone-workshop', 'phone-spectator'].forEach(id => {
      document.getElementById(id)?.classList.toggle('hidden', id !== viewId);
    });
  },

  role: 'fighter',
  lastCheerAt: 0,
  promptCountdownInterval: null,
  activePromptIdRendered: null,

  joinRoom(role = 'fighter') {
    const code = (document.getElementById('input-room-code')?.value || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);
    const rawName = document.getElementById('input-player-name')?.value || '';
    const name = sanitizeName(rawName, '');

    if (code.length !== 4) {
      showToast('Digite o código de 4 letras da TV!');
      return;
    }
    if (!name) {
      showToast(role === 'audience' ? 'Digite seu nome para a plateia!' : 'Dê um nome para o seu galo!');
      return;
    }

    this.role = role === 'audience' ? 'audience' : 'fighter';
    this.rooster.name = name;
    const workshopInput = document.getElementById('input-rooster-name');
    if (workshopInput) workshopInput.value = name;
    this.connectToHost(code, name, this.role);
  },

  clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  },

  ensureReconnectBanner() {
    if (typeof document === 'undefined') return null;
    let banner = document.getElementById('phone-reconnect-banner') || this.reconnectBannerEl;
    if (banner) return banner;
    const screen = document.getElementById('screen-phone');
    if (!screen) return null;
    banner = document.createElement('div');
    banner.id = 'phone-reconnect-banner';
    banner.className = 'hidden reconnect-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');

    const textEl = document.createElement('span');
    textEl.id = 'phone-reconnect-text';
    textEl.textContent = 'Conexão com a TV perdida.';

    const btn = document.createElement('button');
    btn.id = 'btn-phone-reconnect';
    btn.type = 'button';
    btn.className = 'btn-gold';
    btn.textContent = '🔄 Reconectar';
    btn.addEventListener('click', () => this.manualReconnect());

    banner.append(textEl, btn);
    this.reconnectBannerEl = banner;
    this.reconnectTextEl = textEl;
    const header = typeof screen.querySelector === 'function' ? screen.querySelector('.phone-topbar') : null;
    if (header && header.nextSibling) {
      screen.insertBefore(banner, header.nextSibling);
    } else {
      screen.appendChild(banner);
    }
    return banner;
  },

  showReconnectBanner(text = 'Conexão com a TV perdida.') {
    const banner = this.ensureReconnectBanner();
    const textEl = (typeof document !== 'undefined' && document.getElementById('phone-reconnect-text')) || this.reconnectTextEl;
    if (textEl) textEl.textContent = text;
    banner?.classList.remove('hidden');
  },

  hideReconnectBanner() {
    const banner = (typeof document !== 'undefined' && document.getElementById('phone-reconnect-banner')) || this.reconnectBannerEl;
    banner?.classList.add('hidden');
  },

  bindStatusDot() {
    if (typeof document === 'undefined') return null;
    const dot = document.getElementById('phone-status-dot');
    if (!dot) return null;
    if (!dot.dataset) dot.dataset = {};
    if (dot.dataset.diagBound !== '1') {
      dot.dataset.diagBound = '1';
      dot.addEventListener('click', () => this.toggleConnectionDiagnostics());
    }
    return dot;
  },

  setConnectStage(stage) {
    this.connectStage = stage;
    if (this.diagOpen) this.renderConnectionDiagnostics();
  },

  setConnectionStatus(status = 'disconnected') {
    const normalized = ['connecting', 'connected', 'error'].includes(status)
      ? status
      : 'disconnected';
    this.connectionStatus = normalized;
    const dot = this.bindStatusDot();
    if (dot) {
      dot.classList.toggle('is-connecting', normalized === 'connecting');
      dot.classList.toggle('is-connected', normalized === 'connected');
      dot.classList.toggle('is-error', normalized === 'error');
      if (!dot.dataset) dot.dataset = {};
      dot.dataset.status = normalized;
      const labelMap = {
        connected: 'Conectado à TV',
        connecting: 'Conectando à TV...',
        error: 'Erro de conexão',
        disconnected: 'Desconectado'
      };
      const title = `${labelMap[normalized]} (toque para diagnóstico)`;
      dot.title = title;
      dot.setAttribute('aria-label', title);
    }
    if (this.diagOpen) this.renderConnectionDiagnostics();
  },

  ensureConnectionDiag() {
    if (typeof document === 'undefined') return null;
    const screen = document.getElementById('screen-phone');
    if (!screen) return null;
    const existing = document.getElementById('phone-conn-diag');
    if (existing) {
      this.diagEl = existing;
      this.diagOwnerScreen = screen;
      return existing;
    }
    if (this.diagEl && this.diagOwnerScreen === screen) return this.diagEl;

    const box = document.createElement('div');
    box.id = 'phone-conn-diag';
    box.className = 'hidden xilo-frame';
    box.classList.add('hidden', 'xilo-frame');
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Diagnóstico da conexão');
    box.style.cssText = 'padding:10px 12px;margin-bottom:10px;font-size:0.82rem;line-height:1.45;display:flex;flex-direction:column;gap:4px;';

    this.diagEl = box;
    this.diagOwnerScreen = screen;
    const header = typeof screen.querySelector === 'function' ? screen.querySelector('.phone-topbar') : null;
    if (header && header.nextSibling) {
      screen.insertBefore(box, header.nextSibling);
    } else {
      screen.appendChild(box);
    }
    return box;
  },

  renderConnectionDiagnostics() {
    const box = this.ensureConnectionDiag();
    if (!box) return;

    const statusLabels = {
      connected: '🟢 Conectado',
      connecting: this.reconnecting
        ? `🟡 Reconectando (${this.reconnectAttempt}/${RECONNECT_DELAYS_MS.length})...`
        : '🟡 Conectando...',
      error: '🔴 Erro / Desconectado',
      disconnected: '⚪ Desconectado'
    };

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
    const title = document.createElement('strong');
    title.style.color = 'var(--gold-bright)';
    title.textContent = 'Diagnóstico da Conexão';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-ghost';
    closeBtn.style.cssText = 'min-height:32px;padding:2px 8px;font-size:0.8rem;';
    closeBtn.setAttribute('aria-label', 'Fechar diagnóstico');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.hideConnectionDiagnostics());
    header.append(title, closeBtn);

    const makeRow = (label, value, color = '') => {
      const row = document.createElement('div');
      row.textContent = `${label}: ${value}`;
      if (color) row.style.color = color;
      return row;
    };

    const rows = [
      header,
      makeRow('Status', statusLabels[this.connectionStatus] || statusLabels.disconnected),
      makeRow('Etapa', this.connectStage || 'Aguardando'),
      makeRow('Sala', this.roomCode || 'Nenhuma'),
      makeRow('Peer ID', this.peer?.id || '—'),
      makeRow('Estado ICE', this.conn?.peerConnection?.iceConnectionState || '—'),
      makeRow('ICE', getIceSummary())
    ];
    if (this.lastError) {
      rows.push(makeRow('Último erro', this.lastError, '#ffb3b6'));
    }
    box.replaceChildren(...rows);
  },

  toggleConnectionDiagnostics() {
    const box = this.ensureConnectionDiag();
    if (!box) return;
    this.diagOpen = !this.diagOpen;
    if (this.diagOpen) {
      this.renderConnectionDiagnostics();
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
  },

  hideConnectionDiagnostics() {
    this.diagOpen = false;
    const box = (typeof document !== 'undefined' && document.getElementById('phone-conn-diag')) || this.diagEl;
    box?.classList.add('hidden');
  },

  bindLifecycleEvents() {
    this.bindStatusDot();
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.hasJoined && !this.leaving && (!this.conn || !this.conn.open)) {
          this.reconnectAttempt = 0;
          this.scheduleReconnect(100);
        }
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => {
        if (this.hasJoined && !this.leaving && (!this.conn || !this.conn.open)) {
          this.reconnectAttempt = 0;
          this.scheduleReconnect(150);
        }
      });
      const phoneEl = typeof document !== 'undefined' ? document.getElementById('screen-phone') : null;
      const syncVk = () => {
        const vv = window.visualViewport;
        if (vv && phoneEl) {
          phoneEl.style.setProperty('--vk-inset', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
        }
      };
      window.visualViewport?.addEventListener('resize', syncVk);
      phoneEl?.addEventListener('focusin', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
          setTimeout(() => {
            syncVk();
            e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }, 250);
        }
      });
    }
  },

  handleConnectionLost() {
    if (this.leaving || !this.hasJoined || !this.roomCode || !this.playerName) return;
    if (this.reconnecting) return;
    this.scheduleReconnect();
  },

  handlePeerFailure(errOrMsg) {
    const msg = typeof errOrMsg === 'string' ? errOrMsg : translatePeerError(errOrMsg);
    this.lastError = msg;
    if (this.hasJoined && !this.leaving) {
      this.reconnecting = false;
      this.handleConnectionLost();
    } else {
      this.connectStage = 'Aguardando';
      this.setConnectionStatus('error');
      showToast(msg);
    }
  },

  scheduleReconnect(delayOverride = null) {
    if (this.leaving || !this.hasJoined || !this.roomCode || !this.playerName) return;
    this.clearReconnectTimer();

    if (this.reconnectAttempt >= RECONNECT_DELAYS_MS.length) {
      this.reconnecting = false;
      this.connectStage = 'Aguardando';
      this.setConnectionStatus('error');
      this.showReconnectBanner('Conexão com a TV perdida. Toque para reconectar.');
      return;
    }

    const delay = delayOverride ?? RECONNECT_DELAYS_MS[this.reconnectAttempt];
    this.reconnectAttempt += 1;
    this.reconnecting = true;
    this.setConnectionStatus('connecting');

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.leaving || !this.hasJoined) {
        this.reconnecting = false;
        return;
      }
      this.connectToHost(this.roomCode, this.playerName, this.role, { isReconnect: true });
    }, delay);
  },

  manualReconnect() {
    if (!this.roomCode || !this.playerName) return;
    this.leaving = false;
    this.hasJoined = true;
    this.reconnectAttempt = 0;
    this.reconnecting = true;
    this.hideReconnectBanner();
    this.connectToHost(this.roomCode, this.playerName, this.role, { isReconnect: true });
  },

  async connectToHost(code, name, role = 'fighter', { isReconnect = false } = {}) {
    this.cleanupPeer();
    const token = ++this.connectToken;
    this.bindLifecycleEvents();
    this.roomCode = code;
    this.playerName = name;
    this.role = role === 'audience' ? 'audience' : 'fighter';
    this.leaving = false;

    if (!isReconnect) {
      this.hasJoined = false;
      this.reconnectAttempt = 0;
      this.reconnecting = false;
      this.lastError = '';
      this.clearReconnectTimer();
      this.hideReconnectBanner();
      this.setJoinButtonsDisabled(true);
    }
    this.connectStage = '1/3 Broker PeerJS';
    this.setConnectionStatus('connecting');

    if (typeof window.Peer !== 'function') {
      if (!isReconnect) showToast('Carregando conexão P2P...');
      try {
        await loadScriptOnce('./vendor/peerjs.min.js');
      } catch (e) {
        if (this.leaving || this.connectToken !== token) return;
        this.setJoinButtonsDisabled(false);
        this.lastError = 'Não foi possível carregar a conexão P2P.';
        if (isReconnect) {
          this.reconnecting = false;
          this.scheduleReconnect();
        } else {
          this.connectStage = 'Aguardando';
          this.setConnectionStatus('error');
          showToast('Não foi possível carregar a conexão P2P. Recarregue a página.');
        }
        return;
      }
      if (this.leaving || this.connectToken !== token) return;
    }

    if (typeof window === 'undefined' || typeof window.Peer !== 'function') {
      this.setJoinButtonsDisabled(false);
      this.lastError = 'PeerJS indisponível.';
      this.connectStage = 'Aguardando';
      this.setConnectionStatus('error');
      if (!isReconnect) showToast('PeerJS não carregou. Recarregue a página.');
      return;
    }

    this.clearHandshakeTimer();
    this.handshakeTimer = setTimeout(() => {
      if (this.leaving || this.connectToken !== token) return;
      const stage = this.connectStage || 'Aguardando';
      const iceState = this.conn?.peerConnection?.iceConnectionState || '—';
      this.cleanupPeer();
      this.setJoinButtonsDisabled(false);
      this.lastError = `Tempo esgotado ao conectar com a TV (${stage}, ICE: ${iceState}).`;
      if (isReconnect) {
        this.reconnecting = false;
        this.scheduleReconnect();
      } else {
        this.connectStage = 'Aguardando';
        this.setConnectionStatus('error');
        showToast('Tempo esgotado ao conectar com a TV. Verifique o código e tente novamente.');
      }
    }, 15000);

    try {
      const peer = new window.Peer(undefined, { config: { iceServers: PEER_ICE_SERVERS } });
      this.peer = peer;

      peer.on('open', () => {
        if (this.leaving || this.connectToken !== token) return;
        this.setConnectStage('2/3 WebRTC ICE');
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
        this.conn = conn;
        conn.peerConnection?.addEventListener?.('iceconnectionstatechange', () => {
          if (this.diagOpen) this.renderConnectionDiagnostics();
        });

        conn.on('open', () => {
          if (this.leaving || this.connectToken !== token) return;
          this.roomCode = code;
          this.hasJoined = true;
          this.reconnecting = false;
          this.reconnectAttempt = 0;
          this.lastError = '';
          this.clearReconnectTimer();
          this.hideReconnectBanner();
          this.setConnectStage('3/3 Aguardando TV');
          this.setConnectionStatus('connected');

          const pill = document.getElementById('phone-room-pill');
          if (pill) {
            pill.textContent = code;
            pill.classList.remove('hidden');
          }
          conn.send(this.role === 'audience'
            ? { type: 'join', name, role: 'audience' }
            : { type: 'join', name });
        });

        conn.on('data', data => this.handleServerMessage(data));
        conn.on('close', () => {
          if (this.leaving || this.connectToken !== token) return;
          this.clearHandshakeTimer();
          this.setJoinButtonsDisabled(false);
          this.handlePeerFailure('Conexão com a TV foi encerrada.');
        });
        conn.on('error', err => {
          if (this.leaving || this.connectToken !== token) return;
          this.clearHandshakeTimer();
          this.setJoinButtonsDisabled(false);
          this.handlePeerFailure(err);
        });
      });

      peer.on('disconnected', () => {
        if (this.leaving || this.connectToken !== token) return;
        try {
          peer.reconnect();
        } catch (e) {}
        if (this.hasJoined && (!this.conn || !this.conn.open)) {
          this.lastError = 'Conexão com o servidor de sinalização perdida.';
          this.reconnecting = false;
          this.handleConnectionLost();
        }
      });

      peer.on('error', err => {
        if (this.leaving || this.connectToken !== token) return;
        this.clearHandshakeTimer();
        this.setJoinButtonsDisabled(false);
        this.handlePeerFailure(err);
      });
    } catch (err) {
      this.clearHandshakeTimer();
      this.setJoinButtonsDisabled(false);
      this.handlePeerFailure(err);
    }
  },

  handleServerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'join_error') {
      this.clearHandshakeTimer();
      this.setJoinButtonsDisabled(false);
      this.hasJoined = false;
      this.reconnecting = false;
      this.lastError = msg.message || 'Não foi possível entrar na sala.';
      this.clearReconnectTimer();
      this.hideReconnectBanner();
      this.connectStage = 'Aguardando';
      this.setConnectionStatus('error');
      showToast(this.lastError);
      document.getElementById('phone-room-pill')?.classList.add('hidden');
      this.showView('phone-join');
      return;
    }

    if (msg.type === 'state_sync') {
      this.clearHandshakeTimer();
      this.setJoinButtonsDisabled(false);
      this.lastError = '';
      this.setConnectStage('Conectado');
      if (this.conn?.open) this.setConnectionStatus('connected');
      this.currentPhase = msg.phase || 'lobby';
      if (msg.you?.id) this.playerId = msg.you.id;
      if (msg.you?.rooster && msg.phase === 'lobby' && !this.rooster.stickers.length) {
        this.rooster = sanitizeRooster(msg.you.rooster, this.rooster.name, this.playerId);
      }

      if (msg.phase === 'lobby' || msg.phase === 'workshop') {
        if (!msg.you?.ready || this.isEditingRooster) {
          this.showView('phone-workshop');
          this.renderWorkshop();
        } else {
          this.renderSpectator(msg);
          this.showView('phone-spectator');
        }
      } else {
        this.isEditingRooster = false;
        this.renderSpectator(msg);
        this.showView('phone-spectator');
      }
    }
  },

  send(payload) {
    if (this.conn && this.conn.open) {
      this.conn.send(payload);
    }
  },

  initWorkshopUi() {
    this.renderColors();
    this.renderEmojiTray();

    if (this.stageBound) return;
    this.stageBound = true;

    const stage = document.getElementById('phone-sticker-stage');
    if (!stage) return;

    stage.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      const rect = stage.getBoundingClientRect();
      const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) / STAGE_OFFSET_SCALE, -0.85, 0.85);
      const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) / STAGE_OFFSET_SCALE, -0.85, 0.85);
      const st = this.rooster.stickers.find(s => s.id === this.dragging);
      if (!st) return;
      st.x = Number(nx.toFixed(3));
      st.y = Number(ny.toFixed(3));
      this.renderStickersLayer();
    });

    const stopDrag = () => {
      this.dragging = null;
    };
    stage.addEventListener('pointerup', stopDrag);
    stage.addEventListener('pointercancel', stopDrag);

    stage.addEventListener('pointerdown', e => {
      if (e.target === stage) {
        this.selectedStickerId = null;
        this.renderStickersLayer();
      }
    });
  },

  randomizeName() {
    const others = ROOSTER_NAMES.filter(n => n !== this.rooster.name);
    const pool = others.length ? others : ROOSTER_NAMES;
    const pickedName = pool[Math.floor(Math.random() * pool.length)];
    this.rooster.name = pickedName;
    const nameEl = document.getElementById('input-rooster-name');
    if (nameEl) nameEl.value = pickedName;
  },

  randomizeRooster() {
    const pickedName = ROOSTER_NAMES[Math.floor(Math.random() * ROOSTER_NAMES.length)];
    this.rooster = createRandomRooster(pickedName, this.playerId || 'local');
    this.selectedStickerId = this.rooster.stickers[0]?.id || null;
    const nameEl = document.getElementById('input-rooster-name');
    if (nameEl) nameEl.value = this.rooster.name;
    this.renderWorkshop();
  },

  setTab(tab) {
    this.activeTab = tab === 'fun' ? 'fun' : 'powers';
    document.getElementById('tab-powers')?.classList.toggle('is-active', this.activeTab === 'powers');
    document.getElementById('tab-fun')?.classList.toggle('is-active', this.activeTab === 'fun');
    this.renderEmojiTray();
    this.updateStickerDescription();
  },

  togglePowerOrAdd(emoji) {
    const existingIdx = this.rooster.stickers.findIndex(
      s => s.kind === 'power' && s.emoji === emoji
    );
    if (existingIdx !== -1) {
      this.rooster.stickers.splice(existingIdx, 1);
      if (!this.rooster.stickers.some(s => s.id === this.selectedStickerId)) {
        this.selectedStickerId = this.rooster.stickers[0]?.id || null;
      }
      this.renderWorkshop();
      return;
    }
    this.addSticker(emoji, 'power');
  },

  addSticker(emoji, kind) {
    if (this.rooster.stickers.length >= MAX_STICKERS) {
      showToast(`Máximo de ${MAX_STICKERS} adesivos no galo! Remova um antes.`);
      return;
    }

    const powerCount = this.rooster.stickers.filter(s => s.kind === 'power').length;
    const funCount = this.rooster.stickers.filter(s => s.kind === 'fun').length;

    if (kind === 'power' && powerCount >= MAX_POWER_STICKERS) {
      const power = getPowerByEmoji(emoji);
      const descEl = document.getElementById('phone-power-desc');
      if (power && descEl) {
        descEl.textContent = `${power.emoji} ${power.name}: ${power.shortDesc}`;
      }
      showToast(`Limite de ${MAX_POWER_STICKERS} poderes! Toque num equipado para tirar.`);
      return;
    }
    if (kind === 'fun' && funCount >= MAX_FUN_STICKERS) {
      showToast(`Limite de ${MAX_FUN_STICKERS} emojis de zoeira!`);
      return;
    }

    const id = 'st-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4);
    const offset = ((this.rooster.stickers.length % 3) - 1) * 0.22;
    const st = {
      id,
      emoji,
      kind,
      x: Number(offset.toFixed(2)),
      y: kind === 'fun' ? -0.38 : 0.14,
      scale: 1,
      rotation: 0,
      flipX: DIRECTIONAL_EMOJIS.has(emoji)
    };

    this.rooster.stickers.push(st);
    this.selectedStickerId = id;
    this.renderWorkshop();
  },

  adjustSelected({ scaleDelta = 0, rotDelta = 0, flip = false, remove = false } = {}) {
    if (!this.selectedStickerId) return;
    const idx = this.rooster.stickers.findIndex(s => s.id === this.selectedStickerId);
    if (idx === -1) return;

    if (remove) {
      this.rooster.stickers.splice(idx, 1);
      this.selectedStickerId = this.rooster.stickers[0]?.id || null;
      this.renderWorkshop();
      return;
    }

    const st = this.rooster.stickers[idx];
    if (scaleDelta) st.scale = Number(clamp(st.scale + scaleDelta, 0.6, 1.6).toFixed(2));
    if (rotDelta) {
      st.rotation = ((((st.rotation + rotDelta + 180) % 360) + 360) % 360) - 180;
    }
    if (flip) st.flipX = !st.flipX;
    this.renderStickersLayer();
  },

  updateStickerDescription() {
    const descEl = document.getElementById('phone-power-desc');
    if (!descEl) return;
    const selected = this.rooster.stickers.find(s => s.id === this.selectedStickerId);
    const matchesTab = selected && (
      (this.activeTab === 'powers' && selected.kind === 'power') ||
      (this.activeTab === 'fun' && selected.kind === 'fun')
    );
    if (matchesTab) {
      const power = getPowerByEmoji(selected.emoji);
      descEl.textContent = power
        ? `${power.emoji} ${power.name}: ${power.shortDesc}`
        : `${selected.emoji} Zoeira: puro estilo no octógono!`;
      return;
    }
    descEl.textContent = this.activeTab === 'powers'
      ? 'Toque num poder para equipar (até 2). Arraste e gire no galo!'
      : 'Toque num emoji de zoeira para colar onde quiser (até 3).';
  },

  renderWorkshop() {
    if (!this.selectedStickerId && this.rooster.stickers.length > 0) {
      this.selectedStickerId = this.rooster.stickers[0].id;
    }
    this.renderBaseRooster();
    this.renderStickersLayer();
    this.renderColors();
    this.renderEmojiTray();
    this.updateCounts();
    this.updateStickerDescription();
  },

  renderBaseRooster() {
    const canvas = document.getElementById('phone-rooster-base');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawRooster(ctx, { colorId: this.rooster.colorId, stickers: [] }, {
      cx: canvas.width / 2,
      cy: canvas.height / 2,
      size: ROOSTER_PREVIEW_PX,
      facing: 1,
      showGroundRing: false
    });
  },

  renderStickersLayer() {
    const stage = document.getElementById('phone-sticker-stage');
    if (!stage) return;

    stage.querySelectorAll('.sticker-node').forEach(n => n.remove());
    const baseFontPx = Math.round(ROOSTER_PREVIEW_PX * STICKER_FONT_RATIO);

    for (const st of this.rooster.stickers) {
      const node = document.createElement('div');
      node.className = `sticker-node ${st.id === this.selectedStickerId ? 'is-selected' : ''}`;
      node.textContent = st.emoji;
      node.style.fontSize = `${baseFontPx}px`;
      node.style.left = `${(0.5 + st.x * STAGE_OFFSET_SCALE) * 100}%`;
      node.style.top = `${(0.5 + st.y * STAGE_OFFSET_SCALE) * 100}%`;
      const sx = st.flipX ? -st.scale : st.scale;
      node.style.transform = `rotate(${st.rotation}deg) scale(${sx}, ${st.scale})`;

      node.addEventListener('pointerdown', e => {
        e.stopPropagation();
        this.selectedStickerId = st.id;
        this.dragging = st.id;
        node.setPointerCapture?.(e.pointerId);
        this.renderStickersLayer();
        this.updateStickerDescription();
      });

      stage.appendChild(node);
    }

    const hasSel = Boolean(this.rooster.stickers.find(s => s.id === this.selectedStickerId));
    [
      'btn-st-smaller',
      'btn-st-bigger',
      'btn-st-rot-l',
      'btn-st-rot-r',
      'btn-st-flip',
      'btn-st-delete'
    ].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = !hasSel;
    });

    this.updateStickerDescription();
  },

  renderColors() {
    const row = document.getElementById('phone-color-row');
    if (!row) return;
    row.replaceChildren();

    for (const c of ROOSTER_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `color-dot ${this.rooster.colorId === c.id ? 'is-active' : ''}`;
      btn.style.backgroundColor = c.tint;
      btn.setAttribute('aria-label', `Cor ${c.label}`);
      btn.addEventListener('click', () => {
        this.rooster.colorId = c.id;
        this.renderBaseRooster();
        this.renderColors();
      });
      row.appendChild(btn);
    }
  },

  renderEmojiTray() {
    const grid = document.getElementById('phone-emoji-grid');
    if (!grid) return;
    grid.replaceChildren();
    grid.classList.toggle('is-six', this.activeTab === 'fun');

    if (this.activeTab === 'powers') {
      const equipped = new Set(
        this.rooster.stickers.filter(s => s.kind === 'power').map(s => s.emoji)
      );
      for (const p of POWER_EMOJIS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `emoji-pick-btn is-power ${equipped.has(p.emoji) ? 'is-equipped' : ''}`;
        btn.title = `${p.name}: ${p.shortDesc}`;
        btn.setAttribute('aria-label', `${p.name} - ${p.shortDesc}`);
        const iconSpan = document.createElement('span');
        iconSpan.className = 'emoji-pick-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.textContent = p.emoji;
        const labelSpan = document.createElement('span');
        labelSpan.className = 'emoji-pick-label';
        labelSpan.textContent = p.name;
        btn.append(iconSpan, labelSpan);
        btn.addEventListener('click', () => this.togglePowerOrAdd(p.emoji));
        grid.appendChild(btn);
      }
    } else {
      const equippedFun = new Set(
        this.rooster.stickers.filter(s => s.kind === 'fun').map(s => s.emoji)
      );
      for (const emoji of FUN_EMOJIS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `emoji-pick-btn ${equippedFun.has(emoji) ? 'is-equipped' : ''}`;
        btn.setAttribute('aria-label', `Zoeira ${emoji}`);
        btn.textContent = emoji;
        btn.addEventListener('click', () => this.addSticker(emoji, 'fun'));
        grid.appendChild(btn);
      }
    }
  },

  updateCounts() {
    const powers = this.rooster.stickers.filter(s => s.kind === 'power').length;
    const fun = this.rooster.stickers.filter(s => s.kind === 'fun').length;
    const pEl = document.getElementById('count-powers');
    const fEl = document.getElementById('count-fun');
    if (pEl) pEl.textContent = `${powers}/${MAX_POWER_STICKERS}`;
    if (fEl) fEl.textContent = `${fun}/${MAX_FUN_STICKERS}`;
  },

  submitRooster() {
    const rawName = document.getElementById('input-rooster-name')?.value || this.rooster.name;
    this.rooster.name = sanitizeName(rawName, 'Galo Brabo');
    const clean = sanitizeRooster(this.rooster, this.rooster.name, this.playerId);
    this.rooster = clean;
    this.playerName = clean.name;
    this.isEditingRooster = false;

    this.send({ type: 'submit_rooster', rooster: clean });
    this.renderSpectator({
      phase: this.currentPhase || 'lobby',
      isLeader: false,
      you: { id: this.playerId, name: clean.name, ready: true, rooster: clean }
    });
    this.showView('phone-spectator');
    showToast('Galo enviado para a TV!');
  },

  renderSpectator(msg) {
    const isAudience = msg.role === 'audience' || msg.you?.role === 'audience';
    const roosterCard = document.getElementById('phone-spec-rooster-card');
    roosterCard?.classList.toggle('hidden', isAudience);

    if (!isAudience) {
      const rooster = msg.you?.rooster || this.rooster;
      document.getElementById('phone-spec-rooster-name').textContent = rooster.name || 'Seu Galo';
      document.getElementById('phone-spec-stickers').textContent =
        rooster.stickers?.length ? rooster.stickers.map(s => s.emoji).join(' ') : '🐓 Puro';
      const canvas = document.getElementById('phone-spec-canvas');
      if (canvas) renderRoosterThumb(canvas, rooster, 1);
    }

    const badge = document.getElementById('phone-spec-badge');
    const title = document.getElementById('phone-spec-title');
    const desc = document.getElementById('phone-spec-desc');
    const editBtn = document.getElementById('btn-edit-again');

    const canEdit = !isAudience && (msg.phase === 'lobby' || msg.phase === 'workshop');
    editBtn?.classList.toggle('hidden', !canEdit);

    const inCurrentFight = msg.currentMatch && (
      msg.currentMatch.fighterA?.id === this.playerId ||
      msg.currentMatch.fighterB?.id === this.playerId
    );

    if (msg.phase === 'champion') {
      const won = msg.champion && msg.champion.id === this.playerId;
      badge.textContent = won ? '🏆 Campeão!' : 'Fim do Torneio';
      title.textContent = won ? 'Você venceu a Rinha!' : `${msg.champion?.name || 'Galo'} venceu!`;
      desc.textContent = msg.isLeader
        ? 'Você é o líder da sala: inicie a revanche abaixo!'
        : 'Olhe para a TV para iniciar um novo torneio.';
    } else if (msg.phase === 'fight' && msg.currentMatch) {
      badge.textContent = inCurrentFight ? '⚔️ É SUA VEZ!' : 'Luta ao Vivo';
      title.textContent = `${msg.currentMatch.fighterA?.name || 'A'} vs ${msg.currentMatch.fighterB?.name || 'B'}`;
      desc.textContent = inCurrentFight
        ? 'Seu galo está no octógono agora! Torça olhando pra TV!'
        : 'Acompanhe o combate ao vivo na TV.';
    } else if (msg.phase === 'bracket') {
      const vsTitle = msg.currentMatch?.fighterA && msg.currentMatch?.fighterB
        ? `${msg.currentMatch.fighterA.name} vs ${msg.currentMatch.fighterB.name}`
        : 'Prepare-se!';
      badge.textContent = inCurrentFight ? '⚔️ SUA LUTA É AGORA!' : 'Chaveamento na TV';
      title.textContent = vsTitle;
      if (inCurrentFight) {
        desc.textContent = 'Fique atento! Prepare-se para escolher sua carta e os eventos no celular.';
      } else {
        desc.textContent = msg.autoShowPaused
          ? 'Show pausado na TV. Aposte abaixo!'
          : 'Próxima luta na TV — aposte abaixo!';
      }
    } else if (isAudience) {
      badge.textContent = '👀 Plateia VIP';
      title.textContent = 'Na Arquibancada!';
      desc.textContent = 'Aguardando o torneio começar na TV para apostar e subornar o Juiz.';
    } else {
      badge.textContent = 'Galo Pronto!';
      title.textContent = 'Galo na Roda!';
      desc.textContent = msg.isLeader
        ? 'Quando todos entrarem, você pode iniciar o torneio direto por aqui.'
        : 'Aguardando os outros galos terminarem no celular.';
    }

    this.renderPromptSlot(msg);
    this.renderChampionSlot(msg);
    this.renderCheerSlot(msg);
    this.renderLeaderControls(msg);
  },

  clearPromptCountdown() {
    if (this.promptCountdownInterval !== null) {
      clearInterval(this.promptCountdownInterval);
      this.promptCountdownInterval = null;
    }
  },

  renderPromptSlot(msg) {
    const slot = document.getElementById('phone-prompt-slot');
    if (!slot) return;
    const pr = msg.activePrompt;
    if (!pr || !Array.isArray(pr.options) || !pr.options.length) {
      this.clearPromptCountdown();
      this.activePromptIdRendered = null;
      slot.classList.add('hidden');
      slot.replaceChildren();
      return;
    }

    slot.classList.remove('hidden');
    if (this.activePromptIdRendered === pr.promptId && pr.kind === 'hijack_rap_verse' && !pr.pickedChoiceId && slot.querySelector?.('.rap-compose-form')) {
      return;
    }
    slot.replaceChildren();

    const durationSec = Math.max(1, Math.round((pr.durationMs || 20000) / 1000));
    if (this.activePromptIdRendered !== pr.promptId) {
      this.clearPromptCountdown();
      this.activePromptIdRendered = pr.promptId;
      this.promptRemainingSec = durationSec;
    }

    const header = document.createElement('div');
    header.className = 'prompt-header';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = pr.title || 'Escolha Rápida';
    const timerSpan = document.createElement('span');
    timerSpan.id = 'phone-prompt-timer';
    timerSpan.textContent = pr.pickedChoiceId ? '✅ Enviado!' : `⏱️ ${this.promptRemainingSec}s`;
    header.append(titleSpan, timerSpan);
    slot.appendChild(header);
    if (pr.subtitle) {
      const subEl = document.createElement('div');
      subEl.className = 'prompt-subtitle';
      subEl.textContent = pr.subtitle;
      slot.appendChild(subEl);
    }

    if (!pr.pickedChoiceId && this.promptCountdownInterval === null) {
      this.promptCountdownInterval = setInterval(() => {
        this.promptRemainingSec = Math.max(0, (this.promptRemainingSec || 1) - 1);
        const liveEl = document.getElementById('phone-prompt-timer');
        if (liveEl) liveEl.textContent = `⏱️ ${this.promptRemainingSec}s`;
        if (this.promptRemainingSec <= 0) this.clearPromptCountdown();
      }, 1000);
    } else if (pr.pickedChoiceId) {
      this.clearPromptCountdown();
    }

    if (pr.kind === 'hijack_rps') {
      this.renderRpsWheel(slot, pr);
      return;
    }
    if (pr.kind === 'hijack_rap_verse') {
      this.renderRapCompose(slot, pr);
      return;
    }

    for (const opt of pr.options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const picked = pr.pickedChoiceId === opt.choiceId;
      btn.className = `prompt-option-btn ${picked ? 'is-picked' : pr.pickedChoiceId ? 'is-dimmed' : ''}`.trim();
      btn.disabled = Boolean(pr.pickedChoiceId);

      const em = document.createElement('span');
      em.className = 'prompt-opt-emoji';
      em.textContent = opt.emoji || '✨';

      const wrap = document.createElement('span');
      wrap.className = 'prompt-opt-text';
      const t = document.createElement('span');
      t.className = 'prompt-opt-title';
      t.textContent = `${picked ? '✅ ' : ''}${opt.title || ''}`;
      const s = document.createElement('span');
      s.className = 'prompt-opt-sub';
      s.textContent = opt.subtitle || '';
      wrap.append(t, s);

      btn.append(em, wrap);
      btn.addEventListener('click', () => {
        this.send({ type: 'prompt_choice', promptId: pr.promptId, choiceId: opt.choiceId });
        pr.pickedChoiceId = opt.choiceId;
        this.renderPromptSlot({ activePrompt: pr });
      });
      slot.appendChild(btn);
    }
  },

  renderRapCompose(slot, pr) {
    const opt = pr.options[0] || {};
    const end1 = opt.end1 || 'prima';
    const end2 = opt.end2 || 'crina';

    if (pr.pickedChoiceId) {
      const box = document.createElement('div');
      box.className = 'rap-submitted-box';
      box.textContent = pr.pickedChoiceId;
      slot.appendChild(box);
      return;
    }

    const form = document.createElement('div');
    form.className = 'rap-compose-form';

    const makeRow = (endWord, placeholder) => {
      const row = document.createElement('div');
      row.className = 'rap-line-row';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 46;
      inp.className = 'text-input rap-line-input';
      inp.placeholder = placeholder;
      const word = document.createElement('span');
      word.className = 'rap-end-word';
      word.textContent = endWord;
      row.append(inp, word);
      return { row, inp };
    };

    const r1 = makeRow(end1, '1º verso...');
    const r2 = makeRow(end2, '2º verso...');
    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'btn-gold';
    sendBtn.textContent = '🎤 Enviar Rima!';

    const submit = () => {
      const a = (r1.inp.value || '').trim();
      const b = (r2.inp.value || '').trim();
      if (!a || !b) {
        showToast('Complete os dois versos antes de enviar!');
        return;
      }
      const line1 = a.toLowerCase().endsWith(end1.toLowerCase()) ? a : `${a} ${end1}`;
      const line2 = b.toLowerCase().endsWith(end2.toLowerCase()) ? b : `${b} ${end2}`;
      this.send({ type: 'prompt_choice', promptId: pr.promptId, choiceId: opt.choiceId, text: `${line1}\n${line2}` });
    };

    sendBtn.addEventListener('click', submit);
    r2.inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') submit(); });
    form.append(r1.row, r2.row, sendBtn);
    slot.appendChild(form);
  },

  renderRpsWheel(slot, pr) {
    const wheel = document.createElement('div');
    wheel.className = 'rps-wheel';

    const svgWrap = document.createElement('div');
    svgWrap.className = 'rps-wheel-svg-wrap';
    svgWrap.innerHTML = buildRpsWheelSvg(pr.pickedChoiceId || '');
    wheel.appendChild(svgWrap);

    let pickedOpt = null;
    for (const opt of pr.options) {
      const node = RPS_WHEEL_NODES[opt.choiceId];
      if (!node) continue;
      const picked = pr.pickedChoiceId === opt.choiceId;
      if (picked) pickedOpt = opt;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rps-node-btn ${picked ? 'is-picked' : pr.pickedChoiceId ? 'is-dimmed' : ''}`.trim();
      btn.disabled = Boolean(pr.pickedChoiceId);
      btn.style.left = `${(node.x / RPS_WHEEL_W) * 100}%`;
      btn.style.top = `${(node.y / RPS_WHEEL_H) * 100}%`;
      btn.style.borderColor = picked ? '#7ed179' : node.color;
      btn.style.background = node.bg;
      btn.title = `${opt.title}: ${opt.subtitle}`;

      const em = document.createElement('span');
      em.className = 'rps-node-emoji';
      em.textContent = opt.emoji || '✨';
      const lbl = document.createElement('span');
      lbl.className = 'rps-node-title';
      lbl.textContent = `${picked ? '✅ ' : ''}${opt.title || ''}`;
      btn.append(em, lbl);

      btn.addEventListener('click', () => {
        this.send({ type: 'prompt_choice', promptId: pr.promptId, choiceId: opt.choiceId });
        pr.pickedChoiceId = opt.choiceId;
        this.renderPromptSlot({ activePrompt: pr });
      });
      wheel.appendChild(btn);
    }
    slot.appendChild(wheel);

    if (pickedOpt) {
      const sum = document.createElement('div');
      sum.className = 'rps-picked-summary';
      sum.textContent = `✅ ${pickedOpt.emoji} ${pickedOpt.title}: ${pickedOpt.subtitle}`;
      slot.appendChild(sum);
    }
  },

  renderChampionSlot(msg) {
    const slot = document.getElementById('phone-champion-slot');
    if (!slot) return;
    if (msg.phase !== 'champion' || !msg.champion) {
      slot.classList.add('hidden');
      slot.replaceChildren();
      return;
    }

    slot.classList.remove('hidden');
    slot.replaceChildren();

    const card = document.createElement('div');
    card.className = 'xilo-card-tarot phone-champion-card';

    const champCanvas = document.createElement('canvas');
    champCanvas.width = 112;
    champCanvas.height = 112;
    champCanvas.style.width = '92px';
    champCanvas.style.height = '92px';
    if (msg.champion.rooster) {
      renderRoosterThumb(champCanvas, msg.champion.rooster, 1);
    }

    const nameEl = document.createElement('div');
    nameEl.className = 'font-ritual';
    nameEl.style.color = 'var(--gold-bright)';
    nameEl.textContent = `🏆 ${msg.champion.name}`;
    card.append(champCanvas, nameEl);

    if (msg.lastBetResult) {
      const betEl = document.createElement('div');
      betEl.className = 'landing-pill font-mono-code';
      betEl.textContent = msg.lastBetResult === 'won'
        ? '🎯 ACERTOU A APOSTA DA FINAL!'
        : '🥶 PÉ FRIO NA FINAL!';
      card.appendChild(betEl);
    }

    if (msg.placement) {
      const placeEl = document.createElement('div');
      placeEl.className = 'landing-pill font-mono-code';
      placeEl.textContent = msg.placement;
      card.appendChild(placeEl);
    }

    if (Array.isArray(msg.awards) && msg.awards.length) {
      for (const aw of msg.awards) {
        const row = document.createElement('div');
        row.className = 'tv-muted';
        row.style.fontSize = '0.82rem';
        row.textContent = `${aw.emoji} ${aw.title}: ${aw.winner}`;
        card.appendChild(row);
      }
    }

    slot.appendChild(card);
  },

  renderCheerSlot(msg) {
    const slot = document.getElementById('phone-cheer-slot');
    if (!slot) return;
    if (msg.activePrompt) {
      slot.classList.add('hidden');
      slot.replaceChildren();
      return;
    }

    if (msg.phase === 'fight') {
      slot.classList.remove('hidden');
      slot.replaceChildren();

      const grid = document.createElement('div');
      grid.className = 'cheer-grid';
      const cheers = [
        { emoji: '🔥', label: '🔥 VAI!' },
        { emoji: '🥊', label: '🥊 BATE!' },
        { emoji: '😂', label: '😂 KKKKK' },
        { emoji: '😱', label: '😱 EITA!' }
      ];
      for (const c of cheers) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cheer-btn';
        btn.textContent = c.label;
        btn.addEventListener('click', () => {
          const now = Date.now();
          if (now - this.lastCheerAt < 1100) return;
          this.lastCheerAt = now;
          btn.classList.add('is-sent');
          setTimeout(() => btn.classList.remove('is-sent'), 420);
          this.send({ type: 'cheer', emoji: c.emoji });
        });
        grid.appendChild(btn);
      }
      slot.appendChild(grid);

      if (msg.canBribe && msg.currentMatch?.id && msg.currentMatch.fighterA && msg.currentMatch.fighterB) {
        const bLabel = document.createElement('div');
        bLabel.className = 'field-label';
        bLabel.textContent = '💸 Subornar o Juiz (1× — escolha o alvo):';
        const bRow = document.createElement('div');
        bRow.className = 'bet-row';
        for (const f of [msg.currentMatch.fighterA, msg.currentMatch.fighterB]) {
          const bribeBtn = document.createElement('button');
          bribeBtn.type = 'button';
          bribeBtn.className = 'btn-gold bribe-btn';
          bribeBtn.textContent = `💸 ${f.name}`;
          bribeBtn.addEventListener('click', () => {
            this.send({ type: 'bribe_referee', matchId: msg.currentMatch.id, targetId: f.id });
            bLabel.textContent = `💸 Suborno enviado pra ${f.name}!`;
            bribeBtn.textContent = `✅ ${f.name}`;
            for (const sib of bRow.children) { sib.disabled = true; }
          });
          bRow.appendChild(bribeBtn);
        }
        slot.append(bLabel, bRow);
      }
      return;
    }

    if (msg.phase === 'bracket' && msg.currentMatch?.fighterA && msg.currentMatch?.fighterB) {
      const inFight =
        msg.currentMatch.fighterA.id === this.playerId ||
        msg.currentMatch.fighterB.id === this.playerId;
      if (!inFight) {
        slot.classList.remove('hidden');
        slot.replaceChildren();
        if (msg.lastBetResult) {
          const resPill = document.createElement('div');
          resPill.className = 'landing-pill font-mono-code';
          resPill.textContent = msg.lastBetResult === 'won'
            ? '🎯 VOCÊ ACERTOU A ÚLTIMA APOSTA!'
            : '🥶 PÉ FRIO! Você errou a última aposta!';
          slot.appendChild(resPill);
        }
        const label = document.createElement('div');
        label.className = 'field-label';
        label.textContent = msg.betFighterId ? '🎯 Aposta registrada!' : '🎯 Quem vence a próxima?';
        const row = document.createElement('div');
        row.className = 'bet-row';
        for (const f of [msg.currentMatch.fighterA, msg.currentMatch.fighterB]) {
          const isPicked = msg.betFighterId === f.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cheer-btn ${isPicked ? 'is-picked' : msg.betFighterId ? 'is-dimmed' : ''}`.trim();
          btn.textContent = `${isPicked ? '✅ ' : '🐓 '}${f.name}`;
          btn.addEventListener('click', () => {
            this.send({ type: 'bracket_bet', matchId: msg.currentMatch.id, fighterId: f.id });
            label.textContent = '🎯 Aposta registrada!';
            for (const sib of row.children) {
              const mine = sib === btn;
              sib.className = `cheer-btn ${mine ? 'is-picked' : 'is-dimmed'}`;
            }
          });
          row.appendChild(btn);
        }
        slot.append(label, row);
        return;
      }
    }

    slot.classList.add('hidden');
    slot.replaceChildren();
  },

  renderLeaderControls(msg) {
    const wrap = document.getElementById('phone-leader-controls');
    if (!wrap) return;
    const isLeader = Boolean(msg.isLeader);
    const startBtn = document.getElementById('btn-phone-start-tournament');
    const bracketRow = document.getElementById('phone-leader-bracket-row');
    const toggleBtn = document.getElementById('btn-phone-bracket-toggle');
    const rematchRow = document.getElementById('phone-leader-rematch-row');

    const showLobbyStart = isLeader && (msg.phase === 'lobby' || msg.phase === 'workshop');
    const showBracket = isLeader && msg.phase === 'bracket';
    const showRematch = isLeader && msg.phase === 'champion';

    wrap.classList.toggle('hidden', !(showLobbyStart || showBracket || showRematch));
    startBtn?.classList.toggle('hidden', !showLobbyStart);
    if (startBtn) startBtn.disabled = !msg.canStartTournament;

    bracketRow?.classList.toggle('hidden', !showBracket);
    if (toggleBtn) {
      toggleBtn.textContent = msg.autoShowPaused ? '▶️ Retomar Show' : '⏸️ Pausar Show';
    }
    rematchRow?.classList.toggle('hidden', !showRematch);
  },

  resetLeaveButton() {
    this.confirmLeaveUntil = 0;
    if (this.confirmLeaveTimer !== null) {
      clearTimeout(this.confirmLeaveTimer);
      this.confirmLeaveTimer = null;
    }
    const btn = document.getElementById('btn-phone-back');
    if (btn) btn.textContent = '← Sair';
  },

  leaveRoom() {
    const activeTournament =
      this.conn &&
      this.conn.open &&
      this.currentPhase !== 'lobby' &&
      this.currentPhase !== 'champion';

    if (activeTournament && Date.now() > this.confirmLeaveUntil) {
      this.confirmLeaveUntil = Date.now() + 4000;
      const btn = document.getElementById('btn-phone-back');
      if (btn) btn.textContent = 'Confirmar Sair';
      showToast('Toque novamente em Sair para abandonar o torneio.');
      if (this.confirmLeaveTimer !== null) clearTimeout(this.confirmLeaveTimer);
      this.confirmLeaveTimer = setTimeout(() => this.resetLeaveButton(), 4000);
      return;
    }

    this.resetLeaveButton();
    this.leaving = true;
    this.hasJoined = false;
    this.reconnecting = false;
    this.reconnectAttempt = 0;
    this.lastError = '';
    this.clearReconnectTimer();
    this.hideReconnectBanner();
    this.hideConnectionDiagnostics();
    this.send({ type: 'leave' });
    this.cleanupPeer();
    this.roomCode = '';
    this.playerName = '';
    this.connectStage = 'Aguardando';
    this.setConnectionStatus('disconnected');
    const pill = document.getElementById('phone-room-pill');
    if (pill) {
      pill.textContent = '----';
      pill.classList.add('hidden');
    }
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-landing')?.classList.remove('hidden');
  },

  cleanupPeer() {
    this.connectToken++;
    this.clearHandshakeTimer();
    try { this.conn?.close(); } catch (e) {}
    try { this.peer?.destroy(); } catch (e) {}
    this.conn = null;
    this.peer = null;
  }
};
