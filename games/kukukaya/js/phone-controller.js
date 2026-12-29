import { WITCH_CARDS, DESTINY_SEALS } from './data.js';
import { SoundFX } from './sound.js';
import {
  showToast,
  vibrateMobile,
  requestWakeLock,
  escapeHtml,
  peerErrorMessage,
  formatBridgeWord,
  buildStep2Starters,
  cleanStartText,
  cleanEndText,
  formatStartHtmlWithCardName,
  loadScriptOnce,
  PEER_ICE_SERVERS
} from './utils.js';
import { parseHostMessage, applyVotesDelta, ALLOWED_REACTIONS } from './protocol.js';

const STATUS_LABELS = {
  connected: 'Conectado',
  connecting: 'Conectando...',
  disconnected: 'Desconectado',
  error: 'Erro / Desconectado'
};

const STATUS_DOT_CLASSES = {
  connected: 'status-dot status-dot-connected',
  connecting: 'status-dot status-dot-connecting',
  disconnected: 'status-dot status-dot-disconnected',
  error: 'status-dot status-dot-error'
};

const DIAG_PILL_CLASSES = {
  connected: 'conn-diag-pill conn-diag-pill-connected font-mono-code text-xs',
  connecting: 'conn-diag-pill conn-diag-pill-connecting font-mono-code text-xs',
  disconnected: 'conn-diag-pill conn-diag-pill-disconnected font-mono-code text-xs',
  error: 'conn-diag-pill conn-diag-pill-error font-mono-code text-xs'
};

function summarizeIceServers(iceServers) {
  const servers = Array.isArray(iceServers) ? iceServers : [];
  const urls = servers
    .flatMap(s => (Array.isArray(s?.urls) ? s.urls : [s?.urls]))
    .filter(Boolean)
    .map(String);
  const stunCount = urls.filter(u => u.startsWith('stun:')).length;
  const turnCount = urls.filter(u => u.startsWith('turn:') || u.startsWith('turns:')).length;
  if (stunCount && turnCount) return `STUN + TURN (${stunCount} STUN, ${turnCount} TURN)`;
  if (stunCount) return `STUN (${stunCount})`;
  if (turnCount) return `TURN (${turnCount})`;
  return 'Nenhum';
}

export const Phone = {
  peer: null,
  conn: null,
  peerId: '',
  roomCode: '',
  playerIdx: -1,
  playerName: '',
  selectedSealId: '',
  selectedVoteIdx: null,
  leaving: false,
  connAttemptId: 0,
  connTimeout: null,
  connTimeoutMs: 15000,
  connStatus: 'disconnected',
  connectStage: 'Aguardando',
  lastError: '',
  lastReadings: [],
  currentStep2Starters: [],
  selectedStep2Starter: null,
  currentStep3Bridge: null,
  lastReactionSentAt: 0,

  getIceConnectionState() {
    return this.conn?.peerConnection?.iceConnectionState || '—';
  },

  setConnectStage(stage) {
    this.connectStage = stage || 'Aguardando';
    const diagModal = document.getElementById('phone-conn-diag');
    if (diagModal && !diagModal.classList.contains('hidden')) {
      this.renderConnectionDiagnostics();
    }
  },

  setConnectionStatus(status, errorMessage = null) {
    const normalized = STATUS_LABELS[status] ? status : 'disconnected';
    this.connStatus = normalized;
    if (errorMessage !== null) {
      this.lastError = String(errorMessage || '');
    }

    const label = STATUS_LABELS[normalized];
    const dot = document.getElementById('phone-status-dot');
    if (dot) {
      dot.className = STATUS_DOT_CLASSES[normalized];
      dot.setAttribute('data-status', normalized);
      dot.setAttribute('aria-label', `Status da conexão: ${label}`);
      dot.title = `${label} (toque para diagnóstico)`;
    }

    const diagModal = document.getElementById('phone-conn-diag');
    if (diagModal && !diagModal.classList.contains('hidden')) {
      this.renderConnectionDiagnostics();
    }
  },

  getConnectionDiagnostics() {
    const status = STATUS_LABELS[this.connStatus] ? this.connStatus : 'disconnected';
    const inputRoom = document.getElementById('input-room-code')?.value?.trim().toUpperCase() || '';
    const room = this.roomCode || inputRoom || '—';
    return {
      status,
      statusLabel: STATUS_LABELS[status],
      stage: this.connectStage || 'Aguardando',
      room,
      peerId: this.peer?.id || this.peerId || '—',
      ice: summarizeIceServers(PEER_ICE_SERVERS),
      iceState: this.getIceConnectionState(),
      lastError: this.lastError || 'Nenhum',
      hasError: Boolean(this.lastError)
    };
  },

  renderConnectionDiagnostics() {
    const info = this.getConnectionDiagnostics();
    const statusEl = document.getElementById('phone-diag-status');
    const pillEl = document.getElementById('phone-diag-pill');
    const stageEl = document.getElementById('phone-diag-stage');
    const roomEl = document.getElementById('phone-diag-room');
    const peerIdEl = document.getElementById('phone-diag-peer-id');
    const iceEl = document.getElementById('phone-diag-ice');
    const iceStateEl = document.getElementById('phone-diag-ice-state');
    const errorEl = document.getElementById('phone-diag-error');

    if (statusEl) statusEl.textContent = info.statusLabel;
    if (pillEl) {
      pillEl.className = DIAG_PILL_CLASSES[info.status];
      pillEl.textContent = info.statusLabel;
    }
    if (stageEl) stageEl.textContent = info.stage;
    if (roomEl) roomEl.textContent = info.room;
    if (peerIdEl) peerIdEl.textContent = info.peerId;
    if (iceEl) iceEl.textContent = info.ice;
    if (iceStateEl) iceStateEl.textContent = info.iceState;
    if (errorEl) {
      errorEl.textContent = info.lastError;
      errorEl.className = info.hasError ? 'conn-diag-error-text' : 'conn-diag-error-empty';
    }
  },

  openConnectionDiagnostics() {
    this.renderConnectionDiagnostics();
    document.getElementById('phone-conn-diag')?.classList.remove('hidden');
    document.getElementById('phone-status-dot')?.setAttribute('aria-expanded', 'true');
    document.getElementById('btn-close-phone-diag')?.focus();
  },

  closeConnectionDiagnostics() {
    document.getElementById('phone-conn-diag')?.classList.add('hidden');
    document.getElementById('phone-status-dot')?.setAttribute('aria-expanded', 'false');
  },

  toggleConnectionDiagnostics() {
    const diagModal = document.getElementById('phone-conn-diag');
    if (!diagModal || diagModal.classList.contains('hidden')) {
      this.openConnectionDiagnostics();
    } else {
      this.closeConnectionDiagnostics();
    }
  },

  openPhoneMode(prefillRoom = '') {
    document.getElementById('screen-landing').classList.add('hidden');
    document.getElementById('screen-phone').classList.remove('hidden');
    this.closeConnectionDiagnostics();
    this.showView('phone-view-join');
    const btn = document.getElementById('btn-join-room');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🔮 Entrar no Ritual';
    }
    const codeInput = document.getElementById('input-room-code');
    const nameInput = document.getElementById('input-player-name');
    try {
      const saved = localStorage.getItem('kukukaya_name');
      if (saved) nameInput.value = saved;
    } catch (e) {}
    let roomToFill = prefillRoom;
    if (!roomToFill && typeof window !== 'undefined' && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      roomToFill = params.get('room') || params.get('sala') || '';
    }
    const badge = document.getElementById('phone-player-badge');
    if (roomToFill) {
      const normalized = roomToFill.trim().toUpperCase().slice(0, 4);
      this.roomCode = normalized;
      codeInput.value = normalized;
      if (badge) badge.textContent = normalized ? `Sala ${normalized} • Pronto para entrar` : 'Pronto para entrar';
      setTimeout(() => nameInput.focus(), 120);
    } else {
      this.roomCode = '';
      if (badge) badge.textContent = 'Pronto para entrar';
    }
    this.peerId = '';
    this.setConnectStage('Aguardando');
    this.setConnectionStatus('disconnected', '');
  },

  showView(viewId) {
    ['phone-view-join', 'phone-view-lobby', 'phone-view-step1', 'phone-view-step2', 'phone-view-step3', 'phone-view-wait', 'phone-view-vote', 'phone-view-gallery'].forEach(id => {
      document.getElementById(id).classList.add('hidden');
    });
    document.getElementById(viewId).classList.remove('hidden');
  },

  renderSealSelector() {
    const grid = document.getElementById('phone-seal-grid');
    grid.innerHTML = '';
    grid.setAttribute('role', 'radiogroup');
    grid.setAttribute('aria-label', 'Selo do destino');
    this.selectedSealId = '';
    DESTINY_SEALS.forEach(seal => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.setAttribute('aria-label', seal.title);
      btn.className = 'seal-btn rounded-xl p-2 flex flex-col items-center justify-center gap-0.5 cursor-pointer';
      btn.innerHTML = `<span class="text-xl leading-none" aria-hidden="true">${seal.icon}</span><span class="text-[9px] font-mono-code uppercase truncate w-full text-center">${seal.title}</span>`;
      btn.onclick = () => {
        vibrateMobile(30);
        this.selectedSealId = seal.id;
        grid.querySelectorAll('.seal-btn').forEach(b => {
          b.classList.remove('selected');
          b.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('selected');
        btn.setAttribute('aria-checked', 'true');
      };
      grid.appendChild(btn);
    });
  },

  renderStep2Starters(cardName) {
    const starters = buildStep2Starters(cardName);
    this.currentStep2Starters = starters;
    const container = document.getElementById('phone-s2-starters');
    const input = document.getElementById('input-start-text');
    if (!container || !input) return;

    input.value = '';
    container.innerHTML = '';

    starters.forEach((starter, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'starter-chip';
      chip.setAttribute('aria-pressed', 'false');
      chip.textContent = starter.label;
      chip.onclick = () => {
        vibrateMobile(20);
        this.selectStep2Starter(idx, true);
      };
      container.appendChild(chip);
    });

    const defaultIdx = this.playerIdx >= 0 ? this.playerIdx % 3 : 0;
    this.selectStep2Starter(defaultIdx, false);
  },

  selectStep2Starter(idx, focusInput = false) {
    const starter = this.currentStep2Starters[idx] || this.currentStep2Starters[0];
    if (!starter) return;
    this.selectedStep2Starter = starter;

    const chips = document.querySelectorAll('#phone-s2-starters .starter-chip');
    chips.forEach((chip, chipIdx) => {
      const active = chipIdx === idx;
      chip.classList.toggle('is-selected', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const prefixBar = document.getElementById('phone-s2-prefix-bar');
    const prefixText = document.getElementById('phone-s2-prefix-text');
    const trimmedPrefix = (starter.prefix || '').trim();
    if (prefixBar && prefixText) {
      if (trimmedPrefix) {
        prefixText.textContent = trimmedPrefix;
        prefixBar.classList.remove('hidden');
      } else {
        prefixText.textContent = '';
        prefixBar.classList.add('hidden');
      }
    }

    const input = document.getElementById('input-start-text');
    if (input) {
      input.placeholder = `Ex: ${starter.placeholder}`;
      if (focusInput) input.focus();
    }
  },

  updateStep3LivePreview() {
    const input = document.getElementById('input-end-text');
    const liveEl = document.getElementById('phone-s3-live-end');
    if (!liveEl) return;
    const bridgeWord = this.currentStep3Bridge?.word || '';
    const cleaned = cleanEndText(input?.value || '', bridgeWord);
    if (cleaned) {
      liveEl.textContent = cleaned;
      liveEl.classList.remove('is-placeholder');
    } else {
      liveEl.textContent = this.currentStep3Bridge?.placeholder || 'complete o destino';
      liveEl.classList.add('is-placeholder');
    }
  },

  joinRoom() {
    SoundFX.init();
    requestWakeLock();
    const code = document.getElementById('input-room-code').value.trim().toUpperCase();
    const name = document.getElementById('input-player-name').value.trim();
    if (code.length !== 4) return showToast('Digite o código de 4 letras exibido na TV.');
    if (!name) return showToast('Digite seu nome para entrar na mesa.');

    this.leaving = false;
    const attemptId = ++this.connAttemptId;
    clearTimeout(this.connTimeout);
    try { this.conn?.close(); } catch (e) {}
    try { this.peer?.destroy(); } catch (e) {}
    this.conn = null;
    this.peer = null;
    this.peerId = '';
    this.roomCode = code;
    this.playerName = name;
    this.setConnectStage('1/3 Broker PeerJS');
    this.setConnectionStatus('connecting', '');
    try { localStorage.setItem('kukukaya_name', name); } catch (e) {}

    const badge = document.getElementById('phone-player-badge');
    if (badge) badge.textContent = `Conectando à sala ${code}...`;
    const btn = document.getElementById('btn-join-room');
    btn.disabled = true;
    btn.textContent = 'Conectando à Bruxa...';

    const resetJoinUi = (message) => {
      clearTimeout(this.connTimeout);
      if (message) showToast(message);
      this.setConnectionStatus('error', message || 'Não foi possível conectar à TV. Tente novamente.');
      if (badge) badge.textContent = `Sala ${code} • Pronto para entrar`;
      btn.disabled = false;
      btn.textContent = '🔮 Entrar no Ritual';
    };

    this.connTimeout = setTimeout(() => {
      if (attemptId !== this.connAttemptId || this.playerIdx >= 0) return;
      this.connAttemptId += 1;
      const stage = this.connectStage || 'Aguardando';
      const iceState = this.getIceConnectionState();
      try { this.conn?.close(); } catch (e) {}
      try { this.peer?.destroy(); } catch (e) {}
      this.conn = null;
      this.peer = null;
      resetJoinUi(`Tempo esgotado em ${stage} (ICE: ${iceState}). Verifique o código e tente novamente.`);
    }, this.connTimeoutMs);

    const startPeerConnection = () => {
      if (attemptId !== this.connAttemptId) return;
      let peer;
      try {
        peer = new Peer({
          config: { iceServers: PEER_ICE_SERVERS }
        });
        this.peer = peer;
      } catch (e) {
        resetJoinUi('Erro ao iniciar a conexão P2P. Tente novamente.');
        return;
      }

      peer.on('open', (id) => {
        if (attemptId !== this.connAttemptId) return;
        this.peerId = id || peer.id || '';
        this.setConnectStage('2/3 WebRTC ICE');
        const conn = peer.connect('kukukaya-' + code, { reliable: true });
        this.conn = conn;
        conn.peerConnection?.addEventListener?.('iceconnectionstatechange', () => {
          if (attemptId !== this.connAttemptId) return;
          const diagModal = document.getElementById('phone-conn-diag');
          if (diagModal && !diagModal.classList.contains('hidden')) {
            this.renderConnectionDiagnostics();
          }
        });
        conn.on('open', () => {
          if (attemptId !== this.connAttemptId) return;
          this.setConnectStage('3/3 Aguardando TV');
          this.setConnectionStatus('connected', '');
          conn.send({ type: 'join', name });
        });
        conn.on('data', msg => {
          if (attemptId !== this.connAttemptId) return;
          this.handleHostMessage(msg);
        });
        conn.on('close', () => {
          if (attemptId !== this.connAttemptId) return;
          this.handleHostDisconnect('Conexão com a TV encerrada.');
        });
        conn.on('error', err => {
          if (attemptId !== this.connAttemptId) return;
          const msg = peerErrorMessage(err?.type);
          if (this.playerIdx >= 0) {
            this.handleHostDisconnect(msg);
          } else {
            resetJoinUi(msg);
          }
        });
      });

      peer.on('disconnected', () => {
        if (attemptId !== this.connAttemptId) return;
        if (!this.leaving && !peer.destroyed) {
          if (!this.conn || !this.conn.open) {
            this.setConnectionStatus('connecting');
          }
          try { peer.reconnect(); } catch (e) {}
        }
      });

      peer.on('error', err => {
        if (attemptId !== this.connAttemptId) return;
        const msg = peerErrorMessage(err?.type);
        if (this.playerIdx >= 0) {
          this.handleHostDisconnect(msg);
        } else {
          resetJoinUi(msg);
        }
      });
    };

    if (typeof Peer === 'undefined') {
      loadScriptOnce('./vendor/peerjs.min.js')
        .then(() => {
          if (attemptId !== this.connAttemptId) return;
          if (typeof Peer === 'undefined') {
            resetJoinUi('Não foi possível carregar a conexão P2P local. Tente novamente.');
            return;
          }
          startPeerConnection();
        })
        .catch(() => {
          if (attemptId !== this.connAttemptId) return;
          resetJoinUi('Não foi possível carregar a conexão P2P local. Tente novamente.');
        });
      return;
    }

    startPeerConnection();
  },

  handleHostDisconnect(reason = '') {
    if (this.leaving) return;
    this.setConnectionStatus('error', reason || this.lastError || 'Conexão com a TV perdida.');
    document.getElementById('phone-timer-pill').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-leader-new-round-wrap')?.classList.add('hidden');
    document.getElementById('phone-wait-title').textContent = 'Conexão com a TV perdida';
    document.getElementById('phone-wait-sub').textContent = 'Confira se a TV ainda está com a sala aberta e toque em Reconectar.';
    document.getElementById('btn-phone-reconnect').classList.remove('hidden');
    this.showView('phone-view-wait');
  },

  leaveRoom() {
    this.leaving = true;
    this.connAttemptId += 1;
    clearTimeout(this.connTimeout);
    try { this.conn?.close(); } catch (e) {}
    try { this.peer?.destroy(); } catch (e) {}
    this.conn = null;
    this.peer = null;
    this.peerId = '';
    this.roomCode = '';
    this.playerIdx = -1;
    this.setConnectStage('Aguardando');
    this.setConnectionStatus('disconnected', '');
    this.closeConnectionDiagnostics();
    const btn = document.getElementById('btn-join-room');
    btn.disabled = false;
    btn.textContent = '🔮 Entrar no Ritual';
    document.getElementById('phone-player-badge').textContent = 'Pronto para entrar';
    document.getElementById('phone-host-start-wrap').classList.add('hidden');
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-leader-new-round-wrap')?.classList.add('hidden');
    this.showView('phone-view-join');
  },

  confirmVote() {
    if (this.selectedVoteIdx === null) return;
    const cardIdx = this.selectedVoteIdx;
    this.selectedVoteIdx = null;
    vibrateMobile(60);
    this.send({ type: 'submit_vote', cardIdx });
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-wait-title').textContent = 'Voto Registrado!';
    document.getElementById('phone-wait-sub').textContent = 'Olhe para a TV para ver o resultado!';
    this.showView('phone-view-wait');
  },

  sendReaction(emoji) {
    if (!ALLOWED_REACTIONS.includes(emoji)) return false;
    const now = Date.now();
    if (now - this.lastReactionSentAt < 450) return false;
    this.lastReactionSentAt = now;
    vibrateMobile(20);
    this.send({ type: 'send_reaction', emoji });
    return true;
  },

  send(payload) {
    if (this.conn && this.conn.open) this.conn.send(payload);
  },

  handleHostMessage(rawMsg) {
    const msg = parseHostMessage(rawMsg);
    if (!msg) return;
    if (msg.type === 'error') {
      clearTimeout(this.connTimeout);
      showToast(msg.message);
      if (this.playerIdx < 0) {
        this.setConnectionStatus('error', msg.message);
        const badge = document.getElementById('phone-player-badge');
        if (badge) badge.textContent = this.roomCode ? `Sala ${this.roomCode} • Pronto para entrar` : 'Pronto para entrar';
      } else {
        this.lastError = String(msg.message || '');
      }
      const btn = document.getElementById('btn-join-room');
      btn.disabled = false;
      btn.textContent = '🔮 Entrar no Ritual';
      return;
    }
    const hideReconnect = () => document.getElementById('btn-phone-reconnect').classList.add('hidden');
    if (msg.type === 'joined') {
      clearTimeout(this.connTimeout);
      this.playerIdx = msg.playerIdx;
      this.playerName = msg.name;
      this.roomCode = msg.roomCode || this.roomCode;
      this.setConnectStage('Conectado');
      this.setConnectionStatus('connected', '');
      hideReconnect();
      document.getElementById('phone-player-badge').textContent = `${msg.name} • Sala ${msg.roomCode}`;
      vibrateMobile(80);
      this.showView('phone-view-lobby');
    }
    if (msg.type === 'lobby_update') {
      const count = msg.count;
      document.getElementById('phone-lobby-msg').textContent = count < 3
        ? `${count} conectado(s) • mínimo 3 para iniciar (até 8 jogadores).`
        : `${count} jogador(es) na mesa! O ritual já pode começar.`;
      const playersList = document.getElementById('phone-lobby-players');
      if (playersList && Array.isArray(msg.players)) {
        playersList.innerHTML = '';
        msg.players.forEach((pName, i) => {
          const li = document.createElement('li');
          li.className = 'px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 font-mono-code text-[11px]';
          li.textContent = i === 0 ? `👑 ${pName}` : pName;
          playersList.appendChild(li);
        });
      }
      const botHint = document.getElementById('phone-lobby-bot-hint');
      if (botHint) botHint.classList.toggle('hidden', count !== 2);
      const wrap = document.getElementById('phone-host-start-wrap');
      if (wrap) wrap.classList.toggle('hidden', !msg.canStart);
      const startBtn = document.getElementById('btn-phone-start-ritual');
      if (startBtn) startBtn.textContent = `🔥 Começar Ritual (${count} na Mesa)`;
    }
    if (msg.type === 'timer_sync') {
      document.getElementById('phone-timer-pill').classList.remove('hidden');
      document.getElementById('phone-timer-val').textContent = msg.timeLeft;
    }
    if (msg.type === 'phase_step1') {
      hideReconnect();
      vibrateMobile([90, 60, 90]);
      document.getElementById('phone-s1-emojis').textContent = `${msg.emojis[0]} ${msg.emojis[1]}`;
      document.getElementById('input-card-name').value = '';
      document.getElementById('input-secret-question').value = '';
      document.getElementById('phone-timer-pill').classList.remove('hidden');
      document.getElementById('phone-timer-val').textContent = msg.timeLeft;
      this.showView('phone-view-step1');
    }
    if (msg.type === 'phase_step2') {
      hideReconnect();
      vibrateMobile([90, 60, 90]);
      document.getElementById('phone-s2-emojis').textContent = `${msg.emojis[0]} ${msg.emojis[1]}`;
      document.getElementById('phone-s2-name').textContent = msg.cardName;
      document.getElementById('phone-timer-pill').classList.remove('hidden');
      document.getElementById('phone-timer-val').textContent = msg.timeLeft;
      this.renderStep2Starters(msg.cardName);
      this.showView('phone-view-step2');
    }
    if (msg.type === 'phase_step3') {
      hideReconnect();
      vibrateMobile([120, 60, 120]);
      const bridge = WITCH_CARDS.find(w => w.id === msg.bridgeId) || WITCH_CARDS[0];
      this.currentStep3Bridge = bridge;
      document.getElementById('phone-s3-emojis').textContent = `${msg.emojis[0]} ${msg.emojis[1]}`;
      document.getElementById('phone-s3-name').textContent = msg.cardName;
      document.getElementById('phone-s3-start').textContent = cleanStartText(msg.startText);
      document.getElementById('phone-s3-bridge-icon').textContent = bridge.icon || '✨';
      document.getElementById('phone-s3-bridge-title').textContent = bridge.title;
      document.getElementById('phone-s3-bridge-word').textContent = formatBridgeWord(bridge.word);
      const endInput = document.getElementById('input-end-text');
      endInput.value = '';
      endInput.placeholder = `Ex: ${bridge.placeholder || 'algo inesperado acontece'}`;
      this.updateStep3LivePreview();
      document.getElementById('phone-timer-pill').classList.remove('hidden');
      document.getElementById('phone-timer-val').textContent = msg.timeLeft;
      this.renderSealSelector();
      this.showView('phone-view-step3');
    }
    if (msg.type === 'phase_wait') {
      hideReconnect();
      document.getElementById('phone-timer-pill').classList.add('hidden');
      document.getElementById('phone-reaction-bar')?.classList.toggle('hidden', !msg.allowReactions);
      const leaderControls = document.getElementById('phone-leader-reveal-controls');
      if (leaderControls) leaderControls.classList.toggle('hidden', !msg.showRevealControls);
      const pauseBtn = document.getElementById('btn-phone-reveal-pause');
      if (pauseBtn) pauseBtn.textContent = msg.autoRevealPaused ? '▶️ Retomar' : '⏸️ Pausar';
      document.getElementById('phone-wait-title').textContent = msg.title || 'Olhe para a TV!';
      document.getElementById('phone-wait-sub').textContent = msg.sub || '';
      this.showView('phone-view-wait');
    }
    if (msg.type === 'reveal_control_state') {
      const pauseBtn = document.getElementById('btn-phone-reveal-pause');
      if (pauseBtn) pauseBtn.textContent = msg.paused ? '▶️ Retomar' : '⏸️ Pausar';
    }
    if (msg.type === 'phase_vote') {
      hideReconnect();
      this.lastReadings = msg.readings;
      this.selectedVoteIdx = null;
      vibrateMobile(140);
      document.getElementById('phone-timer-pill').classList.add('hidden');
      const btnConfirm = document.getElementById('btn-confirm-vote');
      btnConfirm.disabled = true;
      btnConfirm.textContent = '🗳️ Confirmar Voto';
      const list = document.getElementById('phone-vote-list');
      list.innerHTML = '';
      const hasOtherOption = msg.readings.some(r => r.endAuthorIdx !== msg.myIdx && r.startAuthorIdx !== msg.myIdx);
      msg.readings.forEach(r => {
        const isEndMine = r.endAuthorIdx === msg.myIdx;
        const isStartMine = r.startAuthorIdx === msg.myIdx;
        const isMine = isEndMine || (hasOtherOption && isStartMine);
        const seal = DESTINY_SEALS.find(s => s.id === r.sealId) || DESTINY_SEALS[0];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = isMine;
        btn.setAttribute('aria-pressed', 'false');
        btn.className = `text-left rounded-2xl p-4 border ${isMine ? 'bg-[#101322] border-amber-500/15 opacity-50 cursor-not-allowed' : 'xilo-card-tarot hover:border-amber-300 cursor-pointer active:scale-[0.98]'}`;
        const lockLabel = isEndMine ? '🔒 Você fechou esta profecia' : '🔒 Você iniciou esta profecia';
        btn.innerHTML = `<div class="flex justify-between items-center text-xs font-mono-code text-amber-300"><span class="truncate">${escapeHtml(r.targetName)}</span><span class="text-lg">${r.emojis[0]}${r.emojis[1]} ${seal.icon}</span></div><p class="text-xs italic text-[#f4ecd8]/65 mb-1.5">“${escapeHtml(r.question)}”</p><p class="font-serif-drama text-sm text-[#f4ecd8] leading-snug">“${formatStartHtmlWithCardName(cleanStartText(r.startText), r.cardName, 'text-amber-300 font-bold')} <strong class="text-amber-300">${escapeHtml(formatBridgeWord(r.bridge.word))}</strong> ${escapeHtml(r.endText)}”</p>${isMine ? `<div class="text-[11px] font-mono-code text-amber-400/75 mt-2">${lockLabel}</div>` : ''}`;
        if (!isMine) {
          btn.onclick = () => {
            vibrateMobile(30);
            list.querySelectorAll('button').forEach(b => {
              b.classList.remove('vote-selected');
              b.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('vote-selected');
            btn.setAttribute('aria-pressed', 'true');
            this.selectedVoteIdx = r.idx;
            btnConfirm.disabled = false;
            btnConfirm.textContent = `🗳️ Confirmar voto em ${r.targetName}`;
          };
        }
        list.appendChild(btn);
      });
      this.showView('phone-view-vote');
    }
    if (msg.type === 'phase_gallery') {
      hideReconnect();
      const readings = msg.readings || applyVotesDelta(this.lastReadings, msg.votes);
      this.lastReadings = readings;
      vibrateMobile(100);
      document.getElementById('phone-timer-pill').classList.add('hidden');
      const maxVotes = Math.max(0, ...readings.map(item => Number(item.votes) || 0));
      const list = document.getElementById('phone-gallery-list');
      list.innerHTML = '';
      readings.forEach(r => {
        const seal = DESTINY_SEALS.find(s => s.id === r.sealId) || DESTINY_SEALS[0];
        const isWinner = maxVotes > 0 && r.votes === maxVotes;
        const isMineTarget = r.targetIdx === this.playerIdx;
        const badges = [];
        if (isWinner) badges.push('<span class="px-2 py-0.5 rounded-full gallery-badge-winner border text-amber-200 text-[10px] font-mono-code">🏆 Vencedora</span>');
        if (isMineTarget) badges.push('<span class="px-2 py-0.5 rounded-full gallery-badge-mine border text-[10px] font-mono-code">✨ Sua Sorte</span>');
        const card = document.createElement('div');
        card.className = `xilo-card-tarot rounded-xl p-4 ${isWinner ? 'border-amber-400' : ''}`;
        card.innerHTML = `<div class="flex justify-between items-center text-xs font-mono-code text-amber-300"><span>Sorte de ${escapeHtml(r.targetName)}</span><span class="text-lg">${r.emojis[0]}${r.emojis[1]} ${seal.icon}</span></div>${badges.length ? `<div class="flex flex-wrap gap-1.5 gallery-badges-row">${badges.join('')}</div>` : ''}<p class="text-xs italic text-[#f4ecd8]/70 mb-1">“${escapeHtml(r.question)}”</p><p class="font-serif-drama text-sm text-[#f4ecd8] mb-3">“${formatStartHtmlWithCardName(cleanStartText(r.startText), r.cardName, 'text-amber-300 font-bold')} <strong class="text-amber-300">${escapeHtml(formatBridgeWord(r.bridge.word))}</strong> ${escapeHtml(r.endText)}”</p>`;
        const btn = document.createElement('button');
        btn.className = 'btn-gold w-full py-2.5 rounded-xl text-xs font-mono-code touch-target cursor-pointer';
        btn.textContent = '📤 Compartilhar / Salvar Story (9:16)';
        btn.onclick = async () => {
          try {
            const { shareOrDownloadStoryCard } = await import('./story-card.js');
            await shareOrDownloadStoryCard({ ...r, isWinner });
          } catch (e) {
            showToast('Não foi possível gerar a carta agora.');
          }
        };
        card.appendChild(btn);
        list.appendChild(card);
      });
      const leaderNewRound = document.getElementById('phone-leader-new-round-wrap');
      if (leaderNewRound) {
        const showNewRound = 'canStartNewRound' in msg ? Boolean(msg.canStartNewRound) : this.playerIdx === 0;
        leaderNewRound.classList.toggle('hidden', !showNewRound);
      }
      this.showView('phone-view-gallery');
    }
  }
};
