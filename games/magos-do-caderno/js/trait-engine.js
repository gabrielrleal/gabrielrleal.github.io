/**
 * Motor de comportamentos e combos elementais cooperativos:
 * march, fly, heavy, bouncy, burning, cold, wet, electric, explosive, heal.
 */

export function getPhysicsPropsForTraits(traits = [], mass = 18) {
  const set = new Set(traits);
  const props = {
    restitution: set.has('bouncy') ? 0.92 : 0.28,
    friction: set.has('bouncy') ? 0.08 : 0.25,
    frictionAir: set.has('fly') ? 0.045 : 0.012,
    density: Math.max(0.001, Math.min(0.022, (mass || 18) / 3000))
  };
  if (set.has('heavy')) {
    props.density = Math.max(props.density, 0.009);
    props.restitution = Math.min(props.restitution, 0.18);
  }
  return props;
}

export function hasTrait(body, trait) {
  return Boolean(body?.plugin?.traits && body.plugin.traits.has(trait));
}

/**
 * Avalia fraqueza/resistência elemental do inimigo e reações de COMBO entre jogadores.
 */
export function evaluateElementalReaction(summonBody, enemyBody) {
  const sTraits = summonBody?.plugin?.traits || new Set();
  const eMeta = enemyBody?.plugin || {};

  let multiplier = 1;
  let affinity = null; // 'weak' | 'resist'
  let combo = null; // { name, mult, color, primerOwnerId }

  if (eMeta.weakness && sTraits.has(eMeta.weakness)) {
    multiplier *= 1.5;
    affinity = 'weak';
  } else if (eMeta.resistance && sTraits.has(eMeta.resistance)) {
    multiplier *= 0.45;
    affinity = 'resist';
  }

  // Reações de COMBO cooperativo!
  // 1. Molhado/Congelado + Elétrico => CHOQUE ×3!
  if (sTraits.has('electric') && (eMeta.wetTimer > 0 || eMeta.slowTimer > 0)) {
    combo = {
      name: '⚡ CHOQUE ×3!',
      mult: 3.0,
      color: '#f2c94c',
      primerOwnerId: eMeta.primerOwnerId || null
    };
    eMeta.wetTimer = 0;
  }
  // 2. Congelado + Pesado => ESTILHAÇAR ×2.5!
  else if (sTraits.has('heavy') && eMeta.slowTimer > 0) {
    combo = {
      name: '❄️💥 ESTILHAÇAR ×2.5!',
      mult: 2.5,
      color: '#56ccf2',
      primerOwnerId: eMeta.primerOwnerId || null
    };
    eMeta.slowTimer = 0;
  }
  // 3. Queimando + Explosivo => DETONAÇÃO SOLAR ×2.5!
  else if (sTraits.has('explosive') && eMeta.burnTimer > 0) {
    combo = {
      name: '🔥💣 SUPER DETONAÇÃO ×2.5!',
      mult: 2.5,
      color: '#ff6b35',
      primerOwnerId: eMeta.burnOwnerId || null
    };
    eMeta.burnTimer = 0;
  }

  if (combo) {
    multiplier *= combo.mult;
  }

  return { multiplier, affinity, combo };
}

/**
 * Calcula dano de impacto baseado em dano base + massa × velocidade + afinidade + combo.
 */
export function computeImpactDamage(summonBody, enemyBody) {
  const meta = summonBody?.plugin || {};
  const baseDmg = meta.dmg || 18;
  const relVx = (summonBody.velocity?.x || 0) - (enemyBody.velocity?.x || 0);
  const relVy = (summonBody.velocity?.y || 0) - (enemyBody.velocity?.y || 0);
  const speed = Math.hypot(relVx, relVy);
  const massFactor = Math.min(1.5, 0.75 + (meta.massWeight || 18) / 60);
  const speedBonus = Math.min(1.8, 0.75 + speed / 10);

  const reaction = evaluateElementalReaction(summonBody, enemyBody);

  let dmg = Math.round(baseDmg * massFactor * speedBonus * reaction.multiplier);
  if (hasTrait(summonBody, 'heavy') && (summonBody.velocity?.y || 0) > 4.5) {
    dmg = Math.round(dmg * 1.25);
  }
  const isCrit =
    Boolean(reaction.combo) ||
    reaction.affinity === 'weak' ||
    dmg >= Math.round(baseDmg * 1.55);

  return {
    damage: Math.max(6, dmg),
    isCrit,
    affinity: reaction.affinity,
    combo: reaction.combo
  };
}

/**
 * Aplica efeitos elementais/físicos quando uma invocação colide com um inimigo.
 */
export function applyCombatTraitsOnHit(summonBody, enemyBody, { Matter, spawnParticles, onExplode }) {
  const sMeta = summonBody?.plugin;
  const eMeta = enemyBody?.plugin;
  if (!sMeta || !eMeta) return;

  const knockX = hasTrait(summonBody, 'heavy') ? 7.5 : hasTrait(summonBody, 'bouncy') ? 5.2 : 3.5;
  const knockY = hasTrait(summonBody, 'heavy') ? -4.5 : -2.6;
  Matter.Body.setVelocity(enemyBody, {
    x: Math.max(enemyBody.velocity.x, knockX),
    y: Math.min(enemyBody.velocity.y, knockY)
  });

  if (hasTrait(summonBody, 'bouncy')) {
    Matter.Body.setVelocity(summonBody, {
      x: Math.max(3.5, Math.abs(summonBody.velocity.x) * 0.9),
      y: -8.5
    });
    spawnParticles?.(summonBody.position.x, summonBody.position.y, '#ffd166', 4);
  }

  if (hasTrait(summonBody, 'burning') && eMeta.resistance !== 'burning') {
    eMeta.burnTimer = 3.2;
    eMeta.burnTick = 0.55;
    eMeta.burnOwnerId = sMeta.ownerId;
    spawnParticles?.(enemyBody.position.x, enemyBody.position.y, '#ff6b35', 5);
  }

  if (hasTrait(summonBody, 'cold')) {
    eMeta.slowTimer = 3.5;
    eMeta.primerOwnerId = sMeta.ownerId;
    spawnParticles?.(enemyBody.position.x, enemyBody.position.y, '#7ec8e3', 5);
  }

  if (hasTrait(summonBody, 'wet')) {
    eMeta.wetTimer = 4.5;
    eMeta.primerOwnerId = sMeta.ownerId;
    spawnParticles?.(enemyBody.position.x, enemyBody.position.y, '#4ea8de', 5);
  }

  if (hasTrait(summonBody, 'electric')) {
    spawnParticles?.(enemyBody.position.x, enemyBody.position.y, '#f2c94c', 6);
  }

  if (hasTrait(summonBody, 'explosive') && !sMeta.exploded) {
    sMeta.exploded = true;
    onExplode?.(summonBody);
  }
}

/**
 * Executa comportamentos contínuos + TTL das invocações a cada frame.
 */
export function stepSummonTraits(summonBodies, enemyBodies, dt, { Matter, gravityY = 1.05, spawnParticles, onExplode, onExpire }) {
  const toExplode = [];
  const toExpire = [];

  for (const body of summonBodies) {
    const meta = body.plugin;
    if (!meta || !meta.traits) continue;

    meta.age = (meta.age || 0) + dt;
    meta.hitCooldown = Math.max(0, (meta.hitCooldown || 0) - dt);
    if (typeof meta.spawnPop === 'number' && meta.spawnPop > 0) {
      meta.spawnPop = Math.max(0, meta.spawnPop - dt);
    }

    // TTL curto (15s) para nunca travar slot de jogador
    if (typeof meta.ttl === 'number') {
      meta.ttl -= dt;
      if (meta.ttl <= 0) {
        toExpire.push(body);
        continue;
      }
    }

    if (meta.traits.has('fly')) {
      const antiGrav = -body.mass * gravityY * 0.00102;
      let fx = 0;
      let fy = antiGrav + Math.sin(meta.age * 5) * body.mass * 0.00012;

      let nearest = null;
      let minDist = Infinity;
      for (const e of enemyBodies) {
        const d = Math.hypot(e.position.x - body.position.x, e.position.y - body.position.y);
        if (d < minDist) {
          minDist = d;
          nearest = e;
        }
      }

      if (nearest && minDist > 1) {
        const dx = (nearest.position.x - body.position.x) / minDist;
        const dy = (nearest.position.y - body.position.y) / minDist;
        fx += dx * body.mass * 0.00135;
        fy += dy * body.mass * 0.0011;
      } else {
        fx += body.mass * 0.0007;
      }

      Matter.Body.applyForce(body, body.position, { x: fx, y: fy });
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      if (speed > 7.5) {
        const ratio = 7.5 / speed;
        Matter.Body.setVelocity(body, { x: body.velocity.x * ratio, y: body.velocity.y * ratio });
      }
    } else if (meta.traits.has('march') || meta.traits.has('bouncy')) {
      meta.marchCooldown = (meta.marchCooldown || 0) - dt;
      if (meta.marchCooldown <= 0) {
        meta.marchCooldown = meta.traits.has('bouncy') ? 0.65 : 0.45;
        const pushVx = meta.traits.has('bouncy') ? 6.2 : 4.6;
        const hopVy = meta.traits.has('bouncy') ? -7.2 : -2.0;
        if (body.velocity.x < pushVx) {
          Matter.Body.setVelocity(body, {
            x: Math.max(body.velocity.x + 2.6, pushVx),
            y: body.position.y > 540 ? hopVy : body.velocity.y
          });
        }
      }
    }

    if (meta.traits.has('burning')) {
      meta.particleCooldown = (meta.particleCooldown || 0) - dt;
      if (meta.particleCooldown <= 0) {
        meta.particleCooldown = 0.22;
        spawnParticles?.(body.position.x + (Math.random() - 0.5) * 16, body.position.y - 10, '#ff7b29', 1);
      }
    }

    if (meta.traits.has('electric')) {
      meta.elecCooldown = (meta.elecCooldown || 0) - dt;
      if (meta.elecCooldown <= 0) {
        meta.elecCooldown = 0.24;
        spawnParticles?.(body.position.x + (Math.random() - 0.5) * 18, body.position.y - 8, '#f2c94c', 1);
      }
    }

    if (meta.traits.has('explosive') && !meta.exploded) {
      meta.fuseTimer = (meta.fuseTimer ?? 2.5) - dt;
      if (meta.fuseTimer <= 0) {
        meta.exploded = true;
        toExplode.push(body);
      }
    }
  }

  for (const bomb of toExplode) onExplode?.(bomb);
  for (const expired of toExpire) onExpire?.(expired);
}
