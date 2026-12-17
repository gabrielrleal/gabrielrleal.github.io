import {
  BOT_NAMES,
  MANA_PER_TAP,
  MANA_REGEN_PER_SEC,
  MAX_GROUP_HP,
  MAX_MANA,
  MAX_PLAYERS,
  MAX_SUMMONS_PER_PLAYER,
  PLAYER_COLORS,
  TAP_MIN_INTERVAL_MS
} from './js/data.js';
import { normalizeWord } from './js/word-parser.js';

export function checkWaveRestriction(parsedItem, wave, usedWords = new Set()) {
  if (!parsedItem) {
    return { allowed: false, reason: 'Digite o nome de alguma invocação!' };
  }
  const restriction = wave?.restriction;
  if (!restriction) {
    return { allowed: true, reason: '' };
  }

  if (restriction.type === 'forbid_trait') {
    if (Array.isArray(parsedItem.traits) && parsedItem.traits.includes(restriction.trait)) {
      return { allowed: false, reason: `Regra da onda: ${restriction.label}!` };
    }
  }

  if (restriction.type === 'no_repeat') {
    const wordKey = parsedItem.isFallback ? parsedItem.normalizedQuery : parsedItem.key;
    if (usedWords.has(wordKey)) {
      return { allowed: false, reason: `"${parsedItem.label}" já foi conjurado nesta onda!` };
    }
  }

  return { allowed: true, reason: '' };
}

/**
 * Calcula custo efetivo de Mana considerando penalidade anti-spam para palavras repetidas.
 */
export function computeEffectiveManaCost(parsedItem, wordCounts = new Map()) {
  if (!parsedItem) return 25;
  const wordKey = parsedItem.isFallback ? parsedItem.normalizedQuery : parsedItem.key;
  const uses = wordCounts.get(wordKey) || 0;
  const mult = uses === 0 ? 1 : uses === 1 ? 1.5 : 2.0;
  const cost = Math.min(100, Math.round((parsedItem.cost || 25) * mult));
  return { cost, repeated: uses > 0, multiplier: mult };
}

export class SummonerGameState {
  constructor(waves = []) {
    this.waves = Array.isArray(waves) ? waves : [];
    this.reset();
  }

  setWaves(waves) {
    this.waves = Array.isArray(waves) ? waves : [];
  }

  reset() {
    this.phase = 'lobby';
    this.players = [];
    this.waveIndex = 0;
    this.groupHp = MAX_GROUP_HP;
    this.maxGroupHp = MAX_GROUP_HP;
    this.usedWords = new Set();
    this.wordCounts = new Map();
    this.totalSummons = 0;
    this.totalCombos = 0;
    this.totalEnemiesDefeated = 0;
  }

  get currentWave() {
    return this.waves[this.waveIndex] || null;
  }

  getPlayer(id) {
    return this.players.find(p => p.id === id) || null;
  }

  addPlayer({ id, name, isBot = false, reconnectId = '' }) {
    const cleanName = String(name ?? '').trim().slice(0, 14) || `Mago ${this.players.length + 1}`;
    const normName = normalizeWord(cleanName);

    const existing = this.players.find(
      p => !p.isBot && ((reconnectId && p.reconnectId === reconnectId) || normalizeWord(p.name) === normName)
    );
    if (existing) {
      existing.id = id;
      existing.connected = true;
      if (reconnectId) existing.reconnectId = reconnectId;
      return { ok: true, reconnected: true, player: existing };
    }

    if (this.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'Círculo mágico cheio (máximo 4 magos).' };
    }

    if (this.phase !== 'lobby' && !isBot) {
      return { ok: false, error: 'Batalha em andamento. Use seu nome anterior para reconectar.' };
    }

    const usedColors = new Set(this.players.map(p => p.colorIndex));
    let colorIndex = 0;
    for (let i = 0; i < PLAYER_COLORS.length; i += 1) {
      if (!usedColors.has(i)) {
        colorIndex = i;
        break;
      }
    }

    const player = {
      id,
      name: cleanName,
      reconnectId: reconnectId || id,
      isBot: Boolean(isBot),
      connected: true,
      colorIndex,
      color: PLAYER_COLORS[colorIndex] || PLAYER_COLORS[0],
      mana: 60,
      lastTapAt: 0,
      summonIds: [],
      recentSpells: [],
      summonsCount: 0,
      damageDealt: 0,
      pingMs: null
    };

    this.players.push(player);
    return { ok: true, reconnected: false, player };
  }

  removePlayer(id) {
    const idx = this.players.findIndex(p => p.id === id);
    if (idx === -1) return false;
    if (this.phase === 'lobby') {
      this.players.splice(idx, 1);
      return true;
    }
    this.players[idx].connected = false;
    return true;
  }

  fillWithBots(targetCount = 2) {
    const capped = Math.min(MAX_PLAYERS, Math.max(1, targetCount));
    let added = 0;
    let botIdx = 0;
    while (this.players.length < capped && botIdx < BOT_NAMES.length) {
      const candidate = BOT_NAMES[botIdx];
      botIdx += 1;
      if (this.players.some(p => normalizeWord(p.name) === normalizeWord(candidate))) {
        continue;
      }
      const res = this.addPlayer({
        id: `bot-${Date.now()}-${botIdx}-${Math.floor(Math.random() * 999)}`,
        name: candidate,
        isBot: true
      });
      if (res.ok) added += 1;
    }
    return added;
  }

  ensureSoloPlayer(name = 'Você') {
    if (this.players.length > 0) return this.players[0];
    const res = this.addPlayer({ id: 'local-solo', name, isBot: false });
    return res.player;
  }

  startBattle(waveIdx = 0) {
    if (this.waves.length === 0) return false;
    if (this.players.length === 0) {
      this.ensureSoloPlayer();
    }
    this.waveIndex = Math.max(0, Math.min(this.waves.length - 1, waveIdx));
    if (waveIdx === 0) {
      this.groupHp = MAX_GROUP_HP;
      this.totalSummons = 0;
      this.totalEnemiesDefeated = 0;
    }
    this.phase = 'playing';
    this.usedWords = new Set();
    this.wordCounts = new Map();
    for (const p of this.players) {
      p.summonIds = [];
      p.mana = Math.max(p.mana, 60);
    }
    return true;
  }

  regenerateMana(dtSec) {
    if (this.phase !== 'playing' || !Number.isFinite(dtSec) || dtSec <= 0) return;
    const gain = MANA_REGEN_PER_SEC * dtSec;
    for (const p of this.players) {
      if (!p.connected) continue;
      p.mana = Math.min(MAX_MANA, p.mana + gain);
    }
  }

  tapMana(playerId, nowMs = Date.now()) {
    const player = this.getPlayer(playerId);
    if (!player || this.phase !== 'playing') {
      return { ok: false, mana: player?.mana || 0, added: 0 };
    }
    if (nowMs - (player.lastTapAt || 0) < TAP_MIN_INTERVAL_MS) {
      return { ok: false, mana: Math.floor(player.mana), added: 0 };
    }
    player.lastTapAt = nowMs;
    const before = player.mana;
    player.mana = Math.min(MAX_MANA, player.mana + MANA_PER_TAP);
    return {
      ok: true,
      mana: Math.floor(player.mana),
      added: Math.round((player.mana - before) * 10) / 10
    };
  }

  registerSummon(playerId, parsedItem, summonId) {
    const player = this.getPlayer(playerId);
    if (!player || this.phase !== 'playing') {
      return { ok: false, reason: 'A batalha não está ativa.' };
    }

    const check = checkWaveRestriction(parsedItem, this.currentWave, this.usedWords);
    if (!check.allowed) {
      return { ok: false, reason: check.reason };
    }

    const { cost, repeated } = computeEffectiveManaCost(parsedItem, this.wordCounts);
    if (player.mana + 0.01 < cost) {
      return {
        ok: false,
        code: 'NO_MANA',
        reason: repeated
          ? `Palavra repetida custa ${cost} Mana (${Math.floor(player.mana)}/${cost})! Tente outra!`
          : `Mana insuficiente (${Math.floor(player.mana)}/${cost}).`
      };
    }

    player.mana = Math.max(0, player.mana - cost);

    let evictedSummonId = null;
    if (player.summonIds.length >= MAX_SUMMONS_PER_PLAYER) {
      evictedSummonId = player.summonIds.shift();
    }

    player.summonIds.push(summonId);
    player.summonsCount += 1;
    this.totalSummons += 1;

    const spellText = parsedItem.rawText || parsedItem.label;
    const normSpell = normalizeWord(spellText);
    player.recentSpells = [
      spellText,
      ...player.recentSpells.filter(s => normalizeWord(s) !== normSpell)
    ].slice(0, 3);

    const wordKey = parsedItem.isFallback ? parsedItem.normalizedQuery : parsedItem.key;
    this.usedWords.add(wordKey);
    this.wordCounts.set(wordKey, (this.wordCounts.get(wordKey) || 0) + 1);

    // Invocações com trait `heal` curam o grupo imediatamente!
    let healed = 0;
    if (Array.isArray(parsedItem.traits) && parsedItem.traits.includes('heal')) {
      const before = this.groupHp;
      this.groupHp = Math.min(this.maxGroupHp, this.groupHp + 12);
      healed = this.groupHp - before;
    }

    return {
      ok: true,
      evictedSummonId,
      cost,
      repeated,
      healed,
      mana: Math.floor(player.mana),
      activeCount: player.summonIds.length,
      maxSummons: MAX_SUMMONS_PER_PLAYER
    };
  }

  removeSummonById(summonId) {
    for (const player of this.players) {
      const idx = player.summonIds.indexOf(summonId);
      if (idx !== -1) {
        player.summonIds.splice(idx, 1);
        return player.id;
      }
    }
    return null;
  }

  recordDamage(playerId, amount) {
    const player = this.getPlayer(playerId);
    if (player && amount > 0) {
      player.damageDealt += Math.round(amount);
    }
  }

  damageGroup(amount) {
    if (this.phase !== 'playing') return this.groupHp;
    this.groupHp = Math.max(0, this.groupHp - Math.max(0, Math.round(amount)));
    if (this.groupHp <= 0) {
      this.phase = 'defeat';
    }
    return this.groupHp;
  }

  completeWave() {
    if (this.phase !== 'playing') return false;
    if (this.waveIndex + 1 >= this.waves.length) {
      this.phase = 'victory';
    } else {
      this.phase = 'wave_clear';
    }
    return true;
  }

  nextWave() {
    if (this.waveIndex + 1 >= this.waves.length) {
      return this.startBattle(0);
    }
    // Pequena cura entre ondas para manter o ritmo divertido
    this.groupHp = Math.min(MAX_GROUP_HP, this.groupHp + 20);
    return this.startBattle(this.waveIndex + 1);
  }
}
