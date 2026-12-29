import { GAME_CONFIG } from './config.js';
import { renderAvatarSvg } from './illustrations.js';
import { CHARACTER_STYLES } from './world-data.js';
import { escapeHtml, loadScriptOnce, mapPeerError, showToast } from './utils.js';

const PEER_PREFIX = 'arcana-euv-';
const SESSION_KEY = 'arcana_euv_session';

export const Phone = {
  peer: null,
  conn: null,
  playerId: null,
  playerName: '',
  roomCode: '',
  selectedStyle: CHARACTER_STYLES[0].id,
  avatarPhoto: null,
  lastState: null,
  manualLeave: false,
  reconnectTimer: null,
  connectTimeout: null,
  wakeLock: null,
  visibilityBound: false,

  openPhoneMode(prefillRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    const saved = this.loadSession();
    const urlParams = new URLSearchParams(window.location.search);
    const urlRoom = urlParams.get('room') || urlParams.get('sala') || '';
    const roomInput = document.getElementById('phone-room-input');
    const nameInput = document.getElementById('phone-name-input');
    if (roomInput) {
      roomInput.value = (prefillRoom || urlRoom || saved?.room || '').toUpperCase();
    }
    if (nameInput && !nameInput.value && saved?.name) {
      nameInput.value = saved.name;
    }
    if (saved?.styleId) {
      this.selectedStyle = saved.styleId;
    }
    const statusEl = document.getElementById('phone-connect-status');
    if (statusEl) statusEl.textContent = '';
    this.renderStyles();
    this.showConnectForm();
    this.bindVisibilityReconnect();
  },

  loadSession() {
    try {
      const raw = window.localStorage?.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  saveSession(data) {
    try {
      window.localStorage?.setItem(SESSION_KEY, JSON.stringify(data));
    } catch {}
  },

  clearSession() {
    try {
      window.localStorage?.removeItem(SESSION_KEY);
    } catch {}
  },

  async requestWakeLock() {
    try {
      if (navigator.wakeLock?.request) {
        this.wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch {}
  },

  bindVisibilityReconnect() {
    if (this.visibilityBound) return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.requestWakeLock();
        if (this.playerId && this.roomCode && !this.manualLeave && (!this.conn || !this.conn.open)) {
          this.scheduleReconnect();
        }
      }
    });
  },

  scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    if (this.manualLeave || !this.roomCode || !this.playerName) return;
    showToast('Reconectando à TV...', 2000);
    this.reconnectTimer = setTimeout(() => {
      if (!this.manualLeave && (!this.conn || !this.conn.open)) {
        this.joinRoom({ isReconnect: true });
      }
    }, 1800);
  },

  async handleSelfieFile(file) {
    if (!file) return;
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
      });
      const size = 180;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

      // Comprime <= 15 KB (base64 <= 22k chars) para tráfego instantâneo no PeerJS
      let out = canvas.toDataURL('image/webp', 0.68);
      if (!out.startsWith('data:image/webp') || out.length > 21000) {
        out = canvas.toDataURL('image/jpeg', 0.62);
      }
      if (out.length > 21000) {
        out = canvas.toDataURL('image/jpeg', 0.45);
      }
      this.avatarPhoto = out;
      this.renderStyles();
      showToast('📸 Selfie aplicada ao seu personagem!');
    } catch {
      showToast('Não foi possível carregar a foto.');
    }
  },

  clearSelfie() {
    this.avatarPhoto = null;
    this.renderStyles();
  },

  renderStyles() {
    const style = CHARACTER_STYLES.find(s => s.id === this.selectedStyle) || CHARACTER_STYLES[0];
    const preview = document.getElementById('phone-avatar-preview');
    if (preview) {
      preview.innerHTML = renderAvatarSvg({
        id: 'preview',
        name: this.playerName || 'Você',
        color: style.color,
        accessory: style.accessory,
        avatarPhoto: this.avatarPhoto
      });
    }
    const clearBtn = document.getElementById('btn-clear-selfie');
    clearBtn?.classList.toggle('hidden', !this.avatarPhoto);

    const box = document.getElementById('phone-styles');
    if (!box) return;
    box.innerHTML = CHARACTER_STYLES.map(
      s => `<button type="button" class="style-chip ${s.id === this.selectedStyle ? 'is-selected' : ''}" data-style="${s.id}">
        <span class="style-dot" style="background:${s.color}"></span>
        <span>${escapeHtml(s.name)}</span>
      </button>`
    ).join('');
  },

  showConnectForm() {
    document.getElementById('phone-connect-panel')?.classList.remove('hidden');
    document.getElementById('phone-play-panel')?.classList.add('hidden');
  },

  async joinRoom({ isReconnect = false } = {}) {
    const nameInput = document.getElementById('phone-name-input');
    const roomInput = document.getElementById('phone-room-input');
    const name = isReconnect ? this.playerName : String(nameInput?.value || '').trim();
    const room = isReconnect ? this.roomCode : String(roomInput?.value || '').trim().toUpperCase();

    if (!name) {
      showToast('Digite seu nome!');
      return;
    }
    if (!room) {
      showToast('Digite o código da sala na TV!');
      return;
    }

    this.manualLeave = false;
    this.playerName = name;
    this.roomCode = room;
    const token = (this.connectToken || 0) + 1;
    this.connectToken = token;
    const joinBtn = document.getElementById('btn-phone-join');
    if (joinBtn) joinBtn.disabled = true;
    const statusEl = document.getElementById('phone-connect-status');
    if (statusEl) statusEl.textContent = isReconnect ? 'Reconectando...' : 'Conectando à TV...';

    try {
      await loadScriptOnce('./vendor/peerjs.min.js');
    } catch {
      if (this.connectToken === token && joinBtn) joinBtn.disabled = false;
      if (statusEl) statusEl.textContent = 'Erro ao carregar rede P2P.';
      return;
    }

    if (this.connectToken !== token) return;

    this.cleanupPeer({ keepSession: true });
    clearTimeout(this.connectTimeout);
    this.connectTimeout = setTimeout(() => {
      if (this.connectToken !== token) return;
      this.cleanupPeer({ keepSession: true });
      if (joinBtn) joinBtn.disabled = false;
      if (statusEl) {
        statusEl.textContent = 'Tempo esgotado. Confirme o código da sala e o Wi-Fi da TV.';
      }
    }, 12000);

    const peer = new window.Peer({ config: { iceServers: GAME_CONFIG.iceServers } });
    this.peer = peer;
    peer.on('open', () => {
      if (this.connectToken !== token) return;
      const conn = peer.connect(`${PEER_PREFIX}${room}`, { reliable: true });
      this.conn = conn;
      conn.on('open', () => {
        if (this.connectToken !== token) return;
        const saved = this.loadSession();
        const reconnectId =
          this.playerId || (saved?.room === room && saved?.name === name ? saved.playerId : null);
        conn.send({
          type: 'join',
          name: this.playerName,
          styleId: this.selectedStyle,
          avatarPhoto: this.avatarPhoto,
          reconnectId
        });
      });
      conn.on('data', msg => this.handleServerMessage(msg));
      conn.on('close', () => {
        if (this.connectToken !== token) return;
        if (statusEl) statusEl.textContent = 'Conexão perdida — reconectando...';
        if (!this.manualLeave && this.playerId) {
          this.scheduleReconnect();
        }
      });
      conn.on('error', () => {
        if (this.connectToken !== token) return;
        clearTimeout(this.connectTimeout);
        if (joinBtn) joinBtn.disabled = false;
        if (statusEl) statusEl.textContent = 'Erro na conexão com a TV.';
      });
    });

    peer.on('disconnected', () => {
      if (!this.manualLeave && !peer.destroyed) {
        try { peer.reconnect(); } catch {}
      }
    });

    peer.on('error', err => {
      if (this.connectToken !== token) return;
      clearTimeout(this.connectTimeout);
      if (joinBtn) joinBtn.disabled = false;
      if (err?.type === 'peer-unavailable') {
        this.cleanupPeer({ keepSession: false });
        this.showConnectForm();
        if (statusEl) statusEl.textContent = 'Sala não encontrada. Confira o código na TV.';
        return;
      }
      if (statusEl) statusEl.textContent = `${mapPeerError(err)} (use o mesmo Wi-Fi da TV)`;
      if (!this.manualLeave && this.playerId) {
        this.scheduleReconnect();
      }
    });
  },

  handleServerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'room_closed') {
      this.cleanupPeer({ keepSession: false });
      document.getElementById('phone-play-panel')?.classList.add('hidden');
      document.getElementById('phone-connect-panel')?.classList.remove('hidden');
      showToast('A sala foi encerrada pelo anfitrião.');
      return;
    }
    if (msg.type === 'error') {
      showToast(msg.message || 'Ops, tente novamente');
      return;
    }
    if (msg.type === 'joined') {
      clearTimeout(this.connectTimeout);
      const joinBtn = document.getElementById('btn-phone-join');
      if (joinBtn) joinBtn.disabled = false;
      this.playerId = msg.playerId;
      this.saveSession({
        room: this.roomCode,
        name: this.playerName,
        styleId: this.selectedStyle,
        playerId: this.playerId
      });
      this.requestWakeLock();
      document.getElementById('phone-connect-panel')?.classList.add('hidden');
      document.getElementById('phone-play-panel')?.classList.remove('hidden');
      return;
    }
    if (msg.type === 'state') {
      this.lastState = msg;
      this.renderPlayView();
    }
  },

  sendRaw(payload) {
    if (!this.conn || !this.conn.open) {
      showToast('Sem conexão — reconectando...');
      this.scheduleReconnect();
      return;
    }
    this.conn.send(payload);
  },

  sendChoice(optionId) {
    this.sendRaw({ type: 'choose', optionId });
  },

  sendNextVote(targetId) {
    this.sendRaw({ type: 'vote_next', targetId });
  },

  sendReact(emoji) {
    this.sendRaw({ type: 'react', emoji });
  },

  sendVipCmd(cmd) {
    this.sendRaw({ type: 'vip_cmd', cmd });
  },

  async copyStory() {
    const text = this.lastState?.shareText || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast('História copiada! Cole no grupo dos amigos.');
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  },

  renderPlayView() {
    const state = this.lastState;
    const container = document.getElementById('phone-controls-body');
    const headerEl = document.getElementById('phone-player-status');
    if (!state || !container) return;

    const me = (state.players || []).find(p => p.id === this.playerId);
    if (headerEl && me) {
      headerEl.textContent = `${me.name}${me.isLeader ? ' ★' : ''}`;
      const bar = headerEl.closest('.phone-bar');
      if (bar && me.color) {
        bar.style.borderBottom = `3px solid ${me.color}`;
      }
    }

    if (state.phase === 'lobby') {
      const canStart = me?.isLeader && (state.players || []).length >= 2;
      container.innerHTML = `<div class="story-card phone-card">
        <p class="phone-lead">Você entrou na história!</p>
        <p class="phone-sub">${canStart ? 'Você é o líder da sala — pode começar quando todos entrarem.' : 'Olhe para a TV para começar.'}</p>
        ${canStart ? '<button type="button" class="btn-ink full-btn" data-vip-cmd="start">📖 Começar História</button>' : ''}
        <button type="button" class="btn-ghost full-btn" id="btn-phone-leave" style="margin-top:10px">Sair da sala</button>
      </div>`;
      return;
    }

    if (state.phase === 'scene_choose' && state.scene) {
      const chosenIds = state.chosenPlayerIds || [];
      const total = (state.players || []).length;
      if (chosenIds.includes(this.playerId)) {
        container.innerHTML = `<div class="story-card phone-card">
          <p class="phone-lead">Escolha feita!</p>
          <p class="phone-sub">${chosenIds.length} de ${total} prontos — olhe para a TV.</p>
        </div>`;
        return;
      }

      container.innerHTML = `<div class="story-card phone-card">
        <span class="chapter-kicker">Cap. ${state.chapterNumber} · ${escapeHtml(state.scene.title)}</span>
        <p class="phone-lead">O que ${escapeHtml(me?.name || 'você')} faz?</p>
        <div class="choice-stack">
          ${(state.scene.options || [])
            .map(
              o => `<button type="button" class="btn-choice" data-option-id="${escapeHtml(o.id)}">
                <span class="choice-icon">${o.icon || '✨'}</span>
                <span>${escapeHtml(o.label)}</span>
              </button>`
            )
            .join('')}
        </div>
      </div>`;
      return;
    }

    if (state.phase === 'chapter_end') {
      const voted = (state.votedPlayerIds || []).includes(this.playerId);
      if (voted) {
        container.innerHTML = `<div class="story-card phone-card">
          <p class="phone-lead">Voto registrado!</p>
          <p class="phone-sub">Aguardando o resto do grupo decidir o próximo destino.</p>
          <div class="react-row">
            <button type="button" class="btn-react" data-react="😂">😂</button>
            <button type="button" class="btn-react" data-react="😱">😱</button>
            <button type="button" class="btn-react" data-react="👏">👏</button>
            <button type="button" class="btn-react" data-react="💀">💀</button>
          </div>
        </div>`;
        return;
      }

      const destBtns = (state.nextDestinations || [])
        .map(
          d => `<button type="button" class="btn-choice" data-vote-next="${escapeHtml(d.id)}">
            <span class="choice-icon">${d.icon || '➡️'}</span>
            <span>${escapeHtml(d.label)}</span>
          </button>`
        )
        .join('');

      const finishBtn = state.isClimaxMoment
        ? `<button type="button" class="btn-ink full-btn" data-vote-next="__finish__">🏁 Encerrar e Ver História!</button>`
        : '';

      container.innerHTML = `<div class="story-card phone-card">
        <span class="chapter-kicker">${state.isClimaxMoment ? 'Clímax alcançado!' : 'Para onde vamos agora?'}</span>
        <p class="phone-lead">${state.isClimaxMoment ? 'Encerrar no auge ou seguir no modo infinito?' : 'Vote no próximo destino:'}</p>
        <div class="choice-stack">
          ${finishBtn}
          ${destBtns}
        </div>
      </div>`;
      return;
    }

    if (state.phase === 'chronicle') {
      container.innerHTML = `<div class="story-card phone-card">
        <span class="chapter-kicker">História Concluída</span>
        <p class="phone-lead">${escapeHtml(state.storyTitle || 'Nossa História')}</p>
        <button type="button" class="btn-ink full-btn" id="btn-phone-copy">📋 Copiar História</button>
        ${me?.isLeader ? '<button type="button" class="btn-ghost full-btn" data-vip-cmd="play_again" style="margin-top:10px">🔄 Nova História na TV</button>' : ''}
      </div>`;
      return;
    }

    // intro_title, intro_cast, scene_setup, scene_reveal
    const isIntro = state.phase === 'intro_title' || state.phase === 'intro_cast';
    const showReacts = state.phase === 'scene_reveal';
    container.innerHTML = `<div class="story-card phone-card">
      <p class="phone-lead">📖 Olhe para a TV!</p>
      <p class="phone-sub">${escapeHtml(state.narration || 'A história está acontecendo.')}</p>
      ${
        showReacts
          ? `<div class="react-row">
              <button type="button" class="btn-react" data-react="😂">😂</button>
              <button type="button" class="btn-react" data-react="😱">😱</button>
              <button type="button" class="btn-react" data-react="👏">👏</button>
              <button type="button" class="btn-react" data-react="💀">💀</button>
            </div>`
          : ''
      }
      ${
        isIntro && me?.isLeader
          ? '<button type="button" class="btn-ghost full-btn" data-vip-cmd="skip_intro">⏭️ Pular Abertura</button>'
          : ''
      }
    </div>`;
  },

  cleanupPeer({ keepSession = false } = {}) {
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.connectTimeout);
    if (!keepSession) {
      this.manualLeave = true;
      this.playerId = null;
      this.lastState = null;
      this.clearSession();
    }
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  }
};
