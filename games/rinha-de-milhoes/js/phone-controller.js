import {
  FUN_EMOJIS,
  MAX_FUN_STICKERS,
  MAX_POWER_STICKERS,
  MAX_STICKERS,
  POWER_EMOJIS,
  ROOSTER_COLORS,
  ROOSTER_NAMES,
  createRandomRooster
} from './data.js';
import { clamp, sanitizeName, sanitizeRooster, translatePeerError } from './protocol.js';
import { drawRooster, renderRoosterThumb } from './rooster-render.js';
import { showToast } from './utils.js';

const PEER_PREFIX = 'rinha-milhoes-';

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerId: '',
  activeTab: 'powers',
  selectedStickerId: null,
  dragging: null,
  rooster: createRandomRooster('Faísca', 'local'),
  stageBound: false,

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

  joinRoom() {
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
      showToast('Dê um nome para o seu galo!');
      return;
    }

    this.roomCode = code;
    this.rooster.name = name;
    document.getElementById('phone-room-pill').textContent = code;
    document.getElementById('input-rooster-name').value = name;

    this.connectToHost(code, name);
  },

  connectToHost(code, name) {
    this.cleanupPeer();
    if (typeof window.Peer !== 'function') {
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
          conn.send({ type: 'join', name });
          this.showView('phone-workshop');
          this.renderWorkshop();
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
      this.showView('phone-join');
      return;
    }

    if (msg.type === 'state_sync') {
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
      const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) / 0.38, -0.85, 0.85);
      const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) / 0.38, -0.85, 0.85);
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
  },

  addSticker(emoji, kind) {
    if (this.rooster.stickers.length >= MAX_STICKERS) {
      showToast(`Máximo de ${MAX_STICKERS} adesivos no galo! Remova um antes.`);
      return;
    }

    const powerCount = this.rooster.stickers.filter(s => s.kind === 'power').length;
    const funCount = this.rooster.stickers.filter(s => s.kind === 'fun').length;

    if (kind === 'power' && powerCount >= MAX_POWER_STICKERS) {
      showToast(`Limite de ${MAX_POWER_STICKERS} poderes por galo!`);
      return;
    }
    if (kind === 'fun' && funCount >= MAX_FUN_STICKERS) {
      showToast(`Limite de ${MAX_FUN_STICKERS} emojis de zoeira!`);
      return;
    }

    const id = 'st-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4);
    const offset = (this.rooster.stickers.length % 3 - 1) * 0.16;
    const st = {
      id,
      emoji,
      kind,
      x: Number(offset.toFixed(2)),
      y: kind === 'fun' ? -0.35 : 0.12,
      scale: 1,
      rotation: 0
    };

    this.rooster.stickers.push(st);
    this.selectedStickerId = id;
    this.renderWorkshop();
  },

  adjustSelected({ scaleDelta = 0, rotDelta = 0, remove = false } = {}) {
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
    if (rotDelta) st.rotation = ((st.rotation + rotDelta + 180) % 360) - 180;
    this.renderStickersLayer();
  },

  renderWorkshop() {
    this.renderBaseRooster();
    this.renderStickersLayer();
    this.renderColors();
    this.renderEmojiTray();
    this.updateCounts();
  },

  renderBaseRooster() {
    const canvas = document.getElementById('phone-rooster-base');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawRooster(ctx, { colorId: this.rooster.colorId, stickers: [] }, {
      cx: canvas.width / 2,
      cy: canvas.height / 2 + 4,
      size: 148,
      facing: 1,
      showGroundRing: false
    });
  },

  renderStickersLayer() {
    const stage = document.getElementById('phone-sticker-stage');
    if (!stage) return;

    stage.querySelectorAll('.sticker-node').forEach(n => n.remove());

    for (const st of this.rooster.stickers) {
      const node = document.createElement('div');
      node.className = `sticker-node ${st.id === this.selectedStickerId ? 'is-selected' : ''}`;
      node.textContent = st.emoji;
      node.style.left = `${(0.5 + st.x * 0.38) * 100}%`;
      node.style.top = `${(0.5 + st.y * 0.38) * 100}%`;
      node.style.transform = `scale(${st.scale}) rotate(${st.rotation}deg)`;

      node.addEventListener('pointerdown', e => {
        e.stopPropagation();
        this.selectedStickerId = st.id;
        this.dragging = st.id;
        node.setPointerCapture?.(e.pointerId);
        this.renderStickersLayer();
      });

      stage.appendChild(node);
    }

    const hasSel = Boolean(this.rooster.stickers.find(s => s.id === this.selectedStickerId));
    ['btn-st-smaller', 'btn-st-bigger', 'btn-st-rot-l', 'btn-st-rot-r', 'btn-st-delete'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = !hasSel;
    });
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

    if (this.activeTab === 'powers') {
      for (const p of POWER_EMOJIS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'emoji-pick-btn';
        btn.title = `${p.name}: ${p.shortDesc}`;
        btn.setAttribute('aria-label', `${p.name} - ${p.shortDesc}`);
        btn.textContent = p.emoji;
        btn.addEventListener('click', () => this.addSticker(p.emoji, 'power'));
        grid.appendChild(btn);
      }
    } else {
      for (const emoji of FUN_EMOJIS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'emoji-pick-btn';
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
      phase: 'workshop',
      you: { id: this.playerId, name: clean.name, ready: true, rooster: clean }
    });
    this.showView('phone-spectator');
    showToast('Galo enviado para a TV!');
  },

  renderSpectator(msg) {
    const rooster = msg.you?.rooster || this.rooster;
    document.getElementById('phone-spec-rooster-name').textContent = rooster.name || 'Seu Galo';
    document.getElementById('phone-spec-stickers').textContent =
      rooster.stickers?.length ? rooster.stickers.map(s => s.emoji).join(' ') : '🐓 Puro';

    const canvas = document.getElementById('phone-spec-canvas');
    if (canvas) renderRoosterThumb(canvas, rooster, 1);

    const badge = document.getElementById('phone-spec-badge');
    const title = document.getElementById('phone-spec-title');
    const desc = document.getElementById('phone-spec-desc');
    const editBtn = document.getElementById('btn-edit-again');

    const canEdit = msg.phase === 'lobby' || msg.phase === 'workshop';
    editBtn?.classList.toggle('hidden', !canEdit);

    const inCurrentFight = msg.currentMatch && (
      msg.currentMatch.fighterA?.id === this.playerId ||
      msg.currentMatch.fighterB?.id === this.playerId
    );

    if (msg.phase === 'champion') {
      const won = msg.champion && msg.champion.id === this.playerId;
      badge.textContent = won ? '🏆 Campeão!' : 'Fim do Torneio';
      title.textContent = won ? 'Você venceu a Rinha!' : `${msg.champion?.name || 'Galo'} venceu!`;
      desc.textContent = 'Olhe para a TV para iniciar um novo torneio.';
    } else if (msg.phase === 'fight' && msg.currentMatch) {
      badge.textContent = inCurrentFight ? '⚔️ É SUA VEZ!' : 'Luta ao Vivo';
      title.textContent = `${msg.currentMatch.fighterA?.name || 'A'} vs ${msg.currentMatch.fighterB?.name || 'B'}`;
      desc.textContent = inCurrentFight
        ? 'Seu galo está no octógono agora! Torça olhando pra TV!'
        : 'Acompanhe o combate ao vivo na TV.';
    } else if (msg.phase === 'bracket') {
      badge.textContent = 'Chaveamento na TV';
      title.textContent = inCurrentFight ? 'Você vai lutar já já!' : 'Prepare-se!';
      desc.textContent = 'Veja os confrontos do torneio na tela da TV.';
    } else {
      badge.textContent = 'Oficina Pronta';
      title.textContent = 'Galo na Roda!';
      desc.textContent = 'Aguardando os outros galos ficarem prontos na TV.';
    }
  },

  leaveRoom() {
    this.send({ type: 'leave' });
    this.cleanupPeer();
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
