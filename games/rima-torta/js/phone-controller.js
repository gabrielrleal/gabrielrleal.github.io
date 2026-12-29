import { MODES, PHASES } from '../game-state.js';
import { GAME_CONFIG, pickHint } from './data.js';
import { ICE_SERVERS, MSG_TYPES, escapeHtml } from './protocol.js';

function friendlyPeerError(err) {
  const type = err?.type || '';
  if (type === 'peer-unavailable') return 'Sala não encontrada. Confira o código na TV.';
  if (type === 'network' || type === 'disconnected') return 'Conexão instável. Tente reconectar.';
  return 'Não foi possível conectar à sala. Tente novamente.';
}

export function describeIceServers(servers = ICE_SERVERS) {
  let hasStun = false;
  let hasTurn = false;
  for (const server of servers || []) {
    const urls = Array.isArray(server?.urls) ? server.urls : [server?.urls];
    for (const url of urls) {
      if (typeof url !== 'string') continue;
      if (url.startsWith('stun:')) hasStun = true;
      if (url.startsWith('turn:') || url.startsWith('turns:')) hasTurn = true;
    }
  }
  if (hasStun && hasTurn) return 'STUN + TURN';
  if (hasStun) return 'STUN';
  if (hasTurn) return 'TURN';
  return 'Nenhum';
}

function formatConnectionError(err, fallbackMsg) {
  const errType = typeof err?.type === 'string' && err.type ? err.type : '';
  return errType ? `${fallbackMsg} [${errType}]` : fallbackMsg;
}

export function createPhoneController({
  stageEl,
  statusDotEl,
  diagModalEl = typeof document !== 'undefined' ? document.getElementById('modal-connection-diag') : null,
  onExit,
}) {
  let peer = null;
  let conn = null;
  let roomCode = '';
  let playerName = '';
  let serverState = null;
  let errorMsg = '';
  let lastError = '';
  let connectionStatus = 'disconnected';
  let connectStage = 'Aguardando';
  let peerId = '';
  let pendingVoteSlot = null;
  let editingSlot = null;
  let draftText = '';
  let draftSlot = null;
  let connectToken = 0;
  let isConnecting = false;
  let connectTimeoutId = null;

  function clearConnectTimeout() {
    if (connectTimeoutId) {
      clearTimeout(connectTimeoutId);
      connectTimeoutId = null;
    }
  }

  function getDiagnosticInfo() {
    const status =
      connectionStatus === 'connected'
        ? 'Conectado'
        : connectionStatus === 'connecting'
          ? 'Conectando'
          : 'Desconectado';
    const currentRoom =
      roomCode ||
      stageEl?.querySelector('#input-room')?.value?.trim().toUpperCase() ||
      '—';
    return {
      status,
      stage: connectStage,
      roomCode: currentRoom,
      peerId: peer?.id || peerId || '—',
      iceState: conn?.peerConnection?.iceConnectionState || '—',
      iceServers: describeIceServers(ICE_SERVERS),
      lastError: lastError || null,
    };
  }

  function renderDiagnostic() {
    if (!diagModalEl) return;
    const detailsEl = diagModalEl.querySelector('#diag-details');
    if (!detailsEl) return;
    const info = getDiagnosticInfo();
    detailsEl.innerHTML = `
      <div class="diag-row">
        <dt>Status</dt>
        <dd>${escapeHtml(info.status)}</dd>
      </div>
      <div class="diag-row">
        <dt>Etapa</dt>
        <dd>${escapeHtml(info.stage)}</dd>
      </div>
      <div class="diag-row">
        <dt>Código da sala</dt>
        <dd>${escapeHtml(info.roomCode)}</dd>
      </div>
      <div class="diag-row">
        <dt>Peer ID</dt>
        <dd>${escapeHtml(info.peerId)}</dd>
      </div>
      <div class="diag-row">
        <dt>Estado ICE</dt>
        <dd>${escapeHtml(info.iceState)}</dd>
      </div>
      <div class="diag-row">
        <dt>Servidores ICE</dt>
        <dd>${escapeHtml(info.iceServers)}</dd>
      </div>
      <div class="diag-row${info.lastError ? ' diag-error-row' : ''}">
        <dt>Último erro</dt>
        <dd>${escapeHtml(info.lastError || 'Nenhum')}</dd>
      </div>
    `;
  }

  function refreshDiagnostic() {
    if (diagModalEl && !diagModalEl.classList.contains('hidden')) {
      renderDiagnostic();
    }
  }

  function openDiagnostic() {
    if (!diagModalEl) return;
    renderDiagnostic();
    diagModalEl.classList.remove('hidden');
  }

  function closeDiagnostic() {
    diagModalEl?.classList.add('hidden');
  }

  const onStatusDotClick = () => openDiagnostic();
  const onDiagBackdropClick = (e) => {
    if (e.target === diagModalEl) closeDiagnostic();
  };
  const diagCloseBtn = diagModalEl?.querySelector('#btn-close-diag');
  const onDiagCloseClick = () => closeDiagnostic();

  statusDotEl?.addEventListener('click', onStatusDotClick);
  diagModalEl?.addEventListener('click', onDiagBackdropClick);
  diagCloseBtn?.addEventListener('click', onDiagCloseClick);

  function setStatus(status) {
    if (status === 'connected') {
      connectionStatus = 'connected';
      if (statusDotEl) statusDotEl.className = 'status-dot connected';
    } else if (status === 'connecting') {
      connectionStatus = 'connecting';
      if (statusDotEl) statusDotEl.className = 'status-dot connecting';
    } else if (status === 'error') {
      connectionStatus = 'disconnected';
      if (statusDotEl) statusDotEl.className = 'status-dot error';
    } else {
      connectionStatus = 'disconnected';
      if (statusDotEl) statusDotEl.className = 'status-dot';
    }
    refreshDiagnostic();
  }

  function connect(code, name) {
    const token = ++connectToken;
    clearConnectTimeout();
    isConnecting = true;
    roomCode = code.trim().toUpperCase();
    playerName = name.trim();
    conn = null;
    peerId = '';
    connectStage = '1/3 Broker PeerJS';
    errorMsg = '';
    lastError = '';
    setStatus('connecting');
    render();

    if (typeof window.Peer !== 'function') {
      isConnecting = false;
      connectStage = 'Aguardando';
      errorMsg = 'Biblioteca de rede indisponível.';
      lastError = errorMsg;
      setStatus('error');
      renderJoinForm();
      return;
    }

    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
    }

    connectTimeoutId = setTimeout(() => {
      if (token !== connectToken) return;
      isConnecting = false;
      const iceState = conn?.peerConnection?.iceConnectionState || '—';
      const timeoutMsg = `Tempo esgotado em ${connectStage} (ICE: ${iceState})`;
      errorMsg = timeoutMsg;
      lastError = timeoutMsg;
      setStatus('error');
      if (peer) {
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        peer = null;
      }
      render();
    }, 15000);

    peer = new window.Peer({
      config: { iceServers: ICE_SERVERS },
    });
    peer.on('open', (id) => {
      if (token !== connectToken) return;
      peerId = id || peer?.id || '';
      connectStage = '2/3 WebRTC ICE';
      conn = peer.connect(`arcana-rima-${roomCode}`, { reliable: true });
      refreshDiagnostic();
      conn?.peerConnection?.addEventListener?.('iceconnectionstatechange', () => {
        if (token === connectToken) refreshDiagnostic();
      });
      conn.on('open', () => {
        if (token !== connectToken) return;
        connectStage = '3/3 Aguardando TV';
        lastError = '';
        setStatus('connected');
        conn.send({ type: MSG_TYPES.JOIN, name: playerName });
      });
      conn.on('data', (data) => {
        if (token !== connectToken) return;
        if (data?.type === MSG_TYPES.ERROR) {
          clearConnectTimeout();
          isConnecting = false;
          errorMsg = data.error || 'Erro na sala.';
          lastError = errorMsg;
          setStatus('error');
          render();
          return;
        }
        if (data?.type === MSG_TYPES.STATE_SYNC) {
          clearConnectTimeout();
          isConnecting = false;
          connectStage = 'Conectado';
          errorMsg = '';
          lastError = '';
          setStatus('connected');
          serverState = data;
          if (data.phase !== PHASES.VOTE) pendingVoteSlot = null;
          if (data.phase !== PHASES.VERSES) {
            editingSlot = null;
            draftText = '';
            draftSlot = null;
          }
          // Não re-renderiza por cima do que o jogador está digitando (só atualiza timer/progresso)
          const typing = document.activeElement?.id === 'input-verse';
          if (typing && data.phase === PHASES.VERSES) {
            const timerEl = stageEl.querySelector('#phone-timer');
            if (timerEl) timerEl.textContent = `⏱️ ${data.writingSecondsLeft}s`;
            return;
          }
          render();
        }
      });
      conn.on('close', () => {
        if (token !== connectToken) return;
        clearConnectTimeout();
        isConnecting = false;
        errorMsg = 'Conexão com a TV foi encerrada.';
        lastError = errorMsg;
        setStatus('error');
        render();
      });
      conn.on('error', (err) => {
        if (token !== connectToken) return;
        clearConnectTimeout();
        isConnecting = false;
        errorMsg = friendlyPeerError(err);
        lastError = formatConnectionError(err, errorMsg);
        setStatus('error');
        render();
      });
    });

    peer.on('disconnected', () => {
      if (token !== connectToken) return;
      if (peer && !peer.destroyed) {
        peer.reconnect();
      }
    });

    peer.on('error', (err) => {
      if (token !== connectToken) return;
      clearConnectTimeout();
      isConnecting = false;
      errorMsg = friendlyPeerError(err);
      lastError = formatConnectionError(err, errorMsg);
      setStatus('error');
      if (err?.type === 'peer-unavailable') {
        serverState = null;
      }
      render();
    });
  }

  function renderJoinForm(prefillRoom = '') {
    stageEl.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:14px;">
        <h2>Entrar na Sala</h2>
        ${errorMsg ? `<div class="error-banner">${escapeHtml(errorMsg)}</div>` : ''}
        <div class="form-group">
          <label for="input-room">Código da Sala (4 letras)</label>
          <input id="input-room" class="input" type="text" maxlength="6" autocomplete="off" value="${escapeHtml(prefillRoom || roomCode)}" placeholder="Ex: ABCD" />
        </div>
        <div class="form-group">
          <label for="input-name">Seu Nome</label>
          <input id="input-name" class="input" type="text" maxlength="18" autocomplete="nickname" value="${escapeHtml(playerName)}" placeholder="Ex: Gabriel" />
        </div>
        <button id="btn-join-submit" class="btn btn-primary btn-lg sticky-cta" type="button" ${isConnecting ? 'disabled' : ''}>${isConnecting ? 'Conectando...' : 'Entrar'}</button>
      </div>
    `;

    stageEl.querySelector('#btn-join-submit')?.addEventListener('click', () => {
      const code = stageEl.querySelector('#input-room')?.value || '';
      const name = stageEl.querySelector('#input-name')?.value || '';
      if (!code.trim() || !name.trim()) {
        errorMsg = 'Preencha o código da sala e seu nome.';
        renderJoinForm(code);
        return;
      }
      connect(code, name);
    });
  }

  function render() {
    if (!serverState) {
      renderJoinForm(roomCode);
      return;
    }

    if (errorMsg || (isConnecting && serverState)) {
      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px;">
          ${errorMsg ? `<div class="error-banner">${escapeHtml(errorMsg)}</div>` : ''}
          <button id="btn-reconnect" class="btn btn-primary btn-lg" type="button" ${isConnecting ? 'disabled' : ''}>${isConnecting ? 'Reconectando...' : 'Reconectar'}</button>
        </div>
      `;
      stageEl.querySelector('#btn-reconnect')?.addEventListener('click', () => {
        connect(roomCode, playerName);
      });
      return;
    }

    const phase = serverState.phase;

    if (phase === PHASES.LOBBY) {
      stageEl.innerHTML = `
        <div class="card" style="text-align:center;display:flex;flex-direction:column;gap:12px;">
          <h2>Você está na sala!</h2>
          <p class="subtitle">Jogador: <strong>${escapeHtml(playerName)}</strong></p>
          <p class="subtitle">Olhe para a TV e aguarde o início da partida.</p>
        </div>
      `;
      return;
    }

    if (phase === PHASES.THEME_SUBMIT) {
      if (serverState.themeSubmitted) {
        stageEl.innerHTML = `
          <div class="card" style="text-align:center;">
            <h2>🎭 Tema enviado!</h2>
            <p class="subtitle">Aguardando os outros jogadores...</p>
          </div>
        `;
        return;
      }
      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px;">
          <h2>🎭 Sugira um Tema!</h2>
          <p class="subtitle">Ninguém vai saber quem escreveu. Seja criativo!</p>
          <div class="form-group">
            <label for="input-theme">Tema / Situação</label>
            <input id="input-theme" class="input" type="text" maxlength="60" placeholder="Ex: Um gato tentando virar prefeito" />
          </div>
          <button id="btn-send-theme" class="btn btn-primary btn-lg sticky-cta" type="button">Enviar Tema</button>
        </div>
      `;
      stageEl.querySelector('#btn-send-theme')?.addEventListener('click', () => {
        const text = stageEl.querySelector('#input-theme')?.value || '';
        if (!text.trim()) return;
        conn?.send({ type: MSG_TYPES.SUBMIT_THEME, text });
      });
      return;
    }

    if (phase === PHASES.THEME_VOTE) {
      if (serverState.themeVotedId) {
        stageEl.innerHTML = `
          <div class="card" style="text-align:center;">
            <h2>🗳️ Voto de tema confirmado!</h2>
            <p class="subtitle">Aguardando a TV mostrar o tema escolhido...</p>
          </div>
        `;
        return;
      }
      const optionsHtml = (serverState.themeSuggestions || [])
        .map(
          (t) => `
          <button class="btn vote-option" data-theme-id="${escapeHtml(t.id)}" type="button" ${
            t.isMine ? 'disabled title="Você não pode votar no próprio tema"' : ''
          }>
            ${escapeHtml(t.text)} ${t.isMine ? '(Seu tema)' : ''}
          </button>`
        )
        .join('');
      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:12px;">
          <h2>🗳️ Escolha o Tema!</h2>
          <p class="subtitle">Você não pode votar no seu próprio tema.</p>
          ${optionsHtml}
        </div>
      `;
      stageEl.querySelectorAll('.vote-option').forEach((btn) => {
        btn.addEventListener('click', () => {
          const themeId = btn.dataset.themeId;
          if (themeId) conn?.send({ type: MSG_TYPES.SUBMIT_THEME_VOTE, themeId });
        });
      });
      return;
    }

    if (phase === PHASES.SEEDS) {
      if (serverState.seedSubmitted) {
        stageEl.innerHTML = `
          <div class="card" style="text-align:center;">
            <h2>🌱 Semente enviada!</h2>
            <p class="subtitle">Aguardando os outros jogadores...</p>
          </div>
        `;
        return;
      }
      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px;">
          <h2>🌱 Escolha 1 palavra-base</h2>
          <p class="subtitle">Ela vai girar na roda para outro jogador criar uma rima.</p>
          <div class="form-group">
            <label for="input-seed">Sua palavra</label>
            <input id="input-seed" class="input" type="text" maxlength="24" placeholder="Ex: alada" />
          </div>
          <button id="btn-send-seed" class="btn btn-primary btn-lg sticky-cta" type="button">Enviar Palavra</button>
        </div>
      `;
      stageEl.querySelector('#btn-send-seed')?.addEventListener('click', () => {
        const word = stageEl.querySelector('#input-seed')?.value || '';
        if (!word.trim()) return;
        conn?.send({ type: MSG_TYPES.SUBMIT_SEED, word });
      });
      return;
    }

    if (phase === PHASES.RHYME_WHEEL) {
      const target = serverState.wheelTargetWord || '';
      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px;">
          <h2>🔄 Roda de Rimas</h2>
          <p class="subtitle">Crie uma palavra que rime com:</p>
          <div style="font-size:1.5rem;font-weight:800;color:var(--accent);text-align:center;padding:8px;background:var(--surface-2);border-radius:12px;">
            ${escapeHtml(target)}
          </div>
          <div class="form-group">
            <label for="input-wheel-rhyme">Sua rima</label>
            <input id="input-wheel-rhyme" class="input" type="text" maxlength="24" placeholder="Ex: calada" />
          </div>
          <button id="btn-send-wheel-rhyme" class="btn btn-primary btn-lg sticky-cta" type="button">Enviar Rima</button>
        </div>
      `;
      stageEl.querySelector('#btn-send-wheel-rhyme')?.addEventListener('click', () => {
        const word = stageEl.querySelector('#input-wheel-rhyme')?.value || '';
        if (!word.trim()) return;
        conn?.send({ type: MSG_TYPES.SUBMIT_RHYME, word });
      });
      return;
    }

    if (phase === PHASES.VERSES) {
      const mySlots = serverState.mySlots || [];
      const submitted = serverState.submittedSlots || [];
      const pendingSlot = editingSlot ?? mySlots.find((s) => !submitted.includes(s));
      const progress = `${serverState.versesFilled ?? 0}/${serverState.versesTotal ?? 0} versos prontos`;

      if (pendingSlot === undefined) {
        const mine = mySlots
          .map(
            (s) => `<div class="my-verse-row">
              <span>${escapeHtml(serverState.myVerses?.[s] || '')} <strong class="verse-ending">${escapeHtml(serverState.endings?.[s] || '')}</strong></span>
              <button class="btn btn-ghost btn-edit-verse" data-slot="${s}" type="button">✏️ Editar</button>
            </div>`
          )
          .join('');
        stageEl.innerHTML = `
          <div class="card" style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h2>✅ Enviado!</h2>
              <span id="phone-timer" class="timer-pill">⏱️ ${serverState.writingSecondsLeft ?? 0}s</span>
            </div>
            <p class="subtitle">${escapeHtml(progress)} — dá para editar até o tempo acabar.</p>
            ${mine}
          </div>
        `;
        stageEl.querySelectorAll('.btn-edit-verse').forEach((btn) => {
          btn.addEventListener('click', () => {
            editingSlot = Number(btn.dataset.slot);
            render();
          });
        });
        return;
      }

      const endingWord = serverState.endings?.[pendingSlot] || '';
      const pattern = serverState.rhymeScheme?.pattern || '';
      const letter = pattern[pendingSlot] || '';
      const partners =
        serverState.mode === MODES.CIRCLE
          ? [...new Set(pattern.split('').map((l, i) => (l === letter && i !== pendingSlot ? serverState.endings?.[i] : null)).filter((w) => w && w !== endingWord))]
          : [];
      const ctx = serverState.contextCard;
      const mote = serverState.mote;
      if (draftSlot !== pendingSlot) {
        draftSlot = pendingSlot;
        draftText = serverState.myVerses?.[pendingSlot] || '';
      }
      const total = serverState.versesTotal || pattern.length;
      const title =
        serverState.mode === MODES.BATTLE ? '⚔️ Sua Resposta' : `Verso ${pendingSlot + 1} de ${total}`;

      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2>${title}</h2>
            <span id="phone-timer" class="timer-pill">⏱️ ${serverState.writingSecondsLeft ?? 60}s</span>
          </div>
          ${ctx ? `<div class="context-banner"><span class="context-banner-title">${ctx.emoji} ${escapeHtml(ctx.title)}</span><span>${escapeHtml(ctx.situation)}</span></div>` : ''}
          ${mote ? `<div class="mote-banner"><span class="mote-label">🎤 Mote</span><span>${escapeHtml(mote.line)}</span></div><p class="subtitle">Escreva a próxima linha — todo mundo recebeu o mesmo mote!</p>` : ''}
          ${letter && serverState.mode === MODES.CIRCLE ? `<p class="subtitle">🔄 Faz parte de um poema coletivo (${escapeHtml(serverState.rhymeScheme?.name || '')}). Rima <strong class="rhyme-tag rhyme-${letter}">${letter}</strong>${partners.length ? ` com: <strong>${partners.map(escapeHtml).join(', ')}</strong>` : ''}</p>` : ''}
          <div class="form-group">
            <label for="input-verse">Seu verso (termina com <strong class="verse-ending">${escapeHtml(endingWord)}</strong>)</label>
            <textarea id="input-verse" class="input verse-textarea" rows="2" maxlength="${GAME_CONFIG.VERSE_MAX_CHARS}" placeholder="Ex: Ninguém acreditou quando eu disse...">${escapeHtml(draftText)}</textarea>
            <div class="verse-tools">
              <button id="btn-hint" class="btn btn-ghost" type="button">💡 Dica</button>
              <span id="char-counter" class="rhythm-meter">0/${GAME_CONFIG.VERSE_MAX_CHARS}</span>
            </div>
          </div>
          <div class="verse-preview" aria-live="polite">
            <span class="verse-preview-label">Prévia na TV</span>
            <span id="verse-preview-text"></span> <strong class="verse-ending">${escapeHtml(endingWord)}</strong>
          </div>
          <div style="display:flex;gap:10px;">
            ${editingSlot !== null ? '<button id="btn-cancel-edit" class="btn btn-ghost" type="button">Cancelar</button>' : ''}
            <button id="btn-send-verse" class="btn btn-primary btn-lg sticky-cta" style="flex:1;" type="button">${editingSlot !== null ? 'Salvar Edição' : 'Enviar Verso'}</button>
          </div>
        </div>
      `;
      const verseInput = stageEl.querySelector('#input-verse');
      const counterEl = stageEl.querySelector('#char-counter');
      const previewEl = stageEl.querySelector('#verse-preview-text');
      const refresh = () => {
        if (!verseInput) return;
        draftText = verseInput.value;
        verseInput.style.height = 'auto';
        verseInput.style.height = `${verseInput.scrollHeight}px`;
        const len = verseInput.value.trim().length;
        if (previewEl) previewEl.textContent = verseInput.value.trim() || '...';
        if (counterEl) {
          counterEl.textContent = `${len}/${GAME_CONFIG.VERSE_MAX_CHARS}${len === 0 ? '' : len < 15 ? ' • curto demais' : len <= 60 ? ' • 🎵 no ritmo!' : ' • vai ficar grande na TV'}`;
          counterEl.className = `rhythm-meter ${len === 0 ? '' : len < 15 || len > 60 ? 'warn' : 'ok'}`;
        }
      };
      verseInput?.addEventListener('input', refresh);
      refresh();
      stageEl.querySelector('#btn-hint')?.addEventListener('click', () => {
        if (!verseInput) return;
        verseInput.value = pickHint();
        refresh();
        verseInput.focus();
      });
      stageEl.querySelector('#btn-cancel-edit')?.addEventListener('click', () => {
        editingSlot = null;
        draftSlot = null;
        render();
      });
      stageEl.querySelector('#btn-send-verse')?.addEventListener('click', () => {
        const text = verseInput?.value || '';
        if (!text.trim()) return;
        conn?.send({ type: MSG_TYPES.SUBMIT_VERSE, slotIndex: pendingSlot, text });
        editingSlot = null;
        draftSlot = null;
        verseInput?.blur();
      });
      return;
    }

    if (phase === PHASES.REVEAL) {
      stageEl.innerHTML = `
        <div class="card" style="text-align:center;">
          <h2>👀 Olhe para a TV!</h2>
          <p class="subtitle">O poema está sendo revelado...</p>
        </div>
      `;
      return;
    }

    if (phase === PHASES.VOTE) {
      if (serverState.votedSlot !== null) {
        stageEl.innerHTML = `
          <div class="card" style="text-align:center;">
            <h2>🗳️ Voto confirmado!</h2>
            <p class="subtitle">Aguardando o resultado na TV...</p>
          </div>
        `;
        return;
      }

      const cat = serverState.voteCategory;
      const optionsHtml = (serverState.verses || [])
        .filter(Boolean)
        .map(
          (v) => `
          <button class="btn vote-option ${pendingVoteSlot === v.slotIndex ? 'selected' : ''}" data-slot="${v.slotIndex}" type="button" ${
            v.votable ? '' : 'disabled'
          }>
            ${escapeHtml(v.fullText)} ${v.isMine ? '(Seu verso)' : v.votable ? '' : '(sem autor)'}
          </button>`
        )
        .join('');

      stageEl.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;gap:12px;">
          <h2>${cat ? `${cat.emoji} ${escapeHtml(cat.title)}` : 'Vote no melhor verso!'}</h2>
          ${cat ? `<p class="subtitle">${escapeHtml(cat.description)}</p>` : ''}
          ${optionsHtml}
          <button id="btn-confirm-vote" class="btn btn-primary btn-lg sticky-cta" type="button" ${
            pendingVoteSlot === null ? 'disabled' : ''
          }>Confirmar Voto</button>
        </div>
      `;

      stageEl.querySelectorAll('.vote-option').forEach((btn) => {
        btn.addEventListener('click', () => {
          pendingVoteSlot = Number(btn.dataset.slot);
          render();
        });
      });

      stageEl.querySelector('#btn-confirm-vote')?.addEventListener('click', () => {
        if (pendingVoteSlot === null) return;
        conn?.send({ type: MSG_TYPES.SUBMIT_VOTE, targetSlot: pendingVoteSlot });
      });
      return;
    }

    if (phase === PHASES.RESULTS) {
      stageEl.innerHTML = `
        <div class="card" style="text-align:center;">
          <h2>🏆 Fim da Rodada!</h2>
          <p class="subtitle">Confira o placar na TV.</p>
        </div>
      `;
    }
  }

  function start(prefillRoom = '') {
    roomCode = (prefillRoom || '').trim().toUpperCase();
    lastError = '';
    peerId = '';
    connectStage = 'Aguardando';
    setStatus('');
    renderJoinForm(prefillRoom);
  }

  function cleanup() {
    connectToken++;
    clearConnectTimeout();
    isConnecting = false;
    closeDiagnostic();
    statusDotEl?.removeEventListener('click', onStatusDotClick);
    diagModalEl?.removeEventListener('click', onDiagBackdropClick);
    diagCloseBtn?.removeEventListener('click', onDiagCloseClick);
    if (conn && conn.open) {
      try {
        conn.send({ type: MSG_TYPES.LEAVE });
        conn.close();
      } catch {
        // ignore
      }
    }
    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peer = null;
    }
    conn = null;
    peerId = '';
    connectStage = 'Aguardando';
    serverState = null;
    setStatus('');
    if (onExit) onExit();
  }

  return { start, cleanup, getDiagnosticInfo };
}
