import { MAX_GROUP_HP, MAX_MANA, MAX_SUMMONS_PER_PLAYER, QUICK_ADJECTIVES, SURPRISE_SPELLS } from './data.js';
import {
  getOrCreateReconnectId,
  loadScriptOnce,
  mapPeerError,
  showToast
} from './utils.js';
import { getAutocompleteSuggestions, parseSummonText } from './word-parser.js';

function vibrateSafe(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
}

const PEER_PREFIX = 'arcana-mdc-';

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerName: '',
  objectsData: null,
  adjectivesData: null,
  currentMana: 60,
  wordCounts: {},
  pingInterval: null,
  lastRttMs: null,
  wakeLock: null,
  boundViewportResize: null,
  boundVisibilityChange: null,
  uiBound: false,

  async open(prefillRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    this.bindUi();

    const roomInput = document.getElementById('phone-room-input');
    if (roomInput && prefillRoom) {
      roomInput.value = prefillRoom.toUpperCase().slice(0, 6);
    }

    document.getElementById('phone-connect-panel')?.classList.remove('hidden');
    document.getElementById('phone-play-panel')?.classList.add('hidden');
    document.getElementById('phone-quota-badge')?.classList.add('hidden');
    document.getElementById('phone-name-input')?.focus();

    if (!this.objectsData || !this.adjectivesData) {
      try {
        const [objRes, adjRes] = await Promise.all([
          fetch('./data/objects.json'),
          fetch('./data/adjectives.json')
        ]);
        if (objRes.ok) this.objectsData = await objRes.json();
        if (adjRes.ok) this.adjectivesData = await adjRes.json();
      } catch {}
    }
  },

  bindUi() {
    if (this.uiBound) return;
    this.uiBound = true;

    document.getElementById('btn-phone-join')?.addEventListener('click', () => {
      this.connectToRoom();
    });

    document.getElementById('btn-phone-reconnect')?.addEventListener('click', () => {
      this.connectToRoom();
    });

    document.getElementById('btn-phone-back')?.addEventListener('click', () => {
      this.leaveRoom();
      document.getElementById('screen-phone')?.classList.add('hidden');
      document.getElementById('screen-landing')?.classList.remove('hidden');
      document.getElementById('btn-choose-tv')?.focus();
    });

    // Tocar no Grimório central gera pulso bônus de Mana (+3)
    document.getElementById('btn-phone-mana-tap')?.addEventListener('click', () => {
      vibrateSafe(12);
      this.send({ type: 'tap_mana' });
    });

    document.getElementById('btn-phone-open-cast')?.addEventListener('click', () => {
      this.openSummonModal();
    });

    document.getElementById('btn-phone-surprise')?.addEventListener('click', () => {
      const pick = SURPRISE_SPELLS[Math.floor(Math.random() * SURPRISE_SPELLS.length)];
      vibrateSafe(18);
      this.send({ type: 'summon', text: pick });
    });

    // Adapta modal de conjuração ao teclado nativo (iOS/Android visualViewport)
    if (typeof window !== 'undefined' && window.visualViewport) {
      this.boundViewportResize = () => {
        const modal = document.getElementById('phone-summon-modal');
        if (!modal || modal.classList.contains('hidden')) return;
        const vv = window.visualViewport;
        modal.style.height = `${Math.round(vv.height)}px`;
      };
      window.visualViewport.addEventListener('resize', this.boundViewportResize);
    }

    this.boundVisibilityChange = () => {
      if (document.visibilityState === 'visible' && this.conn?.open) {
        this.requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    document.getElementById('btn-phone-summon-close')?.addEventListener('click', () => {
      this.closeSummonModal();
    });

    const summonInput = document.getElementById('phone-summon-input');
    summonInput?.addEventListener('input', () => {
      this.renderAutocomplete();
      this.updateCostPreview();
    });

    document.getElementById('phone-summon-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const text = summonInput?.value?.trim() || '';
      if (!text) return;
      this.send({ type: 'summon', text });
      if (summonInput) summonInput.value = '';
      this.closeSummonModal();
    });
  },

  async connectToRoom() {
    const statusEl = document.getElementById('phone-connect-status');
    const nameInput = document.getElementById('phone-name-input');
    const roomInput = document.getElementById('phone-room-input');

    this.playerName = (nameInput?.value || '').trim().slice(0, 14) || 'Mago';
    this.roomCode = (roomInput?.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (!this.roomCode) {
      if (statusEl) statusEl.textContent = 'Digite o código que aparece na TV.';
      roomInput?.focus();
      return;
    }

    if (statusEl) statusEl.textContent = 'Conectando ao círculo na TV...';
    try {
      await loadScriptOnce('./vendor/peerjs.min.js');
    } catch {
      if (statusEl) statusEl.textContent = 'Erro ao carregar módulo P2P.';
      return;
    }

    this.cleanupPeer();
    this.peer = new window.Peer();

    this.peer.on('open', () => {
      const hostId = `${PEER_PREFIX}${this.roomCode}`;
      const conn = this.peer.connect(hostId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        document.getElementById('phone-reconnect-bar')?.classList.add('hidden');
        conn.send({
          type: 'join',
          name: this.playerName,
          reconnectId: getOrCreateReconnectId()
        });
        this.startPingLoop();
        this.requestWakeLock();
      });

      conn.on('data', data => this.onHostMessage(data));

      conn.on('close', () => {
        this.stopPingLoop();
        document.getElementById('phone-reconnect-bar')?.classList.remove('hidden');
      });

      conn.on('error', err => {
        if (statusEl) statusEl.textContent = mapPeerError(err);
      });
    });

    this.peer.on('error', err => {
      if (statusEl) statusEl.textContent = mapPeerError(err);
      document.getElementById('phone-reconnect-bar')?.classList.remove('hidden');
    });
  },

  onHostMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'pong' && Number.isFinite(Number(msg.t))) {
      const rtt = Math.max(0, Math.min(9999, Math.round(Date.now() - Number(msg.t))));
      this.lastRttMs = rtt;
      this.renderPingBadge(rtt);
      return;
    }

    if (msg.type === 'error') {
      const statusEl = document.getElementById('phone-connect-status');
      if (statusEl) statusEl.textContent = msg.message || 'Não foi possível entrar.';
      showToast(msg.message || 'Erro ao conectar.');
      return;
    }

    if (msg.type === 'summon_rejected') {
      vibrateSafe([40, 30, 40]);
      const panel = document.getElementById('phone-play-panel');
      if (panel) {
        panel.classList.remove('shake-error');
        void panel.offsetWidth;
        panel.classList.add('shake-error');
      }
      showToast(msg.reason || 'Conjuração bloqueada.');
      return;
    }

    if (msg.type === 'state') {
      document.getElementById('phone-connect-panel')?.classList.add('hidden');
      document.getElementById('phone-play-panel')?.classList.remove('hidden');

      const nameEl = document.getElementById('phone-player-status');
      if (nameEl) nameEl.textContent = msg.playerName || this.playerName;

      const hp = msg.groupHp ?? MAX_GROUP_HP;
      const maxHp = msg.maxGroupHp ?? MAX_GROUP_HP;
      const hpText = document.getElementById('phone-hp-text');
      const hpFill = document.getElementById('phone-hp-fill');
      if (hpText) hpText.textContent = `${hp} / ${maxHp}`;
      if (hpFill) hpFill.style.transform = `scaleX(${Math.max(0, Math.min(1, hp / maxHp))})`;

      this.currentMana = msg.mana ?? 0;
      this.wordCounts = msg.wordCounts || {};
      const maxMana = msg.maxMana ?? MAX_MANA;
      const manaText = document.getElementById('phone-mana-text');
      const manaFill = document.getElementById('phone-mana-fill');
      if (manaText) manaText.textContent = `${this.currentMana} / ${maxMana}`;
      if (manaFill) manaFill.style.transform = `scaleX(${Math.max(0, Math.min(1, this.currentMana / maxMana))})`;

      const quotaText = `${msg.activeSummons ?? 0}/${msg.maxSummons ?? MAX_SUMMONS_PER_PLAYER}`;
      const badge = document.getElementById('phone-quota-badge');
      const footerQuota = document.getElementById('phone-footer-quota');
      if (badge) {
        badge.textContent = quotaText;
        badge.classList.remove('hidden');
      }
      if (footerQuota) footerQuota.textContent = `Ativos: ${quotaText}`;

      const waveLabel = document.getElementById('phone-wave-label');
      if (waveLabel) {
        waveLabel.textContent =
          msg.phase === 'lobby'
            ? 'No círculo — aguardando TV iniciar...'
            : `Onda ${msg.waveNumber}/${msg.totalWaves}: ${msg.waveTitle}`;
      }

      const restrEl = document.getElementById('phone-restriction-label');
      const modalRestr = document.getElementById('phone-modal-restriction');
      if (msg.restrictionLabel) {
        if (restrEl) {
          restrEl.textContent = `🚫 ${msg.restrictionLabel}`;
          restrEl.classList.remove('hidden');
        }
        if (modalRestr) {
          modalRestr.textContent = `⚠️ ${msg.restrictionLabel}`;
          modalRestr.classList.remove('hidden');
        }
      } else {
        restrEl?.classList.add('hidden');
        modalRestr?.classList.add('hidden');
      }

      this.renderRecentSpells(msg.recentSpells || []);
      this.updateCostPreview();
    }
  },

  renderRecentSpells(spells) {
    const box = document.getElementById('phone-recent-spells');
    if (!box) return;
    const key = spells.join('|');
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.innerHTML = '';

    if (spells.length === 0) {
      box.innerHTML = '<span class="muted-text">Suas últimas 3 magias aparecerão aqui.</span>';
      return;
    }

    for (const spell of spells) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = `⚡ ${spell}`;
      btn.addEventListener('click', () => {
        this.send({ type: 'summon', text: spell });
      });
      box.appendChild(btn);
    }
  },

  openSummonModal() {
    this.renderAdjectivePills();
    this.renderAutocomplete();
    this.updateCostPreview();
    const modal = document.getElementById('phone-summon-modal');
    if (modal) {
      modal.classList.remove('hidden');
      if (typeof window !== 'undefined' && window.visualViewport) {
        modal.style.height = `${Math.round(window.visualViewport.height)}px`;
      }
    }
    document.getElementById('phone-summon-input')?.focus();
  },

  closeSummonModal() {
    const modal = document.getElementById('phone-summon-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.height = '';
    }
  },

  updateCostPreview() {
    const input = document.getElementById('phone-summon-input');
    const badge = document.getElementById('phone-cost-badge');
    const btn = document.getElementById('btn-phone-summon-send');
    if (!badge) return;

    const text = input?.value?.trim() || '';
    const parsed =
      text && this.objectsData
        ? parseSummonText(text, this.objectsData, this.adjectivesData || {})
        : null;
    const baseCost = parsed ? parsed.cost : 25;
    const wordKey = parsed ? (parsed.isFallback ? parsed.normalizedQuery : parsed.key) : '';
    const uses = wordKey ? this.wordCounts[wordKey] || 0 : 0;
    const mult = uses === 0 ? 1 : uses === 1 ? 1.5 : 2.0;
    const cost = Math.min(100, Math.round(baseCost * mult));
    badge.textContent = uses > 0 ? `⚡ ${cost} (Repetida)` : `⚡ ${cost}`;
    if (btn) {
      btn.disabled = Boolean(text && this.currentMana < cost);
    }
  },

  renderAutocomplete() {
    const box = document.getElementById('phone-autocomplete');
    const input = document.getElementById('phone-summon-input');
    if (!box || !input) return;
    const list = getAutocompleteSuggestions(input.value, this.objectsData, 3);
    box.innerHTML = '';
    for (const item of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = `${item.emoji} ${item.label}`;
      btn.addEventListener('click', () => {
        input.value = item.key;
        this.updateCostPreview();
        input.focus();
      });
      box.appendChild(btn);
    }
  },

  renderAdjectivePills() {
    const box = document.getElementById('phone-adjectives');
    const input = document.getElementById('phone-summon-input');
    if (!box || !input) return;
    box.innerHTML = '';
    for (const adj of QUICK_ADJECTIVES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = `${adj.emoji} ${adj.label}`;
      btn.addEventListener('click', () => {
        const cur = input.value.trim();
        input.value = cur ? `${cur} ${adj.key}` : adj.key;
        this.updateCostPreview();
        input.focus();
      });
      box.appendChild(btn);
    }
  },

  startPingLoop() {
    this.stopPingLoop();
    const sendPing = () => {
      if (!this.conn?.open) return;
      this.send({ type: 'ping', t: Date.now(), rtt: this.lastRttMs });
    };
    sendPing();
    this.pingInterval = setInterval(sendPing, 2000);
  },

  stopPingLoop() {
    clearInterval(this.pingInterval);
    this.pingInterval = null;
    this.lastRttMs = null;
    document.getElementById('phone-ping-badge')?.classList.add('hidden');
  },

  renderPingBadge(rtt) {
    const el = document.getElementById('phone-ping-badge');
    if (!el) return;
    el.textContent = `📶 ${rtt}ms`;
    el.classList.remove('hidden', 'ping-mid', 'ping-bad');
    if (rtt > 120) el.classList.add('ping-bad');
    else if (rtt > 40) el.classList.add('ping-mid');
  },

  send(payload) {
    try {
      if (this.conn?.open) {
        this.conn.send(payload);
      }
    } catch {}
  },

  leaveRoom() {
    this.send({ type: 'leave' });
    this.cleanupPeer();
  },

  async requestWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
        this.wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch {}
  },

  releaseWakeLock() {
    try {
      this.wakeLock?.release?.();
    } catch {}
    this.wakeLock = null;
  },

  cleanupPeer() {
    this.stopPingLoop();
    this.releaseWakeLock();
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
