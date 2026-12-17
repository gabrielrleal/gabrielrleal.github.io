import {
  CIRCLE_X,
  CIRCLE_Y,
  GROUND_Y,
  MAX_DYNAMIC_BODIES,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  SUMMON_TTL_SEC
} from './data.js';
import {
  applyCombatTraitsOnHit,
  computeImpactDamage,
  getPhysicsPropsForTraits,
  stepSummonTraits
} from './trait-engine.js';

export const CAT_GROUND = 0x0001;
export const CAT_ALLY = 0x0002;
export const CAT_ENEMY = 0x0004;

const BOSS_PHASES = [
  { resistance: 'burning', weakness: 'cold', label: '🔥 Imune a Fogo · ❄️ Fraco contra Gelo' },
  { resistance: 'cold', weakness: 'electric', label: '❄️ Imune a Gelo · ⚡ Fraco contra Raio' },
  { resistance: 'electric', weakness: 'heavy', label: '⚡ Imune a Raio · 🪨 Fraco contra Pesado' }
];

const MAX_PARTICLES = 48;
const MAX_FLOATING_TEXTS = 10;

export class ArenaPhysicsWorld {
  constructor(Matter, callbacks = {}) {
    this.Matter = Matter;
    this.callbacks = callbacks;
    this.engine = Matter.Engine.create({ gravity: { x: 0, y: 1.05 } });
    this.world = this.engine.world;

    this.wave = null;
    this.pendingEnemies = [];
    this.spawnTimer = 0;

    this.summonBodies = new Map();
    this.enemyBodies = new Map();
    this.particles = [];
    this.floatingTexts = [];
    this.circleFlash = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.comboBanner = null; // { text, color, life, maxLife }

    this.nextSummonSeq = 1;
    this.nextEnemySeq = 1;

    this._bindCollisions();
  }

  _bindCollisions() {
    const { Matter } = this;
    Matter.Events.on(this.engine, 'collisionStart', event => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        this._handlePair(bodyA, bodyB);
        this._handlePair(bodyB, bodyA);
      }
    });
  }

  _handlePair(a, b) {
    if (!a?.plugin || !b?.plugin) return;

    if (a.plugin.kind === 'summon' && b.plugin.kind === 'enemy') {
      if ((a.plugin.hitCooldown || 0) > 0) return;
      a.plugin.hitCooldown = 0.32;

      const { damage, isCrit, affinity, combo } = computeImpactDamage(a, b);
      this.damageEnemy(b, damage, a.plugin.ownerId, isCrit, affinity);

      if (combo) {
        this.triggerScreenShake(0.22, 6);
        this.callbacks.onComboTriggered?.({
          comboName: combo.name,
          color: combo.color,
          ownerId: a.plugin.ownerId,
          primerOwnerId: combo.primerOwnerId
        });
      } else if (isCrit) {
        this.triggerScreenShake(0.12, 3.5);
      }

      applyCombatTraitsOnHit(a, b, {
        Matter: this.Matter,
        spawnParticles: (x, y, c, n) => this.spawnParticles(x, y, c, n),
        onExplode: bomb => this.explodeSummon(bomb)
      });

      if (!a.plugin.exploded) {
        a.plugin.hp -= b.plugin.dmg || 10;
        if (a.plugin.hp <= 0) {
          this.removeSummon(a.plugin.summonId, '#ffd166');
        }
      }
    }
  }

  triggerScreenShake(duration = 0.14, intensity = 4) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  showComboBanner(text, color = '#ffd166') {
    this.comboBanner = { text, color, life: 2.2, maxLife: 2.2 };
  }

  loadWave(wave) {
    const { Matter } = this;
    Matter.World.clear(this.world, false);

    this.wave = wave;
    this.pendingEnemies = Array.isArray(wave?.enemies) ? [...wave.enemies] : [];
    this.spawnTimer = 0.6;
    this.summonBodies.clear();
    this.enemyBodies.clear();
    this.particles = [];
    this.floatingTexts = [];
    this.circleFlash = 0;
    this.shakeTime = 0;
    this.comboBanner = null;

    const groundFilter = { category: CAT_GROUND, mask: CAT_ALLY | CAT_ENEMY };
    const bounds = [
      Matter.Bodies.rectangle(STAGE_WIDTH / 2, GROUND_Y + 42, STAGE_WIDTH + 300, 84, {
        isStatic: true,
        friction: 0.45,
        collisionFilter: groundFilter,
        plugin: { kind: 'ground' }
      }),
      Matter.Bodies.rectangle(STAGE_WIDTH / 2, -60, STAGE_WIDTH + 300, 60, {
        isStatic: true,
        collisionFilter: groundFilter,
        plugin: { kind: 'bound' }
      }),
      Matter.Bodies.rectangle(-30, STAGE_HEIGHT / 2, 60, STAGE_HEIGHT + 300, {
        isStatic: true,
        collisionFilter: groundFilter,
        plugin: { kind: 'bound' }
      }),
      Matter.Bodies.rectangle(STAGE_WIDTH + 120, STAGE_HEIGHT / 2, 60, STAGE_HEIGHT + 300, {
        isStatic: true,
        collisionFilter: groundFilter,
        plugin: { kind: 'bound' }
      })
    ];
    Matter.World.add(this.world, bounds);
  }

  spawnEnemy(spec) {
    const { Matter } = this;
    const enemyId = `en-${this.nextEnemySeq++}`;
    const r = spec.r || 26;
    const x = STAGE_WIDTH + r + 10;
    const y = GROUND_Y - r - 4;

    const body = Matter.Bodies.circle(x, y, r, {
      inertia: Infinity,
      friction: 0.08,
      frictionAir: 0.02,
      restitution: 0.15,
      density: spec.isBoss ? 0.01 : 0.0025,
      // Inimigos atravessam inimigos e colidem apenas com chão e aliados
      collisionFilter: { category: CAT_ENEMY, mask: CAT_GROUND | CAT_ALLY },
      plugin: {
        kind: 'enemy',
        enemyId,
        type: spec.type || 'slime',
        name: spec.name || 'Inimigo',
        emoji: spec.emoji || '🟢',
        hp: spec.hp || 55,
        maxHp: spec.hp || 55,
        dmg: spec.dmg || 10,
        speed: spec.speed || 1.2,
        r,
        color: spec.color || '#58c472',
        isBoss: Boolean(spec.isBoss),
        weakness: spec.weakness || null,
        resistance: spec.resistance || null,
        bossPhaseIdx: 0,
        bossActionTimer: 5.5,
        hitFlash: 0,
        slowTimer: 0,
        wetTimer: 0,
        burnTimer: 0,
        burnTick: 0,
        burnOwnerId: null,
        primerOwnerId: null,
        biteCooldown: 0,
        seed: Math.random()
      }
    });

    this.enemyBodies.set(enemyId, body);
    Matter.World.add(this.world, body);
    return enemyId;
  }

  spawnSummon(playerId, parsedItem) {
    const { Matter } = this;

    while (this.summonBodies.size + this.enemyBodies.size >= MAX_DYNAMIC_BODIES) {
      const oldestKey = this.summonBodies.keys().next().value;
      if (!oldestKey) break;
      this.removeSummon(oldestKey, '#ffffff');
    }

    const traits = new Set(parsedItem.traits || []);
    let x = CIRCLE_X + 95;
    let y = CIRCLE_Y - 35;

    if (traits.has('heavy') && !traits.has('march')) {
      const nearest = this._getLeftmostEnemy();
      x = nearest ? Math.max(300, Math.min(STAGE_WIDTH - 90, nearest.position.x - 10)) : 640;
      y = 110;
    } else if (traits.has('fly')) {
      x = CIRCLE_X + 85;
      y = 320 + (Math.random() - 0.5) * 90;
    }

    const summonId = `sum-${this.nextSummonSeq++}`;
    const phys = getPhysicsPropsForTraits(parsedItem.traits, parsedItem.mass);
    const isCircle = parsedItem.shape === 'circle';
    const w = parsedItem.w || 58;
    const h = parsedItem.h || 58;
    const r = parsedItem.r || 28;
    // Caminhantes não capotam! (inertia: Infinity para march/fly)
    const lockRotation = traits.has('march') || traits.has('fly');

    const options = {
      ...phys,
      inertia: lockRotation ? Infinity : undefined,
      // Aliados atravessam aliados e colidem apenas com chão e inimigos!
      collisionFilter: { category: CAT_ALLY, mask: CAT_GROUND | CAT_ENEMY },
      plugin: {
        kind: 'summon',
        summonId,
        ownerId: playerId,
        emoji: parsedItem.emoji,
        label: parsedItem.label,
        isFallback: Boolean(parsedItem.isFallback),
        shape: parsedItem.shape,
        w,
        h,
        r,
        scale: parsedItem.scale || 1,
        traits,
        hp: parsedItem.hp || 40,
        maxHp: parsedItem.hp || 40,
        dmg: parsedItem.dmg || 20,
        massWeight: parsedItem.mass || 18,
        fuseTimer: traits.has('explosive') ? 2.5 : 0,
        ttl: SUMMON_TTL_SEC,
        spawnPop: 0.22,
        exploded: false,
        hitCooldown: 0,
        seed: Math.random(),
        age: 0
      }
    };

    const body = isCircle
      ? Matter.Bodies.circle(x, y, r, options)
      : Matter.Bodies.rectangle(x, y, w, h, { chamfer: { radius: 8 }, ...options });

    if (traits.has('heavy') && !traits.has('march')) {
      Matter.Body.setVelocity(body, { x: 0.5, y: 5.5 });
    } else if (traits.has('bouncy')) {
      Matter.Body.setVelocity(body, { x: 7.2, y: -7.5 });
    } else if (traits.has('fly')) {
      Matter.Body.setVelocity(body, { x: 5.5, y: -1.2 });
    } else {
      Matter.Body.setVelocity(body, { x: 5.8, y: -2.0 });
    }

    this.summonBodies.set(summonId, body);
    Matter.World.add(this.world, body);
    this.spawnParticles(x, y, '#ffd166', 6);
    return summonId;
  }

  _getLeftmostEnemy() {
    let best = null;
    for (const e of this.enemyBodies.values()) {
      if (!best || e.position.x < best.position.x) best = e;
    }
    return best;
  }

  getActiveBoss() {
    for (const e of this.enemyBodies.values()) {
      if (e.plugin?.isBoss) return e;
    }
    return null;
  }

  damageEnemy(enemyBody, amount, ownerId, isCrit = false, affinity = null) {
    const meta = enemyBody?.plugin;
    if (!meta || meta.hp <= 0) return;

    const dmg = Math.max(1, Math.round(amount));
    meta.hp = Math.max(0, meta.hp - dmg);
    meta.hitFlash = 0.085; // flash branco rápido ~85ms

    this.callbacks.onDamageDealt?.(ownerId, dmg);
    this.callbacks.onSound?.(isCrit ? 'crit' : 'hit');

    const label =
      affinity === 'resist'
        ? `-${dmg} (Resistiu)`
        : isCrit
          ? `-${dmg}!`
          : `-${dmg}`;
    const color = affinity === 'resist' ? '#8c867e' : isCrit ? '#e05a47' : '#242129';

    this.spawnFloatingText(
      enemyBody.position.x + (Math.random() - 0.5) * 18,
      enemyBody.position.y - meta.r - 8,
      label,
      color,
      isCrit,
      affinity === 'resist' ? 0 : dmg
    );
    this.spawnParticles(enemyBody.position.x, enemyBody.position.y, isCrit ? '#ffca3a' : '#fffdf7', isCrit ? 6 : 3);

    if (meta.hp <= 0) {
      this.removeEnemy(meta.enemyId);
    }
  }

  explodeSummon(bomb) {
    const { Matter } = this;
    const bx = bomb.position.x;
    const by = bomb.position.y;
    const radius = 215;
    const dmg = Math.max(45, bomb.plugin?.dmg || 60);

    this.triggerScreenShake(0.22, 6);
    this.spawnParticles(bx, by, '#ff595e', 12);
    this.spawnParticles(bx, by, '#ffca3a', 8);
    this.callbacks.onSound?.('explode');

    for (const enemy of [...this.enemyBodies.values()]) {
      const dx = enemy.position.x - bx;
      const dy = enemy.position.y - by;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;

      const falloff = 1 - (dist / radius) * 0.45;
      this.damageEnemy(enemy, Math.round(dmg * falloff), bomb.plugin?.ownerId, true);

      if (dist > 1 && this.enemyBodies.has(enemy.plugin.enemyId)) {
        Matter.Body.setVelocity(enemy, { x: (dx / dist) * 9, y: -6.5 });
      }
    }

    if (bomb.plugin?.summonId) {
      this.removeSummon(bomb.plugin.summonId, '#ff595e');
    }
  }

  removeSummon(summonId, color = '#ffffff') {
    const body = this.summonBodies.get(summonId);
    if (!body) return false;
    this.spawnParticles(body.position.x, body.position.y, color, 5);
    this.Matter.World.remove(this.world, body);
    this.summonBodies.delete(summonId);
    this.callbacks.onSummonRemoved?.(summonId);
    return true;
  }

  removeEnemy(enemyId) {
    const body = this.enemyBodies.get(enemyId);
    if (!body) return false;
    this.spawnParticles(body.position.x, body.position.y, body.plugin?.color || '#58c472', 10);
    this.Matter.World.remove(this.world, body);
    this.enemyBodies.delete(enemyId);
    this.callbacks.onEnemyDefeated?.();

    if (this.pendingEnemies.length === 0 && this.enemyBodies.size === 0) {
      this.callbacks.onWaveCleared?.();
    }
    return true;
  }

  spawnParticles(x, y, color = '#ffd166', count = 5) {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 4.0;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.3,
        r: 3 + Math.random() * 3.5,
        color,
        life: 0.36 + Math.random() * 0.28,
        maxLife: 0.64
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#242129', isCrit = false, numericDmg = 0) {
    // Agrupa hits consecutivos no mesmo ponto para evitar sopa visual
    if (numericDmg > 0 && !isCrit) {
      const existing = this.floatingTexts.find(
        ft =>
          !ft.isCrit &&
          ft.numericDmg > 0 &&
          ft.life > ft.maxLife - 0.28 &&
          Math.hypot(ft.x - x, ft.y - y) < 42
      );
      if (existing) {
        existing.numericDmg += numericDmg;
        existing.text = `-${existing.numericDmg}`;
        existing.life = existing.maxLife;
        return;
      }
    }

    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) this.floatingTexts.shift();
    this.floatingTexts.push({
      x,
      y,
      vy: isCrit ? -1.8 : -1.35,
      text,
      color,
      isCrit,
      numericDmg,
      life: 0.78,
      maxLife: 0.78
    });
  }

  _updateBossActions(enemy, dt) {
    const meta = enemy.plugin;
    if (!meta.isBoss) return;
    meta.bossActionTimer = (meta.bossActionTimer ?? 6.0) - dt;
    if (meta.bossActionTimer > 0) return;

    meta.bossActionTimer = 6.5;
    meta.bossPhaseIdx = ((meta.bossPhaseIdx || 0) + 1) % BOSS_PHASES.length;
    const phase = BOSS_PHASES[meta.bossPhaseIdx];
    meta.resistance = phase.resistance;
    meta.weakness = phase.weakness;

    // Esmagão Real: salto + onda de choque que empurra invocações próximas
    this.Matter.Body.setVelocity(enemy, { x: -1.5, y: -6.5 });
    this.triggerScreenShake(0.25, 6);
    this.callbacks.onSound?.('hurt');
    this.showComboBanner(`👑 ESCUDO DO CHEFÃO: ${phase.label}`, '#c77dff');

    for (const s of [...this.summonBodies.values()]) {
      const dist = Math.abs(s.position.x - enemy.position.x);
      if (dist < 240) {
        this.Matter.Body.setVelocity(s, { x: -6.5, y: -5.5 });
        s.plugin.hp -= 14;
        if (s.plugin.hp <= 0) this.removeSummon(s.plugin.summonId, '#c77dff');
      }
    }
  }

  _updateEnemies(dt) {
    const { Matter } = this;
    const circleEdgeX = CIRCLE_X + 95;

    for (const enemy of [...this.enemyBodies.values()]) {
      const meta = enemy.plugin;
      meta.hitFlash = Math.max(0, (meta.hitFlash || 0) - dt);
      meta.slowTimer = Math.max(0, (meta.slowTimer || 0) - dt);
      meta.wetTimer = Math.max(0, (meta.wetTimer || 0) - dt);
      meta.biteCooldown = Math.max(0, (meta.biteCooldown || 0) - dt);

      this._updateBossActions(enemy, dt);

      if (meta.burnTimer > 0) {
        meta.burnTimer = Math.max(0, meta.burnTimer - dt);
        meta.burnTick = (meta.burnTick || 0) - dt;
        if (meta.burnTick <= 0) {
          meta.burnTick = 0.65;
          this.damageEnemy(enemy, 7, meta.burnOwnerId, false);
          if (!this.enemyBodies.has(meta.enemyId)) continue;
        }
      }

      const speedMult = meta.slowTimer > 0 ? 0.5 : 1;
      const targetVx = -(meta.speed || 1.2) * speedMult;
      const nextVx = enemy.velocity.x * 0.8 + targetVx * 0.2;
      Matter.Body.setVelocity(enemy, { x: nextVx, y: enemy.velocity.y });

      if (enemy.position.x - meta.r <= circleEdgeX && meta.biteCooldown <= 0) {
        meta.biteCooldown = 1.1;
        this.circleFlash = 0.25;
        this.triggerScreenShake(0.18, 5);
        this.callbacks.onCircleDamaged?.(meta.dmg || 10);
        this.spawnFloatingText(CIRCLE_X + 40, CIRCLE_Y - 80, `-${meta.dmg || 10} HP`, '#e05a47', true);
        Matter.Body.setVelocity(enemy, { x: 8.5, y: -4.5 });
      }
    }
  }

  step(dtSeconds) {
    const dt = Math.min(0.033, Math.max(0.008, dtSeconds));
    this.circleFlash = Math.max(0, this.circleFlash - dt);
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.comboBanner) {
      this.comboBanner.life -= dt;
      if (this.comboBanner.life <= 0) this.comboBanner = null;
    }

    if (this.pendingEnemies.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const nextSpec = this.pendingEnemies.shift();
        this.spawnEnemy(nextSpec);
        this.spawnTimer = this.wave?.spawnIntervalSec || 2.4;
      }
    }

    const summons = [...this.summonBodies.values()];
    const enemies = [...this.enemyBodies.values()];

    stepSummonTraits(summons, enemies, dt, {
      Matter: this.Matter,
      gravityY: this.engine.gravity.y,
      spawnParticles: (x, y, c, n) => this.spawnParticles(x, y, c, n),
      onExplode: bomb => this.explodeSummon(bomb),
      onExpire: body => {
        if (body.plugin?.summonId) this.removeSummon(body.plugin.summonId, '#d9cfb8');
      }
    });

    this._updateEnemies(dt);
    this.Matter.Engine.update(this.engine, dt * 1000);

    for (const [id, body] of this.summonBodies.entries()) {
      if (body.position.x > STAGE_WIDTH + 90 || body.position.y > STAGE_HEIGHT + 80) {
        this.removeSummon(id, '#ffffff');
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  destroy() {
    this.Matter.World.clear(this.world, false);
    this.Matter.Engine.clear(this.engine);
    this.summonBodies.clear();
    this.enemyBodies.clear();
    this.particles = [];
    this.floatingTexts = [];
  }
}
