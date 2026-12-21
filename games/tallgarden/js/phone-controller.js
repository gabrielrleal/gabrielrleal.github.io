// Tallgarden — Controlador Mobile 1-Bit (1 mão, confirmação 2 etapas, reconexão por nome, zero import de tv-host)
import { ROLES, VERB_LIST } from './data.js';
import {
  sanitizeName,
  sanitizeRoomCode,
  translatePeerError
} from './protocol.js';

const PEER_PREFIX = 'tallgarden-sala-';
const SESSION_NAME_KEY = 'tallgarden_last_name';
const SESSION_ROOM_KEY = 'tallgarden_last_room';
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

function makeBlocks(current, max, slots = 6) {
  const safeMax = Math.max(1, max);
  const filled = Math.max(0, Math.min(slots, Math.round((current / safeMax) * slots)));
  return `[${'■'.repeat(filled)}${'□'.repeat(slots - filled)}]`;
}

function saveSession(roomCode, name) {
  try {
    window.sessionStorage.setItem(SESSION_ROOM_KEY, roomCode);
    window.sessionStorage.setItem(SESSION_NAME_KEY, name);
  } catch {
    // Fallback silencioso
  }
}

function readSession() {
  try {
    return {
      roomCode: window.sessionStorage.getItem(SESSION_ROOM_KEY) || '',
      name: window.sessionStorage.getItem(SESSION_NAME_KEY) || ''
    };
  } catch {
    return { roomCode: '', name: '' };
  }
}

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerName: '',
  selectedRole: 'guerreiro',
  view: null,
  selectedTargetId: null,
  selectedVerb: null,
  confirmArmed: false,
  secretHidden: false,
  heartbeatTimer: null,
  lastHostSeen: 0,

  openPhoneMode(initialRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    const saved = readSession();
    const roomInput = document.getElementById('input-room-code');
    const nameInput = document.getElementById('input-player-name');

    const code = sanitizeRoomCode(initialRoom || saved.roomCode);
    if (roomInput && code) roomInput.value = code;
    if (nameInput && saved.name) nameInput.value = saved.name;

    this.selectRole(this.selectedRole);
    this.showPanel('connect');

    // Reconexão automática se recarregou com mesma sala e nome salvos
    if (initialRoom && saved.name && sanitizeRoomCode(initialRoom) === saved.roomCode) {
      this.joinRoom();
    }
  },

  showPanel(which) {
    document.getElementById('phone-connect')?.classList.toggle('hidden', which !== 'connect');
    document.getElementById('phone-lobby')?.classList.toggle('hidden', which !== 'lobby');
    document.getElementById('phone-play')?.classList.toggle('hidden', which !== 'play');
    document.getElementById('phone-epilogue')?.classList.toggle('hidden', which !== 'epilogue');
  },

  selectRole(roleId) {
    if (!ROLES[roleId]) return;
    this.selectedRole = roleId;
    const buttons = document.querySelectorAll('#phone-role-grid .role-btn');
    buttons.forEach(btn => {
      btn.classList.toggle('selected', btn.getAttribute('data-role') === roleId);
    });
  },

  showError(msg) {
    const el = document.getElementById('phone-connect-error');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  },

  showDisconnectBanner(visible, message = 'Conexão perdida com a TV.') {
    const box = document.getElementById('phone-disconnect');
    const msgEl = document.getElementById('phone-disconnect-msg');
    if (msgEl) msgEl.textContent = message;
    if (box) box.classList.toggle('hidden', !visible);
  },

  async joinRoom() {
    const roomInput = document.getElementById('input-room-code');
    const nameInput = document.getElementById('input-player-name');
    const roomCode = sanitizeRoomCode(roomInput?.value || this.roomCode);
    const name = sanitizeName(nameInput?.value || this.playerName);

    if (roomCode.length < 4) {
      this.showError('Digite o código de 4 dígitos exibido na TV.');
      return;
    }
    if (!name) {
      this.showError('Digite seu nome (1 a 16 letras).');
      return;
    }

    this.showError('');
    this.showDisconnectBanner(false);
    this.roomCode = roomCode;
    this.playerName = name;
    saveSession(roomCode, name);

    this.cleanupPeer();

    try {
      await loadScriptOnce('./vendor/peerjs.min.js');
    } catch {
      this.showError('Não foi possível carregar o módulo de rede local.');
      return;
    }

    if (typeof window.Peer !== 'function') {
      this.showError('Conexão P2P indisponível neste navegador.');
      return;
    }

    const joinBtn = document.getElementById('btn-phone-join');
    if (joinBtn) {
      joinBtn.disabled = true;
      joinBtn.textContent = 'CONECTANDO...';
    }

    this.peer = new window.Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(`${PEER_PREFIX}${this.roomCode}`, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        this.lastHostSeen = Date.now();
        this.startHeartbeat();
        conn.send({
          type: 'join',
          payload: { name: this.playerName, roleId: this.selectedRole }
        });
      });

      conn.on('data', msg => {
        this.lastHostSeen = Date.now();
        this.showDisconnectBanner(false);
        this.handleHostMessage(msg);
      });

      conn.on('close', () => {
        this.showDisconnectBanner(true, 'A TV encerrou ou perdeu a conexão.');
      });

      conn.on('error', err => {
        this.showDisconnectBanner(true, translatePeerError(err));
      });
    });

    this.peer.on('error', err => {
      if (joinBtn) {
        joinBtn.disabled = false;
        joinBtn.textContent = 'ENTRAR NA SALA';
      }
      this.showError(translatePeerError(err));
      this.showDisconnectBanner(true, translatePeerError(err));
    });
  },

  startHeartbeat() {
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      if (!this.conn || !this.conn.open) return;
      try {
        this.conn.send({ type: 'ping', payload: { ts: Date.now() } });
      } catch {
        // Ignora
      }
      if (Date.now() - this.lastHostSeen > 8500) {
        this.showDisconnectBanner(true, 'Sem resposta da TV há mais de 8s.');
      }
    }, 3000);
  },

  handleHostMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const joinBtn = document.getElementById('btn-phone-join');
    if (joinBtn) {
      joinBtn.disabled = false;
      joinBtn.textContent = 'ENTRAR NA SALA';
    }

    if (msg.type === 'pong') return;

    if (msg.type === 'host_error') {
      const text = msg.payload?.message || 'Erro na sala.';
      this.showError(text);
      const statusBox = document.getElementById('phone-status-box');
      const statusText = document.getElementById('phone-status-text');
      if (statusBox && statusText) {
        statusText.textContent = text;
        statusBox.classList.remove('hidden');
      }
      return;
    }

    if (msg.type === 'welcome') {
      const p = msg.payload;
      const roomEl = document.getElementById('phone-lobby-room');
      const youEl = document.getElementById('phone-lobby-you');
      if (roomEl) roomEl.textContent = `SALA #${this.roomCode}`;
      if (youEl) youEl.textContent = `${p.name} • ${ROLES[p.roleId]?.name || p.roleId}`;
      if (p.phase === 'LOBBY') {
        this.showPanel('lobby');
      }
      return;
    }

    if (msg.type === 'lobby_delta') {
      const list = document.getElementById('phone-lobby-list');
      if (!list) return;
      list.textContent = '';
      for (const p of msg.payload?.players || []) {
        const li = document.createElement('li');
        li.textContent = `• ${p.name} (${ROLES[p.roleId]?.name || p.roleId})${p.isBot ? ' [BOT]' : ''}`;
        list.appendChild(li);
      }
      return;
    }

    if (msg.type === 'turn_prompt') {
      this.view = msg.payload;
      this.selectedTargetId = null;
      this.selectedVerb = null;
      this.confirmArmed = false;
      this.renderPlayView();
      this.showPanel('play');
      return;
    }

    if (msg.type === 'action_ack') {
      if (this.view) this.view.locked = true;
      this.confirmArmed = false;
      this.renderConfirmBar();
      const statusBox = document.getElementById('phone-status-box');
      const statusText = document.getElementById('phone-status-text');
      if (statusBox && statusText) {
        statusText.textContent = `JOGADA TRAVADA: ${msg.payload.verb}. AGUARDANDO A TV...`;
        statusBox.classList.remove('hidden');
      }
      return;
    }

    if (msg.type === 'turn_summary') {
      const p = msg.payload;
      if (p.phase === 'EPILOGUE' && p.epilogue) {
        const titleEl = document.getElementById('phone-epilogue-title');
        const secretEl = document.getElementById('phone-epilogue-secret');
        const teaserEl = document.getElementById('phone-epilogue-teaser');
        if (titleEl) titleEl.textContent = p.epilogue.episodeTitle;
        if (secretEl) {
          secretEl.textContent = p.epilogue.secretDone
            ? 'OBJETIVO SECRETO CUMPRIDO [✓]'
            : 'OBJETIVO SECRETO NÃO CUMPRIDO [✕]';
        }
        if (teaserEl) teaserEl.textContent = p.epilogue.teaser || '';
        this.showPanel('epilogue');
        return;
      }
      const statusBox = document.getElementById('phone-status-box');
      const statusText = document.getElementById('phone-status-text');
      if (statusBox && statusText && p.narration) {
        statusText.textContent = p.narration;
        statusBox.classList.remove('hidden');
      }
    }
  },

  renderPlayView() {
    const v = this.view;
    if (!v) return;

    const heroTitle = document.getElementById('phone-hero-title');
    const heroHp = document.getElementById('phone-hero-hp');
    const tabooBadge = document.getElementById('phone-taboo-badge');
    const secretText = document.getElementById('phone-secret-text');
    const targetsTitle = document.getElementById('phone-targets-title');
    const targetsList = document.getElementById('phone-targets-list');
    const verbsGrid = document.getElementById('phone-verbs-grid');
    const statusBox = document.getElementById('phone-status-box');

    if (heroTitle) heroTitle.textContent = `${v.name} • ${ROLES[v.roleId]?.name || v.roleId}`;
    if (heroHp) heroHp.textContent = `${v.hp}/${v.maxHp} PV ${makeBlocks(v.hp, v.maxHp, 6)}`;
    if (tabooBadge) tabooBadge.textContent = `TABU: [${String(v.taboo || '').toUpperCase()}]`;
    if (secretText) secretText.textContent = v.secret || 'Sobreviva aos 3 atos.';
    if (targetsTitle) targetsTitle.textContent = `1. ALVO NA SALA (ATO ${v.act} • ${v.roomName})`;
    if (statusBox && !v.locked) statusBox.classList.add('hidden');

    if (targetsList) {
      targetsList.textContent = '';
      for (const t of v.targets || []) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `phone-btn target-btn${this.selectedTargetId === t.id ? ' selected' : ''}`;
        btn.setAttribute('data-target-id', t.id);
        btn.disabled = Boolean(v.locked);
        const tagStr = t.tags?.length ? ` [${t.tags.slice(0, 3).join('] [').toUpperCase()}]` : '';
        btn.textContent = `${this.selectedTargetId === t.id ? '▶ ' : ''}${t.name}${tagStr}`;
        targetsList.appendChild(btn);
      }
    }

    if (verbsGrid) {
      verbsGrid.textContent = '';
      for (const verb of v.verbs || VERB_LIST) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `phone-btn${this.selectedVerb === verb ? ' selected' : ''}`;
        btn.setAttribute('data-verb', verb);
        btn.disabled = Boolean(v.locked);
        btn.textContent = `${this.selectedVerb === verb ? '▶ ' : ''}${verb}`;
        verbsGrid.appendChild(btn);
      }
    }

    this.renderConfirmBar();
  },

  selectTarget(targetId) {
    if (!this.view || this.view.locked) return;
    this.selectedTargetId = targetId;
    this.confirmArmed = false;
    this.renderPlayView();
  },

  selectVerb(verb) {
    if (!this.view || this.view.locked) return;
    this.selectedVerb = verb;
    this.confirmArmed = false;
    this.renderPlayView();
  },

  renderConfirmBar() {
    const btn = document.getElementById('btn-phone-confirm');
    if (!btn || !this.view) return;

    if (this.view.locked) {
      btn.disabled = true;
      btn.textContent = 'JOGADA CONFIRMADA • AGUARDE TV';
      return;
    }

    if (!this.selectedTargetId || !this.selectedVerb) {
      btn.disabled = true;
      btn.textContent = 'ESCOLHA ALVO E VERBO';
      return;
    }

    const target = this.view.targets?.find(t => t.id === this.selectedTargetId);
    const targetName = target ? target.name.toUpperCase() : 'ALVO';
    btn.disabled = false;
    btn.textContent = this.confirmArmed
      ? `TOQUE DE NOVO PARA TRAVAR: ${this.selectedVerb}`
      : `CONFIRMAR: ${this.selectedVerb} → ${targetName}`;
  },

  handleConfirmClick() {
    if (!this.view || this.view.locked || !this.selectedTargetId || !this.selectedVerb) return;
    if (!this.confirmArmed) {
      this.confirmArmed = true;
      this.renderConfirmBar();
      return;
    }
    this.confirmArmed = false;
    this.conn?.send({
      type: 'submit_action',
      payload: {
        act: this.view.act,
        turn: this.view.turn,
        targetId: this.selectedTargetId,
        verb: this.selectedVerb
      }
    });
  },

  toggleSecret() {
    this.secretHidden = !this.secretHidden;
    const box = document.getElementById('phone-secret-box');
    const btn = document.getElementById('btn-toggle-secret');
    if (box) box.classList.toggle('hidden', this.secretHidden);
    if (btn) btn.textContent = this.secretHidden ? '[MOSTRAR]' : '[OCULTAR]';
  },

  leaveRoom() {
    try {
      this.conn?.send({ type: 'leave', payload: {} });
    } catch {
      // Ignora
    }
    this.cleanupPeer();
    this.showPanel('connect');
  },

  cleanupPeer() {
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignora
      }
      this.conn = null;
    }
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
