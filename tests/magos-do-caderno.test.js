'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const GAME_DIR = path.resolve(__dirname, '../games/magos-do-caderno');

const objectsData = JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'data/objects.json'), 'utf8'));
const adjectivesData = JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'data/adjectives.json'), 'utf8'));
const wavesData = JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'data/waves.json'), 'utf8'));

async function loadModules() {
  const [stateMod, parserMod, protocolMod, spriteMod, traitMod] = await Promise.all([
    import(pathToFileURL(path.join(GAME_DIR, 'game-state.js')).href),
    import(pathToFileURL(path.join(GAME_DIR, 'js/word-parser.js')).href),
    import(pathToFileURL(path.join(GAME_DIR, 'js/protocol.js')).href),
    import(pathToFileURL(path.join(GAME_DIR, 'js/sprite-baker.js')).href),
    import(pathToFileURL(path.join(GAME_DIR, 'js/trait-engine.js')).href)
  ]);
  return { stateMod, parserMod, protocolMod, spriteMod, traitMod };
}

test('dados estáticos de Magos do Caderno possuem dicionário, adjetivos e 3 ondas + chefão', () => {
  assert.ok(Object.keys(objectsData.objects).length >= 80, 'deve ter >= 80 objetos');
  assert.ok(Object.keys(adjectivesData).length >= 20, 'deve ter >= 20 adjetivos');
  assert.equal(wavesData.length, 3);
  assert.ok(wavesData[2].enemies.some(e => e.isBoss), 'onda 3 deve ter chefão');
});

test('word-parser calcula custo dinâmico de Mana, atributos de combate e fallback 📦', async () => {
  const { parserMod } = await loadModules();
  const { normalizeWord, parseSummonText, getAutocompleteSuggestions } = parserMod;

  assert.equal(normalizeWord('  Capivara de Fogo!! '), 'capivara de fogo');

  const capFire = parseSummonText('capivara de fogo', objectsData, adjectivesData);
  assert.equal(capFire.key, 'capivara');
  assert.equal(capFire.isFallback, false);
  assert.equal(capFire.cost, 40); // 25 base + 15 fogo
  assert.ok(capFire.traits.includes('burning'));
  assert.ok(capFire.traits.includes('march'));

  const giantAnvil = parseSummonText('bigorna gigante', objectsData, adjectivesData);
  assert.equal(giantAnvil.key, 'bigorna');
  assert.equal(giantAnvil.cost, 60); // 35 base + 25 gigante
  assert.ok(giantAnvil.dmg > objectsData.objects.bigorna.dmg);
  assert.ok(giantAnvil.scale > 1.5);

  const mystery = parseSummonText('primo do João', objectsData, adjectivesData, () => 0.5);
  assert.equal(mystery.isFallback, true);
  assert.equal(mystery.emoji, '📦');
  assert.equal(mystery.cost, 25);
  assert.equal(mystery.label, 'primo do João');
  assert.ok(mystery.traits.includes('burning'));

  const sug = getAutocompleteSuggestions('tra', objectsData, 3);
  assert.ok(sug.length >= 2);
  assert.equal(sug[0].key, 'trampolim');

  // Tolerância a erro de digitação de 1 letra (fuzzy match)
  assert.equal(parseSummonText('tranpolim', objectsData, adjectivesData).key, 'trampolim');
  assert.equal(parseSummonText('bigona', objectsData, adjectivesData).key, 'bigorna');
});

test('SummonerGameState gerencia Mana, tap anti-spam, FIFO de 2 itens, atalhos recentes, HP e ondas', async () => {
  const { stateMod, parserMod } = await loadModules();
  const { SummonerGameState } = stateMod;
  const { parseSummonText } = parserMod;

  const state = new SummonerGameState(wavesData);
  state.addPlayer({ id: 'p1', name: 'Ana', reconnectId: 'rec-1' });
  state.fillWithBots(2);
  assert.equal(state.players.length, 2);

  state.startBattle(0);
  assert.equal(state.phase, 'playing');

  // Tap de Mana respeita anti-spam (+3 Mana, min 350ms)
  const t1 = state.tapMana('p1', 1000);
  assert.equal(t1.ok, true);
  assert.equal(t1.mana, 63);
  const tSpam = state.tapMana('p1', 1100);
  assert.equal(tSpam.ok, false);

  // Regeneração automática rápida de Mana (~18/s)
  state.regenerateMana(2);
  assert.equal(Math.floor(state.getPlayer('p1').mana), 99);

  // Conjuração deduz Mana, registra atalhos recentes e aplica FIFO de 2 itens
  const cap = parseSummonText('capivara', objectsData, adjectivesData); // 25
  const ice = parseSummonText('gelo', objectsData, adjectivesData); // 25
  const bomb = parseSummonText('bomba', objectsData, adjectivesData); // 40

  assert.equal(state.registerSummon('p1', cap, 's1').ok, true);
  assert.equal(state.registerSummon('p1', ice, 's2').ok, true);
  // Mana restante ~49 >= 40 -> permite bomba e remove s1 (FIFO)
  const r3 = state.registerSummon('p1', bomb, 's3');
  assert.equal(r3.ok, true);
  assert.equal(r3.evictedSummonId, 's1');
  assert.deepEqual(state.getPlayer('p1').summonIds, ['s2', 's3']);
  assert.equal(state.getPlayer('p1').recentSpells.length, 3);

  // Penalidade anti-spam para palavra repetida na mesma onda (1.5x na 2ª vez)
  state.regenerateMana(5);
  const rRepeat = state.registerSummon('p1', cap, 's4');
  assert.equal(rRepeat.ok, true);
  assert.equal(rRepeat.repeated, true);
  assert.equal(rRepeat.cost, 38); // round(25 * 1.5)

  // Trait `heal` cura o grupo
  state.damageGroup(25);
  const hpBefore = state.groupHp;
  const pocao = parseSummonText('pocao', objectsData, adjectivesData);
  const rHeal = state.registerSummon('p1', pocao, 's5');
  assert.equal(rHeal.ok, true);
  assert.ok(rHeal.healed > 0 && state.groupHp > hpBefore);

  // Dano ao grupo leva à derrota
  state.damageGroup(100);
  assert.equal(state.phase, 'defeat');
});

test('protocol valida mensagens do Grimório (tap_mana, summon, ping) e gera delta leve', async () => {
  const { stateMod, protocolMod } = await loadModules();
  const { validateClientMessage, buildGrimoireDelta } = protocolMod;

  assert.deepEqual(validateClientMessage({ type: 'tap_mana' }), { type: 'tap_mana' });
  assert.deepEqual(validateClientMessage({ type: 'summon', text: '  bigorna gigante  ' }), {
    type: 'summon',
    text: 'bigorna gigante'
  });
  assert.deepEqual(validateClientMessage({ type: 'ping', t: 1700000000000, rtt: 14.2 }), {
    type: 'ping',
    t: 1700000000000,
    rtt: 14
  });
  assert.equal(validateClientMessage({ type: 'move', dx: 1 }), null);

  const state = new stateMod.SummonerGameState(wavesData);
  state.addPlayer({ id: 'p1', name: 'Bia' });
  state.startBattle(0);
  const delta = buildGrimoireDelta(state, 'p1');
  assert.equal(delta.type, 'state');
  assert.equal(delta.groupHp, 100);
  assert.equal(delta.mana, 60);
  assert.equal(delta.waveNumber, 1);
  assert.equal(delta.totalWaves, 3);
});

test('trait-engine calcula dano de impacto e aplica burning, cold, bouncy e explosive', async () => {
  const { traitMod } = await loadModules();
  const { computeImpactDamage, applyCombatTraitsOnHit, stepSummonTraits } = traitMod;

  const fakeMatter = {
    Body: {
      setVelocity: (b, v) => { b.velocity = v; },
      applyForce: () => {}
    }
  };

  const summon = {
    position: { x: 200, y: 500 },
    velocity: { x: 6, y: 7 },
    mass: 30,
    plugin: {
      ownerId: 'p1',
      dmg: 30,
      massWeight: 45,
      traits: new Set(['heavy', 'burning', 'cold', 'bouncy'])
    }
  };
  const enemy = {
    position: { x: 260, y: 580 },
    velocity: { x: -1, y: 0 },
    plugin: { hp: 100, dmg: 10 }
  };

  const { damage, isCrit } = computeImpactDamage(summon, enemy);
  assert.ok(damage >= 30);
  assert.equal(isCrit, true);

  applyCombatTraitsOnHit(summon, enemy, { Matter: fakeMatter });
  assert.ok(enemy.plugin.burnTimer >= 3.0);
  assert.ok(enemy.plugin.slowTimer >= 3.0);
  assert.ok(enemy.velocity.x > 0, 'inimigo deve sofrer knockback');

  // explosive detona após fuseTimer expirar e TTL expira invocação presa
  const exploded = [];
  const expired = [];
  const bomb = {
    position: { x: 300, y: 580 },
    velocity: { x: 2, y: 0 },
    mass: 15,
    plugin: { traits: new Set(['explosive']), fuseTimer: 0.01, exploded: false, ttl: 10 }
  };
  const stuck = {
    position: { x: 180, y: 580 },
    velocity: { x: 0, y: 0 },
    mass: 15,
    plugin: { traits: new Set(['march']), ttl: 0.01 }
  };
  stepSummonTraits([bomb, stuck], [enemy], 0.02, {
    Matter: fakeMatter,
    onExplode: b => exploded.push(b),
    onExpire: b => expired.push(b)
  });
  assert.equal(exploded.length, 1);
  assert.equal(expired.length, 1);

  // Combo elemental cooperativo: Molhado + Elétrico => CHOQUE ×3!
  const wetEnemy = { plugin: { wetTimer: 3, primerOwnerId: 'p1', weakness: null, resistance: null } };
  const bolt = { plugin: { ownerId: 'p2', traits: new Set(['electric']) } };
  const react = traitMod.evaluateElementalReaction(bolt, wetEnemy);
  assert.equal(react.combo.mult, 3.0);
  assert.equal(react.combo.primerOwnerId, 'p1');
});

test('sprite-baker converte emojis em hex OpenMoji e detecta flip horizontal', async () => {
  const { spriteMod } = await loadModules();
  assert.equal(spriteMod.emojiToOpenMojiHex('🔥'), '1F525');
  assert.equal(spriteMod.emojiToOpenMojiHex('❄️'), '2744');
  assert.equal(spriteMod.shouldFlipEmojiRight('🦫'), true);
  assert.equal(spriteMod.shouldFlipEmojiRight('🚗'), true);
  assert.equal(spriteMod.shouldFlipEmojiRight('💣'), false);
});
