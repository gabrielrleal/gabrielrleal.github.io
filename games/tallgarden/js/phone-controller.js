// Tallgarden — Controlador Mobile Noir Tabletop (filtros de alvo, D20/CD/Tabu nos verbos, INTRO sincronizada, zero import de tv-host)
import { ROLES, VERBS, VERB_LIST } from './data.js';
import {
  sanitizeName,
  sanitizeRoomCode,
  translatePeerError
} from './protocol.js';
import { playUiTick } from './sound.js';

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

function isKeyTarget(target) {
  if (!target) return false;
  if (target.kind === 'npc') return true;
  const keyTags = ['saida', 'chave_ato3', 'segredo', 'trancada', 'alcool', 'fogo', 'cura'];
  return Array.isArray(target.tags) && target.tags.some(t => keyTags.includes(t));
}

function classifyTagColor(tag) {
  if (['hostil', 'fogo', 'alcool', 'inflamavel', 'culpado'].includes(tag)) return 'tag-danger';
  if (['liquido', 'agua', 'molhado', 'escorregadio'].includes(tag)) return 'tag-water';
  if (['saida', 'cura'].includes(tag)) return 'tag-exit';
  if (['chave_ato3', 'segredo', 'trancada', 'informante'].includes(tag)) return 'tag-key';
  return '';
}

function doesVerbRiskTaboo(verb, view, selectedTarget) {
  const taboo = view?.taboo;
  if (!taboo) return false;
  const equip = view?.equipTags || [];
  const tTags = selectedTarget?.tags || [];
  if (taboo === 'furtivo' && verb === 'ESCONDER') return true;
  if (taboo === 'fogo' && equip.includes('fogo') && ['ATACAR', 'ARREMESSAR', 'USAR'].includes(verb)) return true;
  if (taboo === 'alcool' && tTags.includes('alcool') && ['ATACAR', 'ARREMESSAR', 'EMPURRAR'].includes(verb)) return true;
  if (taboo === 'barulho' && tTags.includes('fragil') && ['ATACAR', 'ARREMESSAR', 'EMPURRAR'].includes(verb)) return true;
  return false;
}

export const Phone = {
  peer: null,
  conn: null,
  roomCode: '',
  playerName: '',
  selectedRole: 'guerreiro',
  view: null,
  targetFilter: 'all',
  selectedTargetId: null,
  selectedVerb: null,
  confirmArmed: false,
  secretHidden: false,
  joined: false,
  intentionalLeave: false,
  heartbeatTimer: null,
  lastHostSeen: 0,

  openPhoneMode(initialRoom = '') {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.remove('hidden');

    this.joined = false;
    this.intentionalLeave = false;
    this.showDisconnectBanner(false);
    this.showError('');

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

  setTargetFilter(filterId) {
    this.targetFilter = filterId || 'all';
    const chips = document.querySelectorAll('#phone-target-filters [data-target-filter]');
    chips.forEach(chip => {
      chip.classList.toggle('active', chip.getAttribute('data-target-filter') === this.targetFilter);
    });
    this.renderPlayView();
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
    this.intentionalLeave = false;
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
        if (this.intentionalLeave) return;
        if (this.joined) {
          this.showDisconnectBanner(true, 'A TV encerrou ou perdeu a conexão.');
        } else {
          this.showError('Conexão fechada antes de entrar na sala.');
        }
      });

      conn.on('error', err => {
        if (this.intentionalLeave) return;
        const friendly = translatePeerError(err);
        if (this.joined) {
          this.showDisconnectBanner(true, friendly);
        } else {
          this.showError(friendly);
        }
      });
    });

    this.peer.on('error', err => {
      if (joinBtn) {
        joinBtn.disabled = false;
        joinBtn.textContent = 'ENTRAR NA SALA';
      }
      const friendly = translatePeerError(err);
      if (this.joined) {
        this.showDisconnectBanner(true, friendly);
      } else {
        this.showError(friendly);
      }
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
      if (this.joined && Date.now() - this.lastHostSeen > 8500) {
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
      if (!this.joined) {
        this.showError(text);
        return;
      }
      const statusBox = document.getElementById('phone-status-box');
      const statusText = document.getElementById('phone-status-text');
      if (statusBox && statusText) {
        statusText.textContent = text;
        statusBox.classList.remove('hidden');
      }
      return;
    }

    if (msg.type === 'welcome') {
      this.joined = true;
      this.intentionalLeave = false;
      this.showError('');
      this.showDisconnectBanner(false);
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
        const role = ROLES[p.roleId];
        const li = document.createElement('li');
        li.textContent = `• ${p.name} — ${role?.name || p.roleId} (${role?.summary || ''})${p.isBot ? ' [BOT]' : ''}`;
        list.appendChild(li);
      }
      return;
    }

    if (msg.type === 'turn_prompt') {
      this.joined = true;
      const prevAct = this.view?.act;
      const prevTurn = this.view?.turn;
      this.view = msg.payload;
      if (prevAct !== this.view.act || prevTurn !== this.view.turn || !this.view.locked) {
        this.selectedTargetId = null;
        this.selectedVerb = null;
        this.confirmArmed = false;
      }
      this.renderPlayView();
      this.showPanel('play');
      return;
    }

    if (msg.type === 'action_ack') {
      if (this.view) this.view.locked = true;
      this.confirmArmed = false;
      this.renderPlayView();
      const statusBox = document.getElementById('phone-status-box');
      const statusText = document.getElementById('phone-status-text');
      if (statusBox && statusText) {
        statusText.textContent = `✓ JOGADA TRAVADA: ${msg.payload.verb}. OLHE PARA A TV!`;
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
    const actGoal = document.getElementById('phone-act-goal');
    const introCard = document.getElementById('phone-intro-card');
    const introTitle = document.getElementById('phone-intro-title');
    const introHook = document.getElementById('phone-intro-hook');
    const planningUi = document.getElementById('phone-planning-ui');
    const targetsTitle = document.getElementById('phone-targets-title');
    const targetsList = document.getElementById('phone-targets-list');
    const verbsGrid = document.getElementById('phone-verbs-grid');
    const statusBox = document.getElementById('phone-status-box');

    const role = ROLES[v.roleId];
    if (heroTitle) heroTitle.textContent = `${v.name} • ${role?.name || v.roleId}`;
    if (heroHp) heroHp.textContent = `${v.hp}/${v.maxHp} PV ${makeBlocks(v.hp, v.maxHp, 6)}`;
    if (tabooBadge) tabooBadge.textContent = `[!] TABU: [${String(v.taboo || '').toUpperCase()}]`;
    if (secretText) secretText.textContent = v.secret || 'Sobreviva aos 3 atos.';
    if (actGoal) {
      actGoal.textContent = v.actObjective || `ATO ${v.act}/3 • ${v.roomName}`;
    }

    const isIntro = v.phase === 'INTRO';
    if (introCard) {
      introCard.classList.toggle('hidden', !isIntro);
      if (isIntro) {
        if (introTitle) introTitle.textContent = v.episodeTitle || 'TALLGARDEN';
        if (introHook) introHook.textContent = `${v.hookText || ''} Facção na área: ${v.faction || 'Desconhecida'}.`;
      }
    }
    if (planningUi) planningUi.classList.toggle('hidden', isIntro);
    if (statusBox && !v.locked) statusBox.classList.add('hidden');

    if (targetsTitle) {
      targetsTitle.textContent = `1. ALVO NA SALA (ATO ${v.act}/3 • ${v.roomName})`;
    }

    if (targetsList && !isIntro) {
      targetsList.textContent = '';
      const allTargets = v.targets || [];
      const counts = {
        all: allTargets.length,
        key: allTargets.filter(isKeyTarget).length,
        npc: allTargets.filter(t => t.kind === 'npc' || t.kind === 'hero').length,
        object: allTargets.filter(t => t.kind === 'object').length
      };
      const filterLabels = {
        all: `TODOS (${counts.all})`,
        key: `DESTAQUES (${counts.key})`,
        npc: `NPCS (${counts.npc})`,
        object: `OBJETOS (${counts.object})`
      };
      document.querySelectorAll('#phone-target-filters [data-target-filter]').forEach(chip => {
        const fid = chip.getAttribute('data-target-filter');
        if (filterLabels[fid]) chip.textContent = filterLabels[fid];
      });

      const filtered = allTargets.filter(t => {
        if (t.id === this.selectedTargetId) return true;
        if (this.targetFilter === 'key') return isKeyTarget(t);
        if (this.targetFilter === 'npc') return t.kind === 'npc' || t.kind === 'hero';
        if (this.targetFilter === 'object') return t.kind === 'object';
        return true;
      });
      const listToShow = filtered.length > 0 ? filtered : allTargets;

      for (const t of listToShow) {
        const isSel = this.selectedTargetId === t.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `phone-btn target-btn${isSel ? ' selected' : ''}`;
        btn.setAttribute('data-target-id', t.id);
        btn.disabled = Boolean(v.locked);

        const topRow = document.createElement('div');
        topRow.className = 'target-row-top';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'target-name';
        nameSpan.textContent = `${isSel ? '▶ ' : ''}${t.name}`;

        const kindSpan = document.createElement('span');
        kindSpan.className = 'target-kind';
        const kindLabel = t.kind === 'npc' ? 'NPC' : t.kind === 'hero' ? 'ALIADO' : 'OBJETO';
        kindSpan.textContent = `${kindLabel} • ${t.hp}/${t.maxHp} PV`;

        topRow.append(nameSpan, kindSpan);
        btn.appendChild(topRow);

        if (t.tags?.length) {
          const tagsRow = document.createElement('div');
          tagsRow.className = 'target-tags';
          for (const tag of t.tags.slice(0, 4)) {
            const pill = document.createElement('span');
            const colorCls = classifyTagColor(tag);
            pill.className = `tag-pill${colorCls ? ` ${colorCls}` : ''}`;
            pill.textContent = `[${tag.toUpperCase()}]`;
            tagsRow.appendChild(pill);
          }
          btn.appendChild(tagsRow);
        }

        targetsList.appendChild(btn);
      }
    }

    const selectedTarget = (v.targets || []).find(t => t.id === this.selectedTargetId) || null;
    const stats = v.stats || role?.stats || { FOR: 0, DES: 0, INT: 0, CAR: 0 };

    if (verbsGrid && !isIntro) {
      verbsGrid.textContent = '';
      for (const verb of v.verbs || VERB_LIST) {
        const def = VERBS[verb] || { attr: 'FOR', dc: 11 };
        const mod = stats[def.attr] ?? 0;
        const modSign = mod >= 0 ? `+${mod}` : `${mod}`;
        const tabooRisk = doesVerbRiskTaboo(verb, v, selectedTarget);
        const isSel = this.selectedVerb === verb;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `phone-btn verb-btn${isSel ? ' selected' : ''}`;
        btn.setAttribute('data-verb', verb);
        btn.disabled = Boolean(v.locked);

        const top = document.createElement('div');
        top.className = 'verb-top';

        const lbl = document.createElement('span');
        lbl.className = 'verb-label';
        lbl.textContent = `${isSel ? '▶ ' : ''}${verb}`;
        top.appendChild(lbl);

        if (tabooRisk) {
          const warn = document.createElement('span');
          warn.className = 'verb-taboo-warn';
          warn.textContent = '! TABU';
          top.appendChild(warn);
        }

        const meta = document.createElement('span');
        meta.className = 'verb-meta';
        meta.textContent = `${def.attr} ${modSign} • CD ${def.dc}`;

        btn.append(top, meta);
        verbsGrid.appendChild(btn);
      }
    }

    this.renderConfirmBar();
  },

  selectTarget(targetId) {
    if (!this.view || this.view.locked || this.view.phase === 'INTRO') return;
    playUiTick();
    this.selectedTargetId = targetId;
    this.confirmArmed = false;
    this.renderPlayView();
    document.getElementById('phone-verbs-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest'
    });
  },

  selectVerb(verb) {
    if (!this.view || this.view.locked || this.view.phase === 'INTRO') return;
    playUiTick();
    this.selectedVerb = verb;
    this.confirmArmed = false;
    this.renderPlayView();
  },

  renderConfirmBar() {
    const btn = document.getElementById('btn-phone-confirm');
    if (!btn || !this.view) return;

    if (this.view.phase === 'INTRO') {
      btn.disabled = true;
      btn.textContent = 'AGUARDANDO ABERTURA NA TV...';
      return;
    }

    if (this.view.locked) {
      btn.disabled = true;
      btn.textContent = '✓ JOGADA CONFIRMADA • AGUARDE A TV';
      return;
    }

    if (!this.selectedTargetId || !this.selectedVerb) {
      btn.disabled = true;
      btn.textContent = !this.selectedTargetId ? '1. TOQUE EM UM ALVO ACIMA' : '2. ESCOLHA O VERBO';
      return;
    }

    const target = this.view.targets?.find(t => t.id === this.selectedTargetId);
    const targetName = target ? target.name.toUpperCase() : 'ALVO';
    btn.disabled = false;
    btn.textContent = this.confirmArmed
      ? `CONFIRMAR E TRAVAR: ${this.selectedVerb} → ${targetName}`
      : `ENVIAR: ${this.selectedVerb} → ${targetName}`;
  },

  handleConfirmClick() {
    if (!this.view || this.view.locked || !this.selectedTargetId || !this.selectedVerb) return;
    playUiTick();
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
    if (btn) btn.textContent = this.secretHidden ? '[MOSTRAR SEGREDO]' : '[OCULTAR SEGREDO]';
  },

  leaveRoom() {
    this.intentionalLeave = true;
    this.joined = false;
    this.showDisconnectBanner(false);
    this.showError('');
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
