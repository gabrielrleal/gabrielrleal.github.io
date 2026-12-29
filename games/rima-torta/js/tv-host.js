import {
  PHASES,
  MODES,
  createInitialState,
  setMode,
  addOrReconnectPlayer,
  removePlayer,
  startRound,
  submitThemeSuggestion,
  startThemeVote,
  submitThemeVote,
  finalizeThemeVoteAndBegin,
  submitSeedWord,
  startRhymeWheel,
  submitWheelRhyme,
  finalizeWheelAndStartVerses,
  submitVerse,
  areAllVersesSubmitted,
  fillMissingVerses,
  startReveal,
  advanceReveal,
  getVotableSlots,
  submitVote,
  finalizeResults,
  returnToLobby,
} from '../game-state.js';
import {
  BOT_NAMES,
  GAME_CONFIG,
  analyzePoemHighlights,
  findRhymeForWord,
  pickBotLineForVerse,
  pickRandomContextCard,
  pickRandomRhymePairs,
} from './data.js';
import { ICE_SERVERS, MSG_TYPES, escapeHtml, validateClientMessage } from './protocol.js';

export function createTvHost({ stageEl, roomCodeEl }) {
  let state = createInitialState();
  let ttsEnabled = typeof window !== 'undefined' && 'speechSynthesis' in window;
  let lastSpokenKey = '';

  function speak(text) {
    if (!ttsEnabled || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      u.rate = 1.05;
      u.pitch = 1.1;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  function rhymeLetter(idx) {
    return state.rhymeScheme?.pattern?.[idx] || 'A';
  }

  function verseHtml(v, idx, extraClass = '', footer = '') {
    return `<div class="verse-line rhyme-${rhymeLetter(idx)} ${extraClass}">
        <span>${escapeHtml(v.middle)} <span class="verse-ending">${escapeHtml(v.ending)}</span></span>
        ${footer}
      </div>`;
  }

  function moteHtml() {
    if (!state.mote) return '';
    return `<div class="mote-banner"><span class="mote-label">🎤 Mote</span><span>${escapeHtml(state.mote.line)}</span></div>`;
  }

  /** Quando todos enviam, encurta o timer para dar só um respiro de edição. */
  function onVerseProgress() {
    if (state.phase === PHASES.VERSES && areAllVersesSubmitted(state)) {
      writingSecondsLeft = Math.min(writingSecondsLeft, GAME_CONFIG.ALL_DONE_GRACE_SEC);
    }
  }
  let peer = null;
  let roomCode = '';
  let writingSecondsLeft = 0;
  let writingInterval = null;
  let autoAdvanceInterval = null;
  const connections = new Map(); // playerId -> DataConnection
  const timers = [];

  function addTimer(id) {
    timers.push(id);
  }

  function clearAllTimers() {
    if (writingInterval) {
      clearInterval(writingInterval);
      writingInterval = null;
    }
    if (autoAdvanceInterval) {
      clearInterval(autoAdvanceInterval);
      autoAdvanceInterval = null;
    }
    while (timers.length) {
      const id = timers.pop();
      clearTimeout(id);
      clearInterval(id);
    }
  }

  function startAutoAdvanceButton(btnId, baseLabel, seconds, onTimeout) {
    if (autoAdvanceInterval) {
      clearInterval(autoAdvanceInterval);
      autoAdvanceInterval = null;
    }
    let left = seconds;
    const btn = stageEl.querySelector(btnId);
    if (!btn) return;
    btn.textContent = `${baseLabel} (${left}s)`;
    autoAdvanceInterval = setInterval(() => {
      left -= 1;
      const currentBtn = stageEl.querySelector(btnId);
      if (!currentBtn) {
        clearInterval(autoAdvanceInterval);
        autoAdvanceInterval = null;
        return;
      }
      if (left <= 0) {
        clearInterval(autoAdvanceInterval);
        autoAdvanceInterval = null;
        onTimeout();
        return;
      }
      currentBtn.textContent = `${baseLabel} (${left}s)`;
    }, 1000);
  }

  function startWritingTimer() {
    if (writingInterval) clearInterval(writingInterval);
    writingSecondsLeft = GAME_CONFIG.VERSES_TIMER_SEC;
    writingInterval = setInterval(() => {
      if (state.phase !== PHASES.VERSES) {
        clearInterval(writingInterval);
        writingInterval = null;
        return;
      }
      writingSecondsLeft = Math.max(0, writingSecondsLeft - 1);
      const timerEl = stageEl.querySelector('#tv-writing-timer');
      if (timerEl) timerEl.textContent = `⏱️ ${writingSecondsLeft}s`;
      if (writingSecondsLeft % 5 === 0 && writingSecondsLeft > 0) broadcastState();
      if (writingSecondsLeft === 0) {
        clearInterval(writingInterval);
        writingInterval = null;
        state = fillMissingVerses(state);
        state = startReveal(state);
        render();
        broadcastState();
      }
    }, 1000);
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function buildJoinUrl() {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?room=${encodeURIComponent(roomCode)}`;
  }

  function safeSend(conn, payload) {
    if (!conn) return;
    if (conn.open) {
      try {
        conn.send(payload);
      } catch {
        // ignore
      }
      return;
    }
    conn.once('open', () => {
      try {
        conn.send(payload);
      } catch {
        // ignore
      }
    });
  }

  function broadcastState() {
    state.players.forEach((player) => {
      if (player.isBot) return;
      const conn = connections.get(player.id);
      if (!conn) return;

      const mySlots = state.assignments[player.id] || [];
      const payload = {
        type: MSG_TYPES.STATE_SYNC,
        phase: state.phase,
        mode: state.mode,
        round: state.round,
        playerId: player.id,
        themeSubmitted: state.themeSuggestions.some((t) => t.authorId === player.id),
        themeSuggestions:
          state.phase === PHASES.THEME_VOTE
            ? state.themeSuggestions.map((t) => ({
                id: t.id,
                text: t.text,
                isMine: t.authorId === player.id,
              }))
            : [],
        themeVotedId: state.themeVotes[player.id] ?? null,
        endings: state.endings,
        rhymeScheme: state.rhymeScheme,
        mote: state.mote,
        seedSubmitted: Boolean(state.seedWords[player.id]),
        wheelTargetWord: state.wheelTargets[player.id]?.seedWord || '',
        contextCard: state.contextCard,
        voteCategory: state.voteCategory,
        writingSecondsLeft,
        mySlots,
        myVerses: Object.fromEntries(mySlots.map((s) => [s, state.verses[s]?.middle || ''])),
        submittedSlots: mySlots.filter((slot) => state.verses[slot]),
        versesFilled: state.verses.filter(Boolean).length,
        versesTotal: state.verses.length,
        verses: state.phase === PHASES.VOTE || state.phase === PHASES.RESULTS
          ? state.verses.map((v, idx) =>
              v
                ? {
                    slotIndex: idx,
                    fullText: v.fullText,
                    isMine: v.authorId === player.id,
                    votable: getVotableSlots(state, player.id).includes(idx),
                  }
                : null
            )
          : [],
        votedSlot: state.votes[player.id] ?? null,
      };
      safeSend(conn, payload);
    });
  }

  function scheduleBotsForPhase() {
    const bots = state.players.filter((p) => p.isBot);
    if (!bots.length) return;

    if (state.phase === PHASES.THEME_SUBMIT) {
      const t = setTimeout(() => {
        bots.forEach((bot) => {
          const card = pickRandomContextCard();
          state = submitThemeSuggestion(state, bot.id, `${card.title}: ${card.situation}`);
        });
        render();
        broadcastState();
      }, 800);
      addTimer(t);
    } else if (state.phase === PHASES.THEME_VOTE) {
      const t = setTimeout(() => {
        bots.forEach((bot) => {
          const eligible = state.themeSuggestions.filter((s) => s.authorId !== bot.id);
          const pick = eligible[Math.floor(Math.random() * eligible.length)] || state.themeSuggestions[0];
          if (pick) state = submitThemeVote(state, bot.id, pick.id);
        });
        render();
        broadcastState();
      }, 800);
      addTimer(t);
    } else if (state.phase === PHASES.SEEDS) {
      const t = setTimeout(() => {
        const pairs = pickRandomRhymePairs(bots.length);
        bots.forEach((bot, idx) => {
          state = submitSeedWord(state, bot.id, pairs[idx % pairs.length][0]);
        });
        render();
        broadcastState();
      }, 800);
      addTimer(t);
    } else if (state.phase === PHASES.RHYME_WHEEL) {
      const t = setTimeout(() => {
        bots.forEach((bot) => {
          const target = state.wheelTargets[bot.id];
          if (target) {
            state = submitWheelRhyme(state, bot.id, findRhymeForWord(target.seedWord));
          }
        });
        render();
        broadcastState();
      }, 800);
      addTimer(t);
    } else if (state.phase === PHASES.VERSES) {
      const t = setTimeout(() => {
        const usedLines = new Set();
        bots.forEach((bot) => {
          const slots = state.assignments[bot.id] || [];
          slots.forEach((slot) => {
            if (!state.verses[slot]) {
              const rhymeWord = state.endings?.[slot] || '';
              const line = pickBotLineForVerse(state.contextCard?.id, rhymeWord, usedLines);
              usedLines.add(line);
              state = submitVerse(state, bot.id, slot, line);
            }
          });
        });
        onVerseProgress();
        render();
        broadcastState();
      }, 1100);
      addTimer(t);
    } else if (state.phase === PHASES.VOTE) {
      const t = setTimeout(() => {
        bots.forEach((bot) => {
          const options = getVotableSlots(state, bot.id);
          if (!options.length) return;
          const slot = options[Math.floor(Math.random() * options.length)];
          state = submitVote(state, bot.id, slot);
        });
        render();
        broadcastState();
      }, 800);
      addTimer(t);
    }
  }

  function handleClientMessage(conn, raw) {
    const parsed = validateClientMessage(raw);
    if (!parsed.ok) {
      safeSend(conn, { type: MSG_TYPES.ERROR, error: parsed.error });
      return;
    }

    if (parsed.type === MSG_TYPES.JOIN) {
      const res = addOrReconnectPlayer(state, { id: conn.peer, name: parsed.name });
      if (res.error) {
        safeSend(conn, { type: MSG_TYPES.ERROR, error: res.error });
        return;
      }
      state = res.state;
      connections.set(conn.peer, conn);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.LEAVE) {
      state = removePlayer(state, conn.peer);
      connections.delete(conn.peer);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_THEME) {
      state = submitThemeSuggestion(state, conn.peer, parsed.text);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_THEME_VOTE) {
      state = submitThemeVote(state, conn.peer, parsed.themeId);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_SEED) {
      state = submitSeedWord(state, conn.peer, parsed.word);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_RHYME) {
      state = submitWheelRhyme(state, conn.peer, parsed.word);
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_VERSE) {
      state = submitVerse(state, conn.peer, parsed.slotIndex, parsed.text);
      onVerseProgress();
      render();
      broadcastState();
      return;
    }

    if (parsed.type === MSG_TYPES.SUBMIT_VOTE) {
      state = submitVote(state, conn.peer, parsed.targetSlot);
      render();
      broadcastState();
    }
  }

  function addBots() {
    const needed = Math.max(0, 4 - state.players.length);
    const count = needed > 0 ? needed : 1;
    for (let i = 0; i < count; i++) {
      if (state.players.length >= GAME_CONFIG.MAX_PLAYERS) break;
      const botName = BOT_NAMES[(state.players.length + i) % BOT_NAMES.length];
      const botId = `bot-${Date.now()}-${i}`;
      const res = addOrReconnectPlayer(state, { id: botId, name: botName, isBot: true });
      if (!res.error) state = res.state;
    }
    render();
    broadcastState();
  }

  function focusPrimaryCta() {
    const cta = stageEl.querySelector('[data-primary-cta="true"]');
    if (cta) cta.focus();
  }

  function render() {
    if (state.phase === PHASES.LOBBY) {
      const playersHtml = state.players.length
        ? state.players
            .map(
              (p) =>
                `<div class="player-chip"><span>${escapeHtml(p.name)}</span><span>${p.isBot ? '🤖' : '📱'}</span></div>`
            )
            .join('')
        : '<p class="subtitle">Aguardando jogadores entrarem pelo celular...</p>';

      stageEl.innerHTML = `
        <div class="tv-lobby-grid">
          <div class="card qr-box">
            <h2>Entre pelo Celular</h2>
            <div id="tv-qr-wrap" class="qr-canvas-wrap"></div>
            <p class="subtitle">Código: <strong>${escapeHtml(roomCode)}</strong></p>
          </div>
          <div class="card">
            <h2>Modo de Jogo</h2>
            <div class="mode-toggle">
              <button id="btn-mode-circle" class="btn mode-btn active-mode" type="button">
                🔄 Composição Circular
              </button>
            </div>
            <h2 style="margin-top:20px;">Jogadores (${state.players.length}/${GAME_CONFIG.MAX_PLAYERS})</h2>
            <div class="players-grid">${playersHtml}</div>
            <div class="tv-actions-row">
              <button id="btn-add-bots" class="btn btn-secondary" type="button">🤖 Completar com Bots</button>
              <button id="btn-start-game" class="btn btn-primary btn-lg" data-primary-cta="true" type="button" ${
                state.players.length < GAME_CONFIG.MIN_PLAYERS ? 'disabled' : ''
              }>Iniciar Partida</button>
            </div>
            ${
              state.players.length < GAME_CONFIG.MIN_PLAYERS
                ? `<p class="subtitle">Mínimo de ${GAME_CONFIG.MIN_PLAYERS} jogadores para a votação funcionar — complete com bots se precisar.</p>`
                : ''
            }
            <p class="subtitle mode-hint">🔄 Cada um escreve partes de um poema coletivo, às cegas.</p>
          </div>
        </div>
      `;

      const qrWrap = stageEl.querySelector('#tv-qr-wrap');
      if (qrWrap && typeof window.QRCode === 'function') {
        new window.QRCode(qrWrap, {
          text: buildJoinUrl(),
          width: 180,
          height: 180,
        });
      }

      stageEl.querySelector('#btn-mode-circle')?.addEventListener('click', () => {
        state = setMode(state, MODES.CIRCLE);
        render();
        broadcastState();
      });
      stageEl.querySelector('#btn-add-bots')?.addEventListener('click', addBots);
      stageEl.querySelector('#btn-start-game')?.addEventListener('click', () => {
        const res = startRound(state);
        if (!res.error) {
          state = res.state;
          if (state.phase === PHASES.VERSES) startWritingTimer();
          render();
          broadcastState();
          scheduleBotsForPhase();
        }
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.THEME_SUBMIT) {
      stageEl.innerHTML = `
        <div class="card poem-card" style="text-align:center;">
          <h2>🎭 Sugestão de Tema</h2>
          <p class="subtitle">Cada jogador sugere um tema secreto no celular (ninguém saberá quem escreveu).</p>
          <p style="font-size:1.4rem;color:var(--accent);font-weight:800;">
            ${state.themeSuggestions.length} de ${state.players.length} enviados
          </p>
          <div class="tv-actions-row" style="justify-content:center;">
            <button id="btn-start-theme-vote" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Abrir Votação de Tema →
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-start-theme-vote')?.addEventListener('click', () => {
        state = startThemeVote(state);
        render();
        broadcastState();
        scheduleBotsForPhase();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.THEME_VOTE) {
      const totalVotes = Object.keys(state.themeVotes).length;
      const themesHtml = state.themeSuggestions
        .map((t) => `<div class="verse-line"><span>${escapeHtml(t.text)}</span></div>`)
        .join('');
      stageEl.innerHTML = `
        <div class="card poem-card">
          <h2>🗳️ Votem no Tema da Rodada!</h2>
          <p class="subtitle">${totalVotes} de ${state.players.length} votaram (anônimo)</p>
          ${themesHtml}
          <div class="tv-actions-row">
            <button id="btn-finish-theme-vote" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Confirmar Tema Vencedor →
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-finish-theme-vote')?.addEventListener('click', () => {
        state = finalizeThemeVoteAndBegin(state);
        if (state.phase === PHASES.VERSES) startWritingTimer();
        render();
        broadcastState();
        scheduleBotsForPhase();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.SEEDS) {
      const count = Object.keys(state.seedWords).length;
      stageEl.innerHTML = `
        <div class="card poem-card" style="text-align:center;">
          <h2>🌱 Fase 1: Sementes de Rima</h2>
          <p class="subtitle">Cada jogador escolhe 1 palavra-base no celular para iniciar a roda.</p>
          <p style="font-size:1.4rem;color:var(--accent);font-weight:800;">
            ${count} de ${state.players.length} enviaram
          </p>
          <div class="tv-actions-row" style="justify-content:center;">
            <button id="btn-start-wheel" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Girar Roda de Rimas →
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-start-wheel')?.addEventListener('click', () => {
        state = startRhymeWheel(state);
        render();
        broadcastState();
        scheduleBotsForPhase();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.RHYME_WHEEL) {
      const famCount = Object.keys(state.wheelRhymes).length;
      stageEl.innerHTML = `
        <div class="card poem-card" style="text-align:center;">
          <h2>🔄 Fase 2: Roda de Rimas</h2>
          <p class="subtitle">Cada jogador recebeu a palavra de outro participante para criar uma rima.</p>
          <p style="font-size:1.4rem;color:var(--secondary);font-weight:800;">
            ${famCount} famílias de rima formadas
          </p>
          <div class="tv-actions-row" style="justify-content:center;">
            <button id="btn-finish-wheel" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Gerar Métrica e Escrever Versos →
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-finish-wheel')?.addEventListener('click', () => {
        state = finalizeWheelAndStartVerses(state);
        startWritingTimer();
        render();
        broadcastState();
        scheduleBotsForPhase();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.VERSES) {
      const filled = state.verses.filter(Boolean).length;
      const ctx = state.contextCard;
      const statusChips = state.players
        .map((p) => {
          const mySlots = state.assignments[p.id] || [];
          const done = mySlots.length > 0 && mySlots.every((s) => state.verses[s] !== null);
          return `<div class="player-chip"><span>${escapeHtml(p.name)}</span><span>${done ? '✅' : '✍️'}</span></div>`;
        })
        .join('');

      stageEl.innerHTML = `
        <div class="card poem-card" style="text-align:center;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <h2>✍️ Escrevam seus Versos!</h2>
            <span id="tv-writing-timer" class="timer-pill">⏱️ ${writingSecondsLeft}s</span>
          </div>
          ${moteHtml()}
          ${state.mote ? `<p class="subtitle">A resposta tem que terminar com <strong class="verse-ending">${escapeHtml(state.mote.rhyme)}</strong></p>` : ''}
          ${ctx ? `<div class="context-banner tilt-left"><span class="context-banner-title">${ctx.emoji} ${escapeHtml(ctx.title)}</span><span>${escapeHtml(ctx.situation)}</span></div>` : ''}
          <div class="players-grid">${statusChips}</div>
          <p style="font-size:1.3rem;color:var(--secondary);font-weight:800;">
            ${filled} / ${state.verses.length} versos prontos
          </p>
          <div class="tv-actions-row" style="justify-content:center;">
            <button id="btn-force-reveal" class="btn ${filled === state.verses.length ? 'btn-primary btn-lg' : 'btn-ghost'}" data-primary-cta="true" type="button">
              ${filled === state.verses.length ? 'Revelar Poema →' : 'Avançar mesmo assim →'}
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-force-reveal')?.addEventListener('click', () => {
        state = fillMissingVerses(state);
        state = startReveal(state);
        render();
        broadcastState();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.REVEAL) {
      const ctx = state.contextCard;
      const current = state.revealCount - 1;
      const wrapWords = (text) =>
        String(text || '')
          .split(/(\s+)/)
          .map((part) => (part.trim() ? `<span class="reveal-word">${escapeHtml(part)}</span>` : part))
          .join('');

      const versesHtml = state.verses
        .slice(0, state.revealCount)
        .map((v, idx) => {
          if (!v) return '<div class="verse-line verse-past"><em>(...)</em></div>';
          if (idx !== current) return verseHtml(v, idx, 'verse-past');
          return `<div class="verse-line rhyme-${rhymeLetter(idx)} verse-current">
            <span>${wrapWords(v.middle)} <span class="verse-ending">${wrapWords(v.ending)}</span></span>
          </div>`;
        })
        .join('');

      const allShown = state.revealCount >= state.verses.length;
      const ctaLabel = allShown ? 'Ir para Votação Anônima →' : 'Próximo Verso →';
      const schemeBadge =
        state.rhymeScheme && state.mode === MODES.CIRCLE
          ? `${state.rhymeScheme.name} (${state.rhymeScheme.pattern})`
          : `Resposta ${state.revealCount} de ${state.verses.length}`;

      const isCompact = state.verses.length > 6 ? 'compact' : '';
      stageEl.innerHTML = `
        <div class="card poem-card reveal-card ${isCompact}">
          <div class="reveal-header">
            <h2>🎤 ${ctx ? `${ctx.emoji} ${escapeHtml(ctx.title)}` : 'O Poema da Rodada'}</h2>
            <button id="btn-tts" class="btn btn-ghost" type="button" aria-pressed="${ttsEnabled}">${ttsEnabled ? '🔊 Voz ligada' : '🔇 Voz desligada'}</button>
          </div>
          <p class="subtitle">${escapeHtml(schemeBadge)}</p>
          ${moteHtml()}
          <div class="reveal-list">${versesHtml}</div>
          <div class="tv-actions-row">
            <button id="btn-next-reveal" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              ${ctaLabel}
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('.verse-current')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

      const spokenKey = `${state.round}-${state.revealCount}`;
      if (spokenKey !== lastSpokenKey) {
        lastSpokenKey = spokenKey;
        const v = state.verses[current];
        const prefix = state.mote ? `${state.mote.line}. ` : '';
        if (v) speak(`${prefix}${v.fullText}`);
      }

      stageEl.querySelector('#btn-tts')?.addEventListener('click', () => {
        clearTimers();
        ttsEnabled = !ttsEnabled;
        if (!ttsEnabled) window.speechSynthesis?.cancel();
        lastSpokenKey = '';
        render();
      });
      const goNextReveal = () => {
        clearTimers();
        state = advanceReveal(state);
        render();
        broadcastState();
        if (state.phase === PHASES.VOTE) scheduleBotsForPhase();
      };
      stageEl.querySelector('#btn-next-reveal')?.addEventListener('click', goNextReveal);

      const wordEls = Array.from(stageEl.querySelectorAll('.verse-current .reveal-word'));
      const totalWords = wordEls.length;
      const naturalReadSec = Math.max(3, Math.min(8, Math.ceil(totalWords * 0.45) + 2));

      if (totalWords > 0) {
        let elapsedMs = 120;
        wordEls.forEach((el, idx) => {
          const wordLen = (el.textContent || '').trim().length;
          const stepMs = Math.max(150, Math.min(300, 120 + wordLen * 15));
          const t = setTimeout(() => {
            el.classList.add('is-visible');
            if (idx === totalWords - 1) {
              startAutoAdvanceButton('#btn-next-reveal', ctaLabel, naturalReadSec, goNextReveal);
            }
          }, elapsedMs);
          addTimer(t);
          elapsedMs += stepMs;
        });
      } else {
        startAutoAdvanceButton('#btn-next-reveal', ctaLabel, naturalReadSec, goNextReveal);
      }

      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.VOTE) {
      const totalVotes = Object.keys(state.votes).length;
      const cat = state.voteCategory;
      const versesHtml = state.verses
        .map((v, idx) =>
          v ? verseHtml(v, idx, '', `<span class="verse-author">#${idx + 1}</span>`) : ''
        )
        .join('');

      const isCompact = state.verses.length > 6 ? 'compact' : '';
      stageEl.innerHTML = `
        <div class="card poem-card ${isCompact}">
          <h2>${cat ? `${cat.emoji} ${escapeHtml(cat.title)}` : '🗳️ Votem no Melhor Verso!'}</h2>
          <p class="subtitle">${cat ? `${escapeHtml(cat.description)} • ` : ''}${totalVotes} de ${state.players.filter((p) => getVotableSlots(state, p.id).length).length} votaram</p>
          ${moteHtml()}
          ${versesHtml}
          <div class="tv-actions-row">
            <button id="btn-show-results" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Encerrar Votação →
            </button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-show-results')?.addEventListener('click', () => {
        state = finalizeResults(state);
        render();
        broadcastState();
      });
      focusPrimaryCta();
      return;
    }

    if (state.phase === PHASES.RESULTS) {
      const counts = state.lastResults?.counts || state.verses.map(() => 0);
      const winnerSlots = state.lastResults?.winnerSlots || [];

      const revealedPoemHtml = state.verses
        .map((v, idx) =>
          v
            ? verseHtml(
                v,
                idx,
                winnerSlots.includes(idx) ? 'verse-winner' : '',
                `<span class="verse-author">${winnerSlots.includes(idx) ? `🏆 Verso da Rodada (+${GAME_CONFIG.BEST_VERSE_BONUS}) • ` : ''}por ${escapeHtml(v.authorName)} • ${counts[idx]} voto(s)</span>`
              )
            : ''
        )
        .join('');

      const ranked = [...state.players].sort((a, b) => b.score - a.score);
      const podiumOrder = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
      const podiumHtml = podiumOrder
        .map((p) => {
          const rank = ranked.indexOf(p) + 1;
          return `<div class="podium-col podium-${rank}">
            <strong>#${rank}</strong>
            <span>${escapeHtml(p.name)}</span>
            <span style="color:var(--accent);font-weight:800;">${p.score} pts</span>
          </div>`;
        })
        .join('');

      const highlights = analyzePoemHighlights(state.verses);
      const highlightsHtml = highlights.length
        ? `<div class="players-grid">${highlights
            .map((h) => `<div class="player-chip"><span>${h.badge}</span><span>${escapeHtml(h.author)}</span></div>`)
            .join('')}</div>`
        : '';

      const isCompact = state.verses.length > 6 ? 'compact' : '';
      stageEl.innerHTML = `
        <div class="card poem-card ${isCompact}">
          <h2>🏆 Autores Revelados & Placar (Rodada ${state.round})</h2>
          ${moteHtml()}
          ${revealedPoemHtml}
          ${highlightsHtml}
          <div class="podium-grid">${podiumHtml}</div>
          <div class="tv-actions-row">
            <button id="btn-next-round" class="btn btn-primary btn-lg" data-primary-cta="true" type="button">
              Próxima Rodada
            </button>
            <button id="btn-back-lobby" class="btn btn-ghost" type="button">Voltar ao Lobby</button>
          </div>
        </div>
      `;
      stageEl.querySelector('#btn-next-round')?.addEventListener('click', () => {
        const res = startRound(state);
        if (!res.error) {
          state = res.state;
          if (state.phase === PHASES.VERSES) startWritingTimer();
          render();
          broadcastState();
          scheduleBotsForPhase();
        }
      });
      stageEl.querySelector('#btn-back-lobby')?.addEventListener('click', () => {
        state = returnToLobby(state);
        render();
        broadcastState();
      });
      focusPrimaryCta();
    }
  }

  function initPeer(attempt = 0) {
    if (typeof window.Peer !== 'function') {
      return;
    }

    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
    }

    peer = new window.Peer(`arcana-rima-${roomCode}`, {
      config: { iceServers: ICE_SERVERS },
    });
    peer.on('error', (err) => {
      if (err?.type === 'unavailable-id' && attempt < 3) {
        roomCode = generateRoomCode();
        roomCodeEl.textContent = roomCode;
        render();
        initPeer(attempt + 1);
      }
    });
    peer.on('disconnected', () => {
      if (peer && !peer.destroyed) {
        peer.reconnect();
      }
    });
    peer.on('connection', (conn) => {
      const handleDisconnect = () => {
        state = removePlayer(state, conn.peer);
        connections.delete(conn.peer);
        render();
        broadcastState();
      };
      conn.on('data', (data) => handleClientMessage(conn, data));
      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    });
  }

  function start() {
    roomCode = generateRoomCode();
    roomCodeEl.textContent = roomCode;
    render();
    initPeer(0);
  }

  function cleanup() {
    clearAllTimers();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    connections.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    connections.clear();
    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peer = null;
    }
  }

  return { start, cleanup };
}
