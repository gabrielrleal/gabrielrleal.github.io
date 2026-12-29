import { StoryState } from '../game-state.js';
import { GAME_CONFIG } from './config.js';
import { downloadChroniclePng } from './chronicle-card.js';
import { renderAvatarSvg, renderCastSvg, renderSceneSvg } from './illustrations.js';
import { buildStateDelta, validateClientMessage } from './protocol.js';
import { Sound } from './sound.js';
import {
  buildInviteUrl,
  escapeHtml,
  loadScriptOnce,
  mapPeerError,
  showToast
} from './utils.js';

const PEER_PREFIX = GAME_CONFIG.peerPrefix;

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < GAME_CONFIG.roomCodeLength; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const TV = {
  state: new StoryState(),
  peer: null,
  roomCode: '',
  connections: new Map(), // peerId -> { conn, playerId }
  stepTimer: null,
  chooseTimer: null,
  countdownInterval: null,
  secondsLeft: 0,
  paused: false,

  get phase() {
    return this.state.phase;
  },

  get players() {
    return this.state.players;
  },

  async startHost() {
    this.paused = false;
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.remove('hidden');

    this.clearTimers();
    this.state.reset();
    this.renderAll();
    document.getElementById('btn-fill-bots')?.focus();

    await this.initPeer();
  },

  async initPeer() {
    const statusEl = document.getElementById('tv-peer-status');
    if (statusEl) statusEl.textContent = 'Preparando sala...';
    try {
      await loadScriptOnce('./vendor/peerjs.min.js');
      await loadScriptOnce('./vendor/qrcode.min.js');
    } catch {
      if (statusEl) statusEl.textContent = 'Modo local';
      return;
    }

    if (typeof window.Peer !== 'function') {
      if (statusEl) statusEl.textContent = 'Modo local';
      return;
    }

    this.cleanupPeer();
    this.roomCode = randomRoomCode();
    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    const attempt = (this.peerInitAttempts || 0) + 1;
    this.peerInitAttempts = attempt;

    this.peer = new window.Peer(peerId, { config: { iceServers: GAME_CONFIG.iceServers } });
    this.peer.on('open', () => {
      this.peerInitAttempts = 0;
      if (statusEl) statusEl.textContent = `Sala ${this.roomCode} aberta`;
      this.renderQrAndCode();
    });

    this.peer.on('connection', conn => {
      conn.on('data', raw => this.handleClientMessage(conn, raw));
      conn.on('close', () => this.handleDisconnect(conn));
      conn.on('error', () => this.handleDisconnect(conn));
    });

    this.peer.on('disconnected', () => {
      if (!this.peer?.destroyed) {
        try { this.peer.reconnect(); } catch {}
      }
    });

    this.peer.on('error', err => {
      if (err?.type === 'unavailable-id') {
        const codeEl = document.getElementById('tv-room-code');
        if (codeEl) codeEl.textContent = '----';
        const qrBox = document.getElementById('tv-qr-box');
        if (qrBox) qrBox.innerHTML = '';
        if (this.peerInitAttempts < 3) {
          setTimeout(() => this.initPeer(), 350);
          return;
        }
        if (statusEl) statusEl.textContent = 'Não foi possível abrir a sala. Recarregue a página.';
        return;
      }
      if (statusEl) statusEl.textContent = mapPeerError(err);
    });
  },

  safeSend(conn, payload) {
    if (!conn) return;
    if (conn.open) {
      try { conn.send(payload); } catch {}
      return;
    }
    conn.once('open', () => {
      try { conn.send(payload); } catch {}
    });
  },

  renderQrAndCode() {
    const codeEl = document.getElementById('tv-room-code');
    if (codeEl) codeEl.textContent = this.roomCode || '----';

    const qrBox = document.getElementById('tv-qr-box');
    if (qrBox && this.roomCode && typeof window.QRCode === 'function') {
      qrBox.innerHTML = '';
      new window.QRCode(qrBox, {
        text: buildInviteUrl(this.roomCode),
        width: 120,
        height: 120,
        colorDark: '#1f1c18',
        colorLight: '#faf7f0'
      });
    }
  },

  spawnFloatingEmoji(emoji) {
    const layer = document.getElementById('tv-emoji-layer');
    if (!layer || !emoji) return;
    const span = document.createElement('span');
    span.className = 'emoji-bubble';
    span.textContent = emoji;
    span.style.left = `${18 + Math.round(Math.random() * 64)}%`;
    layer.appendChild(span);
    Sound.emoji();
    span.addEventListener('animationend', () => span.remove(), { once: true });
  },

  handleClientMessage(conn, raw) {
    const parsed = validateClientMessage(raw);
    if (!parsed.ok) {
      conn.send({ type: 'error', message: parsed.error });
      return;
    }
    const { payload } = parsed;

    if (payload.type === 'join') {
      const existing = this.state.players.find(
        p =>
          !p.isBot &&
          ((payload.reconnectId && p.id === payload.reconnectId) ||
            p.name.toLowerCase() === payload.name.toLowerCase())
      );
      if (existing) {
        if (existing.connected === true) {
          conn.send({ type: 'error', message: 'Esse nome já está em uso nesta sala.' });
          return;
        }
        existing.connected = true;
        if (payload.avatarPhoto) existing.avatarPhoto = payload.avatarPhoto;
        this.connections.set(conn.peer, { conn, playerId: existing.id });
        conn.send({ type: 'joined', playerId: existing.id, name: existing.name });
        this.broadcastState();
        this.renderAll();
        return;
      }

      const res = this.state.addPlayer({
        id: conn.peer,
        name: payload.name,
        styleId: payload.styleId,
        avatarPhoto: payload.avatarPhoto
      });
      if (!res.ok) {
        conn.send({ type: 'error', message: res.error });
        return;
      }
      this.connections.set(conn.peer, { conn, playerId: res.player.id });
      conn.send({ type: 'joined', playerId: res.player.id, name: res.player.name });
      Sound.plop();
      this.broadcastState();
      this.renderAll();
      return;
    }

    const entry = this.connections.get(conn.peer);
    if (!entry) return;

    if (payload.type === 'leave') {
      this.state.removePlayer(entry.playerId);
      this.connections.delete(conn.peer);
      this.broadcastState();
      this.renderAll();
      return;
    }

    if (payload.type === 'react') {
      this.spawnFloatingEmoji(payload.emoji);
      return;
    }

    if (payload.type === 'vip_cmd') {
      const actor = this.state.players.find(p => p.id === entry.playerId);
      if (!actor?.isLeader) return;
      if (payload.cmd === 'start' && this.state.phase === 'lobby') {
        this.startGame();
      } else if (payload.cmd === 'skip_intro') {
        this.clearTimers();
        this.state.skipIntro();
        Sound.pageTurn();
        this.broadcastState();
        this.renderAll();
        this.scheduleNextAutoStep();
      } else if (payload.cmd === 'finish' && this.state.phase === 'chapter_end') {
        this.finishStory();
      } else if (payload.cmd === 'play_again' && this.state.phase === 'chronicle') {
        this.startHost();
      }
      return;
    }

    if (payload.type === 'choose') {
      const res = this.state.submitChoice(entry.playerId, payload.optionId);
      if (!res.ok) {
        conn.send({ type: 'error', message: res.error });
        return;
      }
      Sound.plop();
      this.broadcastState();
      this.renderAll();

      const humans = this.state.players.filter(p => !p.isBot && p.connected !== false);
      const allHumansReady = humans.length > 0 && humans.every(p => this.state.choices.has(p.id));
      if (allHumansReady) {
        this.clearTimers();
        const rev = this.state.beginReveal();
        Sound.react(rev.beat?.vibe, 0);
        this.broadcastState();
        this.renderAll();
        this.scheduleNextAutoStep();
      }
      return;
    }

    if (payload.type === 'vote_next') {
      const res = this.state.submitNextVote(entry.playerId, payload.targetId);
      if (!res.ok) {
        conn.send({ type: 'error', message: res.error });
        return;
      }
      Sound.plop();
      if (res.allVoted) {
        this.clearTimers();
        this.state.resolveNextVote();
        Sound.pageTurn();
        this.broadcastState();
        this.renderAll();
        this.scheduleNextAutoStep();
      } else {
        this.broadcastState();
        this.renderAll();
      }
    }
  },

  handleDisconnect(conn) {
    const entry = this.connections.get(conn.peer);
    if (!entry) return;
    if (this.state.phase === 'lobby') {
      this.state.removePlayer(entry.playerId);
    } else {
      const player = this.state.players.find(p => p.id === entry.playerId);
      if (player) {
        player.connected = false;
        if (player.isLeader) {
          const nextHuman = this.state.players.find(
            p => !p.isBot && p.connected !== false && p.id !== player.id
          );
          if (nextHuman) {
            player.isLeader = false;
            nextHuman.isLeader = true;
          }
        }
      }
    }
    this.connections.delete(conn.peer);
    this.broadcastState();
    this.renderAll();
  },

  broadcastState() {
    const snap = this.state.getSnapshot();
    for (const { conn, playerId } of this.connections.values()) {
      if (conn && conn.open) {
        try {
          conn.send(buildStateDelta(snap, playerId));
        } catch {}
      }
    }
  },

  fillWithBots(count = 4) {
    this.state.fillWithBots(count);
    Sound.plop();
    this.broadcastState();
    this.renderAll();
    document.getElementById('btn-lobby-start')?.focus();
  },

  removePlayerFromLobby(playerId) {
    if (this.state.removePlayer(playerId)) {
      this.broadcastState();
      this.renderAll();
    }
  },

  startGame() {
    const res = this.state.startStory();
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    Sound.fanfare();
    this.broadcastState();
    this.renderAll();
    this.scheduleNextAutoStep();
  },

  advanceStep() {
    this.clearTimers();
    const p = this.state.phase;
    if (p === 'intro_title' || p === 'intro_cast') {
      this.state.advanceIntro();
      Sound.plop();
    } else if (p === 'scene_setup') {
      this.state.openChoices();
      Sound.plop();
    } else if (p === 'scene_choose') {
      const rev = this.state.beginReveal();
      Sound.react(rev.beat?.vibe, 0);
    } else if (p === 'scene_reveal') {
      const res = this.state.advanceReveal();
      if (res.isOutcome) Sound.diceRoll(res.outcome?.rollTier);
      else Sound.react(res.beat?.vibe, this.state.revealIndex - 1);
    } else {
      return;
    }
    this.broadcastState();
    this.renderAll();
    this.scheduleNextAutoStep();
  },

  nextChapter(targetPlaceId = null) {
    this.clearTimers();
    this.state.startNextChapter(targetPlaceId);
    Sound.pageTurn();
    this.broadcastState();
    this.renderAll();
    this.scheduleNextAutoStep();
  },

  finishStory() {
    this.clearTimers();
    this.state.finishStory();
    Sound.fanfare();
    this.broadcastState();
    this.renderAll();
  },

  async copyChronicle() {
    const text = this.state.buildShareableText();
    try {
      await navigator.clipboard.writeText(text);
      showToast('História copiada! Pode colar no grupo dos amigos.');
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  },

  downloadCard() {
    const ok = downloadChroniclePng(this.state.getSnapshot());
    if (ok) showToast('Card PNG baixado! Pronto pra mandar no WhatsApp.');
  },

  clearTimers() {
    clearTimeout(this.stepTimer);
    clearTimeout(this.chooseTimer);
    clearInterval(this.countdownInterval);
    this.stepTimer = null;
    this.chooseTimer = null;
    this.countdownInterval = null;
  },

  scheduleNextAutoStep() {
    this.clearTimers();
    if (this.paused) return;

    const { timers } = GAME_CONFIG;
    const p = this.state.phase;
    if (p === 'intro_title') {
      this.stepTimer = setTimeout(() => this.advanceStep(), timers.introTitleMs);
      return;
    }
    if (p === 'intro_cast') {
      const done = this.state.castRevealIndex >= this.state.players.length;
      this.stepTimer = setTimeout(() => this.advanceStep(), done ? timers.introCastDoneMs : timers.introCastStepMs);
      return;
    }
    if (p === 'scene_setup') {
      this.stepTimer = setTimeout(() => this.advanceStep(), timers.sceneSetupMs);
      return;
    }
    if (p === 'scene_choose') {
      const humans = this.state.players.filter(pl => !pl.isBot && pl.connected !== false);
      if (humans.length === 0) {
        this.stepTimer = setTimeout(() => this.advanceStep(), timers.sceneChooseBotsOnlyMs);
        return;
      }
      this.secondsLeft = timers.sceneChooseSeconds;
      this.updateTimerLabel();
      this.countdownInterval = setInterval(() => {
        this.secondsLeft = Math.max(0, this.secondsLeft - 1);
        if (this.secondsLeft > 0 && this.secondsLeft <= timers.countdownTickWarningSeconds) Sound.tick();
        this.updateTimerLabel();
      }, 1000);
      this.chooseTimer = setTimeout(() => this.advanceStep(), timers.sceneChooseSeconds * 1000);
      return;
    }
    if (p === 'scene_reveal') {
      this.stepTimer = setTimeout(() => this.advanceStep(), timers.sceneRevealMs);
      return;
    }
    if (p === 'chapter_end') {
      const humans = this.state.players.filter(pl => !pl.isBot && pl.connected !== false);
      if (humans.length > 0) {
        this.chooseTimer = setTimeout(() => {
          this.state.resolveNextVote();
          Sound.pageTurn();
          this.broadcastState();
          this.renderAll();
          this.scheduleNextAutoStep();
        }, timers.chapterEndVoteMs);
      }
    }
  },

  updateTimerLabel() {
    const el = document.getElementById('tv-choose-timer');
    if (!el) return;
    if (this.state.phase === 'scene_choose' && this.secondsLeft > 0) {
      el.textContent = `${this.secondsLeft}s`;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  },

  toggleMute() {
    const isMuted = Sound.toggleMute();
    const btn = document.getElementById('btn-tv-mute');
    if (btn) btn.textContent = isMuted ? '🔇' : '🔊';
  },

  setPaused(val) {
    this.paused = Boolean(val);
    if (this.paused) this.clearTimers();
    else this.scheduleNextAutoStep();
  },

  renderAll() {
    const snap = this.state.getSnapshot();
    const lobbyEl = document.getElementById('tv-lobby');
    const bookEl = document.getElementById('tv-book');
    const chronicleEl = document.getElementById('tv-chronicle');
    const goalEl = document.getElementById('tv-goal-pill');

    lobbyEl?.classList.toggle('hidden', snap.phase !== 'lobby');
    bookEl?.classList.toggle('hidden', snap.phase === 'lobby' || snap.phase === 'chronicle');
    chronicleEl?.classList.toggle('hidden', snap.phase !== 'chronicle');

    if (goalEl) {
      const showGoal = Boolean(snap.nightGoal && snap.phase !== 'lobby' && snap.phase !== 'intro_title' && snap.phase !== 'chronicle');
      goalEl.textContent = showGoal ? `🎯 ${snap.nightGoal}` : '';
      goalEl.classList.toggle('hidden', !showGoal);
    }

    const metricsEl = document.getElementById('tv-world-metrics');
    if (metricsEl) {
      const m = this.state.director?.metrics;
      const showMetrics = Boolean(m && snap.phase !== 'lobby' && snap.phase !== 'intro_title' && snap.phase !== 'chronicle' && (m.chaos > 0 || m.fame > 0 || m.heat > 0));
      metricsEl.textContent = showMetrics ? `🔥 Caos ${m.chaos} · ⭐ Fama ${m.fame} · 🚨 Suspeita ${m.heat}` : '';
      metricsEl.classList.toggle('hidden', !showMetrics);
    }

    const tvScreen = document.getElementById('screen-tv');
    if (tvScreen) {
      tvScreen.classList.remove('mood-caos', 'mood-charme', 'mood-drama', 'mood-fuga');
      const activeMood =
        snap.phase === 'chapter_end'
          ? snap.dominantVibe
          : snap.phase === 'scene_reveal'
            ? snap.players.find(p => p.id === snap.activeRevealPlayerId)?.lastVibe
            : null;
      if (activeMood) tvScreen.classList.add(`mood-${activeMood}`);
    }

    if (snap.phase === 'lobby') {
      this.renderLobby(snap);
    } else if (snap.phase === 'chronicle') {
      this.renderChronicle(snap);
    } else {
      this.renderBook(snap);
    }
  },

  renderLobby(snap) {
    const listEl = document.getElementById('tv-lobby-players');
    if (listEl) {
      if (snap.players.length === 0) {
        listEl.innerHTML =
          '<p class="empty-note">Escaneie o QR Code no celular ou adicione Bots para testar.</p>';
      } else {
        listEl.innerHTML = snap.players
          .map(
            p => `<div class="cast-card">
              <div class="cast-avatar">${renderAvatarSvg(p)}</div>
              <div class="cast-name">${escapeHtml(p.name)}</div>
              <button class="btn-remove" data-remove-id="${escapeHtml(p.id)}" type="button" aria-label="Remover ${escapeHtml(p.name)}">✕</button>
            </div>`
          )
          .join('');
      }
    }
    const startBtn = document.getElementById('btn-lobby-start');
    if (startBtn) startBtn.disabled = snap.players.length < 2;
  },

  renderBook(snap) {
    const titleBlank = document.getElementById('book-title-splash');
    const frameEl = document.getElementById('book-frame');
    const kickerEl = document.getElementById('book-kicker');
    const diceEl = document.getElementById('book-dice-pill');
    const narrationEl = document.getElementById('book-narration');
    const readyBar = document.getElementById('book-ready-bar');
    const chapterActions = document.getElementById('book-chapter-actions');
    const nextBtn = document.getElementById('btn-tv-next');

    const isTitleSplash = snap.phase === 'intro_title';
    titleBlank?.classList.toggle('hidden', !isTitleSplash);
    frameEl?.classList.toggle('hidden', isTitleSplash);
    narrationEl?.classList.toggle('hidden', isTitleSplash);

    if (kickerEl) {
      if (snap.phase === 'intro_cast') {
        kickerEl.textContent = 'Prólogo';
        kickerEl.classList.remove('hidden');
      } else if (snap.scene && !isTitleSplash) {
        const climax = GAME_CONFIG.climaxChapter || 6;
        const capLabel =
          snap.chapterNumber <= climax
            ? `Capítulo ${snap.chapterNumber} de ${climax}`
            : `Capítulo ${snap.chapterNumber} · Modo Infinito`;
        kickerEl.textContent = `${capLabel} · ${snap.scene.title}`;
        kickerEl.classList.remove('hidden');
      } else {
        kickerEl.classList.add('hidden');
      }
    }

    if (frameEl && !isTitleSplash) {
      frameEl.innerHTML =
        snap.phase === 'intro_cast'
          ? renderCastSvg(snap.players, snap.castRevealIndex)
          : renderSceneSvg(snap);
    }

    if (diceEl) {
      if (snap.phase === 'chapter_end' && snap.lastRoll) {
        const { value, tier } = snap.lastRoll;
        const label =
          tier === 'crit_fail'
            ? `💀 d20: ${value} · FALHA CRÍTICA!`
            : tier === 'fail'
              ? `😬 d20: ${value} · DEU RUIM!`
              : tier === 'crit'
                ? `✨ d20: ${value} · CRÍTICO ÉPICO!`
                : `🎲 d20: ${value} · DEU CERTO!`;
        const cssTier = tier === 'crit_fail' ? 'fail' : tier;
        diceEl.textContent = label;
        diceEl.className = `dice-pill tier-${cssTier}`;
      } else {
        diceEl.className = 'dice-pill hidden';
      }
    }

    if (narrationEl && !isTitleSplash) {
      narrationEl.textContent = snap.narration || '';
    }

    if (readyBar) {
      if (snap.phase === 'scene_choose') {
        const chosen = new Set(snap.chosenPlayerIds || []);
        readyBar.innerHTML = snap.players
          .map(
            p => `<span class="ready-pill ${chosen.has(p.id) ? 'is-done' : ''}">
              <span class="style-dot" style="background:${p.color}"></span>
              ${escapeHtml(p.name)} ${chosen.has(p.id) ? '✓' : '…'}
            </span>`
          )
          .join('');
        readyBar.classList.remove('hidden');
      } else {
        readyBar.classList.add('hidden');
      }
    }

    if (chapterActions) {
      if (snap.phase === 'chapter_end') {
        const votes = snap.nextVoteCounts || {};
        const destButtons = (snap.nextDestinations || [])
          .map(d => {
            const v = votes[d.id] ? ` (${votes[d.id]})` : '';
            const cls = snap.isClimaxMoment ? 'btn-ghost' : 'btn-ink';
            return `<button class="${cls}" type="button" data-next-place="${escapeHtml(d.id)}">${d.icon || '➡️'} ${escapeHtml(d.label)}${v}</button>`;
          })
          .join('');
        const finVotes = votes.__finish__ ? ` (${votes.__finish__})` : '';
        const finBtn = snap.isClimaxMoment
          ? `<button id="btn-finish-story" class="btn-ink" type="button">🏁 Encerrar e Ver História${finVotes}</button>`
          : '';
        chapterActions.innerHTML = `${finBtn}${destButtons}`;
        chapterActions.classList.remove('hidden');
      } else {
        chapterActions.classList.add('hidden');
      }
    }
    nextBtn?.classList.toggle('hidden', snap.phase === 'chapter_end');
    this.updateTimerLabel();
  },

  renderChronicle(snap) {
    const titleEl = document.getElementById('chronicle-title');
    if (titleEl) titleEl.textContent = snap.storyTitle || 'Nossa História';

    const verdictEl = document.getElementById('chronicle-verdict');
    if (verdictEl) {
      verdictEl.textContent = snap.goalVerdict ? `✨ ${snap.goalVerdict}` : '';
      verdictEl.classList.toggle('hidden', !snap.goalVerdict);
    }

    const routeEl = document.getElementById('chronicle-route');
    if (routeEl) {
      const route = (snap.routeNames || []).join(' → ');
      routeEl.textContent = route ? `🗺️ Rota: ${route}` : '';
      routeEl.classList.toggle('hidden', !route);
    }

    const chaptersEl = document.getElementById('chronicle-chapters');
    if (chaptersEl) {
      chaptersEl.innerHTML = (snap.chapters || [])
        .map(
          ch => `<article class="chronicle-chapter">
            <h3>Capítulo ${ch.number} — ${escapeHtml(ch.title)}</h3>
            <p>${escapeHtml(ch.reactions.join(' '))}</p>
            <p class="chronicle-ending">${escapeHtml(ch.endingText)}</p>
          </article>`
        )
        .join('');
    }

    const awardsEl = document.getElementById('chronicle-awards');
    if (awardsEl) {
      awardsEl.innerHTML = (snap.awards || [])
        .map(
          a => `<div class="award-pill">
            <strong>${escapeHtml(a.title)}</strong>
            <span>${escapeHtml(a.player)}${a.detail ? ` · ${escapeHtml(a.detail)}` : ''}</span>
          </div>`
        )
        .join('');
    }
  },

  cleanupPeer() {
    for (const { conn } of this.connections.values()) {
      try {
        if (conn.open) conn.send({ type: 'room_closed' });
      } catch {}
      try { conn.close(); } catch {}
    }
    this.connections.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  },

  cleanup() {
    this.paused = false;
    this.clearTimers();
    this.cleanupPeer();
  }
};
