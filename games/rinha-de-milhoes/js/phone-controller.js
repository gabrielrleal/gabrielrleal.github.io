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
import { loadScriptOnce, showToast } from './utils.js';

const PEER_PREFIX = 'rinha-milhoes-';
const STAGE_PX = 220;
const ROOSTER_PREVIEW_PX = 148;
const STAGE_OFFSET_SCALE = (ROOSTER_PREVIEW_PX * STICKER_OFFSET_RATIO) / STAGE_PX;

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerId: '',
  currentPhase: 'lobby',
  activeTab: 'powers',
  selectedStickerId: null,
  dragging: null,
  rooster: createRandomRooster('Faísca', 'local'),
  stageBound: false,
  confirmLeaveUntil: 0,
  confirmLeaveTimer: null,

  openPhoneMode(prefillRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    const codeInput = document.getElementById('input-room-code');
    if (prefillRoom && codeInput) {
      codeInput.value = String(prefillRoom).toUpperCase().slice(0, 4);
    }

    const nameInput = document.getElementById('input-player-name');
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = ROOSTER_NAMES[Math.floor(Math.random() * ROOSTER_NAMES.length)];
    }

    this.roomCode = '';
    const pill = document.getElementById('phone-room-pill');
    if (pill) {
      pill.textContent = '----';
      pill.classList.add('hidden');
    }

    this.resetLeaveButton();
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

  async connectToHost(code, name, role = 'fighter') {
    this.cleanupPeer();
    if (typeof window.Peer !== 'function') {
      showToast('Carregando conexão P2P...');
      try {
        await loadScriptOnce('./vendor/peerjs.min.js');
      } catch (e) {
        showToast('Não foi possível carregar a conexão P2P. Recarregue a página.');
        return;
      }
    }

    if (typeof window === 'undefined' || typeof window.Peer !== 'function') {
      showToast('PeerJS não carregou. Recarregue a página.');
      return;
    }

    try {
      const peer = new window.Peer();
      this.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
        this.conn = conn;

        conn.on('open', () => {
          this.roomCode = code;
          const pill = document.getElementById('phone-room-pill');
          if (pill) {
            pill.textContent = code;
            pill.classList.remove('hidden');
          }
          conn.send(role === 'audience'
            ? { type: 'join', name, role: 'audience' }
            : { type: 'join', name });
          if (role === 'audience') {
            this.showView('phone-spectator');
          } else {
            this.showView('phone-workshop');
            this.renderWorkshop();
          }
        });

        conn.on('data', data => this.handleServerMessage(data));
        conn.on('close', () => {
          showToast('Conexão com a TV foi encerrada.');
        });
        conn.on('error', err => {
          showToast(translatePeerError(err));
        });
      });

      peer.on('error', err => {
        showToast(translatePeerError(err));
      });
    } catch (err) {
      showToast(translatePeerError(err));
    }
  },

  handleServerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'join_error') {
      showToast(msg.message || 'Não foi possível entrar na sala.');
      document.getElementById('phone-room-pill')?.classList.add('hidden');
      this.showView('phone-join');
      return;
    }

    if (msg.type === 'state_sync') {
      this.currentPhase = msg.phase || 'lobby';
      if (msg.you?.id) this.playerId = msg.you.id;
      if (msg.you?.rooster && msg.phase === 'lobby' && !this.rooster.stickers.length) {
        this.rooster = sanitizeRooster(msg.you.rooster, this.rooster.name, this.playerId);
      }

      if (msg.phase === 'lobby' || msg.phase === 'workshop') {
        if (!msg.you?.ready) {
          this.showView('phone-workshop');
          this.renderWorkshop();
        } else {
          this.renderSpectator(msg);
          this.showView('phone-spectator');
        }
      } else {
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
      badge.textContent = 'Chaveamento na TV';
      title.textContent = inCurrentFight ? 'Você vai lutar já já!' : 'Prepare-se!';
      desc.textContent = msg.autoShowPaused
        ? 'Show automático pausado na TV.'
        : 'A próxima luta vai começar sozinha na TV!';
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
    slot.replaceChildren();

    const durationSec = Math.max(1, Math.round((pr.durationMs || 8000) / 1000));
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

    for (const opt of pr.options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const picked = pr.pickedChoiceId === opt.choiceId;
      btn.className = `prompt-option-btn ${picked ? 'is-picked' : ''}`;
      btn.disabled = Boolean(pr.pickedChoiceId);

      const em = document.createElement('span');
      em.className = 'prompt-opt-emoji';
      em.textContent = opt.emoji || '✨';

      const wrap = document.createElement('span');
      wrap.className = 'prompt-opt-text';
      const t = document.createElement('span');
      t.className = 'prompt-opt-title';
      t.textContent = opt.title || '';
      const s = document.createElement('span');
      s.className = 'prompt-opt-sub';
      s.textContent = opt.subtitle || '';
      wrap.append(t, s);

      btn.append(em, wrap);
      btn.addEventListener('click', () => {
        this.send({ type: 'prompt_choice', promptId: pr.promptId, choiceId: opt.choiceId });
      });
      slot.appendChild(btn);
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
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cheer-btn ${msg.betFighterId === f.id ? 'is-picked' : ''}`;
          btn.textContent = `🐓 ${f.name}`;
          btn.addEventListener('click', () => {
            this.send({ type: 'bracket_bet', matchId: msg.currentMatch.id, fighterId: f.id });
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
    this.send({ type: 'leave' });
    this.cleanupPeer();
    this.roomCode = '';
    const pill = document.getElementById('phone-room-pill');
    if (pill) {
      pill.textContent = '----';
      pill.classList.add('hidden');
    }
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-landing')?.classList.remove('hidden');
  },

  cleanupPeer() {
    try { this.conn?.close(); } catch (e) {}
    try { this.peer?.destroy(); } catch (e) {}
    this.conn = null;
    this.peer = null;
  }
};
