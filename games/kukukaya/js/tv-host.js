import {
  WITCH_CARDS,
  DESTINY_SEALS,
  SECRET_QUESTIONS,
  BOT_NAMES,
  BOT_CARD_NAMES,
  BOT_STARTS,
  BOT_ENDS,
  STEP_DURATION
} from './data.js';
import { SoundFX } from './sound.js';
import {
  showToast,
  randomItem,
  generateRoomCode,
  drawTwoRealmEmojis,
  escapeHtml,
  isEmbeddedOrLocal,
  getPublicInviteUrl,
  loadScriptOnce,
  Typewriter,
  cleanStartText,
  cleanEndText,
  formatBridgeWord,
  formatBotStart,
  formatStartHtmlWithCardName,
  buildRoundDeck,
  assignScoreboardTitles,
  ensureEndPunctuation,
  peerErrorMessage,
  PEER_ICE_SERVERS
} from './utils.js';
import { parseClientMessage, MIN_PLAYERS, MAX_PLAYERS } from './protocol.js';
import { trackEvent, TELEMETRY_EVENTS } from './telemetry.js';

const VALID_SEAL_IDS = DESTINY_SEALS.map(s => s.id);

export const TV = {
  peer: null,
  peerReconnectAttempts: 0,
  peerReconnectTimer: null,
  peerReconnectBaseMs: 1500,
  roomCode: '',
  round: 1,
  phase: 'lobby',
  phaseStartedAt: 0,
  transitionPending: false,
  minWritingPhaseMs: 3500,
  players: [],
  cards: [],
  timer: null,
  timeLeft: 0,
  revealCardIdx: 0,
  revealTempo: 0, // 0=abertura, 1=Presságio, 2=Bruxa, 3=Destino
  autoReveal: true,
  autoRevealTimer: null,
  revealPauseDeadline: 0,
  revealRemainingMs: 0,
  revealReactionExtensions: 0,
  revealCadence: {
    openingMs: 4000,
    card1BreathMs: 3000,
    card2BreathMs: 3000,
    card3PauseMs: 10000,
    reactionExtendMs: 3000,
    maxReactionExtensions: 2
  },
  phaseController: null,

  startHost() {
    clearInterval(this.timer);
    this.timer = null;
    clearTimeout(this.autoRevealTimer);
    clearTimeout(this.peerReconnectTimer);
    this.resetRevealProgressBar(0);
    try { this.peer?.destroy(); } catch (e) {}
    this.peer = null;
    this.players = [];
    this.cards = [];
    this.round = 0;
    this.unavailableIdAttempts = 0;

    if (window.KukukayaState) {
      this.phaseController = new window.KukukayaState.TvPhaseController({
        lobby: 'tv-view-lobby',
        step1: 'tv-view-writing',
        step2: 'tv-view-writing',
        step3: 'tv-view-writing',
        reveal: 'tv-view-reveal',
        voting: 'tv-view-voting',
        results: 'tv-view-results'
      });
      this.phaseController.onChange = (phase) => { this.phase = phase; };
    }

    this.setPhase('lobby');
    this.showTvView('tv-view-lobby');

    SoundFX.init();
    document.getElementById('screen-landing').classList.add('hidden');
    document.getElementById('screen-tv').classList.remove('hidden');

    this.roomCode = generateRoomCode();
    document.getElementById('tv-room-code-header').textContent = this.roomCode;
    document.getElementById('tv-room-code-big').textContent = this.roomCode;

    // Mostra botão de configurar link apenas se estiver em iframe (Google Sites) ou file://
    if (isEmbeddedOrLocal()) {
      document.getElementById('btn-config-url').classList.remove('hidden');
    }

    this.renderQRCode();
    this.renderLobbySlots();
    this.initPeer();
    trackEvent(TELEMETRY_EVENTS.ROOM_CREATED, { embedded: isEmbeddedOrLocal() });
    document.getElementById('btn-fill-bots')?.focus({ preventScroll: true });
  },

  initPeer() {
    const statusEl = document.getElementById('tv-peer-status');
    clearTimeout(this.peerReconnectTimer);
    this.peerReconnectAttempts = 0;
    statusEl.textContent = 'Conectando à rede PeerJS...';

    if (typeof Peer === 'undefined') {
      loadScriptOnce('./vendor/peerjs.min.js')
        .then(() => {
          if (typeof Peer === 'undefined') {
            statusEl.textContent = 'Erro ao carregar a conexão P2P local. Recarregue a página.';
            return;
          }
          this.initPeer();
        })
        .catch(() => {
          statusEl.textContent = 'Erro ao carregar a conexão P2P local. Recarregue a página.';
        });
      return;
    }

    try {
      this.peer = new Peer('kukukaya-' + this.roomCode, {
        debug: 1,
        config: { iceServers: PEER_ICE_SERVERS }
      });
    } catch (e) {
      statusEl.textContent = 'Erro ao iniciar a conexão P2P. Recarregue a página.';
      return;
    }

    this.peer.on('open', () => {
      this.peerReconnectAttempts = 0;
      this.unavailableIdAttempts = 0;
      clearTimeout(this.peerReconnectTimer);
      statusEl.textContent = '● Portal P2P ativo! Aguardando celulares...';
    });

    this.peer.on('disconnected', () => {
      if (!this.peer || this.peer.destroyed) return;
      if (this.peerReconnectAttempts >= 5) {
        statusEl.textContent = peerErrorMessage('disconnected');
        return;
      }
      this.peerReconnectAttempts += 1;
      statusEl.textContent = 'Reconectando portal P2P...';
      clearTimeout(this.peerReconnectTimer);
      const delayMs = Math.min(10000, this.peerReconnectBaseMs * this.peerReconnectAttempts);
      this.peerReconnectTimer = setTimeout(() => {
        if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
          try { this.peer.reconnect(); } catch (e) {}
        }
      }, delayMs);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        try { this.peer?.destroy(); } catch (e) {}
        this.peer = null;
        if (this.phase === 'lobby' && (this.unavailableIdAttempts || 0) < 3) {
          this.unavailableIdAttempts = (this.unavailableIdAttempts || 0) + 1;
          this.roomCode = generateRoomCode();
          document.getElementById('tv-room-code-header').textContent = this.roomCode;
          document.getElementById('tv-room-code-big').textContent = this.roomCode;
          this.renderQRCode();
          this.initPeer();
        } else {
          statusEl.textContent = peerErrorMessage(err?.type);
        }
      } else {
        statusEl.textContent = peerErrorMessage(err?.type);
      }
    });

    this.peer.on('connection', (conn) => {
      conn.on('error', () => {});
      conn.on('data', (msg) => this.handlePlayerMessage(conn, msg));
      conn.on('close', () => {
        const idx = this.players.findIndex(pl => !pl.isBot && pl.conn === conn);
        if (idx < 0) return;
        const p = this.players[idx];
        if (this.phase === 'lobby') {
          this.players.splice(idx, 1);
          this.players.forEach((pl, newIdx) => {
            if (!pl.isBot) {
              this.sendToPlayer(pl, {
                type: 'joined',
                playerIdx: newIdx,
                name: pl.name,
                isLeader: newIdx === this.getLeaderIdx(),
                roomCode: this.roomCode
              });
            }
          });
          this.renderLobbySlots();
          this.notifyLobbyReady(true);
          showToast(`${p.name} saiu da mesa.`);
        } else {
          showToast(`${p.name} desconectou momentaneamente.`);
        }
      });
    });
  },

  async renderQRCode() {
    const seq = (this._qrRenderSeq = (this._qrRenderSeq || 0) + 1);
    const qrContainer = document.getElementById('tv-qrcode');
    qrContainer.innerHTML = '';
    const inviteUrl = getPublicInviteUrl(this.roomCode);

    const hintEl = document.getElementById('tv-qr-hint');
    hintEl.textContent = inviteUrl;

    try {
      if (typeof window.QRCode !== 'function') {
        await loadScriptOnce('./vendor/qrcode.min.js');
      }
      if (seq !== this._qrRenderSeq) return;
      qrContainer.innerHTML = '';
      new window.QRCode(qrContainer, {
        text: inviteUrl,
        width: 192,
        height: 192,
        colorDark: '#090b14',
        colorLight: '#f4ecd8',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } catch (e) {
      if (seq !== this._qrRenderSeq) return;
      qrContainer.innerHTML = `<p class="text-xs text-amber-300">Código: ${escapeHtml(this.roomCode)}</p>`;
    }
  },

  safeSend(conn, payload) {
    if (!conn) return;
    if (conn.open) {
      try { conn.send(payload); } catch (e) {}
    } else if (typeof conn.once === 'function') {
      conn.once('open', () => {
        try { conn.send(payload); } catch (e) {}
      });
    }
  },

  sendToPlayer(player, payload) {
    if (player && !player.isBot && player.conn) {
      this.safeSend(player.conn, payload);
    }
  },

  getLeaderIdx() {
    const firstHuman = this.players.findIndex(p => !p.isBot);
    return firstHuman >= 0 ? firstHuman : 0;
  },

  broadcast(payload) {
    this.players.forEach(p => this.sendToPlayer(p, payload));
  },

  handlePlayerMessage(conn, rawMsg) {
    const msg = parseClientMessage(rawMsg, VALID_SEAL_IDS);
    if (!msg) return;

    const senderIdx = this.players.findIndex(p => p.conn === conn);

    if (msg.type === 'join') {
      const cleanName = msg.name;
      const existing = this.players.find(p => !p.isBot && p.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        const samePeer = existing.id === conn.peer || (msg.reconnectId && existing.reconnectId === msg.reconnectId);
        const oldConnAlive = existing.conn && existing.conn.open && existing.conn.peerConnection?.connectionState !== 'closed' && existing.conn.peerConnection?.iceConnectionState !== 'disconnected';
        if (existing.conn && existing.conn !== conn && oldConnAlive && !samePeer) {
          this.safeSend(conn, { type: 'error', message: 'Nome já está em uso na sala!' });
          return;
        }
        if (existing.conn && existing.conn !== conn) {
          try { existing.conn.close(); } catch (e) {}
        }
        existing.id = conn.peer;
        existing.conn = conn;
        if (msg.reconnectId) existing.reconnectId = msg.reconnectId;
        const idx = this.players.indexOf(existing);
        this.sendToPlayer(existing, {
          type: 'joined',
          playerIdx: idx,
          name: existing.name,
          isLeader: idx === this.getLeaderIdx(),
          roomCode: this.roomCode
        });
        showToast(`${existing.name} reconectou à mesa!`);
        this.syncSinglePlayer(idx);
        return;
      }

      if (this.phase !== 'lobby') {
        this.safeSend(conn, { type: 'error', message: 'A partida já começou!' });
        return;
      }

      if (this.players.length >= MAX_PLAYERS) {
        this.safeSend(conn, { type: 'error', message: `A mesa já está cheia (${MAX_PLAYERS} jogadores).` });
        return;
      }

      const newPlayer = {
        id: conn.peer,
        name: cleanName,
        isBot: false,
        conn,
        score: 0,
        question: '',
        submitted: false
      };
      this.players.push(newPlayer);
      const idx = this.players.length - 1;

      SoundFX.playCardFlip();
      this.sendToPlayer(newPlayer, {
        type: 'joined',
        playerIdx: idx,
        name: newPlayer.name,
        isLeader: idx === this.getLeaderIdx(),
        roomCode: this.roomCode
      });

      this.renderLobbySlots();
      this.notifyLobbyReady();
    }

    if (msg.type === 'host_start_from_phone') {
      if (senderIdx === this.getLeaderIdx() && this.players.length >= MIN_PLAYERS && this.phase === 'lobby') {
        this.startRound();
      }
    }

    if (msg.type === 'submit_step1' && this.phase === 'step1') {
      const p = this.players[senderIdx];
      if (senderIdx < 0 || !p || p.submitted) return;
      this.cards[senderIdx].cardName = (msg.cardName || '').trim() || randomItem(BOT_CARD_NAMES);
      p.question = (msg.question || '').trim() || randomItem(SECRET_QUESTIONS);
      p.submitted = true;
      SoundFX.playCardFlip();
      this.updateWritingStatusUI();
      this.checkAllSubmitted(() => this.startStep2());
    }

    if (msg.type === 'submit_step2' && this.phase === 'step2') {
      const p = this.players[senderIdx];
      const cardIdx = this.cards.findIndex(c => c.startAuthorIdx === senderIdx);
      if (senderIdx < 0 || !p || p.submitted || cardIdx < 0) return;
      const card = this.cards[cardIdx];
      card.startText = cleanStartText(msg.startText) || formatBotStart(randomItem(BOT_STARTS), card.cardName);
      p.submitted = true;
      SoundFX.playCardFlip();
      this.updateWritingStatusUI();
      this.checkAllSubmitted(() => this.startStep3());
    }

    if (msg.type === 'submit_step3' && this.phase === 'step3') {
      const p = this.players[senderIdx];
      const cardIdx = this.cards.findIndex(c => c.endAuthorIdx === senderIdx);
      if (senderIdx < 0 || !p || p.submitted || cardIdx < 0) return;
      this.cards[cardIdx].endText = cleanEndText(msg.endText, this.cards[cardIdx].bridge.word) || randomItem(BOT_ENDS);
      if (msg.sealId && DESTINY_SEALS.some(s => s.id === msg.sealId)) {
        this.cards[cardIdx].sealId = msg.sealId;
      }
      p.submitted = true;
      SoundFX.playCardFlip();
      this.updateWritingStatusUI();
      this.checkAllSubmitted(() => this.startRevealPhase());
    }

    if (msg.type === 'submit_vote' && this.phase === 'voting') {
      const p = this.players[senderIdx];
      if (senderIdx < 0 || !p || p.submitted) return;
      const votedCard = this.cards[msg.cardIdx];
      const hasOtherOption = this.cards.some(c => c.endAuthorIdx !== senderIdx && c.startAuthorIdx !== senderIdx);
      if (votedCard && votedCard.endAuthorIdx !== senderIdx && (!hasOtherOption || votedCard.startAuthorIdx !== senderIdx)) {
        votedCard.votes += 1;
        p.submitted = true;
        SoundFX.playCardFlip();
        const totalVotes = this.players.filter(pl => pl.submitted).length;
        document.getElementById('tv-votes-count').textContent = totalVotes;
        this.checkAllSubmitted(() => this.finishVoting());
      }
    }

    if (msg.type === 'send_reaction' && this.phase === 'reveal') {
      const p = this.players[senderIdx];
      if (senderIdx < 0 || !p) return;
      const now = Date.now();
      if (p.lastReactionAt && now - p.lastReactionAt < 450) return;
      p.lastReactionAt = now;
      this.spawnTvReaction(msg.emoji, p.name);
      this.extendRevealPauseForReaction();
    }

    if (msg.type === 'host_reveal_control') {
      if (senderIdx !== 0 || this.phase !== 'reveal') return;
      if (msg.action === 'toggle_pause') this.toggleAutoReveal();
      else if (msg.action === 'next') this.advanceReveal();
    }

    if (msg.type === 'host_new_round_from_phone') {
      if (senderIdx !== 0 || this.phase !== 'results') return;
      this.newRound();
    }
  },

  spawnTvReaction(emoji, senderName) {
    const layer = document.getElementById('tv-reactions-layer');
    if (!layer) return;
    while (layer.children.length >= 14) {
      layer.firstChild?.remove?.();
    }
    const bubble = document.createElement('div');
    bubble.className = 'tv-reaction-bubble';
    const isLeftLane = Math.random() < 0.5;
    const offset = isLeftLane ? 4 + Math.random() * 12 : 78 + Math.random() * 12;
    bubble.style.left = `${offset.toFixed(1)}%`;

    const emojiSpan = document.createElement('span');
    emojiSpan.className = 'text-xl leading-none';
    emojiSpan.textContent = emoji;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'truncate reaction-sender-name text-amber-200';
    nameSpan.textContent = senderName;

    bubble.appendChild(emojiSpan);
    bubble.appendChild(nameSpan);
    layer.appendChild(bubble);

    setTimeout(() => bubble.remove?.(), 1900);
  },

  syncSinglePlayer(idx) {
    const p = this.players[idx];
    if (!p || p.isBot) return;
    if (this.phase === 'lobby') this.notifyLobbyReady(true);
    else if (this.phase === 'step1' && !p.submitted)
      this.sendToPlayer(p, { type: 'phase_step1', emojis: this.cards[idx].emojis, timeLeft: this.timeLeft });
    else if (this.phase === 'step2' && !p.submitted) {
      const c = this.cards.find(card => card.startAuthorIdx === idx);
      if (c) this.sendToPlayer(p, { type: 'phase_step2', emojis: c.emojis, cardName: c.cardName, timeLeft: this.timeLeft });
    } else if (this.phase === 'step3' && !p.submitted) {
      const c = this.cards.find(card => card.endAuthorIdx === idx);
      if (c) this.sendToPlayer(p, { type: 'phase_step3', emojis: c.emojis, cardName: c.cardName, startText: c.startText, bridgeId: c.bridge.id, timeLeft: this.timeLeft });
    } else if (this.phase === 'reveal')
      this.sendToPlayer(p, {
        type: 'phase_wait',
        title: 'Olhe para a TV!',
        sub: 'A Bruxa está virando as cartas!',
        allowReactions: true,
        showRevealControls: idx === 0,
        autoRevealPaused: !this.autoReveal
      });
    else if (this.phase === 'voting' && !p.submitted)
      this.sendToPlayer(p, { type: 'phase_vote', readings: this.getReadingsPayload(), myIdx: idx });
    else if (this.phase === 'results')
      this.sendToPlayer(p, { type: 'phase_gallery', readings: this.getReadingsPayload(), canStartNewRound: idx === this.getLeaderIdx() });
  },

  fillWithBots() {
    SoundFX.init();
    let botIdx = 0;
    while (this.players.length < MIN_PLAYERS) {
      const name = BOT_NAMES[botIdx % BOT_NAMES.length];
      botIdx++;
      if (this.players.some(p => p.name.startsWith(name))) continue;
      this.players.push({ id: 'bot-' + Math.random().toString(36).slice(2, 7), name: name + ' (Bot)', isBot: true, conn: null, score: 0, question: '', submitted: false });
    }
    this.renderLobbySlots();
    this.notifyLobbyReady();
    showToast(`Círculo pronto com ${this.players.length} participantes! Hora do ritual.`);
  },

  removePlayerFromLobby(idx) {
    if (this.phase !== 'lobby' || idx < 0 || idx >= this.players.length) return;
    const [removed] = this.players.splice(idx, 1);
    if (!removed.isBot && removed.conn) {
      this.sendToPlayer(removed, {
        type: 'error',
        message: 'Você foi removido da mesa pelo anfitrião.'
      });
      try { removed.conn.close?.(); } catch (e) {}
    }
    this.players.forEach((pl, newIdx) => {
      if (!pl.isBot) {
        this.sendToPlayer(pl, {
          type: 'joined',
          playerIdx: newIdx,
          name: pl.name,
          isLeader: newIdx === this.getLeaderIdx(),
          roomCode: this.roomCode
        });
      }
    });
    this.renderLobbySlots();
    this.notifyLobbyReady(true);
    showToast(`${removed.name} saiu da mesa.`);
  },

  renderLobbySlots() {
    const container = document.getElementById('tv-lobby-slots');
    container.innerHTML = '';
    const slotCount = Math.min(MAX_PLAYERS, Math.max(4, this.players.length + (this.players.length < MAX_PLAYERS ? 1 : 0)));
    for (let i = 0; i < slotCount; i++) {
      const p = this.players[i];
      const div = document.createElement('div');
      if (p) {
        div.className = 'xilo-card-tarot rounded-xl p-4 text-center anim-fade';
        div.innerHTML = `<div class="text-3xl mb-2">${p.isBot ? '🤖' : '🧙'}</div><div class="font-serif-drama font-bold text-amber-300 text-sm truncate">${escapeHtml(p.name)}</div><div class="text-[10px] font-mono-code text-emerald-400 uppercase mt-1">Conectado</div>`;
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'lobby-remove-btn';
        removeBtn.textContent = '✕ Remover';
        removeBtn.setAttribute('aria-label', `Remover ${p.name}`);
        removeBtn.onclick = () => this.removePlayerFromLobby(i);
        div.appendChild(removeBtn);
      } else {
        div.className = 'rounded-xl border-2 border-dashed border-amber-500/25 bg-[#111527]/50 p-4 text-center flex flex-col items-center justify-center min-h-[122px]';
        div.innerHTML = `<div class="text-2xl opacity-30 mb-1">✦</div><div class="text-xs font-mono-code text-[#f4ecd8]/40">Lugar ${i + 1}</div>`;
      }
      container.appendChild(div);
    }
    const count = this.players.length;
    const btnStart = document.getElementById('btn-start-ritual');
    btnStart.textContent = count < MIN_PLAYERS
      ? `🕯️ Começar Ritual (${count}/${MIN_PLAYERS} mín.)`
      : `🕯️ Começar Ritual (${count}/${MAX_PLAYERS})`;
    btnStart.disabled = count < MIN_PLAYERS;
    const btnFillBots = document.getElementById('btn-fill-bots');
    if (btnFillBots) {
      const hideBots = count >= MIN_PLAYERS;
      btnFillBots.disabled = hideBots;
      btnFillBots.classList.toggle('hidden', hideBots);
      btnFillBots.textContent = count === 2
        ? '🤖 Adicionar 1 Bot (Fechar Mesa de 3)'
        : '🤖 Completar com Bots (Mín. 3)';
    }
    if (count === MIN_PLAYERS && this.phase === 'lobby') btnStart?.focus();
  },

  notifyLobbyReady(force = false) {
    const count = this.players.length;
    const playerNames = this.players.map(pl => pl.name);
    const namesKey = playerNames.join('|');
    this.players.forEach((p, idx) => {
      const canStart = idx === 0 && count >= MIN_PLAYERS;
      const stateKey = `${count}:${canStart}:${namesKey}`;
      if (!force && p._lastLobbyKey === stateKey) return;
      p._lastLobbyKey = stateKey;
      this.sendToPlayer(p, { type: 'lobby_update', count, canStart, players: playerNames });
    });
  },

  showTvView(viewId) {
    ['tv-view-lobby', 'tv-view-writing', 'tv-view-reveal', 'tv-view-voting', 'tv-view-results'].forEach(id => {
      document.getElementById(id).classList.add('hidden');
    });
    document.getElementById(viewId).classList.remove('hidden');
  },

  updateWritingStatusUI() {
    const container = document.getElementById('tv-writing-status');
    container.innerHTML = '';
    this.players.forEach(p => {
      const div = document.createElement('div');
      div.className = `rounded-xl p-4 border ${p.submitted ? 'bg-emerald-950/40 border-emerald-400/60' : 'bg-[#121629] border-amber-500/25'}`;
      div.innerHTML = `<div class="text-2xl mb-1">${p.submitted ? '✅' : '✍️'}</div><div class="font-serif-drama font-bold text-sm truncate text-[#f4ecd8]">${escapeHtml(p.name)}</div><div class="text-[11px] font-mono-code mt-1 ${p.submitted ? 'text-emerald-300' : 'text-amber-300/70'}">${p.submitted ? 'Pronto!' : 'Escrevendo...'}</div>`;
      container.appendChild(div);
    });
  },

  startTimer(seconds, onExpire) {
    clearInterval(this.timer);
    this.timeLeft = seconds;
    const el = document.getElementById('tv-timer-display');
    el.textContent = this.timeLeft;

    this.timer = setInterval(() => {
      this.timeLeft--;
      const safeLeft = Math.max(0, this.timeLeft);
      el.textContent = safeLeft;
      if (this.timeLeft <= 5 && this.timeLeft > 0) SoundFX.playTick();
      if (this.timeLeft % 3 === 0 || this.timeLeft <= 5) {
        this.players.forEach(p => {
          if (!p.submitted) this.sendToPlayer(p, { type: 'timer_sync', timeLeft: safeLeft });
        });
      }
      if (this.timeLeft <= 0) {
        clearInterval(this.timer);
        onExpire();
      }
    }, 1000);
  },

  checkAllSubmitted(nextFn) {
    if (this.players.every(p => p.submitted) && !this.transitionPending) {
      this.transitionPending = true;
      clearInterval(this.timer);
      const elapsed = Date.now() - this.phaseStartedAt;
      const remaining = Math.max(600, this.minWritingPhaseMs - elapsed);
      setTimeout(nextFn, remaining);
    }
  },

  setPhase(nextPhase) {
    if (this.phaseController) {
      this.phaseController.setPhase(nextPhase);
    } else {
      this.phase = nextPhase;
      this.showTvView(nextPhase === 'lobby' ? 'tv-view-lobby'
        : nextPhase === 'reveal' ? 'tv-view-reveal'
        : nextPhase === 'voting' ? 'tv-view-voting'
        : nextPhase === 'results' ? 'tv-view-results'
        : 'tv-view-writing');
    }
    this.updateAutoRevealButton();
  },

  /* --- PASSO 1 --- */
  startRound() {
    SoundFX.init();
    SoundFX.playDrum(95);
    this.setPhase('step1');
    this.phaseStartedAt = Date.now();
    this.transitionPending = false;
    document.getElementById('tv-round-badge').textContent = `Rodada ${this.round} • Mesa da Bruxa`;

    this.cards = buildRoundDeck(this.players.length, WITCH_CARDS, DESTINY_SEALS, drawTwoRealmEmojis);
    trackEvent(TELEMETRY_EVENTS.ROUND_STARTED, {
      round: this.round,
      playerCount: this.players.length,
      botCount: this.players.filter(p => p.isBot).length
    });

    this.players.forEach(p => { p.submitted = false; p.question = ''; });

    document.getElementById('tv-step-tag').textContent = 'Passo 1 de 4';
    document.getElementById('tv-step-title').textContent = 'O Presságio';
    document.getElementById('tv-step-desc').textContent =
      'No celular: batize sua carta de tarô e faça sua Pergunta Secreta à Bruxa.';
    this.updateWritingStatusUI();

    this.players.forEach((p, idx) => {
      if (p.isBot) {
        setTimeout(() => {
          if (this.phase !== 'step1' || p.submitted) return;
          this.cards[idx].cardName = BOT_CARD_NAMES[(idx + this.round * 2) % BOT_CARD_NAMES.length];
          p.question = randomItem(SECRET_QUESTIONS);
          p.submitted = true;
          this.updateWritingStatusUI();
          this.checkAllSubmitted(() => this.startStep2());
        }, 850 + idx * 380);
      } else {
        this.sendToPlayer(p, {
          type: 'phase_step1',
          emojis: this.cards[idx].emojis,
          timeLeft: STEP_DURATION
        });
      }
    });

    this.startTimer(STEP_DURATION, () => {
      this.players.forEach((p, idx) => {
        if (!p.submitted) {
          this.cards[idx].cardName = randomItem(BOT_CARD_NAMES);
          p.question = randomItem(SECRET_QUESTIONS);
          p.submitted = true;
        }
      });
      showToast('Tempo esgotado! A Bruxa completou as cartas pendentes.');
      this.startStep2();
    });
  },

  /* --- PASSO 2 --- */
  startStep2() {
    SoundFX.playDrum(100);
    this.setPhase('step2');
    this.phaseStartedAt = Date.now();
    this.transitionPending = false;
    this.players.forEach(p => { p.submitted = false; });

    document.getElementById('tv-step-tag').textContent = 'Passo 2 de 4';
    document.getElementById('tv-step-title').textContent = 'O Início';
    document.getElementById('tv-step-desc').textContent =
      'As cartas giraram no círculo! Escreva uma frase livre sobre a carta que caiu no seu celular.';
    this.updateWritingStatusUI();

    this.players.forEach((p, idx) => {
      const c = this.cards.find(card => card.startAuthorIdx === idx);
      if (!c) return;
      if (p.isBot) {
        setTimeout(() => {
          if (this.phase !== 'step2' || p.submitted) return;
          c.startText = formatBotStart(BOT_STARTS[(idx + this.round) % BOT_STARTS.length], c.cardName);
          p.submitted = true;
          this.updateWritingStatusUI();
          this.checkAllSubmitted(() => this.startStep3());
        }, 850 + idx * 380);
      } else {
        this.sendToPlayer(p, {
          type: 'phase_step2',
          emojis: c.emojis,
          cardName: c.cardName,
          timeLeft: STEP_DURATION
        });
      }
    });

    this.startTimer(STEP_DURATION, () => {
      this.players.forEach((p, idx) => {
        if (!p.submitted) {
          const card = this.cards.find(c => c.startAuthorIdx === idx);
          if (card) card.startText = formatBotStart(randomItem(BOT_STARTS), card.cardName);
          p.submitted = true;
        }
      });
      showToast('Tempo esgotado! Seguindo para as Cartas da Bruxa.');
      this.startStep3();
    });
  },

  /* --- PASSO 3 --- */
  startStep3() {
    SoundFX.playDrum(92);
    this.setPhase('step3');
    this.phaseStartedAt = Date.now();
    this.transitionPending = false;
    this.players.forEach(p => { p.submitted = false; });

    document.getElementById('tv-step-tag').textContent = 'Passo 3 de 4';
    document.getElementById('tv-step-title').textContent = 'A Carta da Bruxa';
    document.getElementById('tv-step-desc').textContent =
      'A Bruxa baixou uma carta em cada profecia! Complete o desfecho e escolha o Selo do Destino.';
    this.updateWritingStatusUI();

    this.players.forEach((p, idx) => {
      const c = this.cards.find(card => card.endAuthorIdx === idx);
      if (!c) return;
      if (p.isBot) {
        setTimeout(() => {
          if (this.phase !== 'step3' || p.submitted) return;
          c.endText = BOT_ENDS[(idx + this.round * 2) % BOT_ENDS.length];
          p.submitted = true;
          this.updateWritingStatusUI();
          this.checkAllSubmitted(() => this.startRevealPhase());
        }, 900 + idx * 380);
      } else {
        this.sendToPlayer(p, {
          type: 'phase_step3',
          emojis: c.emojis,
          cardName: c.cardName,
          startText: c.startText,
          bridgeId: c.bridge.id,
          timeLeft: STEP_DURATION
        });
      }
    });

    this.startTimer(STEP_DURATION, () => {
      this.players.forEach((p, idx) => {
        if (!p.submitted) {
          const c = this.cards.find(card => card.endAuthorIdx === idx);
          if (c) c.endText = randomItem(BOT_ENDS);
          p.submitted = true;
        }
      });
      showToast('Tempo esgotado! Hora da revelação das três cartas!');
      this.startRevealPhase();
    });
  },

  /* --- PASSO 4: MESA DA BRUXA (3 CARTAS 2:3 + DIGITAÇÃO UNIFICADA) --- */
  updateAutoRevealButton() {
    const autoBtn = document.getElementById('btn-reveal-auto');
    if (autoBtn) {
      autoBtn.classList.toggle('hidden', this.phase !== 'reveal');
      autoBtn.textContent = this.autoReveal ? '⏸️ Pausar Show' : '▶️ Retomar Show';
      autoBtn.classList.toggle('btn-gold', !this.autoReveal);
      autoBtn.classList.toggle('btn-ghost', this.autoReveal);
    }
    const nextBtn = document.getElementById('btn-reveal-next');
    if (nextBtn) {
      nextBtn.classList.toggle('hidden', this.autoReveal || this.phase !== 'reveal');
    }
    if (this.players[0]) {
      this.sendToPlayer(this.players[0], { type: 'reveal_control_state', paused: !this.autoReveal });
    }
  },

  calcRevealReadDelayMs(baseMs, text = '', perCharMs = 55, maxExtraMs = 9000) {
    if (baseMs < 500) return baseMs;
    const len = String(text || '').trim().length;
    return baseMs + Math.min(maxExtraMs, len * perCharMs);
  },

  resetRevealProgressBar(durationMs = 0) {
    const wrap = document.getElementById('tv-reveal-progress-wrap');
    const bar = document.getElementById('tv-reveal-progress-bar');
    if (!wrap || !bar) return;
    if (!durationMs || durationMs <= 0) {
      wrap.classList.add('hidden');
      bar.style.transition = 'none';
      bar.style.transform = 'scaleX(1)';
      return;
    }
    wrap.classList.remove('hidden');
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(1)';
    const startAnim = () => {
      bar.style.transition = `transform ${durationMs}ms linear`;
      bar.style.transform = 'scaleX(0)';
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(startAnim));
    } else {
      startAnim();
    }
  },

  scheduleAutoRevealStep(delayMs, showBar = false) {
    clearTimeout(this.autoRevealTimer);
    if (!this.autoReveal || this.phase !== 'reveal') {
      this.revealPauseDeadline = 0;
      this.resetRevealProgressBar(0);
      return;
    }
    this.revealRemainingMs = delayMs;
    this.revealPauseDeadline = Date.now() + delayMs;
    if (showBar) this.resetRevealProgressBar(delayMs);
    else this.resetRevealProgressBar(0);
    this.autoRevealTimer = setTimeout(() => {
      this.revealPauseDeadline = 0;
      this.revealRemainingMs = 0;
      this.advanceReveal();
    }, delayMs);
  },

  toggleAutoReveal(forceValue) {
    this.autoReveal = typeof forceValue === 'boolean' ? forceValue : !this.autoReveal;
    if (this.autoReveal) {
      if (this.phase === 'reveal') {
        if (Typewriter.timer) {
          this.resetRevealProgressBar(0);
        } else {
          const fallbackDelay = this.revealRemainingMs > 400
            ? this.revealRemainingMs
            : (this.revealTempo === 3 ? this.revealCadence.card3PauseMs : 2200);
          this.scheduleAutoRevealStep(fallbackDelay, this.revealTempo === 3);
        }
      }
    } else {
      clearTimeout(this.autoRevealTimer);
      if (this.revealPauseDeadline > 0) {
        this.revealRemainingMs = Math.max(800, this.revealPauseDeadline - Date.now());
      }
      this.revealPauseDeadline = 0;
      this.resetRevealProgressBar(0);
    }
    this.updateAutoRevealButton();
    return this.autoReveal;
  },

  extendRevealPauseForReaction() {
    if (this.phase !== 'reveal' || this.revealTempo !== 3 || !this.autoReveal || this.revealPauseDeadline <= 0) {
      return false;
    }
    const remaining = this.revealPauseDeadline - Date.now();
    if (remaining <= 4500 && this.revealReactionExtensions < this.revealCadence.maxReactionExtensions) {
      this.revealReactionExtensions += 1;
      const extendedMs = Math.max(1000, remaining) + this.revealCadence.reactionExtendMs;
      this.scheduleAutoRevealStep(extendedMs, true);
      return true;
    }
    return false;
  },

  startRevealPhase() {
    clearInterval(this.timer);
    clearTimeout(this.autoRevealTimer);
    this.setPhase('reveal');
    this.phaseStartedAt = Date.now();
    this.transitionPending = false;
    this.revealCardIdx = 0;
    this.revealTempo = 0;
    this.autoReveal = true;
    this.revealPauseDeadline = 0;
    this.revealRemainingMs = 0;
    this.revealReactionExtensions = 0;
    this.updateAutoRevealButton();

    this.players.forEach((p, idx) => {
      this.sendToPlayer(p, {
        type: 'phase_wait',
        title: 'Olhe para a TV!',
        sub: 'A Bruxa vai revelar o Presságio, a Carta da Bruxa e o Destino.',
        allowReactions: true,
        showRevealControls: idx === 0,
        autoRevealPaused: false
      });
    });

    this.renderRevealState();
    document.getElementById('btn-reveal-next')?.focus();
  },

  advanceReveal() {
    clearTimeout(this.autoRevealTimer);
    this.revealPauseDeadline = 0;
    this.revealRemainingMs = 0;
    if (this.revealTempo < 3) {
      this.revealTempo++;
      this.renderRevealState();
    } else if (this.revealCardIdx < this.cards.length - 1) {
      this.revealCardIdx++;
      this.revealTempo = 0;
      this.renderRevealState();
    } else {
      this.autoReveal = false;
      this.resetRevealProgressBar(0);
      this.updateAutoRevealButton();
      this.startVotingPhase();
    }
  },

  renderRevealState() {
    if (typeof Typewriter?.stopAndFlush === 'function') Typewriter.stopAndFlush();

    const c = this.cards[this.revealCardIdx];
    if (!c) return;

    const target = this.players[c.targetIdx];
    const creator = this.players[c.creatorIdx];
    const starter = this.players[c.startAuthorIdx];
    const ender = this.players[c.endAuthorIdx];
    const seal = DESTINY_SEALS.find(s => s.id === c.sealId) || DESTINY_SEALS[0];

    document.getElementById('tv-reveal-index').textContent = this.revealCardIdx + 1;
    const revealTotalEl = document.getElementById('tv-reveal-total');
    if (revealTotalEl) revealTotalEl.textContent = this.cards.length;
    document.getElementById('tv-reveal-target').textContent = target.name;
    document.getElementById('tv-reveal-question').textContent = `“${target.question}”`;
    const card1El = document.getElementById('card1-emojis');
    card1El.textContent = (c.emojis || []).join(' ');
    card1El.setAttribute('aria-label', `${c.emojis[0]} ${c.emojis[1]}`);
    document.getElementById('card1-title').textContent = c.cardName;

    const card2El = document.getElementById('card2-svg');
    card2El.textContent = c.bridge?.icon || '🔮';
    card2El.setAttribute('aria-label', c.bridge.title);
    document.getElementById('card2-arcana').textContent = c.bridge.title;

    const card3El = document.getElementById('card3-svg');
    card3El.textContent = seal.icon || '🌙';
    card3El.setAttribute('aria-label', seal.title);
    document.getElementById('card3-title').textContent = seal.title;

    const slot1 = document.getElementById('tarot-slot-1');
    const slot2 = document.getElementById('tarot-slot-2');
    const slot3 = document.getElementById('tarot-slot-3');
    [slot1, slot2, slot3].forEach((slot, idx) => {
      slot.classList.toggle('is-flipped', this.revealTempo >= idx + 1);
      slot.classList.toggle('just-flipped', this.revealTempo === idx + 1);
    });

    document.getElementById('interp-idle').classList.toggle('hidden', this.revealTempo > 0);
    const part1El = document.getElementById('interp-part1');
    const part2El = document.getElementById('interp-part2');
    const part3El = document.getElementById('interp-part3');
    const s1Text = `“${cleanStartText(c.startText)}`;
    const s2Text = ` ${formatBridgeWord(c.bridge.word)} `;
    const s3Text = `${ensureEndPunctuation(c.endText)}”`;

    clearTimeout(this.autoRevealTimer);
    this.revealPauseDeadline = 0;
    this.revealRemainingMs = 0;
    this.revealReactionExtensions = 0;
    this.resetRevealProgressBar(0);

    if (this.revealTempo === 0) {
      part1El.textContent = '';
      part2El.textContent = '';
      part3El.textContent = '';
      if (this.autoReveal && this.phase === 'reveal') {
        const d0 = this.calcRevealReadDelayMs(this.revealCadence.openingMs, target.question, 50, 4000);
        this.scheduleAutoRevealStep(d0, false);
      }
    } else if (this.revealTempo === 1) {
      part2El.textContent = '';
      part3El.textContent = '';
      Typewriter.typeInto(part1El, s1Text, 24, () => {
        if (this.autoReveal && this.phase === 'reveal' && this.revealTempo === 1) {
          const d1 = this.calcRevealReadDelayMs(2800, s1Text, 60, 5000);
          this.scheduleAutoRevealStep(d1, false);
        }
      }, { highlightTerm: c.cardName, highlightClass: 'font-ritual text-amber-300' });
    } else if (this.revealTempo === 2) {
      part1El.innerHTML = formatStartHtmlWithCardName(s1Text, c.cardName, 'font-ritual text-amber-300');
      part3El.textContent = '';
      Typewriter.typeInto(part2El, s2Text, 28, () => {
        if (this.autoReveal && this.phase === 'reveal' && this.revealTempo === 2) {
          const d2 = this.calcRevealReadDelayMs(2400, s2Text, 45, 2000);
          this.scheduleAutoRevealStep(d2, false);
        }
      });
    } else {
      part1El.innerHTML = formatStartHtmlWithCardName(s1Text, c.cardName, 'font-ritual text-amber-300');
      part2El.textContent = s2Text;
      Typewriter.typeInto(part3El, s3Text, 24, () => {
        if (this.autoReveal && this.phase === 'reveal' && this.revealTempo === 3) {
          const d3 = this.calcRevealReadDelayMs(7000, `${s1Text}${s2Text}${s3Text}`, 65, 11000);
          this.scheduleAutoRevealStep(d3, true);
        }
      });
    }

    const credits = document.getElementById('tv-interpretation-credits');
    if (this.revealTempo >= 3) {
      credits.textContent = `Carta: ${creator.name}  •  Início: ${starter.name}  •  Destino: ${ender.name}`;
      credits.classList.remove('hidden');
    } else {
      credits.classList.add('hidden');
    }

    document.getElementById('tv-reveal-tempo-label').textContent =
      ['Abertura da Consulta', 'Carta I • O Presságio', 'Carta II • A Bruxa', 'Carta III • O Destino'][this.revealTempo];

    const btnNext = document.getElementById('btn-reveal-next');
    btnNext.textContent = this.revealTempo === 0 ? 'Carta I — Virar o Presságio'
      : this.revealTempo === 1 ? 'Carta II — Virar a Bruxa'
      : this.revealTempo === 2 ? 'Carta III — Revelar o Destino'
      : this.revealCardIdx < this.cards.length - 1 ? '➡️ Próxima Tiragem'
      : '🗳️ Abrir Votação nos Celulares';
  },

  /* --- PASSO 5: VOTAÇÃO, PLACAR & GALERIA --- */
  getReadingsPayload() {
    return this.cards.map(c => ({
      idx: c.idx,
      emojis: c.emojis,
      cardName: c.cardName,
      startText: c.startText,
      bridge: { id: c.bridge.id, title: c.bridge.title, word: c.bridge.word, icon: c.bridge.icon || '✨' },
      endText: c.endText,
      sealId: c.sealId,
      targetIdx: c.targetIdx,
      targetName: this.players[c.targetIdx].name,
      question: this.players[c.targetIdx].question,
      creatorName: this.players[c.creatorIdx].name,
      startAuthorName: this.players[c.startAuthorIdx].name,
      endAuthorName: this.players[c.endAuthorIdx].name,
      startAuthorIdx: c.startAuthorIdx,
      endAuthorIdx: c.endAuthorIdx,
      votes: c.votes
    }));
  },

  startVotingPhase() {
    clearTimeout(this.autoRevealTimer);
    this.resetRevealProgressBar(0);
    Typewriter.stopAndFlush();
    const reactionsLayer = document.getElementById('tv-reactions-layer');
    if (reactionsLayer) reactionsLayer.innerHTML = '';
    this.setPhase('voting');
    this.phaseStartedAt = Date.now();
    this.transitionPending = false;
    this.players.forEach(p => { p.submitted = false; });
    this.cards.forEach(c => { c.votes = 0; });

    document.getElementById('tv-votes-count').textContent = '0';
    const votesTotalEl = document.getElementById('tv-votes-total');
    if (votesTotalEl) votesTotalEl.textContent = this.players.length;
    const readings = this.getReadingsPayload();

    const grid = document.getElementById('tv-voting-grid');
    grid.innerHTML = '';
    readings.forEach(r => {
      const seal = DESTINY_SEALS.find(s => s.id === r.sealId) || DESTINY_SEALS[0];
      const el = document.createElement('div');
      el.className = 'xilo-card-tarot rounded-xl p-4 flex flex-col justify-between';
      el.innerHTML = `
        <div>
          <div class="flex items-center justify-between text-xs font-mono-code text-amber-300/85 mb-1">
            <span>Sorte de ${escapeHtml(r.targetName)}</span>
            <span class="text-base">${r.emojis[0]}${r.emojis[1]} → ${seal.icon}</span>
          </div>
          <p class="text-xs italic text-[#f4ecd8]/85 mb-1.5">“${escapeHtml(r.question)}”</p>
          <p class="font-serif-drama text-sm text-[#f4ecd8] leading-snug">
            “${formatStartHtmlWithCardName(cleanStartText(r.startText), r.cardName, 'font-ritual text-amber-300')}
            <span class="inline-block px-2 py-0.5 mx-1 rounded bg-[#8f1d20] text-amber-200 font-mono-code text-xs font-bold">${escapeHtml(formatBridgeWord(r.bridge.word))}</span>
            ${escapeHtml(ensureEndPunctuation(r.endText))}”
          </p>
        </div>
        <div class="text-[11px] font-mono-code text-amber-300/60 mt-3 pt-2 border-t border-amber-500/20">
          ${escapeHtml(r.cardName)} • ${escapeHtml(r.bridge.title)} • ${escapeHtml(seal.title)}
        </div>
      `;
      grid.appendChild(el);
    });

    this.players.forEach((p, idx) => {
      if (p.isBot) {
        setTimeout(() => {
          if (this.phase !== 'voting' || p.submitted) return;

          let valid = this.cards.filter(c => c.endAuthorIdx !== idx && c.startAuthorIdx !== idx);
          if (!valid.length) valid = this.cards.filter(c => c.endAuthorIdx !== idx);
          if (valid.length) randomItem(valid).votes += 1;
          p.submitted = true;
          const totalVotes = this.players.filter(pl => pl.submitted).length;
          document.getElementById('tv-votes-count').textContent = totalVotes;
          this.checkAllSubmitted(() => this.finishVoting());
        }, 1000 + idx * 450);
      } else {
        this.sendToPlayer(p, { type: 'phase_vote', readings, myIdx: idx });
      }
    });

    this.startTimer(45, () => {
      if (this.phase === 'voting') this.finishVoting();
    });
  },

  finishVoting() {
    this.setPhase('results');
    SoundFX.playKayaChord();

    const maxVotes = Math.max(...this.cards.map(c => c.votes));
    const winners = this.cards.filter(c => c.votes === maxVotes);

    winners.forEach(w => {
      this.players[w.startAuthorIdx].score += 100;
      this.players[w.endAuthorIdx].score += 100;
    });

    trackEvent(TELEMETRY_EVENTS.ROUND_COMPLETED, {
      round: this.round,
      playerCount: this.players.length,
      winnerCount: winners.length,
      hadTie: winners.length > 1
    });

    const readings = this.getReadingsPayload();
    const resultsHeading = document.getElementById('tv-results-heading');
    if (resultsHeading) {
      resultsHeading.textContent = winners.length > 1
        ? `Empate Místico! (${winners.length} Vencedoras)`
        : 'Profecia Vencedora!';
    }

    const bannerEl = document.getElementById('tv-winner-banner');
    if (winners.length === 1) {
      const top = readings[winners[0].idx];
      bannerEl.innerHTML = `
        <div class="text-xs font-mono-code uppercase text-amber-300 mb-1">
          A Sorte de ${escapeHtml(top.targetName)} • ${top.votes} voto(s)
        </div>
        <p class="text-sm italic text-[#f4ecd8]/75 mb-2">“${escapeHtml(top.question)}”</p>
        <p class="font-serif-drama text-lg sm:text-2xl text-[#f4ecd8]">
          “${formatStartHtmlWithCardName(cleanStartText(top.startText), top.cardName, 'font-ritual text-amber-300')}
          <span class="text-amber-300 font-ritual mx-1">${escapeHtml(formatBridgeWord(top.bridge.word))}</span>
          ${escapeHtml(ensureEndPunctuation(top.endText))}”
        </p>
        <div class="text-xs font-mono-code text-emerald-300 mt-3">
          +100 pts para ${escapeHtml(top.startAuthorName)} (Início) e ${escapeHtml(top.endAuthorName)} (Destino)
        </div>
      `;
    } else {
      const tiedCardsHtml = winners.map(w => {
        const r = readings[w.idx];
        return `
          <div class="winner-tie-card">
            <div class="text-xs font-mono-code uppercase text-amber-300 mb-1">
              A Sorte de ${escapeHtml(r.targetName)} • ${r.votes} voto(s)
            </div>
            <p class="text-xs italic text-[#f4ecd8]/75 mb-1">“${escapeHtml(r.question)}”</p>
            <p class="font-serif-drama text-base sm:text-xl text-[#f4ecd8] leading-snug">
              “${formatStartHtmlWithCardName(cleanStartText(r.startText), r.cardName, 'font-ritual text-amber-300')}
              <span class="text-amber-300 font-ritual mx-1">${escapeHtml(formatBridgeWord(r.bridge.word))}</span>
              ${escapeHtml(ensureEndPunctuation(r.endText))}”
            </p>
            <div class="text-xs font-mono-code text-emerald-300 mt-2">
              +100 pts para ${escapeHtml(r.startAuthorName)} (Início) e ${escapeHtml(r.endAuthorName)} (Destino)
            </div>
          </div>
        `;
      }).join('');
      bannerEl.innerHTML = `<div class="winner-tie-grid">${tiedCardsHtml}</div>`;
    }

    const sb = document.getElementById('tv-scoreboard');
    sb.innerHTML = '';
    const scoreboardTitles = assignScoreboardTitles(this.players, this.cards);
    const sortedPlayers = [...this.players].sort((a, b) => b.score - a.score);
    const topScore = sortedPlayers[0]?.score ?? 0;
    let currentRank = 1;
    sortedPlayers.forEach((p, idx) => {
      if (idx > 0 && p.score < sortedPlayers[idx - 1].score) currentRank = idx + 1;
      const isLeader = p.score === topScore;
      const comicTitle = scoreboardTitles[this.players.indexOf(p)] || '🕯️ Oráculo';
      const card = document.createElement('div');
      card.className = `rounded-xl p-3 text-center border ${
        isLeader ? 'bg-amber-500/15 border-amber-400' : 'bg-[#121629] border-amber-500/25'
      }`;
      card.innerHTML = `
        <div class="text-xs font-mono-code text-amber-300/80">#${currentRank}</div>
        <div class="font-serif-drama font-bold text-base truncate text-[#f4ecd8]">${escapeHtml(p.name)}</div>
        <div class="font-mono-code text-xl font-bold text-amber-300 mt-1">${p.score} pts</div>
        <div class="text-[11px] font-mono-code text-emerald-300 mt-1 truncate">${escapeHtml(comicTitle)}</div>
      `;
      sb.appendChild(card);
    });

    const gal = document.getElementById('tv-gallery');
    gal.innerHTML = '';
    readings.forEach(r => {
      const seal = DESTINY_SEALS.find(s => s.id === r.sealId) || DESTINY_SEALS[0];
      const item = document.createElement('div');
      item.className = 'xilo-card-tarot rounded-xl p-4 flex flex-col justify-between gap-2';
      item.innerHTML = `
        <div>
          <div class="flex justify-between items-center text-xs font-mono-code text-amber-300">
            <span class="truncate">${escapeHtml(r.targetName)}</span>
            <span class="text-lg no-wrap">${r.emojis[0]}${r.emojis[1]} ${seal.icon}</span>
          </div>
          <div class="font-tarot text-xs font-bold text-[#f4ecd8] uppercase mt-1">${escapeHtml(r.cardName)}</div>
          <p class="text-[11px] text-[#f4ecd8]/75 mt-1 line-clamp-2">
            ${formatStartHtmlWithCardName(cleanStartText(r.startText), r.cardName, 'text-amber-300 font-bold')} <strong>${escapeHtml(formatBridgeWord(r.bridge.word))}</strong> ${escapeHtml(ensureEndPunctuation(r.endText))}
          </p>
        </div>
        <div class="flex items-center justify-between text-[10px] font-mono-code text-amber-300/80 gallery-card-footer border-t border-amber-500/20">
          <span>🗳️ ${r.votes} voto(s)</span>
          <span>📱 Story no celular</span>
        </div>
      `;
      gal.appendChild(item);
    });

    this.showTvView('tv-view-results');
    // Envia apenas o delta de votos; celulares já possuem as leituras da fase de votação
    const votes = readings.map(r => r.votes);
    this.players.forEach((p, idx) => {
      this.sendToPlayer(p, { type: 'phase_gallery', votes, canStartNewRound: idx === 0 });
    });
    document.getElementById('btn-new-round')?.focus();
  },

  newRound() {
    clearTimeout(this.autoRevealTimer);
    clearInterval(this.timer);
    this.resetRevealProgressBar(0);
    this.round++;
    this.setPhase('lobby');
    this.startRound();
  }
};
