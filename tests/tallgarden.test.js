'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const loadEsm = rel => import(pathToFileURL(path.join(ROOT, rel)).href);

test('Tallgarden: determinismo completo pela mesma seed', async () => {
  const gs = await loadEsm('games/tallgarden/game-state.js');

  const s1 = gs.createGameState(7402);
  const s2 = gs.createGameState(7402);
  gs.fillWithBots(s1);
  gs.fillWithBots(s2);
  gs.startMatch(s1);
  gs.startMatch(s2);

  assert.deepEqual(s1.episode, s2.episode);
  assert.deepEqual(s1.room, s2.room);
  assert.deepEqual(s1.entities, s2.entities);
  assert.deepEqual(
    s1.players.map(p => p.secret),
    s2.players.map(p => p.secret)
  );

  gs.beginPlanning(s1);
  gs.beginPlanning(s2);
  const ev1 = gs.resolveTurn(s1);
  const ev2 = gs.resolveTurn(s2);
  assert.deepEqual(ev1, ev2);
});

test('Tallgarden: fuzz test de 50 seeds (dimensões 8..11, saída, luz e BFS 100%)', async () => {
  const procgen = await loadEsm('games/tallgarden/js/procgen.js');

  for (let i = 0; i < 50; i += 1) {
    const seed = 1000 + i * 173;
    const episode = procgen.generateEpisode(seed);
    assert.equal(episode.biomes.length, 3);
    assert.equal(new Set(episode.biomes).size, 3);

    for (let act = 1; act <= 3; act += 1) {
      const biome = episode.biomes[act - 1];
      const { room, entities } = procgen.generateRoom(
        seed,
        biome,
        act,
        [],
        ['guerreiro', 'ladra', 'mago', 'clerigo'],
        null,
        episode
      );

      assert.ok(room.width >= 8 && room.width <= 11, `seed ${seed} act ${act} width inválido`);
      assert.ok(room.height >= 8 && room.height <= 11, `seed ${seed} act ${act} height inválido`);
      assert.ok(room.lights.length >= 1, `seed ${seed} act ${act} sem luz`);

      const exit = entities[room.exitId];
      assert.ok(exit && exit.tags.includes('saida'), `seed ${seed} act ${act} sem saída`);

      for (const spawn of room.heroSpawns) {
        const pathToExit = procgen.findPath(room, entities, spawn, exit, { allowGoalBlocked: true });
        assert.ok(pathToExit && pathToExit.length >= 1, `seed ${seed} act ${act} BFS sem rota até saída`);
      }

      if (act === 3) {
        const keyEnt = entities[room.keyEntityId];
        assert.ok(keyEnt, `seed ${seed} Ato III sem elementoChave`);
        for (const spawn of room.heroSpawns) {
          const pathToKey = procgen.findPath(room, entities, spawn, keyEnt, { allowGoalBlocked: true });
          assert.ok(pathToKey && pathToKey.length >= 1, `seed ${seed} Ato III sem rota até elementoChave`);
        }
      }
    }
  }
});

test('Tallgarden: reações sistêmicas (fogo + álcool, tabu e explosão em cruz)', async () => {
  const gs = await loadEsm('games/tallgarden/game-state.js');
  const state = gs.createGameState(4812);
  gs.fillWithBots(state);
  gs.startMatch(state);
  gs.beginPlanning(state);

  // Força tabu = fogo e garante um barril de álcool + NPC da facção adjacente
  state.episode.taboo = 'fogo';
  state.entities.test_barrel = {
    id: 'test_barrel',
    name: 'Barril de Rum',
    kind: 'object',
    sprite: 'prop_barril',
    x: 4,
    y: 4,
    hp: 5,
    maxHp: 5,
    blocks: true,
    tags: ['alcool', 'fragil', 'inflamavel'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };
  state.entities.test_guard = {
    id: 'test_guard',
    name: 'Guarda Teste',
    kind: 'npc',
    sprite: 'npc_guarda',
    x: 5,
    y: 4,
    hp: 12,
    maxHp: 12,
    blocks: true,
    tags: ['briguento'],
    faction: state.episode.faction,
    stats: { FOR: 2, DES: 1, INT: 0, CAR: 0 }
  };

  gs.applyTagReaction(state, state.entities.test_barrel, 'fogo', 'Mago', state.players[0].id);

  assert.ok(state.turnEvents.some(e => e.type === 'EXPLOSION'), 'deve emitir EXPLOSION');
  assert.ok(state.turnEvents.some(e => e.type === 'TABOO_ALERT'), 'deve emitir TABOO_ALERT');
  assert.ok(state.worldMemory.includes('incendio_ato_1'), 'deve gravar incendio_ato_1');
  assert.ok(state.worldMemory.includes('tabu_violado'), 'deve gravar tabu_violado');
  assert.ok(state.entities.test_guard.hp < 12, 'guarda adjacente deve sofrer dano da explosão');
  assert.ok(state.entities.test_guard.tags.includes('hostil'), 'guarda da facção deve virar hostil');
  assert.ok(state.entities.test_barrel.tags.includes('quebrado'), 'barril frágil deve quebrar');
  assert.ok(state.entities.test_barrel.tags.includes('escorregadio'), 'álcool quebrado cria poça escorregadia');
});

test('Tallgarden: continuidade entre atos via worldMemory', async () => {
  const procgen = await loadEsm('games/tallgarden/js/procgen.js');
  const episode = procgen.generateEpisode(7402);

  const act2WithFire = procgen.generateRoom(
    7402,
    episode.biomes[1],
    2,
    ['incendio_ato_1', 'covarde_fugiu', 'informante_ajudado'],
    ['guerreiro', 'ladra', 'mago', 'clerigo'],
    null,
    episode
  );

  assert.equal(act2WithFire.room.smoky, true);
  const exit = act2WithFire.entities[act2WithFire.room.exitId];
  assert.equal(exit.tags.includes('trancada'), false, 'informante ajudado destranca saída do próximo ato');
  assert.ok(act2WithFire.entities.obj_ajuda_a2, 'informante ajudado gera item útil extra');
});

test('Tallgarden: simulação completa de 3 atos com 4 bots até EPILOGUE + Seed Chaining', async () => {
  const gs = await loadEsm('games/tallgarden/game-state.js');
  const procgen = await loadEsm('games/tallgarden/js/procgen.js');

  const state = gs.createGameState(7402);
  gs.fillWithBots(state);
  assert.equal(state.players.length, 4);

  gs.startMatch(state);
  assert.equal(state.phase, 'INTRO');
  gs.beginPlanning(state);

  let guard = 0;
  while (state.phase !== 'EPILOGUE' && guard < 30) {
    guard += 1;
    gs.resolveTurn(state);
    gs.advanceActIfReady(state);
  }

  assert.equal(state.phase, 'EPILOGUE', 'partida com bots deve encerrar em EPILOGUE sem loop infinito');
  assert.ok(state.epilogue, 'epilogue deve estar preenchido');
  assert.ok(state.epilogue.nextSeed >= 1000 && state.epilogue.nextSeed <= 9999);
  assert.notEqual(state.epilogue.nextSeed, state.seed);
  assert.ok(state.epilogue.teaser.length > 0 && state.epilogue.teaser.length <= 150);

  // Encadeamento para Episódio 2 (Issue 5)
  const ep2State = gs.createGameState(state.epilogue.nextSeed, state.epilogue.nextChronicle);
  gs.fillWithBots(ep2State);
  gs.startMatch(ep2State);
  assert.equal(ep2State.episode.episodeNum, 2);
  assert.equal(procgen.deriveNextSeed(7402, ['incendio_ato_1']), procgen.deriveNextSeed(7402, ['incendio_ato_1']));
});

test('Tallgarden: protocolo P2P, segurança XSS, reconexão por nome e isolamento de segredos', async () => {
  const gs = await loadEsm('games/tallgarden/game-state.js');
  const proto = await loadEsm('games/tallgarden/js/protocol.js');

  // escapeHtml
  assert.equal(proto.escapeHtml('<script>"&\'</script>'), '&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;');

  // translatePeerError
  assert.match(proto.translatePeerError({ type: 'peer-unavailable' }), /Sala não encontrada/i);
  assert.match(proto.translatePeerError({ type: 'network' }), /Sem conexão/i);
  assert.match(proto.translatePeerError({ type: 'disconnected' }), /Conexão perdida/i);

  // validateJoinPayload
  assert.equal(proto.validateJoinPayload({ name: '   ' }).ok, false);
  assert.equal(proto.validateJoinPayload({ name: 'Ana', roleId: 'invalido' }).ok, false);
  const validJoin = proto.validateJoinPayload({ name: '  Ana\u0000  ', roleId: 'mago' });
  assert.equal(validJoin.ok, true);
  assert.equal(validJoin.data.name, 'Ana');
  assert.equal(validJoin.data.roleId, 'mago');

  // Reconexão por nome e isolamento em getPlayerView
  const state = gs.createGameState(3333);
  state.phase = 'LOBBY';
  const p1 = gs.addPlayer(state, { id: 'peer_1', name: 'Ana', roleId: 'mago', isBot: false });
  const p2 = gs.addPlayer(state, { id: 'peer_2', name: 'Bruno', roleId: 'guerreiro', isBot: false });
  assert.equal(p1.ok, true);
  assert.equal(p2.ok, true);

  gs.startMatch(state);
  gs.beginPlanning(state);

  // Simula desconexão e reconexão por nome (case-insensitive)
  gs.removePlayer(state, 'peer_1');
  assert.equal(state.players[0].connected, false);
  const recon = gs.addPlayer(state, { id: 'peer_1_new', name: 'ANA', isBot: false });
  assert.equal(recon.ok, true);
  assert.equal(recon.reconnected, true);
  assert.equal(state.players[0].id, 'peer_1_new');
  assert.equal(state.players[0].connected, true);

  // Isolamento de segredos, atributos para D20/CD no celular e tamanho do delta
  const view1 = gs.getPlayerView(state, 'peer_1_new');
  const view2 = gs.getPlayerView(state, 'peer_2');
  assert.ok(view1.secret && view2.secret);
  assert.notEqual(view1.secret, view2.secret);
  assert.equal(typeof view1.stats.INT, 'number');
  assert.ok(Array.isArray(view1.equipTags) && view1.equipTags.includes('fogo'));
  assert.match(view1.actObjective, /^META ATO /);
  assert.equal(view1.tiles, undefined);
  assert.equal(view1.turnEvents, undefined);
  const jsonBytes = Buffer.byteLength(JSON.stringify(proto.buildTurnPrompt(state, 'peer_1_new')), 'utf8');
  assert.ok(jsonBytes < 3000, `delta muito grande: ${jsonBytes} bytes`);

  // Validação de ação
  const targetId = view1.targets[0].id;
  assert.equal(
    proto.validateActionPayload({ act: 99, turn: 1, targetId, verb: 'ATACAR' }, state, 'peer_1_new').ok,
    false
  );
  assert.equal(
    proto.validateActionPayload({ act: state.act, turn: state.totalTurns, targetId, verb: 'VOAR' }, state, 'peer_1_new').ok,
    false
  );
  assert.equal(
    proto.validateActionPayload({ act: state.act, turn: state.totalTurns, targetId, verb: 'ATACAR' }, state, 'peer_1_new').ok,
    true
  );

  // Builders de mensagens P2P
  assert.equal(proto.sanitizeRoomCode(' ab-12! '), 'AB12');
  assert.equal(proto.buildWelcomeMessage(state, state.players[0]).type, 'welcome');
  assert.equal(proto.buildLobbyDelta(state).type, 'lobby_delta');
  assert.equal(proto.buildActionAck(1, 1, targetId, 'ATACAR').payload.locked, true);
  assert.equal(proto.buildTurnSummary(state, 'peer_1_new', 'Turno resolvido.').type, 'turn_summary');
  assert.equal(proto.buildHostError('ERR', 'Falha amigável').payload.code, 'ERR');
});

test('Tallgarden: projeção isométrica dinâmica e matriz Bayer 4x4', async () => {
  const renderer = await loadEsm('games/tallgarden/js/renderer.js');
  const sprites = await loadEsm('games/tallgarden/js/sprites.js');

  assert.equal(sprites.BAYER_4X4.length, 4);
  const smallMetrics = renderer.getRoomMetrics({ width: 8, height: 8 });
  const largeMetrics = renderer.getRoomMetrics({ width: 11, height: 11 });
  assert.ok(smallMetrics.tileW > largeMetrics.tileW, 'salas menores ampliam escala do tile no diorama 480x270');

  const origin = renderer.getRoomOrigin({ width: 10, height: 9 });
  assert.equal(typeof origin.x, 'number');
  assert.equal(typeof origin.y, 'number');
  const pt = renderer.tileToScreen(2, 3, origin);
  assert.equal(typeof pt.sx, 'number');
  assert.equal(typeof pt.sy, 'number');
});

test('Tallgarden: manifesto atlas.json, fallback resiliente e auditor de sprites', async () => {
  const fs = require('node:fs');
  const sprites = await loadEsm('games/tallgarden/js/sprites.js');
  const auditor = await loadEsm('tools/tallgarden/audit-sprites.mjs');
  const data = await loadEsm('games/tallgarden/js/data.js');

  // Fallback resiliente quando manifesto é nulo/inválido ou chave inexiste
  const emptyNorm = sprites.normalizeAtlasManifest(null);
  assert.deepEqual(emptyNorm.sprites, {});
  assert.equal(sprites.resolveAtlasSpriteRect(emptyNorm, 'hero_guerreiro', 0), null);

  // Manifesto real gerado a partir dos pacotes CC0
  const atlasJsonPath = path.join(ROOT, 'games/tallgarden/assets/atlas.json');
  const atlasPngPath = path.join(ROOT, 'games/tallgarden/assets/atlas.png');
  assert.ok(fs.existsSync(atlasJsonPath), 'atlas.json deve existir');
  assert.ok(fs.existsSync(atlasPngPath), 'atlas.png deve existir');

  const pngStat = fs.statSync(atlasPngPath);
  assert.ok(pngStat.size <= 40 * 1024, `atlas.png deve ser compacto (<= 40 KB), atual: ${pngStat.size} bytes`);

  const rawManifest = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf8'));
  const norm = sprites.normalizeAtlasManifest(rawManifest);
  const heroRect0 = sprites.resolveAtlasSpriteRect(norm, 'hero_guerreiro', 0);
  const heroRect1 = sprites.resolveAtlasSpriteRect(norm, 'hero_guerreiro', 1);
  assert.ok(heroRect0 && heroRect1, 'hero_guerreiro deve resolver 2 frames no atlas');
  assert.equal(heroRect1.sx, heroRect0.sx + heroRect0.sw);
  assert.equal(sprites.resolveAtlasSpriteRect(norm, 'chave_inexistente', 0), null);

  // Auditor de sprites e Kanban Procedural comparando data.js com atlas.json (100% 52/52 cobertos!)
  const expected = auditor.collectExpectedSpritesFromData(data);
  assert.ok(expected.length >= 45);

  const fullReport = auditor.auditSpriteAtlas(expected, rawManifest);
  assert.equal(
    fullReport.interactiveCovered,
    52,
    'todas as 52 peças semânticas dedicadas devem estar prontas no atlas.json'
  );
  assert.equal(
    fullReport.borrowedCount,
    0,
    'zero objetos emprestando fallbackSprite ambíguo no atlas completo'
  );
  assert.ok(fullReport.fallback.every(f => f.intentionalProcedural), 'apenas pisos/paredes procedurais ficam fora do atlas');

  // Kanban completo (52 prontos, 0 pendentes P0)
  const kbFull = auditor.buildProceduralKanban(expected, rawManifest, null);
  assert.equal(kbFull.overall.pct, 100);
  assert.equal(kbFull.overall.p0Remaining, 0);
  assert.equal(kbFull.columns.done.length, 52);

  // Simula manifesto parcial para validar as 4 colunas do Kanban (todoP0, todoP1P2, inProgress, done)
  const partialSprites = { ...rawManifest.sprites };
  delete partialSprites.prop_jarro;
  delete partialSprites.prop_balde;
  delete partialSprites.prop_calice;
  const partialManifest = { ...rawManifest, sprites: partialSprites };

  const kb = auditor.buildProceduralKanban(expected, partialManifest, 'prop_jarro');
  assert.equal(kb.columns.inProgress.length, 1);
  assert.equal(kb.columns.inProgress[0].key, 'prop_jarro');
  assert.ok(kb.columns.todoP0.some(c => c.key === 'prop_balde' && c.priority === 'P0'));
  assert.ok(kb.columns.todoP1P2.some(c => c.key === 'prop_calice'));
  assert.equal(kb.columns.done.length, 49);

  // Ao restaurar prop_jarro ao manifesto, o card migra para done e sobe a prontidão
  const upgradedManifest = {
    ...partialManifest,
    sprites: {
      ...partialManifest.sprites,
      prop_jarro: rawManifest.sprites.prop_jarro
    }
  };
  const kbAfter = auditor.buildProceduralKanban(expected, upgradedManifest, null);
  assert.equal(kbAfter.columns.done.length, 50);
  assert.ok(kbAfter.overall.done > kb.overall.done);

  // Simula atlas vazio para validar detecção de fallback e prompts
  const partialReport = auditor.auditSpriteAtlas(expected, { version: 1, sprites: {} });
  assert.equal(partialReport.covered.length, 0);
  const md = auditor.formatAuditMarkdown(fullReport);
  assert.match(md, /Relatório de Auditoria & Kanban Procedural/);
  assert.match(md, /prop_jarro/);

  // Módulo de áudio procedural seguro em Node (zero acesso DOM no top-level)
  const sound = await loadEsm('games/tallgarden/js/sound.js');
  assert.equal(sound.isSoundMuted(), false);
  assert.equal(sound.toggleSoundMute(), true);
  assert.equal(sound.isSoundMuted(), true);
  assert.equal(sound.setSoundMuted(false), false);
});
