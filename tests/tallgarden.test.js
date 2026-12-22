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

test('Tallgarden: fuzz test de 60 seeds (silhuetas por bioma, micro-prefabs, sockets estritos, spawns opostos e BFS 100%)', async () => {
  const procgen = await loadEsm('games/tallgarden/js/procgen.js');
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const validSupportSprites = new Set(['prop_altar', 'prop_mesa', 'prop_cofre', 'prop_balcao', 'prop_caixote']);
  const badGenderPairs = /\b(Mercador|Fanático|Estalajadeiro|Estivador)\s+(Vesper|Nora|Mirela|Hilda|Odete)\b/;

  for (let i = 0; i < 60; i += 1) {
    const seed = 1000 + i * 149;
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

      assert.equal(room.width, 20, `seed ${seed} act ${act} width deve ser exato 20`);
      assert.equal(room.height, 12, `seed ${seed} act ${act} height deve ser exato 12`);
      assert.ok(room.lights.length >= 1, `seed ${seed} act ${act} sem luz`);
      assert.ok(Array.isArray(room.zones) && room.zones.length >= 2, `seed ${seed} act ${act} deve ter zona principal + Penumbra`);
      assert.ok(room.zones.some(z => !z.revealed), `seed ${seed} act ${act} deve ter ao menos 1 sala fechada em Penumbra`);
      assert.ok(Array.isArray(room.pulseTiles) && room.pulseTiles.length >= 5, `seed ${seed} act ${act} deve telegrafar Pulso no piso`);

      const exit = entities[room.exitId];
      assert.ok(exit && exit.tags.includes('saida'), `seed ${seed} act ${act} sem saída`);

      // 1. Silhueta & Micro-Prefabs & Sockets de Saída por Bioma
      const prefabIds = (room.prefabs || []).map(p => p.id);
      if (biome === 'cais') {
        assert.ok(room.shape === 'PIER_L' || room.shape === 'PIER_T', `seed ${seed} cais deve ser píer em L ou T`);
        assert.ok(prefabIds.includes('deposito_do_cais'), `seed ${seed} cais deve conter micro-prefab deposito_do_cais`);
        let wallCount = 0;
        for (let y = 0; y < room.height; y += 1) {
          for (let x = 0; x < room.width; x += 1) {
            if (room.tiles[y][x] === 'wall') wallCount += 1;
          }
        }
        assert.ok(wallCount <= 22, `seed ${seed} cais deve ter apenas cabine compacta sem muralhão (walls=${wallCount})`);
        // Socket estrito do Barco de Fuga: sobre tile 'water' adjacente ao piso do píer
        assert.equal(room.tiles[exit.y][exit.x], 'water', `seed ${seed} Barco de Fuga deve estar na água`);
        const touchesPier = dirs.some(([dx, dy]) => room.tiles[exit.y + dy]?.[exit.x + dx] === 'floor');
        assert.ok(touchesPier, `seed ${seed} Barco de Fuga deve tocar a borda do píer`);
      } else if (biome === 'interior') {
        assert.equal(room.shape, 'L_HALL');
        assert.ok(room.wallWindows.length >= 2, `seed ${seed} interior deve ter janelas na parede`);
        assert.ok(prefabIds.includes('canto_do_balcao') && prefabIds.includes('mesa_de_jogatina'));
        assert.equal(room.tiles[exit.y][exit.x], 'exit', `seed ${seed} porta deve estar em vão real da parede`);
        assert.equal(room.tiles[exit.y][exit.x - 1], 'wall');
        assert.equal(room.tiles[exit.y][exit.x + 1], 'wall');
        assert.equal(room.tiles[exit.y + 1][exit.x], 'floor');
      } else {
        assert.equal(room.shape, 'IRREGULAR_RUINS');
        assert.ok(prefabIds.includes('altar_do_farol'));
        assert.equal(room.tiles[exit.y][exit.x], 'exit', `seed ${seed} escada deve estar em arco/vão aberto da parede`);
        assert.equal(room.tiles[exit.y][exit.x - 1], 'wall');
        assert.equal(room.tiles[exit.y][exit.x + 1], 'wall');
        assert.equal(room.tiles[exit.y + 1][exit.x], 'floor');
      }

      // 2. Socket estrito de Lareira e Tocha: sempre encostadas na parede
      for (const ent of Object.values(entities)) {
        if (ent.sprite === 'prop_lareira' || ent.sprite === 'prop_tocha') {
          const touchesWall = dirs.some(([dx, dy]) => room.tiles[ent.y + dy]?.[ent.x + dx] === 'wall');
          assert.ok(touchesWall, `seed ${seed} ${ent.name} (${ent.sprite}) deve estar encostada na parede`);
        }
        if (ent.kind === 'npc') {
          assert.doesNotMatch(ent.name, badGenderPairs, `seed ${seed} discordância de gênero em "${ent.name}"`);
        }
      }

      // 3. Fluxo espacial (spawns agrupados na entrada e separados da saída) + BFS 100%
      for (const spawn of room.heroSpawns) {
        assert.ok(dist(spawn, room.entranceAnchor) <= 4, `seed ${seed} herói fora da zona de entrada`);
        assert.ok(dist(spawn, exit) >= 5, `seed ${seed} saída muito colada no spawn dos heróis`);
        const pathToExit = procgen.findPath(room, entities, spawn, exit, { allowGoalBlocked: true });
        assert.ok(pathToExit && pathToExit.length >= 2, `seed ${seed} act ${act} BFS sem rota até saída`);
      }

      // 4. Socket estrito do Elemento-Chave no Ato III (apoiado em suporte ou com NPC, nunca solto no chão)
      if (act === 3) {
        const keyEnt = entities[room.keyEntityId];
        assert.ok(keyEnt, `seed ${seed} Ato III sem elementoChave`);
        if (keyEnt.kind === 'object') {
          assert.equal(keyEnt.anchorSocket, 'support');
          const support = entities[keyEnt.supportedBy];
          assert.ok(support && validSupportSprites.has(support.sprite), `seed ${seed} relíquia deve apoiar em altar/mesa/baú`);
          assert.equal(keyEnt.x, support.x);
          assert.equal(keyEnt.y, support.y);
        } else {
          assert.equal(keyEnt.anchorSocket, 'npc');
        }
        for (const spawn of room.heroSpawns) {
          const pathToKey = procgen.findPath(room, entities, spawn, keyEnt, { allowGoalBlocked: true });
          assert.ok(pathToKey && pathToKey.length >= 2, `seed ${seed} Ato III sem rota até elementoChave`);
        }
      }
    }
  }
});

test('Tallgarden: provocações por bioma, eventos do Diretor, concordância, epítetos únicos, memória noir e curva de tensão', async () => {
  const gs = await loadEsm('games/tallgarden/game-state.js');
  const data = await loadEsm('games/tallgarden/js/data.js');

  // 1. Concordância de gênero nos títulos de NPC
  assert.equal(data.formatNpcDisplayName('mercador', 'Odete'), 'Mercadora Odete');
  assert.equal(data.formatNpcDisplayName('fanatico', 'Hilda'), 'Fanática Hilda');
  assert.equal(data.formatNpcDisplayName('estalajadeiro', 'Mirela'), 'Estalajadeira Mirela');
  assert.equal(data.formatNpcDisplayName('estivador', 'Nora'), 'Estivadora Nora');
  assert.equal(data.formatNpcDisplayName('mercador', 'Silas'), 'Mercador Silas');
  assert.equal(data.formatNpcDisplayName('fanatico', 'Lúcio'), 'Fanático Lúcio');

  // 2. Provocações por bioma: só menciona mesa/barril/caixote se existir entidade intacta
  const emptyProps = [];
  assert.doesNotMatch(data.formatDirectorProvocation('Guarda Vesper', 'cais', emptyProps), /mesa|barril|caixote/i);
  assert.doesNotMatch(data.formatDirectorProvocation('Fanática Hilda', 'ruinas', emptyProps), /mesa|barril|caixote/i);
  assert.doesNotMatch(data.formatDirectorProvocation('Mercador Silas', 'interior', emptyProps), /mesa|barril|caixote/i);

  const brokenTable = [{ kind: 'object', sprite: 'prop_mesa', hp: 0, tags: ['quebrado'] }];
  assert.doesNotMatch(data.formatDirectorProvocation('Mercador Silas', 'interior', brokenTable), /mesa/i);

  const intactTable = [{ kind: 'object', sprite: 'prop_mesa', hp: 6, tags: ['fragil'] }];
  assert.match(data.formatDirectorProvocation('Mercador Silas', 'interior', intactTable), /mesa/i);

  const intactCrate = [{ kind: 'object', sprite: 'prop_caixote', hp: 6, tags: ['fragil'] }];
  assert.match(data.formatDirectorProvocation('Estivadora Nora', 'cais', intactCrate), /caixote/i);

  // 3. Eventos próprios do Diretor (sem "Colapso encontrou...")
  const collapseLine = data.formatChainNarration('Colapso', 'Barril de Rum', 'Salão das Vigas');
  assert.doesNotMatch(collapseLine, /Colapso encontrou/i);
  assert.match(collapseLine, /Barril de Rum/);

  // 4. Epítetos únicos mesmo quando todos os 4 jogadores disparam os mesmos gatilhos
  const mockPlayers = [
    { id: 'p1', name: 'Lucas', secretDone: true },
    { id: 'p2', name: 'Bia', secretDone: true },
    { id: 'p3', name: 'Carla', secretDone: true },
    { id: 'p4', name: 'Diego', secretDone: true }
  ];
  const sameFeats = {
    firesStarted: { p1: 2, p2: 1, p3: 1, p4: 1 },
    critFails: { p1: 1, p2: 1, p3: 1, p4: 1 },
    envKnockouts: new Set(),
    interrogatedPeacefully: new Set(),
    alliesSaved: new Set(),
    secretsExamined: new Set()
  };
  const epithets = data.assignUniqueEpithets(mockPlayers, sameFeats);
  const values = Object.values(epithets);
  assert.equal(values.length, 4);
  assert.equal(new Set(values).size, 4, `epítetos devem ser únicos no grupo: ${values.join(', ')}`);

  // 5. Tradução noir de worldMemory (zero tokens SNAKE_CASE crus)
  const rawTokens = ['pista_ato_1', 'informante_ajudado', 'incendio_ato_2', 'covarde_fugiu', 'tabu_violado', 'elemento_chave_obtido'];
  for (const tok of rawTokens) {
    const phrase = data.translateWorldMemoryMark(tok);
    assert.ok(phrase.length > 12);
    assert.doesNotMatch(phrase, /_/);
  }

  // 6. Curva de Tensão: turno calmo não estoura 100% no Turno 2
  const calmState = gs.createGameState(7402);
  gs.fillWithBots(calmState);
  gs.startMatch(calmState);
  calmState.episode.hook = 'PONTO_DE_ENCONTRO';
  calmState.tension = 8;
  gs.beginPlanning(calmState);
  // 2 turnos apenas conversando/escondendo sem quebrar tabu
  calmState.episode.taboo = 'alcool';
  for (let t = 0; t < 2; t += 1) {
    for (const p of calmState.players) {
      const target = Object.values(calmState.entities).find(e => e.kind === 'npc' && e.hp > 0) || calmState.entities[p.entityId];
      gs.submitAction(calmState, p.id, { targetId: target.id, verb: 'FALAR' });
    }
    gs.resolveTurn(calmState);
    if (t === 0) gs.advanceActIfReady(calmState);
  }
  assert.ok(calmState.tension < 75, `tensão no Turno 2 comum não deve saturar 100% (atual: ${calmState.tension}%)`);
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

test('Tallgarden: projeção Top-Down 20x12 (320x192 em 384x216) e matriz Bayer 4x4', async () => {
  const renderer = await loadEsm('games/tallgarden/js/renderer.js');
  const sprites = await loadEsm('games/tallgarden/js/sprites.js');

  assert.equal(sprites.BAYER_4X4.length, 4);
  assert.equal(renderer.CANVAS_W, 384);
  assert.equal(renderer.CANVAS_H, 216);

  const metrics = renderer.getRoomMetrics({ width: 20, height: 12 });
  assert.equal(metrics.tileSize, 16);
  assert.equal(metrics.mapW, 320);
  assert.equal(metrics.mapH, 192);
  assert.equal(metrics.originX, 32);
  assert.equal(metrics.originY, 12);

  const origin = renderer.getRoomOrigin({ width: 20, height: 12 });
  assert.equal(origin.x, 32);
  assert.equal(origin.y, 12);
  const pt = renderer.tileToScreen(2, 3, origin);
  assert.equal(pt.px, 64);
  assert.equal(pt.py, 60);
  assert.equal(pt.sx, 72);
  assert.equal(pt.sy, 68);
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

test('Tallgarden Parte 2: etiquetas com badge separado (! NÊM, sem !CAIS), leader lines, HP crítico, chips sem duplicação e timer TV', async () => {
  const renderer = await loadEsm('games/tallgarden/js/renderer.js');
  const tvHost = await loadEsm('games/tallgarden/js/tv-host.js');

  // 1. Paridade 1:1 Top-Down 20x12 (320x192 px em 384x216)
  const m20 = renderer.getRoomMetrics({ width: 20, height: 12, biome: 'interior' });
  assert.equal(m20.tileW, 16);
  assert.equal(m20.tileH, 16);
  assert.equal(m20.mapW, 320);
  assert.equal(m20.mapH, 192);

  // 2. Formatação de etiquetas: badge separado das letras (evita !BRAM parecer IBRAM) e sem truncar em palavras do cenário (!CAIS)
  const nemesisLbl = renderer.formatEntityCanvasLabel({
    kind: 'npc',
    name: 'Sobrevivente do Cais (Nêmesis)',
    hp: 14,
    maxHp: 14,
    tags: ['hostil']
  });
  assert.equal(nemesisLbl.badge, '!');
  assert.equal(nemesisLbl.text, 'NÊM');
  assert.doesNotMatch(nemesisLbl.text, /^!|CAIS/);

  const guardLbl = renderer.formatEntityCanvasLabel({
    kind: 'npc',
    name: 'Guarda Bram',
    hp: 14,
    maxHp: 14,
    tags: ['hostil']
  });
  assert.equal(guardLbl.badge, '!');
  assert.equal(guardLbl.text, 'BRAM');

  const reinfLbl = renderer.formatEntityCanvasLabel({
    kind: 'npc',
    name: 'Reforço (Guarda do Sal)',
    hp: 13,
    maxHp: 13,
    tags: ['hostil']
  });
  assert.equal(reinfLbl.badge, '!');
  assert.equal(reinfLbl.text, 'REF');

  const leaderLbl = renderer.formatEntityCanvasLabel({
    kind: 'npc',
    name: 'Líder Infiltrado',
    hp: 16,
    maxHp: 16,
    tags: ['hostil', 'chave_ato3']
  });
  assert.equal(leaderLbl.badge, '!');
  assert.equal(leaderLbl.text, 'LÍD');

  // 3. Sinal de HP crítico (<= 30%, ex: Diego 4/18)
  const critHero = renderer.formatEntityCanvasLabel({
    kind: 'hero',
    shortName: 'Diego',
    roleId: 'clerigo',
    hp: 4,
    maxHp: 18,
    tags: []
  });
  assert.equal(critHero.criticalHp, true);
  assert.equal(critHero.badge, '+');
  assert.equal(critHero.text, 'DIE');
  assert.equal(critHero.borderColor, '#eb4d4b');

  // 4. Resolução de colisão 2D com leader line quando etiqueta é deslocada
  const placed = renderer.layoutCanvasLabels([
    { sx: 200, topY: 120, w: 28, h: 10, text: 'LUC', borderColor: '#3fa7d6', textColor: '#f2efe9' },
    { sx: 202, topY: 120, w: 28, h: 10, text: 'DIE', borderColor: '#f7c948', textColor: '#f2efe9' }
  ]);
  assert.equal(placed.length, 2);
  assert.equal(placed[0].displaced, false);
  assert.equal(placed[1].displaced, true, 'segunda etiqueta sobreposta deve desviar e ativar leader line');

  // 5. Chips do log inferior: sem duplicar a manchete ativa nem o banner central [!] TABU VIOLADO
  const rawLog = [
    { text: 'D20 Lucas: 18 vs CD 12 (SUCESSO)', kind: 'roll' },
    { text: '[!] TABU VIOLADO: [ALCOOL]!', kind: 'alert' },
    { text: 'Guarda Bram golpeou Diego (-3 PV).', kind: 'normal' }
  ];
  const visibleDuringTaboo = tvHost.buildVisibleLogChips(
    rawLog,
    'Guarda Bram golpeou Diego (-3 PV).',
    '[!] TABU VIOLADO: [ALCOOL]'
  );
  assert.equal(visibleDuringTaboo.length, 1);
  assert.equal(visibleDuringTaboo[0].text, 'D20 Lucas: 18 vs CD 12 (SUCESSO)');

  // Assim que o banner central expira e a manchete muda, os eventos anteriores reaparecem sem corte
  const visibleAfter = tvHost.buildVisibleLogChips(
    rawLog,
    'Escolha seu próximo movimento no celular.',
    ''
  );
  assert.equal(visibleAfter.length, 3);
  assert.ok(visibleAfter.some(c => c.text === 'Guarda Bram golpeou Diego (-3 PV).'));

  // 6. Timer explícito quando todos os jogadores estão prontos
  assert.equal(tvHost.formatPlanningTimerLabel(7, true), 'RESOLVENDO EM 7s');
  assert.equal(tvHost.formatPlanningTimerLabel(25, false), '25s');
  assert.equal(
    tvHost.areAllPlayersReady({
      players: [{ id: 'p1', isBot: false, connected: true }, { id: 'b1', isBot: true, connected: true }],
      pendingActions: { p1: { targetId: 'npc_1', verb: 'ATACAR' } }
    }),
    true
  );
});

test('Tallgarden v2 PR 1: 14 CRAFT_HOOKS, materiais poéticos, alcance 6, Penumbra (ocultar/revelar) e inspect-seed 0 violações', async () => {
  const fs = require('node:fs');
  const data = await loadEsm('games/tallgarden/js/data.js');
  const gs = await loadEsm('games/tallgarden/game-state.js');
  const inspector = await loadEsm('tools/tallgarden/inspect-seed.mjs');

  // 1. Travas de especificação: grid 20x12, alcance generoso 6 e catálogo fechado de 14 CRAFT_HOOKS
  assert.equal(data.GRID_W, 20);
  assert.equal(data.GRID_H, 12);
  assert.equal(data.TILE_SIZE, 16);
  assert.equal(data.STAGE_PX_W, 320);
  assert.equal(data.STAGE_PX_H, 192);
  assert.equal(data.HERO_MOVE_RANGE, 6);

  const requiredHooks = [
    'PUSH_KINETIC', 'THROW_ARC', 'STRIKE_DIRECT', 'PEEK_OR_OPEN', 'REPOSITION_STEP',
    'SOCIAL_SWAY', 'SOCIAL_BARGAIN', 'SOCIAL_DISTRACT', 'GUARD_OR_MEND',
    'APPLY_TAG_AOE', 'SIPHON_SURFACE', 'SEAL_BUREAUCRACY', 'SWAP_OR_PHASE', 'TRIGGER_PULSE_LOCAL'
  ];
  assert.equal(data.CRAFT_HOOK_LIST.length, 14);
  for (const h of requiredHooks) {
    assert.ok(data.CRAFT_HOOKS[h], `hook obrigatório ausente: ${h}`);
  }
  assert.ok(data.POETIC_MATERIAL_IDS.length >= 6);

  // 2. Atlas Piloto 16x16 com 2 camadas (adorn_* + stamp_* + prop_porta_penumbra)
  const rawAtlas = JSON.parse(fs.readFileSync(path.join(ROOT, 'games/tallgarden/assets/atlas.json'), 'utf8'));
  assert.ok(Object.keys(rawAtlas.sprites).length >= 90, 'atlas piloto deve conter ~95 sprites');
  assert.ok(rawAtlas.sprites.prop_porta_penumbra, 'atlas deve conter prop_porta_penumbra');
  assert.ok(rawAtlas.sprites.adorn_cartola, 'atlas deve conter adornos 2A');
  assert.ok(rawAtlas.sprites.stamp_cartas, 'atlas deve conter carimbos 2B');

  // 3. Penumbra: entidades dentro de sala fechada ficam ocultas em getPlayerView até revealZone
  const state = gs.createGameState(7402);
  state.phase = 'LOBBY';
  gs.addPlayer(state, { id: 'p_human', name: 'Lucas', roleId: 'guerreiro', isBot: false });
  gs.fillWithBots(state);
  gs.startMatch(state);
  gs.beginPlanning(state);

  const closedZone = state.room.zones.find(z => !z.revealed);
  assert.ok(closedZone, 'Ato 1 deve ter ao menos 1 sala fechada em Penumbra');
  const hiddenEnts = Object.values(state.entities).filter(e => e.zoneId === closedZone.id && e.hp > 0);
  assert.ok(hiddenEnts.length >= 2, 'sala de Penumbra deve guardar entidades ocultas');

  const viewBefore = gs.getPlayerView(state, 'p_human');
  for (const h of hiddenEnts) {
    assert.equal(gs.isEntityVisible(state, h), false);
    assert.equal(viewBefore.targets.some(t => t.id === h.id), false, `entidade oculta ${h.id} não pode vazar no celular antes da revelação`);
    assert.equal(gs.submitAction(state, 'p_human', { targetId: h.id, verb: 'ATACAR' }).ok, false);
  }

  // Revela a zona via revealZone -> emite ZONE_REVEAL e libera entidades no celular
  const revealed = gs.revealZone(state, closedZone.id, 'Lucas');
  assert.equal(revealed, true);
  assert.equal(closedZone.revealed, true);
  assert.ok(state.turnEvents.some(e => e.type === 'ZONE_REVEAL' && e.zoneId === closedZone.id));

  const viewAfter = gs.getPlayerView(state, 'p_human');
  for (const h of hiddenEnts) {
    assert.equal(gs.isEntityVisible(state, h), true);
    assert.equal(viewAfter.targets.some(t => t.id === h.id), true, `entidade ${h.id} deve aparecer após abrir Penumbra`);
  }

  // 4. Olho Determinístico (inspect-seed.mjs): 40 seeds (120 atos) com 0 clipping, 0 sobreposição de etiquetas e 0 violações de socket/BFS
  for (let i = 0; i < 40; i += 1) {
    const seed = 1000 + i * 197;
    const report = inspector.inspectEpisodeSeed(seed);
    assert.equal(report.ok, true, `inspect-seed falhou na seed ${seed}: ${report.acts.map(a => a.violations.join(',')).filter(Boolean).join(' | ')}`);
    for (const act of report.acts) {
      assert.equal(act.gridParityOk, true);
      assert.equal(act.clippingViolations, 0);
      assert.equal(act.labelOverlapViolations, 0);
      assert.equal(act.bfsOk, true);
      assert.ok(act.visibleTargetCount <= 14, `seed ${seed} act ${act.act} excesso de alvos T1: ${act.visibleTargetCount}`);
    }
  }

  const txt = inspector.formatInspectionReport(inspector.inspectEpisodeSeed(7402));
  assert.match(txt, /TALLGARDEN INSPECT-SEED/);
  assert.match(txt, /Grid: 20x12 \(320x192px em 384x216\)/);
});
