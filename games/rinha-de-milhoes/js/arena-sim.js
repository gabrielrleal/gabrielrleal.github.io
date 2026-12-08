import {
  BASE_ROOSTER_HP,
  FIGHT_DURATION_SEC,
  SUDDEN_DEATH_SEC,
  getColorById
} from './data.js';
import { createDialogueDirector, SECRET_ENDING_LINES } from './dialogue.js';
import { createCrabSim, stepCrabSim, resolveRps, getRapVerseText } from './minigames.js';
import { createBabyChickFighter, createRefereeFighter } from './secret-endings.js';

export const OCTAGON_HALF_W = 0.88;
export const OCTAGON_HALF_H = 0.48;
export const OCTAGON_CORNER_LIMIT = 1.52;
export const NARRATOR_THROTTLE_SEC = 1.8;
export const KO_SLOWMO_SEC = 0.65;
export const INTRO_DURATION_SEC = 2.0;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createFighterState(player, side, rng) {
  const stickers = Array.isArray(player?.rooster?.stickers) ? player.rooster.stickers : [];
  const powers = stickers.filter(s => s.kind === 'power').map(s => s.emoji);
  const color = getColorById(player?.rooster?.colorId);
  const isLeft = side === 'left';

  return {
    id: player.id,
    name: player.name,
    isBot: Boolean(player.isBot),
    rooster: player.rooster || { id: player.id, name: player.name, colorId: color.id, stickers },
    color,
    powers,
    cards: Array.isArray(player.cards) ? player.cards.map(c => ({ ...c })) : [],
    hp: BASE_ROOSTER_HP,
    maxHp: BASE_ROOSTER_HP,
    scale: 1,
    damageBonus: 0,
    balloon: false,
    x: isLeft ? -0.45 : 0.45,
    y: (rng() - 0.5) * 0.14,
    vx: isLeft ? 0.25 : -0.25,
    vy: (rng() - 0.5) * 0.2,
    facing: isLeft ? 1 : -1,
    hopPhase: rng() * Math.PI * 2,
    actionTimer: 1.0 + rng() * 0.9,
    wanderTimer: 0.4 + rng() * 0.6,
    furyTimer: 0,
    stunTimer: 0,
    eatTimer: 0,
    flashTimer: 0,
    lungeTimer: 0,
    shieldHits: 0,
    nextPowerIdx: 0,
    windupTimer: 0,
    pendingPower: null,
    furyHitCooldown: 0,
    wallSlamTimer: 0,
    splatTimer: 0,
    spinTimer: 0,
    tauntTimer: 0,
    lostStickerIds: []
  };
}

function createRefereeState() {
  return {
    x: 0,
    y: -0.34,
    vx: 0,
    vy: 0,
    facing: 1,
    angryTimer: 0,
    redCardTimer: 0,
    hitCooldown: 0,
    spinAngle: 0,
    bobPhase: 0
  };
}

export function createFightSim(fighterA, fighterB, rng = Math.random, options = {}) {
  const left = createFighterState(fighterA, 'left', rng);
  const right = createFighterState(fighterB, 'right', rng);
  const dialogue = options.dialogueDirector || createDialogueDirector(rng);

  const refereeIsFighting =
    fighterA?.isSpecial === 'referee' ||
    fighterB?.isSpecial === 'referee' ||
    fighterA?.rooster?.species === 'referee' ||
    fighterB?.rooster?.species === 'referee';

  const sim = {
    fighters: [left, right],
    referee: refereeIsFighting ? null : createRefereeState(),
    minions: [],
    projectiles: [],
    hazards: [],
    feathers: [],
    popups: [],
    impacts: [],
    dust: [],
    balloons: [],
    flyingAccessories: [],
    soundEvents: [],
    statEvents: [],
    subState: options.skipIntro ? 'combat' : 'intro_banter',
    introTimer: options.skipIntro ? 0 : INTRO_DURATION_SEC,
    countdownLabel: options.skipIntro ? '' : '3',
    countdownStep: options.skipIntro ? 0 : 3,
    koSlowMoTimer: 0,
    hitstopTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    timeRemaining: FIGHT_DURATION_SEC,
    elapsed: 0,
    combatElapsed: 0,
    suddenDeath: false,
    pinballMode: false,
    turboMode: false,
    bombRainTimer: 0,
    bombRainWaves: 0,
    cardsApplied: false,
    delayedCards: [],
    hijackEnabled: Boolean(options.enableHijack),
    externalPromptManaged: Boolean(options.externalPromptManaged),
    hijackTriggered: false,
    hijackAtSec: 12,
    hijack: null,
    refSpotlight: null,
    secretEnding: null,
    replacementFighter: null,
    secretEndingId: null,
    finished: false,
    winnerId: null,
    winReason: null,
    narratorText: `${left.name} e ${right.name} entraram no octógono!`,
    narratorSeq: 1,
    narratorCooldown: 0,
    dialogue,
    rng
  };

  if (!options.skipIntro) {
    emitSound(sim, 'countdown_3');
    pushBalloon(sim, left.id, dialogue.pickOpeningBanter(right.rooster), 1.85);
    pushBalloon(sim, right.id, dialogue.pickOpeningBanter(left.rooster), 1.85);
  } else {
    applyAccumulatedCards(sim);
  }

  return sim;
}

export function emitSound(sim, type) {
  if (!sim || !Array.isArray(sim.soundEvents)) return;
  if (sim.soundEvents.length < 12) {
    sim.soundEvents.push({ type, pitchScale: sim.turboMode ? 1.45 : 1 });
  }
}

export function emitStat(sim, type, payload = {}) {
  if (!sim || !Array.isArray(sim.statEvents)) return;
  if (sim.statEvents.length < 24) {
    sim.statEvents.push({ type, ...payload });
  }
}

export function pushNarrator(sim, text, priority = 'low') {
  if (!sim || !text) return;
  if (priority !== 'high' && sim.narratorCooldown > 0) return;
  sim.narratorText = text;
  sim.narratorSeq += 1;
  sim.narratorCooldown = NARRATOR_THROTTLE_SEC;
}

export function pushBalloon(sim, ownerId, text, duration = 1.6) {
  if (!sim || !text) return;
  let resolvedOwnerId = ownerId;
  if (ownerId === 'referee' && !sim.referee) {
    const refFighter = sim.fighters.find(f => f.rooster?.species === 'referee');
    if (refFighter) resolvedOwnerId = refFighter.id;
  }
  const idx = sim.balloons.findIndex(b => b.ownerId === resolvedOwnerId);
  const entry = { ownerId: resolvedOwnerId, text, life: duration, maxLife: duration };
  if (idx !== -1) {
    sim.balloons[idx] = entry;
    return;
  }
  if (sim.balloons.length >= 2) sim.balloons.shift();
  sim.balloons.push(entry);
}

const MAX_FEATHERS = 24;
const MAX_IMPACTS = 6;
const MAX_DUST = 12;
const MAX_FLYING_ACC = 4;

function triggerShake(sim, intensity = 5, duration = 0.14) {
  if (intensity >= sim.shakeIntensity || sim.shakeTimer <= 0) {
    sim.shakeIntensity = intensity;
  }
  sim.shakeTimer = Math.max(sim.shakeTimer, duration);
}

function triggerHitstop(sim, duration = 0.045) {
  sim.hitstopTimer = Math.max(sim.hitstopTimer, duration);
}

function spawnImpact(sim, x, y, color = '#f4c95d', maxRadius = 0.22) {
  if (sim.impacts.length >= MAX_IMPACTS) sim.impacts.shift();
  sim.impacts.push({ x, y, color, maxRadius, life: 0.24, maxLife: 0.24 });
}

function spawnDust(sim, x, y, count = 3) {
  for (let i = 0; i < count; i += 1) {
    if (sim.dust.length >= MAX_DUST) sim.dust.shift();
    const angle = sim.rng() * Math.PI * 2;
    const speed = 0.14 + sim.rng() * 0.28;
    sim.dust.push({
      x: x + (sim.rng() - 0.5) * 0.06,
      y: y + (sim.rng() - 0.5) * 0.04,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.5,
      size: 4 + sim.rng() * 4,
      life: 0.32 + sim.rng() * 0.18,
      maxLife: 0.5
    });
  }
}

function spawnFeathers(sim, x, y, tint, count = 4) {
  for (let i = 0; i < count; i += 1) {
    if (sim.feathers.length >= MAX_FEATHERS) sim.feathers.shift();
    const angle = sim.rng() * Math.PI * 2;
    const speed = 0.25 + sim.rng() * 0.55;
    sim.feathers.push({
      x,
      y,
      z: 0.08 + sim.rng() * 0.08,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55,
      vz: 0.35 + sim.rng() * 0.4,
      rot: sim.rng() * Math.PI * 2,
      vrot: (sim.rng() - 0.5) * 8,
      life: 0.75 + sim.rng() * 0.45,
      maxLife: 1.2,
      tint
    });
  }
}

function popFlyingAccessory(sim, target) {
  const stickers = target?.rooster?.stickers || [];
  const remaining = stickers.filter(s => !target.lostStickerIds.includes(s.id));
  if (!remaining.length) return false;
  const lost = remaining[remaining.length - 1];
  target.lostStickerIds.push(lost.id);
  if (sim.flyingAccessories.length >= MAX_FLYING_ACC) sim.flyingAccessories.shift();
  sim.flyingAccessories.push({
    emoji: lost.emoji,
    x: target.x,
    y: target.y - 0.12,
    vx: -target.facing * (0.5 + sim.rng() * 0.4),
    vy: -0.6 - sim.rng() * 0.3,
    rot: 0,
    vrot: (sim.rng() > 0.5 ? 1 : -1) * 9,
    life: 1.15
  });
  pushBalloon(sim, target.id, sim.dialogue.pickCombatBark('hatLost'), 1.2);
  return true;
}

function activateSingleCard(sim, owner, rival, entry) {
  let target = owner;
  let foe = rival;
  const isGlobal = entry.cardId === 'pinball' || entry.cardId === 'bomb_rain';
  if (entry.modId === 'unlucky' && sim.rng() < 0.35) {
    emitSound(sim, 'slip');
    pushBalloon(sim, owner.id, 'AZAR!', 1.3);
    if (isGlobal) {
      owner.hp = Math.max(1, owner.hp - 5);
      owner.flashTimer = 0.2;
    } else {
      target = rival;
      foe = owner;
    }
  }
  if (entry.modId === 'turbo') {
    sim.turboMode = true;
  }
  if (entry.modId === 'hat_bet') {
    if (sim.rng() < 0.5) {
      popFlyingAccessory(sim, owner);
    } else {
      owner.damageBonus += 2;
    }
  }

  switch (entry.cardId) {
    case 'giant':
      target.scale = Math.min(1.38, target.scale + 0.26);
      target.damageBonus += 3;
      break;
    case 'minions': {
      const ownCount = sim.minions.filter(m => m.ownerId === target.id).length;
      for (let i = 0; i < 3 && ownCount + i < 3; i += 1) {
        const offsetAngle = (i - 1) * 0.7;
        sim.minions.push({
          ownerId: target.id,
          x: clamp(target.x + Math.cos(offsetAngle) * 0.22, -OCTAGON_HALF_W * 0.85, OCTAGON_HALF_W * 0.85),
          y: clamp(target.y + 0.16 + Math.sin(offsetAngle) * 0.12, -OCTAGON_HALF_H * 0.8, OCTAGON_HALF_H * 0.85),
          life: 9.0,
          hitCooldown: 0.5 + i * 0.4
        });
      }
      break;
    }
    case 'bomb_rain':
      sim.bombRainWaves += 3;
      if (sim.bombRainTimer <= 0) sim.bombRainTimer = 2.6;
      break;
    case 'pinball':
      sim.pinballMode = true;
      break;
    case 'balloon':
      target.balloon = true;
      break;
    case 'red_card':
      foe.stunTimer = Math.max(foe.stunTimer, 2.2);
      if (sim.referee) {
        sim.referee.angryTimer = 2.2;
        sim.referee.redCardTimer = 2.2;
      }
      emitSound(sim, 'red_card');
      pushBalloon(sim, 'referee', 'CARTÃO NA MANGA!', 1.8);
      break;
    default:
      break;
  }
}

function applyAccumulatedCards(sim) {
  if (sim.cardsApplied) return;
  sim.cardsApplied = true;
  const [a, b] = sim.fighters;
  for (const [owner, rival] of [[a, b], [b, a]]) {
    for (const entry of owner.cards) {
      if (entry.modId === 'sneaky') {
        sim.delayedCards.push({ ownerId: owner.id, rivalId: rival.id, entry, delay: 3.0 });
      } else {
        activateSingleCard(sim, owner, rival, entry);
      }
    }
  }
}

export function showRefereeSpotlight(sim, title, instruction, duration = 2.0, angry = false) {
  if (!sim) return;
  sim.refSpotlight = { title, instruction, timer: duration, angry };
}

export function applyRefereeBribe(sim, briberName = 'Plateia', targetId = null) {
  if (!sim || sim.finished || sim.subState !== 'combat') return false;
  const target = sim.fighters.find(f => f.id === targetId) || sim.fighters[Math.floor(sim.rng() * 2)];
  if (sim.referee) sim.referee.facing = target.x >= sim.referee.x ? 1 : -1;
  emitSound(sim, 'bribe');
  emitStat(sim, 'bribe', { briberName, targetId: target.id });
  showRefereeSpotlight(sim, '💸 SUBORNO NA MESA!', `${briberName} pagou o Juiz — lá vem banana no terreiro!`, 1.7, false);
  pushNarrator(sim, `💸 ${briberName} subornou o Juiz Pintinho!`, 'high');

  if (sim.hazards.length < 4) {
    sim.hazards.push({
      kind: 'banana',
      emoji: '🍌',
      ownerId: 'referee',
      graceTimer: 0.2,
      x: clamp(target.x + (sim.rng() - 0.5) * 0.12, -OCTAGON_HALF_W * 0.8, OCTAGON_HALF_W * 0.8),
      y: clamp(target.y, -OCTAGON_HALF_H * 0.8, OCTAGON_HALF_H * 0.8),
      life: 9.0
    });
  } else {
    target.stunTimer = Math.max(target.stunTimer, 0.85);
  }
  return true;
}

export function startGenreHijack(sim, hijackSpec) {
  if (!sim || sim.finished || !hijackSpec) return null;
  sim.hijackTriggered = true;
  sim.subState = 'hijack_whistle';
  // Pausa tudo do combate (projéteis/armadilhas) para o evento brilhar limpo
  sim.projectiles = [];
  for (const f of sim.fighters) {
    f.vx = 0;
    f.vy = 0;
    f.windupTimer = 0;
    f.pendingPower = null;
  }
  const instructions = {
    rps: '📱 LUTADORES: escolham Fogo, Água ou Planta no celular (8s)!',
    crabs: '📱 LUTADORES: apostem no Caranguejo Rubro ou Azul no celular (8s)!',
    rap: '📱 LUTADORES rimam • PLATEIA vota na melhor rima (8s)!'
  };
  sim.hijack = {
    id: hijackSpec.id,
    emoji: hijackSpec.emoji,
    title: hijackSpec.title,
    phase: 'whistle',
    timer: 2.3,
    resolveElapsed: 0,
    pendingRpsHit: false,
    choiceA: null,
    choiceB: null,
    votes: {},
    winner: null,
    crabSim: null
  };
  if (sim.referee) sim.referee.facing = 1;
  emitSound(sim, 'whistle');
  showRefereeSpotlight(
    sim,
    `${hijackSpec.emoji} ${hijackSpec.title.toUpperCase()}!`,
    instructions[hijackSpec.id] || '📱 Olhe no celular para escolher em 5s!',
    2.3,
    false
  );
  pushNarrator(sim, `${hijackSpec.emoji} ${hijackSpec.title}! Olhe no celular!`, 'high');
  return sim.hijack;
}

export function resolveHijackChoices(sim, choices = {}) {
  if (!sim || !sim.hijack) return;
  const h = sim.hijack;
  if (h.phase === 'resolve') return;
  const [a, b] = sim.fighters;

  if (h.id === 'rps') {
    const opts = ['fire', 'water', 'plant'];
    h.choiceA = choices[a.id] || opts[Math.floor(sim.rng() * 3)];
    h.choiceB = choices[b.id] || opts[Math.floor(sim.rng() * 3)];
    h.winner = resolveRps(h.choiceA, h.choiceB);
    h.phase = 'resolve';
    h.resolveElapsed = 0;
    h.pendingRpsHit = true;
    h.timer = 2.6;
    sim.subState = 'hijack_resolve';
    emitSound(sim, 'laser');
    pushNarrator(sim, `🔮 ${a.name} e ${b.name} dispararam suas magias!`, 'high');
  } else if (h.id === 'crabs') {
    h.choiceA = choices[a.id] || (sim.rng() < 0.5 ? 'red' : 'blue');
    h.choiceB = choices[b.id] || (sim.rng() < 0.5 ? 'red' : 'blue');
    h.crabSim = createCrabSim(sim.rng);
    h.phase = 'resolve';
    h.resolveElapsed = 0;
    h.timer = 6.2;
    sim.subState = 'hijack_resolve';
    pushNarrator(sim, '🦀 Caranguejos com faca no tatame!', 'high');
  } else if (h.id === 'rap') {
    if (h.phase === 'choice') {
      h.choiceA = choices[a.id] || 'r1';
      h.choiceB = choices[b.id] || 'r2';
      pushBalloon(sim, a.id, getRapVerseText(h.choiceA), 8.2);
      pushBalloon(sim, b.id, getRapVerseText(h.choiceB), 8.2);
      h.phase = 'vote';
      h.timer = 8.0;
      pushNarrator(sim, '🎤 Plateia votando na melhor rima!', 'high');
    } else {
      let votesA = 0;
      let votesB = 0;
      for (const v of Object.values(choices)) {
        if (v === a.id) votesA += 1;
        else if (v === b.id) votesB += 1;
      }
      h.winner = votesA === votesB ? (sim.rng() < 0.5 ? 'a' : 'b') : (votesA > votesB ? 'a' : 'b');
      h.phase = 'resolve';
      h.timer = 1.6;
      sim.subState = 'hijack_resolve';
      if (h.winner === 'a') {
        applyDamage(sim, b, 15, 0.65, 0, null, a, true, { bypassShield: true, bypassDodge: true });
        pushNarrator(sim, `🎤 ${a.name} destruiu na Batalha de Rima!`, 'high');
      } else {
        applyDamage(sim, a, 15, -0.65, 0, null, b, true, { bypassShield: true, bypassDodge: true });
        pushNarrator(sim, `🎤 ${b.name} destruiu na Batalha de Rima!`, 'high');
      }
    }
  }
}

export function triggerSecretEnding(sim, endingId, suffix = '1') {
  if (!sim || sim.finished) return false;
  const [a, b] = sim.fighters;
  const lines = SECRET_ENDING_LINES[endingId] || SECRET_ENDING_LINES.love;
  sim.subState = 'secret_ending';
  sim.secretEndingId = endingId;
  const abductedIdx = sim.rng() < 0.5 ? 0 : 1;
  sim.secretEnding = {
    id: endingId,
    elapsed: 0,
    duration: 2.4,
    targetSide: abductedIdx === 0 ? 'left' : 'right',
    abductedIdx
  };
  pushBalloon(sim, a.id, lines[0], 2.2);
  pushBalloon(sim, b.id, lines[1], 2.2);

  if (endingId === 'love') {
    emitSound(sim, 'love');
    const baby = createBabyChickFighter(a, b, suffix);
    sim.replacementFighter = baby;
    sim.winnerId = baby.id;
    pushNarrator(sim, '❤️ FINAL DO AMOR! Nasceu o Pintinho Filho e assumiu a vaga!', 'high');
  } else if (endingId === 'referee_coup') {
    emitSound(sim, 'red_card');
    if (sim.referee) sim.referee.angryTimer = 3.0;
    const refFighter = createRefereeFighter(suffix);
    sim.replacementFighter = refFighter;
    sim.winnerId = refFighter.id;
    pushNarrator(sim, '🟥 GOLPE DO JUIZ! O Juiz expulsou os dois e assumiu a vaga!', 'high');
  } else if (endingId === 'abduction') {
    emitSound(sim, 'laser');
    const survivor = sim.fighters[1 - abductedIdx];
    sim.winnerId = survivor.id;
    pushNarrator(sim, `🛸 ABDUÇÃO NO TERREIRO! ${survivor.name} avançou sem entender nada!`, 'high');
  } else {
    emitSound(sim, 'whistle');
    const winner = a.hp >= b.hp ? a : b;
    sim.winnerId = winner.id;
    pushNarrator(sim, `🪧 GREVE DOS GALOS! ${winner.name} levou no sorteio do sindicato!`, 'high');
  }
  sim.winReason = 'secret';
  return true;
}

export function clampToOctagon(f, bounceFactor = 0.75) {
  let bounced = false;
  if (f.x > OCTAGON_HALF_W) {
    f.x = OCTAGON_HALF_W;
    f.vx = -Math.abs(f.vx) * bounceFactor;
    bounced = true;
  } else if (f.x < -OCTAGON_HALF_W) {
    f.x = -OCTAGON_HALF_W;
    f.vx = Math.abs(f.vx) * bounceFactor;
    bounced = true;
  }

  if (f.y > OCTAGON_HALF_H) {
    f.y = OCTAGON_HALF_H;
    f.vy = -Math.abs(f.vy) * bounceFactor;
    bounced = true;
  } else if (f.y < -OCTAGON_HALF_H) {
    f.y = -OCTAGON_HALF_H;
    f.vy = Math.abs(f.vy) * bounceFactor;
    bounced = true;
  }

  const nx = Math.abs(f.x) / OCTAGON_HALF_W;
  const ny = Math.abs(f.y) / OCTAGON_HALF_H;
  const cornerSum = nx + ny;
  if (cornerSum > OCTAGON_CORNER_LIMIT) {
    const scale = OCTAGON_CORNER_LIMIT / cornerSum;
    f.x *= scale;
    f.y *= scale;
    const sx = f.x >= 0 ? 1 : -1;
    const sy = f.y >= 0 ? 1 : -1;
    f.vx -= sx * 0.35;
    f.vy -= sy * 0.22;
    bounced = true;
  }

  return bounced;
}

function applyDamage(sim, target, amount, knockX = 0, knockY = 0, label = null, attacker = null, heavy = false, opts = {}) {
  if (sim.finished || target.hp <= 0) return false;

  if (!opts.bypassDodge && target.balloon && sim.rng() < 0.18) {
    emitSound(sim, 'dodge');
    target.hopPhase += 1.6;
    pushBalloon(sim, target.id, 'VOOU!', 0.9);
    return false;
  }

  if (!opts.bypassShield && target.shieldHits > 0) {
    target.shieldHits -= 1;
    spawnImpact(sim, target.x, target.y, '#d4af37', 0.24);
    triggerShake(sim, 5, 0.12);
    triggerHitstop(sim, 0.04);
    emitSound(sim, 'shield');

    if (attacker && attacker.hp > 0 && attacker.id !== target.id) {
      const dx = attacker.x - target.x;
      const dy = attacker.y - target.y;
      const d = Math.hypot(dx, dy) || 1;
      attacker.vx += (dx / d) * 0.65;
      attacker.vy += (dy / d) * 0.32;
      if (attacker.shieldHits === 0) {
        const counterDmg = Math.max(1, Math.round(3 * (sim.suddenDeath ? 1.5 : 1)));
        attacker.hp = Math.max(0, attacker.hp - counterDmg);
        attacker.flashTimer = 0.2;
        spawnFeathers(sim, attacker.x, attacker.y, attacker.color.tint, 3);
      }
      pushNarrator(sim, `${target.name} segurou no 🛡️ e devolveu o golpe!`);
    } else {
      pushNarrator(sim, `${target.name} segurou o tranco no 🛡️!`);
    }
    return false;
  }

  const mult = sim.suddenDeath ? 1.65 : 1;
  const bonus = attacker?.damageBonus || 0;
  const finalDamage = Math.max(1, Math.round((amount + bonus) * mult));
  target.hp = Math.max(0, target.hp - finalDamage);
  target.flashTimer = 0.24;
  target.vx += knockX;
  target.vy += knockY;

  const isHeavy = heavy || finalDamage >= 15 || target.hp <= 0;
  emitSound(sim, isHeavy ? 'heavy' : 'hit');
  spawnFeathers(sim, target.x, target.y, target.color.tint, isHeavy ? 8 : 5);
  spawnImpact(sim, target.x, target.y, isHeavy ? '#ff7849' : '#f4c95d', isHeavy ? 0.30 : 0.20);
  spawnDust(sim, target.x, target.y, isHeavy ? 4 : 2);
  triggerShake(sim, isHeavy ? 9 : 4.5, isHeavy ? 0.20 : 0.12);
  triggerHitstop(sim, target.hp <= 0 ? 0.085 : (isHeavy ? 0.065 : 0.04));

  // Humor físico: provocação interrompida ou acessório voando em crítico
  if (target.tauntTimer > 0) {
    target.tauntTimer = 0;
    pushBalloon(sim, target.id, sim.dialogue.pickCombatBark('taunt'), 1.1);
  } else if (isHeavy && sim.rng() < 0.45) {
    if (!popFlyingAccessory(sim, target)) {
      pushBalloon(sim, target.id, sim.dialogue.pickCombatBark('hit'), 1.1);
    }
  }

  return true;
}

function chooseNextPower(sim, actor) {
  if (!actor.powers.length) return 'bicada';
  const count = actor.powers.length;
  for (let offset = 0; offset < count; offset += 1) {
    const idx = (actor.nextPowerIdx + offset) % count;
    const candidate = actor.powers[idx];
    if (candidate === '🍗' && actor.hp >= actor.maxHp - 8) continue;
    if (candidate === '🛡️' && actor.shieldHits >= 1) continue;
    actor.nextPowerIdx = (idx + 1) % count;
    return candidate;
  }
  return 'bicada';
}

function triggerPower(sim, actor, target, forcedPower = null) {
  const power = forcedPower || chooseNextPower(sim, actor);
  const dx = target.x - actor.x;
  const dy = target.y - actor.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const ux = dx / dist;
  const uy = dy / dist;
  actor.facing = ux >= 0 ? 1 : -1;

  switch (power) {
    case '🔪': {
      actor.vx += ux * 1.25;
      actor.vy += uy * 0.78;
      actor.lungeTimer = 0.32;
      spawnDust(sim, actor.x, actor.y, 3);
      if (dist < 0.58) {
        applyDamage(sim, target, 14, ux * 0.62, uy * 0.34, null, actor, false);
        pushNarrator(sim, `${actor.name} cortou rápido com a 🔪!`);
      } else {
        pushNarrator(sim, `${actor.name} partiu pra cima com a 🔪!`);
      }
      break;
    }
    case '🔫': {
      sim.projectiles.push({
        kind: 'bullet',
        emoji: '💥',
        ownerId: actor.id,
        x: actor.x + ux * 0.14,
        y: actor.y + uy * 0.09,
        vx: ux * 1.85,
        vy: uy * 1.05,
        damage: 14,
        life: 1.3
      });
      actor.vx -= ux * 0.55;
      actor.vy -= uy * 0.26;
      emitSound(sim, 'hit');
      spawnDust(sim, actor.x, actor.y, 2);
      pushNarrator(sim, `${actor.name} mandou bala com a 🔫!`);
      break;
    }
    case '💣': {
      sim.projectiles.push({
        kind: 'bomb',
        emoji: '💣',
        ownerId: actor.id,
        x: actor.x + ux * 0.14,
        y: actor.y + uy * 0.09,
        vx: ux * 0.88,
        vy: uy * 0.55,
        damage: 17,
        life: 1.25
      });
      pushNarrator(sim, `${actor.name} jogou uma 💣 no meio da roda!`);
      break;
    }
    case '🥊': {
      if (dist < 0.58) {
        target.wallSlamTimer = 0.55;
        applyDamage(sim, target, 15, ux * 1.45, uy * 0.82, null, actor, true);
        pushNarrator(sim, `${actor.name} mandou ${target.name} pra cerca no 🥊!`);
      } else {
        actor.vx += ux * 1.15;
        actor.vy += uy * 0.65;
        actor.lungeTimer = 0.26;
        spawnDust(sim, actor.x, actor.y, 3);
      }
      break;
    }
    case '🌶️': {
      actor.furyTimer = 2.6;
      actor.furyHitCooldown = 0;
      actor.vx += ux * 1.0;
      actor.vy += uy * 0.58;
      emitSound(sim, 'fury');
      spawnDust(sim, actor.x, actor.y, 3);
      spawnImpact(sim, actor.x, actor.y, '#ff7849', 0.22);
      pushNarrator(sim, `${actor.name} mordeu a 🌶️ e pegou fogo!`);
      break;
    }
    case '🍌': {
      if (sim.hazards.length < 4) {
        sim.hazards.push({
          kind: 'banana',
          emoji: '🍌',
          ownerId: actor.id,
          graceTimer: 0.75,
          x: actor.x - ux * 0.08,
          y: actor.y - uy * 0.05,
          life: 9.0
        });
      }
      emitSound(sim, 'slip');
      pushNarrator(sim, `${actor.name} largou uma 🍌 traiçoeira no terreiro!`);
      break;
    }
    case '🛡️': {
      actor.shieldHits = 1;
      emitSound(sim, 'shield');
      spawnImpact(sim, actor.x, actor.y, '#d4af37', 0.22);
      pushNarrator(sim, `${actor.name} fechou a guarda com o 🛡️!`);
      break;
    }
    case '🍗': {
      actor.eatTimer = 0.55;
      const heal = Math.min(15, actor.maxHp - actor.hp);
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
      emitSound(sim, 'heal');
      spawnImpact(sim, actor.x, actor.y, '#7ed179', 0.20);
      pushNarrator(sim, `${actor.name} recuperou o fôlego na 🍗!`);
      break;
    }
    default: {
      actor.vx += ux * 0.95;
      actor.vy += uy * 0.5;
      actor.lungeTimer = 0.24;
      spawnDust(sim, actor.x, actor.y, 2);
      if (dist < 0.44) {
        applyDamage(sim, target, 11, ux * 0.55, uy * 0.28, '💥 -11', actor, false);
        pushNarrator(sim, `${actor.name} acertou uma bicada seca em ${target.name}!`);
      } else {
        actor.tauntTimer = 0.45;
      }
      break;
    }
  }
}

function stepProjectiles(sim, dt) {
  const next = [];
  for (const p of sim.projectiles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.kind === 'bomb') {
      p.vx *= Math.pow(0.55, dt);
      p.vy *= Math.pow(0.55, dt);
      if (Math.abs(p.x) > OCTAGON_HALF_W * 0.94) {
        p.x = clamp(p.x, -OCTAGON_HALF_W * 0.94, OCTAGON_HALF_W * 0.94);
        p.vx *= -0.8;
      }
      if (Math.abs(p.y) > OCTAGON_HALF_H * 0.92) {
        p.y = clamp(p.y, -OCTAGON_HALF_H * 0.92, OCTAGON_HALF_H * 0.92);
        p.vy *= -0.8;
      }
      if (p.life <= 0) {
        emitSound(sim, 'explosion');
        spawnImpact(sim, p.x, p.y, '#ff7849', 0.40);
        spawnDust(sim, p.x, p.y, 5);
        triggerShake(sim, 11, 0.24);
        const owner = sim.fighters.find(f => f.id === p.ownerId) || null;
        for (const f of sim.fighters) {
          if (f.id === p.ownerId) continue;
          const dx = f.x - p.x;
          const dy = f.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.40) {
            const nx = d > 0.01 ? dx / d : (sim.rng() > 0.5 ? 1 : -1);
            const ny = d > 0.01 ? dy / d : 0;
            applyDamage(sim, f, p.damage, nx * 0.95, ny * 0.55, '💣 -' + Math.round(p.damage), owner, true);
          }
        }
        continue;
      }
      next.push(p);
      continue;
    }

    if (Math.abs(p.x) > OCTAGON_HALF_W || Math.abs(p.y) > OCTAGON_HALF_H || p.life <= 0) {
      continue;
    }

    let hit = false;
    const owner = sim.fighters.find(f => f.id === p.ownerId) || null;
    for (const f of sim.fighters) {
      if (f.id === p.ownerId) continue;
      if (Math.hypot(f.x - p.x, (f.y - p.y) * 1.35) < 0.20) {
        applyDamage(sim, f, p.damage, Math.sign(p.vx) * 0.6, Math.sign(p.vy) * 0.28, '🔫 -' + p.damage, owner, false);
        hit = true;
        break;
      }
    }
    if (!hit) next.push(p);
  }
  sim.projectiles = next;
}

function stepHazards(sim, dt) {
  const next = [];
  for (const h of sim.hazards) {
    h.life -= dt;
    if (h.graceTimer > 0) {
      h.graceTimer = Math.max(0, h.graceTimer - dt);
      next.push(h);
      continue;
    }
    if (h.life <= 0) continue;

    let triggered = false;
    for (const f of sim.fighters) {
      if (f.id === h.ownerId) continue;
      if (f.stunTimer > 0) continue;
      if (Math.hypot(f.x - h.x, (f.y - h.y) * 1.4) < 0.16) {
        const landed = applyDamage(sim, f, 8, -Math.sign(f.vx || 1) * 0.35, 0, null, null, false);
        if (landed) {
          f.stunTimer = 0.95;
          f.spinTimer = 0.72;
          f.vx *= -0.65;
          f.vy += (sim.rng() - 0.5) * 0.4;
          emitSound(sim, 'slip');
          emitStat(sim, 'slip', { playerId: f.id, name: f.name });
          spawnDust(sim, f.x, f.y, 3);
          pushBalloon(sim, f.id, sim.dialogue.pickCombatBark('slip'), 1.2);
          pushNarrator(sim, `${f.name} escorregou feio na 🍌!`);
        }
        triggered = true;
        break;
      }
    }
    if (!triggered) next.push(h);
  }
  sim.hazards = next;
}

function stepReferee(sim, dt) {
  const ref = sim.referee;
  if (!ref) return;
  ref.bobPhase += dt * 7.5;
  if (ref.angryTimer > 0) ref.angryTimer = Math.max(0, ref.angryTimer - dt);
  if (ref.redCardTimer > 0) ref.redCardTimer = Math.max(0, ref.redCardTimer - dt);
  if (ref.hitCooldown > 0) ref.hitCooldown = Math.max(0, ref.hitCooldown - dt);

  if (Math.abs(ref.vx) > 0.05 || Math.abs(ref.vy) > 0.05) {
    ref.x += ref.vx * dt;
    ref.y += ref.vy * dt;
    ref.vx *= Math.pow(0.25, dt);
    ref.vy *= Math.pow(0.25, dt);
    ref.spinAngle += dt * 11;
    clampToOctagon(ref, 0.85);
  } else {
    ref.spinAngle = 0;
    const midX = (sim.fighters[0].x + sim.fighters[1].x) * 0.35;
    const targetY = -0.34;
    ref.x += (clamp(midX, -0.55, 0.55) - ref.x) * Math.min(1, dt * 2.2);
    ref.y += (targetY - ref.y) * Math.min(1, dt * 2.2);
  }

  if (sim.subState === 'combat' && ref.hitCooldown <= 0) {
    for (const f of sim.fighters) {
      const speed = Math.hypot(f.vx, f.vy);
      if (speed > 0.55 && Math.hypot(f.x - ref.x, (f.y - ref.y) * 1.4) < 0.16) {
        ref.hitCooldown = 3.2;
        ref.angryTimer = 2.6;
        ref.redCardTimer = 2.2;
        ref.vx = Math.sign(f.vx || 1) * 1.15;
        ref.vy = -0.45;
        f.stunTimer = Math.max(f.stunTimer, 1.25);
        emitSound(sim, 'red_card');
        emitStat(sim, 'ref_hit', { playerId: f.id, name: f.name });
        showRefereeSpotlight(sim, '🟥 ME ATROPELOU?!', `${f.name} tomou Cartão Vermelho e ficou travado!`, 1.7, true);
        pushNarrator(sim, `🟥 ${f.name} atropelou o Juiz Pintinho e tomou Cartão Vermelho!`, 'high');
        break;
      }
    }
  }
}

function stepMinions(sim, dt) {
  const alive = [];
  for (const m of sim.minions) {
    m.life = (m.life ?? 9.0) - dt;
    if (m.life <= 0) continue;
    const rival = sim.fighters.find(f => f.id !== m.ownerId);
    if (rival && rival.hp > 0) {
      const dx = rival.x - m.x;
      const dy = rival.y - m.y;
      const d = Math.hypot(dx, dy) || 0.001;
      m.x += (dx / d) * 0.38 * dt;
      m.y += (dy / d) * 0.25 * dt;
      m.hitCooldown -= dt;
      if (d < 0.15 && m.hitCooldown <= 0) {
        m.hitCooldown = 1.8;
        applyDamage(sim, rival, 3, (dx / d) * 0.2, 0, null, null, false);
      }
    }
    alive.push(m);
  }
  sim.minions = alive;
}

function stepParticles(sim, dt) {
  sim.impacts = sim.impacts.filter(imp => {
    imp.life -= dt;
    return imp.life > 0;
  });

  sim.dust = sim.dust.filter(pt => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    return pt.life > 0;
  });

  sim.feathers = sim.feathers.filter(pt => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt);
    pt.vz -= 1.35 * dt;
    pt.rot += pt.vrot * dt;
    return pt.life > 0;
  });

  sim.balloons = sim.balloons.filter(b => {
    b.life -= dt;
    return b.life > 0;
  });

  sim.flyingAccessories = sim.flyingAccessories.filter(acc => {
    acc.life -= dt;
    acc.x += acc.vx * dt;
    acc.y += acc.vy * dt;
    acc.vy += 1.45 * dt;
    acc.rot += acc.vrot * dt;
    return acc.life > 0;
  });
}

export function stepFightSim(sim, dt) {
  if (!sim || sim.finished) return sim;

  const rawDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
  const speedMult = sim.turboMode ? 1.35 : 1;
  const safeDt = rawDt * speedMult;

  if (sim.narratorCooldown > 0) {
    sim.narratorCooldown = Math.max(0, sim.narratorCooldown - rawDt);
  }
  if (sim.shakeTimer > 0) {
    sim.shakeTimer = Math.max(0, sim.shakeTimer - rawDt);
    if (sim.shakeTimer <= 0) sim.shakeIntensity = 0;
  }

  // Momento de destaque do Juiz Pintinho: pausa a luta para todos lerem o anúncio
  if (sim.refSpotlight) {
    sim.refSpotlight.timer -= rawDt;
    if (sim.subState === 'hijack_whistle' && sim.hijack) {
      sim.hijack.timer -= rawDt;
      if (sim.hijack.timer <= 0) {
        sim.subState = 'hijack_choice';
        sim.hijack.phase = 'choice';
        sim.hijack.timer = 8.0;
      }
    }
    if (sim.refSpotlight.timer <= 0) {
      sim.refSpotlight = null;
    }
    return sim;
  }

  // 1. Abertura sincronizada 3-2-1-RINHA! com bate-boca
  if (sim.subState === 'intro_banter') {
    sim.introTimer = Math.max(0, sim.introTimer - rawDt);
    const step = sim.introTimer > 1.4 ? 3 : sim.introTimer > 0.85 ? 2 : sim.introTimer > 0.35 ? 1 : 0;
    if (step !== sim.countdownStep) {
      sim.countdownStep = step;
      sim.countdownLabel = step > 0 ? String(step) : 'RINHA!';
      emitSound(sim, step > 0 ? `countdown_${step}` : 'countdown_go');
    }
    stepReferee(sim, rawDt);
    stepParticles(sim, rawDt);
    if (sim.introTimer <= 0) {
      sim.subState = 'combat';
      sim.countdownLabel = '';
      applyAccumulatedCards(sim);
    }
    return sim;
  }

  // 2. Sequestro de Gênero (tudo da luta para; galos se afastam para os lados em pose de duelo)
  if (sim.subState === 'hijack_whistle' || sim.subState === 'hijack_choice' || sim.subState === 'hijack_resolve') {
    const h = sim.hijack;
    const [a, b] = sim.fighters;
    a.x += (-0.62 - a.x) * Math.min(1, rawDt * 4.5);
    b.x += (0.62 - b.x) * Math.min(1, rawDt * 4.5);
    a.y += (0.02 - a.y) * Math.min(1, rawDt * 4.5);
    b.y += (0.02 - b.y) * Math.min(1, rawDt * 4.5);
    a.facing = 1;
    b.facing = -1;
    stepReferee(sim, rawDt);
    stepParticles(sim, rawDt);
    if (!h) {
      sim.subState = 'combat';
      return sim;
    }
    h.timer = Math.max(0, h.timer - rawDt);
    if (sim.subState === 'hijack_resolve') {
      h.resolveElapsed = (h.resolveElapsed || 0) + rawDt;
      // Dano do Jo-Ken-Pô sincronizado no instante em que a magia de emojis acerta o perdedor!
      if (h.id === 'rps' && h.pendingRpsHit && h.resolveElapsed >= 1.75) {
        h.pendingRpsHit = false;
        if (h.winner === 'a') {
          applyDamage(sim, b, 16, 0.65, 0, null, a, true, { bypassShield: true, bypassDodge: true });
          pushNarrator(sim, `🔮 ${a.name} venceu o Jo-Ken-Pô Elemental!`, 'high');
        } else if (h.winner === 'b') {
          applyDamage(sim, a, 16, -0.65, 0, null, b, true, { bypassShield: true, bypassDodge: true });
          pushNarrator(sim, `🔮 ${b.name} venceu o Jo-Ken-Pô Elemental!`, 'high');
        } else {
          emitSound(sim, 'explosion');
          triggerShake(sim, 7, 0.2);
          pushNarrator(sim, '🔮 EMPATE ELEMENTAL! As magias explodiram no meio!', 'high');
        }
      }
    }
    if (sim.subState === 'hijack_whistle' && h.timer <= 0) {
      sim.subState = 'hijack_choice';
      h.phase = 'choice';
      h.timer = 8.0;
    } else if (sim.subState === 'hijack_choice' && h.timer <= 0 && !sim.externalPromptManaged) {
      resolveHijackChoices(sim, {});
    } else if (sim.subState === 'hijack_resolve') {
      if (h.id === 'crabs' && h.crabSim && !h.crabSim.winner) {
        const hadClash = h.crabSim.clashTimer > 0;
        stepCrabSim(h.crabSim, rawDt, sim.rng);
        if (!hadClash && h.crabSim.clashTimer > 0) emitSound(sim, 'clash');
        if (h.crabSim.winner) {
          emitSound(sim, 'heavy');
          const aWon = h.choiceA === h.crabSim.winner;
          const bWon = h.choiceB === h.crabSim.winner;
          if (aWon && !bWon) {
            applyDamage(sim, b, 14, 0.7, 0, null, a, true, { bypassShield: true, bypassDodge: true });
            pushNarrator(sim, `🦀 ${a.name} acertou o caranguejo vencedor!`, 'high');
          } else if (bWon && !aWon) {
            applyDamage(sim, a, 14, -0.7, 0, null, b, true, { bypassShield: true, bypassDodge: true });
            pushNarrator(sim, `🦀 ${b.name} acertou o caranguejo vencedor!`, 'high');
          } else if (aWon && bWon) {
            a.hp = Math.min(a.maxHp, a.hp + 8);
            b.hp = Math.min(b.maxHp, b.hp + 8);
            emitSound(sim, 'heal');
            pushNarrator(sim, '🦀 Os dois acertaram o caranguejo — fôlego extra pros dois!', 'high');
          } else {
            applyDamage(sim, a, 6, -0.3, 0, null, null, false, { bypassShield: true, bypassDodge: true });
            applyDamage(sim, b, 6, 0.3, 0, null, null, false, { bypassShield: true, bypassDodge: true });
            pushNarrator(sim, '🦀 Os dois erraram a aposta — pancada nos dois!', 'high');
          }
          h.timer = Math.min(h.timer, 1.2);
        }
      }
      if (h.timer <= 0) {
        sim.hijack = null;
        sim.subState = 'combat';
      }
    }
    return sim;
  }

  // 3. Final Secreto Raro
  if (sim.subState === 'secret_ending' && sim.secretEnding) {
    sim.secretEnding.elapsed += rawDt;
    const [a, b] = sim.fighters;
    if (sim.secretEnding.id === 'love') {
      a.x += (-0.54 - a.x) * Math.min(1, rawDt * 3.5);
      b.x += (0.54 - b.x) * Math.min(1, rawDt * 3.5);
      a.y += (-0.06 - a.y) * Math.min(1, rawDt * 3.5);
      b.y += (-0.06 - b.y) * Math.min(1, rawDt * 3.5);
      a.facing = 1;
      b.facing = -1;
    } else if (sim.secretEnding.id === 'abduction') {
      const target = sim.fighters[sim.secretEnding.abductedIdx || 0];
      if (target) {
        target.x += ((sim.secretEnding.targetSide === 'left' ? -0.42 : 0.42) - target.x) * Math.min(1, rawDt * 4);
        target.y -= rawDt * 0.28;
        target.spinTimer = 0.5;
      }
    }
    stepReferee(sim, rawDt);
    stepParticles(sim, rawDt);
    if (sim.secretEnding.elapsed >= sim.secretEnding.duration) {
      sim.subState = 'finished';
      sim.finished = true;
    }
    return sim;
  }

  // 4. Slow-Motion de 0.65s no KO (em vez de congelar)
  if (sim.subState === 'ko_slowmo') {
    const slowDt = rawDt * 0.25;
    sim.koSlowMoTimer = Math.max(0, sim.koSlowMoTimer - rawDt);
    for (const f of sim.fighters) {
      f.x += f.vx * slowDt;
      f.y += f.vy * slowDt;
      clampToOctagon(f, 0.7);
    }
    stepParticles(sim, slowDt);
    if (sim.koSlowMoTimer <= 0) {
      sim.subState = 'finished';
      sim.finished = true;
    }
    return sim;
  }

  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - rawDt);
    return sim;
  }

  sim.elapsed += safeDt;
  sim.combatElapsed += rawDt;
  sim.timeRemaining = Math.max(0, sim.timeRemaining - rawDt);

  // Cartas "na Sacanagem" (disparo após 3s)
  if (sim.delayedCards.length) {
    const stillWaiting = [];
    for (const item of sim.delayedCards) {
      item.delay -= rawDt;
      if (item.delay <= 0) {
        const owner = sim.fighters.find(f => f.id === item.ownerId);
        const rival = sim.fighters.find(f => f.id === item.rivalId);
        if (owner && rival) activateSingleCard(sim, owner, rival, item.entry);
      } else {
        stillWaiting.push(item);
      }
    }
    sim.delayedCards = stillWaiting;
  }

  // Chuva de bombas (finita: 3 ondas por carta)
  if (sim.bombRainWaves > 0 && sim.bombRainTimer > 0) {
    sim.bombRainTimer -= rawDt;
    if (sim.bombRainTimer <= 0 && sim.projectiles.length < 4) {
      sim.bombRainWaves -= 1;
      sim.bombRainTimer = sim.bombRainWaves > 0 ? 3.2 : 0;
      sim.projectiles.push({
        kind: 'bomb',
        emoji: '💣',
        ownerId: 'sky',
        x: (sim.rng() - 0.5) * 1.1,
        y: (sim.rng() - 0.5) * 0.5,
        vx: (sim.rng() - 0.5) * 0.4,
        vy: (sim.rng() - 0.5) * 0.2,
        damage: 13,
        life: 1.0
      });
    }
  }

  if (!sim.suddenDeath && sim.timeRemaining <= SUDDEN_DEATH_SEC) {
    sim.suddenDeath = true;
    triggerShake(sim, 7, 0.25);
    emitSound(sim, 'gong');
    pushNarrator(sim, '☀️ MORTE SÚBITA! Dano aumentado no terreiro!', 'high');
  }

  const [a, b] = sim.fighters;
  const bounceFactor = sim.pinballMode ? 1.18 : 0.75;

  for (let i = 0; i < 2; i += 1) {
    const f = sim.fighters[i];
    const rival = sim.fighters[1 - i];

    if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - safeDt);
    if (f.lungeTimer > 0) f.lungeTimer = Math.max(0, f.lungeTimer - safeDt);
    if (f.furyTimer > 0) f.furyTimer = Math.max(0, f.furyTimer - safeDt);
    if (f.furyHitCooldown > 0) f.furyHitCooldown = Math.max(0, f.furyHitCooldown - safeDt);
    if (f.wallSlamTimer > 0) f.wallSlamTimer = Math.max(0, f.wallSlamTimer - safeDt);
    if (f.splatTimer > 0) f.splatTimer = Math.max(0, f.splatTimer - safeDt);
    if (f.spinTimer > 0) f.spinTimer = Math.max(0, f.spinTimer - safeDt);
    if (f.tauntTimer > 0) f.tauntTimer = Math.max(0, f.tauntTimer - safeDt);
    if (f.stunTimer > 0) f.stunTimer = Math.max(0, f.stunTimer - safeDt);
    if (f.eatTimer > 0) f.eatTimer = Math.max(0, f.eatTimer - safeDt);

    if (f.stunTimer <= 0 && f.eatTimer <= 0) {
      f.hopPhase += safeDt * (f.furyTimer > 0 ? 11.5 : 7.6);

      f.wanderTimer -= safeDt;
      if (f.wanderTimer <= 0) {
        f.wanderTimer = 0.48 + sim.rng() * 0.55;
        const dx = rival.x - f.x;
        const dy = rival.y - f.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const speed = f.furyTimer > 0 ? 0.74 : 0.46;
        const strafe = (sim.rng() - 0.5) * 0.65;
        f.vx += ((dx / d) * speed * 0.74 + (-dy / d) * strafe * 0.32) * 0.62;
        f.vy += ((dy / d) * speed * 0.54 + (dx / d) * strafe * 0.24) * 0.62;
      }

      if (f.windupTimer > 0) {
        f.windupTimer = Math.max(0, f.windupTimer - safeDt);
        if (f.windupTimer <= 0) {
          const powerToFire = f.pendingPower;
          f.pendingPower = null;
          triggerPower(sim, f, rival, powerToFire);
        }
      } else {
        f.actionTimer -= safeDt * (sim.suddenDeath ? 1.3 : 1);
        if (f.actionTimer <= 0) {
          f.actionTimer = 2.0 + sim.rng() * 0.85;
          f.pendingPower = chooseNextPower(sim, f);
          f.windupTimer = 0.28;
          f.facing = rival.x >= f.x ? 1 : -1;
        }
      }
    } else if (f.windupTimer > 0) {
      f.windupTimer = 0;
      f.pendingPower = null;
    }

    const damping = sim.pinballMode ? 0.45 : (f.stunTimer > 0 ? 0.2 : 0.16);
    f.vx *= Math.pow(damping, safeDt);
    f.vy *= Math.pow(damping, safeDt);

    f.x += f.vx * safeDt;
    f.y += f.vy * safeDt;

    if (Math.abs(f.vx) > 0.04) {
      f.facing = f.vx >= 0 ? 1 : -1;
    }

    const bounced = clampToOctagon(f, bounceFactor);
    if (bounced && f.wallSlamTimer > 0) {
      f.wallSlamTimer = 0;
      f.splatTimer = 0.35; // Wall splat!
      emitStat(sim, 'wall_splat', { playerId: f.id, name: f.name });
      spawnDust(sim, f.x, f.y, 4);
      applyDamage(sim, f, 3, -Math.sign(f.x || 1) * 0.32, 0, '💥 NA CERCA! -3', null, false);
      pushBalloon(sim, f.id, sim.dialogue.pickCombatBark('wall'), 1.1);
      pushNarrator(sim, `${f.name} achatou na cerca!`);
    }
  }

  // Colisão direta entre os dois galos
  const cdx = b.x - a.x;
  const cdy = (b.y - a.y) * 1.35;
  const cdist = Math.hypot(cdx, cdy);
  const minDist = 0.27 * Math.max(a.scale, b.scale);
  if (cdist < minDist && cdist > 0.0001) {
    const nx = cdx / cdist;
    const ny = (b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
    const push = (minDist - cdist) * 0.55;
    a.x -= nx * push;
    a.y -= ny * push * 0.65;
    b.x += nx * push;
    b.y += ny * push * 0.65;

    const bounceKick = sim.pinballMode ? 0.85 : 0.45;
    a.vx -= nx * bounceKick;
    b.vx += nx * bounceKick;
    a.vy -= ny * 0.25;
    b.vy += ny * 0.25;
    spawnDust(sim, (a.x + b.x) / 2, (a.y + b.y) / 2, 2);

    if (a.furyTimer > 0 && a.furyHitCooldown <= 0) {
      a.furyHitCooldown = 0.65;
      applyDamage(sim, b, 8, nx * 0.55, ny * 0.3, null, a, false);
    }
    if (b.furyTimer > 0 && b.furyHitCooldown <= 0) {
      b.furyHitCooldown = 0.65;
      applyDamage(sim, a, 8, -nx * 0.55, -ny * 0.3, null, b, false);
    }
  }

  stepProjectiles(sim, safeDt);
  stepHazards(sim, safeDt);
  stepMinions(sim, safeDt);
  stepReferee(sim, safeDt);
  stepParticles(sim, safeDt);

  if (a.hp <= 0 || b.hp <= 0) {
    if (a.hp <= 0 && b.hp <= 0) {
      sim.winnerId = sim.rng() < 0.5 ? a.id : b.id;
    } else {
      sim.winnerId = a.hp > 0 ? a.id : b.id;
    }
    sim.winReason = 'ko';
    sim.subState = 'ko_slowmo';
    sim.koSlowMoTimer = KO_SLOWMO_SEC;
    emitSound(sim, 'ko');
    const winner = sim.fighters.find(f => f.id === sim.winnerId);
    pushNarrator(sim, `🏆 NOCAUTE! ${winner.name} levou a Rinha!`, 'high');
  } else if (sim.timeRemaining <= 0) {
    sim.subState = 'finished';
    sim.finished = true;
    sim.winReason = 'decision';
    if (a.hp === b.hp) {
      sim.winnerId = sim.rng() < 0.5 ? a.id : b.id;
    } else {
      sim.winnerId = a.hp > b.hp ? a.id : b.id;
    }
    emitSound(sim, 'gong');
    const winner = sim.fighters.find(f => f.id === sim.winnerId);
    pushNarrator(sim, `⏱️ FIM DO TEMPO! ${winner.name} venceu por pontos!`, 'high');
  }

  return sim;
}
