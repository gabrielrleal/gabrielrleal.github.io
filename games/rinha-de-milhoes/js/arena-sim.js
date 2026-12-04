import {
  BASE_ROOSTER_HP,
  FIGHT_DURATION_SEC,
  SUDDEN_DEATH_SEC,
  getColorById
} from './data.js';

export const OCTAGON_HALF_W = 0.88;
export const OCTAGON_HALF_H = 0.48;
export const OCTAGON_CORNER_LIMIT = 1.52;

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
    rooster: player.rooster || { id: player.id, name: player.name, colorId: color.id, stickers },
    color,
    powers,
    hp: BASE_ROOSTER_HP,
    maxHp: BASE_ROOSTER_HP,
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
    shieldHits: 0
  };
}

export function createFightSim(fighterA, fighterB, rng = Math.random) {
  const left = createFighterState(fighterA, 'left', rng);
  const right = createFighterState(fighterB, 'right', rng);

  return {
    fighters: [left, right],
    projectiles: [],
    hazards: [],
    feathers: [],
    popups: [],
    timeRemaining: FIGHT_DURATION_SEC,
    elapsed: 0,
    suddenDeath: false,
    finished: false,
    winnerId: null,
    winReason: null,
    narratorText: `${left.name} e ${right.name} entraram no octógono!`,
    narratorSeq: 1,
    rng
  };
}

function pushNarrator(sim, text) {
  sim.narratorText = text;
  sim.narratorSeq += 1;
}

const MAX_FEATHERS = 24;
const MAX_POPUPS = 10;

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

function spawnPopup(sim, x, y, text, color = '#f4ecd8') {
  if (sim.popups.length >= MAX_POPUPS) sim.popups.shift();
  sim.popups.push({
    x,
    y,
    text,
    color,
    life: 0.85,
    maxLife: 0.85
  });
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

function applyDamage(sim, target, amount, knockX = 0, knockY = 0, label = null) {
  if (sim.finished || target.hp <= 0) return false;

  if (target.shieldHits > 0) {
    target.shieldHits -= 1;
    spawnPopup(sim, target.x, target.y - 0.14, '🛡️ BLOQUEOU!', '#d4af37');
    pushNarrator(sim, `${target.name} segurou o tranco no 🛡️!`);
    return false;
  }

  const mult = sim.suddenDeath ? 1.7 : 1;
  const finalDamage = Math.max(1, Math.round(amount * mult));
  target.hp = Math.max(0, target.hp - finalDamage);
  target.flashTimer = 0.22;
  target.vx += knockX;
  target.vy += knockY;

  spawnFeathers(sim, target.x, target.y, target.color.tint, 5);
  spawnPopup(sim, target.x, target.y - 0.22, label || `-${finalDamage}`, '#ff6b6b');
  return true;
}

function triggerPower(sim, actor, target) {
  const power = actor.powers.length
    ? actor.powers[Math.floor(sim.rng() * actor.powers.length)]
    : 'bicada';

  const dx = target.x - actor.x;
  const dy = target.y - actor.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const ux = dx / dist;
  const uy = dy / dist;

  actor.facing = ux >= 0 ? 1 : -1;

  switch (power) {
    case '🔪': {
      actor.vx += ux * 1.15;
      actor.vy += uy * 0.72;
      actor.lungeTimer = 0.28;
      if (dist < 0.42) {
        applyDamage(sim, target, 16, ux * 0.55, uy * 0.3, '🔪 ZAPT!');
        pushNarrator(sim, `${actor.name} lançou a sorte no esporão 🔪!`);
      } else {
        spawnPopup(sim, actor.x, actor.y - 0.12, '🔪 SHING!', '#f4ecd8');
        pushNarrator(sim, `${actor.name} riscou o ar com a 🔪!`);
      }
      break;
    }
    case '🔫': {
      sim.projectiles.push({
        kind: 'bullet',
        emoji: '💥',
        ownerId: actor.id,
        x: actor.x + ux * 0.12,
        y: actor.y + uy * 0.08,
        vx: ux * 1.65,
        vy: uy * 0.95,
        damage: 14,
        life: 1.3
      });
      actor.vx -= ux * 0.75;
      actor.vy -= uy * 0.35;
      spawnPopup(sim, actor.x, actor.y - 0.12, '🔫 POW!', '#f4c95d');
      pushNarrator(sim, `${actor.name} atirou e sentiu o coice 🔫!`);
      break;
    }
    case '💣': {
      sim.projectiles.push({
        kind: 'bomb',
        emoji: '💣',
        ownerId: actor.id,
        x: actor.x + ux * 0.12,
        y: actor.y + uy * 0.08,
        vx: ux * 0.82,
        vy: uy * 0.52,
        damage: 20,
        life: 1.5
      });
      pushNarrator(sim, `${actor.name} soltou uma 💣 no meio da roda!`);
      break;
    }
    case '🥊': {
      if (dist < 0.46) {
        applyDamage(sim, target, 18, ux * 1.35, uy * 0.75, '🥊 NOCAUTE!');
        pushNarrator(sim, `${actor.name} mandou ${target.name} pra grade no 🥊!`);
      } else {
        actor.vx += ux * 0.9;
        actor.vy += uy * 0.5;
        spawnPopup(sim, actor.x, actor.y - 0.12, '🥊 SOCO!', '#e04f54');
      }
      break;
    }
    case '🌶️': {
      actor.furyTimer = 3.2;
      actor.vx += ux * 0.95;
      actor.vy += uy * 0.55;
      spawnPopup(sim, actor.x, actor.y - 0.14, '🌶️ FÚRIA!', '#ff7849');
      pushNarrator(sim, `${actor.name} mordeu a 🌶️ e pegou fogo!`);
      break;
    }
    case '🍌': {
      if (sim.hazards.length < 4) {
        sim.hazards.push({
          kind: 'banana',
          emoji: '🍌',
          ownerId: actor.id,
          graceTimer: 0.85,
          x: actor.x - ux * 0.08,
          y: actor.y - uy * 0.05,
          life: 9.0
        });
      }
      spawnPopup(sim, actor.x, actor.y - 0.12, '🍌 OPA!', '#f4c95d');
      pushNarrator(sim, `${actor.name} largou uma 🍌 traiçoeira no tablado!`);
      break;
    }
    case '🛡️': {
      actor.shieldHits = Math.min(2, actor.shieldHits + 1);
      spawnPopup(sim, actor.x, actor.y - 0.14, '🛡️ ESCUDO!', '#d4af37');
      pushNarrator(sim, `${actor.name} fechou a guarda com o 🛡️!`);
      break;
    }
    case '🍗': {
      actor.eatTimer = 0.65;
      actor.hp = Math.min(actor.maxHp, actor.hp + 14);
      spawnPopup(sim, actor.x, actor.y - 0.14, '🍗 +14 HP', '#7ed179');
      pushNarrator(sim, `${actor.name} parou pra lanchar uma 🍗!`);
      break;
    }
    default: {
      actor.vx += ux * 0.85;
      actor.vy += uy * 0.45;
      if (dist < 0.36) {
        applyDamage(sim, target, 10, ux * 0.5, uy * 0.25, '💥 BICADA!');
        pushNarrator(sim, `${actor.name} deu uma bicada seca em ${target.name}!`);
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
        spawnPopup(sim, p.x, p.y - 0.1, '💥 KABUM!', '#f4c95d');
        for (const f of sim.fighters) {
          const dx = f.x - p.x;
          const dy = f.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.42) {
            const nx = d > 0.01 ? dx / d : (sim.rng() > 0.5 ? 1 : -1);
            const ny = d > 0.01 ? dy / d : 0;
            applyDamage(sim, f, p.damage, nx * 0.9, ny * 0.5, '💣 -' + Math.round(p.damage));
          }
        }
        continue;
      }
      next.push(p);
      continue;
    }

    // Bullet
    if (Math.abs(p.x) > OCTAGON_HALF_W || Math.abs(p.y) > OCTAGON_HALF_H || p.life <= 0) {
      continue;
    }

    let hit = false;
    for (const f of sim.fighters) {
      if (f.id === p.ownerId) continue;
      if (Math.hypot(f.x - p.x, (f.y - p.y) * 1.35) < 0.16) {
        applyDamage(sim, f, p.damage, Math.sign(p.vx) * 0.55, Math.sign(p.vy) * 0.25, '🔫 -' + p.damage);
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
    if (h.graceTimer > 0) h.graceTimer = Math.max(0, h.graceTimer - dt);
    if (h.life <= 0) continue;

    let triggered = false;
    for (const f of sim.fighters) {
      if (f.id === h.ownerId && h.graceTimer > 0) continue;
      if (f.stunTimer > 0) continue;
      if (Math.hypot(f.x - h.x, (f.y - h.y) * 1.4) < 0.14) {
        f.stunTimer = 1.05;
        f.vx *= -0.7;
        f.vy += (sim.rng() - 0.5) * 0.45;
        spawnPopup(sim, f.x, f.y - 0.14, '🍌 ESCORREGOU!', '#f4c95d');
        pushNarrator(sim, `${f.name} escorregou bonito na 🍌!`);
        triggered = true;
        break;
      }
    }
    if (!triggered) next.push(h);
  }
  sim.hazards = next;
}

export function stepFightSim(sim, dt) {
  if (!sim || sim.finished) return sim;

  const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
  sim.elapsed += safeDt;
  sim.timeRemaining = Math.max(0, sim.timeRemaining - safeDt);

  if (!sim.suddenDeath && sim.timeRemaining <= SUDDEN_DEATH_SEC) {
    sim.suddenDeath = true;
    pushNarrator(sim, '☀️ MORTE SÚBITA! O sol ferveu no tablado!');
  }

  const [a, b] = sim.fighters;

  for (let i = 0; i < 2; i += 1) {
    const f = sim.fighters[i];
    const rival = sim.fighters[1 - i];

    if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - safeDt);
    if (f.lungeTimer > 0) f.lungeTimer = Math.max(0, f.lungeTimer - safeDt);
    if (f.furyTimer > 0) f.furyTimer = Math.max(0, f.furyTimer - safeDt);
    if (f.stunTimer > 0) f.stunTimer = Math.max(0, f.stunTimer - safeDt);
    if (f.eatTimer > 0) f.eatTimer = Math.max(0, f.eatTimer - safeDt);

    if (f.stunTimer <= 0 && f.eatTimer <= 0) {
      f.hopPhase += safeDt * (f.furyTimer > 0 ? 14 : 9.2);

      f.wanderTimer -= safeDt;
      if (f.wanderTimer <= 0) {
        f.wanderTimer = 0.35 + sim.rng() * 0.55;
        const dx = rival.x - f.x;
        const dy = rival.y - f.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const speed = f.furyTimer > 0 ? 0.92 : 0.58;
        const strafe = (sim.rng() - 0.5) * 0.8;
        f.vx += ((dx / d) * speed * 0.72 + (-dy / d) * strafe * 0.35) * 0.65;
        f.vy += ((dy / d) * speed * 0.52 + (dx / d) * strafe * 0.25) * 0.65;
      }

      f.actionTimer -= safeDt * (sim.suddenDeath ? 1.4 : 1);
      if (f.actionTimer <= 0) {
        f.actionTimer = 1.65 + sim.rng() * 1.1;
        triggerPower(sim, f, rival);
      }
    }

    const damping = f.stunTimer > 0 ? 0.2 : 0.16;
    f.vx *= Math.pow(damping, safeDt);
    f.vy *= Math.pow(damping, safeDt);

    f.x += f.vx * safeDt;
    f.y += f.vy * safeDt;

    if (Math.abs(f.vx) > 0.04) {
      f.facing = f.vx >= 0 ? 1 : -1;
    }

    clampToOctagon(f);
  }

  // Colisão direta entre os dois galos
  const cdx = b.x - a.x;
  const cdy = (b.y - a.y) * 1.35;
  const cdist = Math.hypot(cdx, cdy);
  if (cdist < 0.23 && cdist > 0.0001) {
    const nx = cdx / cdist;
    const ny = (b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
    const push = (0.23 - cdist) * 0.55;
    a.x -= nx * push;
    a.y -= ny * push * 0.65;
    b.x += nx * push;
    b.y += ny * push * 0.65;

    a.vx -= nx * 0.45;
    b.vx += nx * 0.45;
    a.vy -= ny * 0.25;
    b.vy += ny * 0.25;

    if (a.furyTimer > 0 || a.lungeTimer > 0) {
      applyDamage(sim, b, a.furyTimer > 0 ? 10 : 6, nx * 0.45, ny * 0.25);
    } else if (b.furyTimer > 0 || b.lungeTimer > 0) {
      applyDamage(sim, a, b.furyTimer > 0 ? 10 : 6, -nx * 0.45, -ny * 0.25);
    } else if (sim.rng() < 0.35) {
      const target = sim.rng() < 0.5 ? a : b;
      const dir = target === b ? 1 : -1;
      applyDamage(sim, target, 4, dir * 0.35, 0, '🪶 -4');
    }
  }

  stepProjectiles(sim, safeDt);
  stepHazards(sim, safeDt);

  sim.feathers = sim.feathers.filter(pt => {
    pt.life -= safeDt;
    pt.x += pt.vx * safeDt;
    pt.y += pt.vy * safeDt;
    pt.z = Math.max(0, pt.z + pt.vz * safeDt);
    pt.vz -= 1.35 * safeDt;
    pt.rot += pt.vrot * safeDt;
    return pt.life > 0;
  });

  sim.popups = sim.popups.filter(pop => {
    pop.life -= safeDt;
    pop.y -= 0.14 * safeDt;
    return pop.life > 0;
  });

  if (a.hp <= 0 || b.hp <= 0) {
    sim.finished = true;
    if (a.hp <= 0 && b.hp <= 0) {
      sim.winnerId = sim.rng() < 0.5 ? a.id : b.id;
    } else {
      sim.winnerId = a.hp > 0 ? a.id : b.id;
    }
    sim.winReason = 'ko';
    const winner = sim.fighters.find(f => f.id === sim.winnerId);
    pushNarrator(sim, `🏆 NOCAUTE! ${winner.name} levou a Rinha!`);
  } else if (sim.timeRemaining <= 0) {
    sim.finished = true;
    sim.winReason = 'decision';
    if (a.hp === b.hp) {
      sim.winnerId = sim.rng() < 0.5 ? a.id : b.id;
    } else {
      sim.winnerId = a.hp > b.hp ? a.id : b.id;
    }
    const winner = sim.fighters.find(f => f.id === sim.winnerId);
    pushNarrator(sim, `⏱️ FIM DO TEMPO! ${winner.name} venceu por pontos!`);
  }

  return sim;
}
