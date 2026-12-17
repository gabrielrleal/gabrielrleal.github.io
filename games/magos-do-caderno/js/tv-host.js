import { SummonerGameState, computeEffectiveManaCost } from '../game-state.js';
import {
  BOT_SPELLS,
  MAX_MANA,
  MAX_SUMMONS_PER_PLAYER,
  QUICK_ADJECTIVES,
  SURPRISE_SPELLS,
  loadGameData
} from './data.js';
import { ArenaPhysicsWorld } from './physics-world.js';
import { buildGrimoireDelta, validateClientMessage } from './protocol.js';
import { ArenaRenderer } from './renderer.js';
import { Sound } from './sound.js';
import { SpriteBaker } from './sprite-baker.js';
import {
  buildInviteUrl,
  escapeHtml,
  loadScriptOnce,
  mapPeerError,
  showToast
} from './utils.js';
import { getAutocompleteSuggestions, parseSummonText } from './word-parser.js';

const PEER_PREFIX = 'arcana-mdc-';

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const TV = {
  state: new SummonerGameState(),
  data: null,
  world: null,
  renderer: null,
  spriteBaker: new SpriteBaker(),
  peer: null,
  roomCode: '',
  connections: new Map(), // peerId -> { conn, playerId }
  rafId: null,
  lastFrameTime: 0,
  statusSyncTimer: null,
  botTimer: null,
  paused: false,
  soloGrimoireVisible: false,
  uiBound: false,

  get phase() {
    return this.state.phase;
  },

  get players() {
    return this.state.players;
  },

  async startHost() {
    document.getElementById('screen-landing')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-tv')?.classList.remove('hidden');

    this.cleanupLoopAndWorld();
    this.state.reset();
    this.bindUi();

    if (!this.data) {
      try {
        this.data = await loadGameData('./data');
        this.state.setWaves(this.data.wavesData);
      } catch {
        showToast('Erro ao carregar ondas e dicionário.');
        return;
      }
    }

    this.renderLobby();
    document.getElementById('btn-solo-test')?.focus();
    await this.initPeer();
  },

  bindUi() {
    if (this.uiBound) return;
    this.uiBound = true;

    document.getElementById('btn-solo-test')?.addEventListener('click', () => {
      this.state.ensureSoloPlayer('Você');
      this.soloGrimoireVisible = true;
      this.startBattle(0);
    });

    document.getElementById('btn-fill-bots')?.addEventListener('click', () => {
      if (this.state.players.length === 0) {
        this.state.ensureSoloPlayer('Você');
      }
      const added = this.state.fillWithBots(2);
      if (added > 0) {
        Sound.summon();
        showToast(`${added} bot(s) entraram no círculo!`);
      }
      this.renderLobby();
      document.getElementById('btn-lobby-start')?.focus();
    });

    document.getElementById('btn-lobby-start')?.addEventListener('click', () => {
      // Se só houver jogador local ou bots, abre o mini-grimório para facilitar o controle
      this.soloGrimoireVisible = this.connections.size === 0;
      this.startBattle(0);
    });

    document.getElementById('btn-tv-toggle-grimoire')?.addEventListener('click', () => {
      this.soloGrimoireVisible = !this.soloGrimoireVisible;
      this.renderSoloGrimoire();
    });

    document.getElementById('btn-tv-restart')?.addEventListener('click', () => {
      this.restartBattle();
    });

    document.getElementById('btn-overlay-next')?.addEventListener('click', () => {
      this.nextWave();
    });

    document.getElementById('btn-overlay-replay')?.addEventListener('click', () => {
      this.restartBattle();
    });

    document.getElementById('btn-tv-mute')?.addEventListener('click', e => {
      const muted = Sound.toggleMute();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
    });

    // Mini-Grimório Solo no PC
    document.getElementById('btn-solo-tap-mana')?.addEventListener('click', () => {
      const human = this.getPrimaryHumanPlayer();
      if (!human) return;
      const res = this.state.tapMana(human.id, Date.now());
      if (res.ok) {
        Sound.tap();
        this.renderSoloGrimoire();
      }
    });

    document.getElementById('btn-solo-surprise')?.addEventListener('click', () => {
      const human = this.getPrimaryHumanPlayer();
      if (!human) return;
      const pick = SURPRISE_SPELLS[Math.floor(Math.random() * SURPRISE_SPELLS.length)];
      this.handleSummon(human.id, pick);
    });

    const soloInput = document.getElementById('solo-summon-input');
    soloInput?.addEventListener('input', () => {
      this.renderSoloAutocomplete();
      this.updateSoloCostPreview();
    });

    document.getElementById('solo-summon-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const text = soloInput?.value?.trim() || '';
      if (!text) return;
      const human = this.getPrimaryHumanPlayer();
      if (human) {
        const res = this.handleSummon(human.id, text);
        if (res.ok && soloInput) {
          soloInput.value = '';
          this.renderSoloAutocomplete();
          this.updateSoloCostPreview();
        }
      }
    });
  },

  getPrimaryHumanPlayer() {
    return this.state.players.find(p => !p.isBot) || this.state.players[0] || null;
  },

  async initPeer() {
    const statusEl = document.getElementById('tv-peer-status');
    if (statusEl) statusEl.textContent = 'Preparando círculo...';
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

    this.peer = new window.Peer(peerId);
    this.peer.on('open', () => {
      if (statusEl) statusEl.textContent = `Sala ${this.roomCode} aberta`;
      this.renderQrAndCode();
    });

    this.peer.on('connection', conn => this.handleConnection(conn));

    this.peer.on('error', err => {
      if (statusEl) statusEl.textContent = mapPeerError(err);
      if (err?.type === 'unavailable-id') {
        setTimeout(() => this.initPeer(), 600);
      }
    });
  },

  renderQrAndCode() {
    const codeEl = document.getElementById('tv-room-code');
    if (codeEl) codeEl.textContent = this.roomCode || '----';
    const qrBox = document.getElementById('tv-qr-box');
    if (!qrBox || !this.roomCode) return;
    qrBox.innerHTML = '';
    const url = buildInviteUrl(this.roomCode);
    if (typeof window.QRCode === 'function') {
      new window.QRCode(qrBox, {
        text: url,
        width: 144,
        height: 144,
        colorDark: '#242129',
        colorLight: '#ffffff'
      });
    } else {
      qrBox.textContent = this.roomCode;
    }
  },

  handleConnection(conn) {
    conn.on('data', raw => {
      const msg = validateClientMessage(raw);
      if (!msg) return;
      this.onClientMessage(conn, msg);
    });

    conn.on('close', () => {
      const entry = this.connections.get(conn.peer);
      if (entry) {
        this.state.removePlayer(entry.playerId);
        this.connections.delete(conn.peer);
        this.renderLobby();
        this.renderHud();
      }
    });
  },

  onClientMessage(conn, msg) {
    if (msg.type === 'join') {
      const res = this.state.addPlayer({
        id: conn.peer,
        name: msg.name,
        reconnectId: msg.reconnectId
      });
      if (!res.ok) {
        conn.send({ type: 'error', message: res.error });
        return;
      }
      this.connections.set(conn.peer, { conn, playerId: res.player.id });
      Sound.summon();
      showToast(res.reconnected ? `${res.player.name} reconectou!` : `${res.player.name} entrou no círculo!`);
      this.renderLobby();
      this.renderHud();
      this.sendStatusTo(conn, res.player.id);
      return;
    }

    const entry = this.connections.get(conn.peer);
    if (!entry) return;
    const playerId = entry.playerId;

    if (msg.type === 'leave') {
      this.state.removePlayer(playerId);
      this.connections.delete(conn.peer);
      this.renderLobby();
      this.renderHud();
      return;
    }

    if (msg.type === 'ping') {
      try {
        if (conn?.open) conn.send({ type: 'pong', t: msg.t });
      } catch {}
      if (msg.rtt !== null) {
        const player = this.state.getPlayer(playerId);
        if (player) {
          player.pingMs = msg.rtt;
          if (this.phase === 'lobby') this.renderLobby();
          else this.renderHud();
        }
      }
      return;
    }

    if (msg.type === 'restart_game') {
      this.restartBattle();
      return;
    }

    if (this.phase !== 'playing') return;

    if (msg.type === 'tap_mana') {
      const res = this.state.tapMana(playerId, Date.now());
      if (res.ok) {
        this.sendStatusTo(conn, playerId);
      }
    } else if (msg.type === 'summon') {
      const res = this.handleSummon(playerId, msg.text);
      if (!res.ok) {
        conn.send({ type: 'summon_rejected', reason: res.reason });
      }
      this.sendStatusTo(conn, playerId);
    }
  },

  sendStatusTo(conn, playerId) {
    try {
      if (conn?.open) {
        conn.send(buildGrimoireDelta(this.state, playerId));
      }
    } catch {}
  },

  broadcastStatus() {
    for (const { conn, playerId } of this.connections.values()) {
      this.sendStatusTo(conn, playerId);
    }
  },

  async startBattle(waveIdx = 0) {
    try {
      await loadScriptOnce('./vendor/matter.min.js');
    } catch {
      showToast('Falha ao carregar motor de física.');
      return;
    }

    if (typeof window.Matter === 'undefined') {
      showToast('Motor de física indisponível.');
      return;
    }

    this.state.startBattle(waveIdx);
    this.showStageView();
    this.mountArenaWave();
    this.renderHud();
    this.renderSoloAdjectives();
    this.renderSoloAutocomplete();
    this.renderSoloGrimoire();
    this.broadcastStatus();
    this.startLoop();
    this.startBotAi();

    if (this.soloGrimoireVisible) {
      document.getElementById('solo-summon-input')?.focus();
    }
  },

  mountArenaWave() {
    const wave = this.state.currentWave;
    if (!wave) return;

    if (this.world) this.world.destroy();

    const canvas = document.getElementById('tv-canvas');
    if (canvas && !this.renderer) {
      this.renderer = new ArenaRenderer(canvas, this.spriteBaker);
    }

    this.world = new ArenaPhysicsWorld(window.Matter, {
      onSound: name => Sound[name]?.(),
      onDamageDealt: (ownerId, dmg) => this.state.recordDamage(ownerId, dmg),
      onComboTriggered: ({ comboName, color, ownerId, primerOwnerId }) => {
        this.state.totalCombos += 1;
        const p2 = this.state.getPlayer(ownerId);
        const p1 = primerOwnerId && primerOwnerId !== ownerId ? this.state.getPlayer(primerOwnerId) : null;
        const names = p1 && p2 ? `${p1.name} + ${p2.name}` : p2?.name || 'Magos';
        this.world?.showComboBanner(`${comboName} (${names})`, color);
        Sound.win();
      },
      onEnemyDefeated: () => {
        this.state.totalEnemiesDefeated += 1;
      },
      onSummonRemoved: summonId => {
        this.state.removeSummonById(summonId);
        this.renderHud();
        this.renderSoloGrimoire();
        this.broadcastStatus();
      },
      onCircleDamaged: amount => {
        Sound.hurt();
        this.state.damageGroup(amount);
        this.broadcastStatus();
        if (this.phase === 'defeat') {
          this.showEndOverlay('defeat');
        }
      },
      onWaveCleared: () => {
        if (this.phase !== 'playing') return;
        this.state.completeWave();
        Sound.win();
        this.broadcastStatus();
        this.showEndOverlay(this.phase);
      }
    });

    this.world.loadWave(wave);
    document.getElementById('tv-overlay')?.classList.add('hidden');
  },

  handleSummon(playerId, rawText) {
    if (!this.world || !this.data || this.phase !== 'playing') {
      return { ok: false, reason: 'A batalha não está ativa.' };
    }

    const parsed = parseSummonText(rawText, this.data.objectsData, this.data.adjectivesData);
    if (!parsed) {
      return { ok: false, reason: 'Digite um objeto!' };
    }

    const tempId = `pending-${Date.now()}`;
    const check = this.state.registerSummon(playerId, parsed, tempId);
    if (!check.ok) {
      Sound.error();
      showToast(check.reason, 1800);
      return check;
    }

    if (check.evictedSummonId) {
      Sound.pop();
      this.world.removeSummon(check.evictedSummonId, '#ffd166');
    }

    const realId = this.world.spawnSummon(playerId, parsed);
    const player = this.state.getPlayer(playerId);
    if (player) {
      const idx = player.summonIds.indexOf(tempId);
      if (idx !== -1) player.summonIds[idx] = realId;
    }

    Sound.summon();
    if (check.healed > 0) {
      showToast(`💖 ${player?.name || 'Mago'} curou +${check.healed} HP do Grupo!`, 2000);
    } else {
      showToast(`${player?.name || 'Mago'} conjurou ${parsed.emoji} ${parsed.label}!`, 1700);
    }
    this.renderHud();
    this.renderSoloGrimoire();
    this.broadcastStatus();
    return { ok: true, parsed };
  },

  showEndOverlay(kind) {
    const overlay = document.getElementById('tv-overlay');
    const kicker = document.getElementById('tv-overlay-kicker');
    const title = document.getElementById('tv-overlay-title');
    const sub = document.getElementById('tv-overlay-sub');
    const nextBtn = document.getElementById('btn-overlay-next');
    const wave = this.state.currentWave;

    const topWizard = [...this.state.players].sort((a, b) => b.damageDealt - a.damageDealt)[0];
    const mvpText = topWizard ? ` Destaque: ${topWizard.name} (${topWizard.damageDealt} dano).` : '';

    if (kind === 'defeat') {
      if (kicker) kicker.textContent = 'CÍRCULO QUEBRADO';
      if (title) title.textContent = '💥 Os inimigos invadiram a página!';
      if (sub) sub.textContent = `Vocês conjuraram ${this.state.totalSummons} objetos e derrotaram ${this.state.totalEnemiesDefeated} inimigos.${mvpText}`;
      nextBtn?.classList.add('hidden');
      document.getElementById('btn-overlay-replay')?.focus();
    } else if (kind === 'victory') {
      if (kicker) kicker.textContent = 'PÁGINA SALVA!';
      if (title) title.textContent = '🏆 Slime Rei Derrotado!';
      if (sub) sub.textContent = `Total de ${this.state.totalSummons} conjurações na batalha!${mvpText}`;
      nextBtn?.classList.add('hidden');
      document.getElementById('btn-overlay-replay')?.focus();
    } else {
      if (kicker) kicker.textContent = `ONDA ${wave?.number || 1} CONCLUÍDA!`;
      if (title) title.textContent = '✨ Avanço Garantido!';
      if (sub) sub.textContent = `Grupo recuperou +20 HP! Preparem-se para a próxima onda.${mvpText}`;
      if (nextBtn) {
        nextBtn.textContent = 'Próxima Onda →';
        nextBtn.classList.remove('hidden');
        nextBtn.focus();
      }
    }

    overlay?.classList.remove('hidden');
  },

  nextWave() {
    this.state.nextWave();
    this.mountArenaWave();
    this.renderHud();
    this.renderSoloGrimoire();
    this.broadcastStatus();
  },

  restartBattle() {
    if (!this.data) return;
    this.state.startBattle(0);
    this.mountArenaWave();
    this.renderHud();
    this.renderSoloGrimoire();
    this.broadcastStatus();
    Sound.pop();
    showToast('Nova batalha iniciada!', 1300);
  },

  startLoop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.lastFrameTime = performance.now();

    const tick = now => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      if (!this.world || !this.renderer) return;

      if (!this.paused && this.phase === 'playing') {
        this.state.regenerateMana(dt);
        this.world.step(dt);
      }

      this.renderer.render(this.world, this.state, now / 1000);
    };

    this.rafId = requestAnimationFrame(tick);

    clearInterval(this.statusSyncTimer);
    this.statusSyncTimer = setInterval(() => {
      if (this.phase === 'playing' && !this.paused) {
        this.renderSoloGrimoire();
        this.broadcastStatus();
      }
    }, 350);
  },

  startBotAi() {
    clearInterval(this.botTimer);
    this.botTimer = setInterval(() => {
      if (this.paused || this.phase !== 'playing' || !this.world) return;
      const bots = this.state.players.filter(p => p.isBot);
      for (const bot of bots) {
        if (bot.mana >= 35 && bot.summonIds.length < MAX_SUMMONS_PER_PLAYER) {
          const spell = BOT_SPELLS[Math.floor(Math.random() * BOT_SPELLS.length)];
          this.handleSummon(bot.id, spell);
        }
      }
    }, 2200);
  },

  renderSoloGrimoire() {
    const panel = document.getElementById('tv-solo-grimoire');
    if (!panel) return;
    panel.classList.toggle('hidden', !this.soloGrimoireVisible);
    if (!this.soloGrimoireVisible) return;

    const human = this.getPrimaryHumanPlayer();
    if (!human) return;

    const mana = Math.floor(human.mana);
    const manaText = document.getElementById('solo-mana-text');
    const manaFill = document.getElementById('solo-mana-fill');
    const quota = document.getElementById('solo-quota-pill');
    if (manaText) manaText.textContent = `${mana} / ${MAX_MANA}`;
    if (manaFill) manaFill.style.transform = `scaleX(${Math.max(0, Math.min(1, mana / MAX_MANA))})`;
    if (quota) quota.textContent = `${human.summonIds.length}/${MAX_SUMMONS_PER_PLAYER}`;

    this.updateSoloCostPreview();

    const recentBox = document.getElementById('solo-recent-spells');
    if (recentBox) {
      const prevKey = recentBox.dataset.key || '';
      const nextKey = human.recentSpells.join('|');
      if (prevKey !== nextKey) {
        recentBox.dataset.key = nextKey;
        recentBox.innerHTML = '';
        if (human.recentSpells.length === 0) {
          recentBox.innerHTML = '<span class="muted-text">Suas últimas 3 magias aparecem aqui.</span>';
        } else {
          for (const spell of human.recentSpells) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip-btn';
            btn.textContent = `⚡ ${spell}`;
            btn.addEventListener('click', () => this.handleSummon(human.id, spell));
            recentBox.appendChild(btn);
          }
        }
      }
    }
  },

  updateSoloCostPreview() {
    const input = document.getElementById('solo-summon-input');
    const badge = document.getElementById('solo-cost-badge');
    const btn = document.getElementById('btn-solo-submit');
    const human = this.getPrimaryHumanPlayer();
    if (!badge || !this.data) return;

    const text = input?.value?.trim() || '';
    const parsed = text ? parseSummonText(text, this.data.objectsData, this.data.adjectivesData) : null;
    const eff = parsed ? computeEffectiveManaCost(parsed, this.state.wordCounts) : { cost: 25, repeated: false };
    badge.textContent = eff.repeated ? `⚡ ${eff.cost} (2×)` : `⚡ ${eff.cost}`;
    if (btn && human) {
      btn.disabled = Boolean(text && human.mana + 0.01 < eff.cost);
    }
  },

  renderSoloAutocomplete() {
    const box = document.getElementById('solo-autocomplete');
    const input = document.getElementById('solo-summon-input');
    if (!box || !input || !this.data) return;
    const list = getAutocompleteSuggestions(input.value, this.data.objectsData, 3);
    box.innerHTML = '';
    for (const item of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = `${item.emoji} ${item.label}`;
      btn.addEventListener('click', () => {
        input.value = item.key;
        this.updateSoloCostPreview();
        input.focus();
      });
      box.appendChild(btn);
    }
  },

  renderSoloAdjectives() {
    const box = document.getElementById('solo-adjectives');
    const input = document.getElementById('solo-summon-input');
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
        this.updateSoloCostPreview();
        input.focus();
      });
      box.appendChild(btn);
    }
  },

  showStageView() {
    document.getElementById('tv-lobby')?.classList.add('hidden');
    document.getElementById('tv-stage-wrap')?.classList.remove('hidden');
    document.getElementById('tv-wave-badge')?.classList.remove('hidden');
    document.getElementById('tv-players-hud')?.classList.remove('hidden');
    document.getElementById('btn-tv-toggle-grimoire')?.classList.remove('hidden');
    document.getElementById('btn-tv-restart')?.classList.remove('hidden');
  },

  renderLobby() {
    document.getElementById('tv-lobby')?.classList.remove('hidden');
    document.getElementById('tv-stage-wrap')?.classList.add('hidden');
    document.getElementById('tv-wave-badge')?.classList.add('hidden');
    document.getElementById('tv-restriction-pill')?.classList.add('hidden');
    document.getElementById('tv-players-hud')?.classList.add('hidden');
    document.getElementById('btn-tv-toggle-grimoire')?.classList.add('hidden');
    document.getElementById('btn-tv-restart')?.classList.add('hidden');

    const grid = document.getElementById('tv-lobby-players');
    if (grid) {
      if (this.state.players.length === 0) {
        grid.innerHTML = '<div class="cast-empty">Escaneie o QR Code no celular ou clique em <strong>Testar Solo no PC</strong>!</div>';
      } else {
        grid.innerHTML = this.state.players
          .map(
            p => `<div class="cast-item">
              <span class="player-dot" style="background:${escapeHtml(p.color?.fill || '#e05a47')}"></span>
              <span>${escapeHtml(p.name)}${p.isBot ? ' 🤖' : ''}</span>
              ${typeof p.pingMs === 'number' ? `<span class="hud-ping">📶 ${p.pingMs}ms</span>` : ''}
            </div>`
          )
          .join('');
      }
    }

    const startBtn = document.getElementById('btn-lobby-start');
    if (startBtn) {
      startBtn.disabled = this.state.players.length < 1;
    }
  },

  renderHud() {
    const wave = this.state.currentWave;
    const badge = document.getElementById('tv-wave-badge');
    if (badge && wave) {
      badge.textContent = `Onda ${wave.number} / ${this.state.waves.length} — ${wave.title}`;
    }

    const restr = document.getElementById('tv-restriction-pill');
    if (restr) {
      if (wave?.restriction?.label) {
        restr.textContent = `🚫 ${wave.restriction.label}`;
        restr.classList.remove('hidden');
      } else {
        restr.classList.add('hidden');
      }
    }

    const hint = document.getElementById('tv-hint-bar');
    if (hint && wave) {
      hint.textContent = wave.subtitle || '';
    }

    const hud = document.getElementById('tv-players-hud');
    if (hud) {
      hud.innerHTML = this.state.players
        .map(
          p => `<span class="player-hud-chip">
            <span class="player-dot" style="background:${escapeHtml(p.color?.fill || '#e05a47')}"></span>
            <span>${escapeHtml(p.name)}</span>
            <strong>${p.summonIds.length}/${MAX_SUMMONS_PER_PLAYER}</strong>
            ${typeof p.pingMs === 'number' ? `<span class="hud-ping">${p.pingMs}ms</span>` : ''}
          </span>`
        )
        .join('');
    }
  },

  setPaused(flag) {
    this.paused = Boolean(flag);
  },

  cleanupLoopAndWorld() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    clearInterval(this.statusSyncTimer);
    this.statusSyncTimer = null;
    clearInterval(this.botTimer);
    this.botTimer = null;
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
  },

  cleanupPeer() {
    for (const { conn } of this.connections.values()) {
      try { conn.close(); } catch {}
    }
    this.connections.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  },

  cleanup() {
    this.cleanupLoopAndWorld();
    this.cleanupPeer();
    Sound.cleanup();
  }
};
