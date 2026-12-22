'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RinhaState = require('../games/rinha-de-milhoes/game-state.js');

async function importEsm(relPath) {
  const full = path.resolve(__dirname, '..', relPath);
  return import(pathToFileURL(full).href);
}

test('RinhaState: valida fases e transições da TV', () => {
  assert.equal(RinhaState.validatePhase('lobby'), true);
  assert.equal(RinhaState.validatePhase('invalida'), false);
  assert.equal(RinhaState.canTransition('lobby', 'workshop'), true);
  assert.equal(RinhaState.canTransition('lobby', 'champion'), false);
  assert.equal(RinhaState.canTransition('fight', 'bracket'), true);
  assert.equal(RinhaState.canTransition('fight', 'champion'), true);

  const ctrl = new RinhaState.TvPhaseController({
    lobby: 'v-lobby',
    workshop: 'v-work',
    bracket: 'v-bracket',
    fight: 'v-fight',
    champion: 'v-champ'
  });
  assert.equal(ctrl.visibleViewId(), 'v-lobby');
  ctrl.setPhase('workshop');
  assert.equal(ctrl.visibleViewId(), 'v-work');
  assert.throws(() => ctrl.setPhase('champion'), RangeError);
});

test('RinhaState: monta chaveamento 1v1 de 4 galos e avança até o campeão', () => {
  const fighters = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id.toUpperCase() }));
  const bracket = RinhaState.buildTournamentBracket(fighters);

  assert.equal(bracket.size, 4);
  assert.equal(bracket.totalRounds, 2);
  assert.equal(bracket.rounds[0].length, 2);
  assert.equal(bracket.rounds[1].length, 1);

  const m1 = RinhaState.getNextMatch(bracket);
  assert.equal(m1.id, 'r1-m1');
  RinhaState.recordMatchWinner(bracket, m1.id, 'a');

  const m2 = RinhaState.getNextMatch(bracket);
  assert.equal(m2.id, 'r1-m2');
  RinhaState.recordMatchWinner(bracket, m2.id, 'd');

  const finalMatch = RinhaState.getNextMatch(bracket);
  assert.equal(finalMatch.id, 'r2-m1');
  assert.equal(finalMatch.fighterA.id, 'a');
  assert.equal(finalMatch.fighterB.id, 'd');

  RinhaState.recordMatchWinner(bracket, finalMatch.id, 'd');
  assert.equal(RinhaState.getNextMatch(bracket), null);
  assert.equal(RinhaState.getChampion(bracket).id, 'd');
});

test('RinhaState: suporta bye automático com 3 galos', () => {
  const fighters = ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase() }));
  const bracket = RinhaState.buildTournamentBracket(fighters);
  assert.equal(bracket.size, 4);
  assert.equal(bracket.rounds[1][0].fighterB.id, 'c');

  const first = RinhaState.getNextMatch(bracket);
  assert.equal(first.id, 'r1-m1');
});

test('data.js: cria galos aleatórios e bots válidos', async () => {
  const data = await importEsm('games/rinha-de-milhoes/js/data.js');
  const bot = data.createBotPlayer(1, new Set(['Faísca']));
  assert.equal(bot.isBot, true);
  assert.notEqual(bot.name, 'Faísca');
  assert.ok(bot.rooster.stickers.length >= 2 && bot.rooster.stickers.length <= 5);
  assert.equal(data.getColorById('inexistente').id, 'gold');
  assert.equal(data.getPowerByEmoji('🔪').id, 'knife');
});

test('protocol.js: sanitiza nomes, adesivos, limites e mensagens do cliente', async () => {
  const proto = await importEsm('games/rinha-de-milhoes/js/protocol.js');

  assert.equal(proto.sanitizeName('  <script>Faísca</script>  ', 'Fallback'), 'scriptFaísca/scrip');
  assert.equal(proto.sanitizeName('   ', 'Fallback'), 'Fallback');

  const dirtyRooster = {
    name: '<b>Carijó</b>',
    colorId: 'cor-invalida',
    stickers: [
      { emoji: '🔪', x: 9, y: -9, scale: 5, rotation: 999, flipX: true },
      { emoji: '🔫', x: 0.2, y: 0.2 },
      { emoji: '💣', x: 0, y: 0 }, // 3o poder deve ser descartado
      { emoji: '👜', x: -0.5, y: 0.3 },
      { emoji: '👑', x: 0, y: -0.5 },
      { emoji: '🕶️', x: 0.1, y: -0.2 },
      { emoji: '🎸', x: 0.3, y: 0.3 }, // 4o zoeira deve ser descartado
      { emoji: '<xss>', x: 0, y: 0 } // emoji inválido descartado
    ]
  };

  const clean = proto.sanitizeRooster(dirtyRooster);
  assert.equal(clean.colorId, 'gold');
  assert.equal(clean.stickers.length, 5);
  assert.equal(clean.stickers.filter(s => s.kind === 'power').length, 2);
  assert.equal(clean.stickers.filter(s => s.kind === 'fun').length, 3);
  assert.equal(clean.stickers[0].x, 0.85);
  assert.equal(clean.stickers[0].y, -0.85);
  assert.equal(clean.stickers[0].scale, 1.6);
  assert.equal(clean.stickers[0].rotation, 180);
  assert.equal(clean.stickers[0].flipX, true);
  assert.equal(clean.stickers[1].flipX, false);

  assert.deepEqual(proto.parseClientMessage({ type: 'join', name: '  Zé  ' }), {
    type: 'join',
    name: 'Zé'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'host_start_tournament' }), {
    type: 'host_start_tournament'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'host_bracket_control', action: 'toggle_pause' }), {
    type: 'host_bracket_control',
    action: 'toggle_pause'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'host_rematch', mode: 'workshop' }), {
    type: 'host_rematch',
    mode: 'workshop'
  });
  assert.equal(proto.parseClientMessage({ type: 'unknown' }), null);
  assert.match(proto.translatePeerError({ type: 'peer-unavailable' }), /Sala não encontrada/);

  const sync = proto.buildStateSyncPayload({
    phase: 'fight',
    player: { id: 'p1', name: 'Faísca', ready: true, rooster: clean },
    players: [{ id: 'p1' }]
  });
  assert.equal(sync.type, 'state_sync');
  assert.equal(sync.you.id, 'p1');
});

test('arena-sim.js: simula luta no octógono, poderes e nocaute/tempo', async () => {
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');

  const fighterA = {
    id: 'f1',
    name: 'Faísca',
    rooster: {
      colorId: 'gold',
      stickers: [
        { emoji: '🔪', kind: 'power' },
        { emoji: '🔫', kind: 'power' },
        { emoji: '👑', kind: 'fun' }
      ]
    }
  };
  const fighterB = {
    id: 'f2',
    name: 'Zé Peninha',
    rooster: {
      colorId: 'crimson',
      stickers: [
        { emoji: '💣', kind: 'power' },
        { emoji: '🍌', kind: 'power' },
        { emoji: '👜', kind: 'fun' }
      ]
    }
  };

  let seed = 1;
  const detRng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const sim = simMod.createFightSim(fighterA, fighterB, detRng);
  assert.equal(sim.fighters.length, 2);

  for (let i = 0; i < 900 && !sim.finished; i += 1) {
    simMod.stepFightSim(sim, 0.05);
    for (const f of sim.fighters) {
      assert.ok(Math.abs(f.x) <= simMod.OCTAGON_HALF_W + 1e-6);
      assert.ok(Math.abs(f.y) <= simMod.OCTAGON_HALF_H + 1e-6);
      assert.ok(f.facing === 1 || f.facing === -1);
    }
  }

  assert.equal(sim.finished, true);
  assert.ok(sim.winnerId === 'f1' || sim.winnerId === 'f2');
});

test('arena-sim.js: cobre poderes de escudo, coxinha, pimenta e luva', async () => {
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');
  const fA = {
    id: 'a',
    name: 'Galo A',
    rooster: { colorId: 'indigo', stickers: [{ emoji: '🛡️', kind: 'power' }, { emoji: '🍗', kind: 'power' }] }
  };
  const fB = {
    id: 'b',
    name: 'Galo B',
    rooster: { colorId: 'emerald', stickers: [{ emoji: '🌶️', kind: 'power' }, { emoji: '🥊', kind: 'power' }] }
  };

  const sim = simMod.createFightSim(fA, fB, () => 0.49);
  for (let i = 0; i < 800 && !sim.finished; i += 1) {
    simMod.stepFightSim(sim, 0.05);
  }
  assert.equal(sim.finished, true);
  assert.ok(sim.narratorSeq > 1);
});

test('utils.js: gera URL pública, formata timer e confirma saída ativa', async () => {
  const utils = await importEsm('games/rinha-de-milhoes/js/utils.js');
  assert.equal(utils.formatTimer(35), '0:35');
  assert.equal(utils.formatTimer(4.1), '0:05');
  assert.equal(utils.shouldConfirmExit({ tvVisible: true, phase: 'lobby', playerCount: 0 }), false);
  assert.equal(utils.shouldConfirmExit({ tvVisible: true, phase: 'fight', playerCount: 2 }), true);

  assert.equal(
    utils.buildInviteUrl({
      roomCode: 'ABCD',
      location: { protocol: 'https:', hostname: 'example.com', origin: 'https://example.com', pathname: '/games/rinha-de-milhoes/index.html' }
    }),
    'https://example.com/games/rinha-de-milhoes/index.html?sala=ABCD'
  );
  assert.equal(utils.needsManualPublicUrl({ protocol: 'file:', hostname: '' }), true);
});
