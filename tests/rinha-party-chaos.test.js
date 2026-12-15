'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const RinhaState = require(path.join(ROOT, 'games/rinha-de-milhoes/game-state.js'));

function importEsm(relPath) {
  return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

function makeDetRng(seedStart = 7) {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeFakeCtx() {
  const calls = [];
  const fn = name => (...args) => calls.push([name, args.length]);
  return {
    calls,
    save: fn('save'),
    restore: fn('restore'),
    clearRect: fn('clearRect'),
    fillRect: fn('fillRect'),
    strokeRect: fn('strokeRect'),
    beginPath: fn('beginPath'),
    closePath: fn('closePath'),
    moveTo: fn('moveTo'),
    lineTo: fn('lineTo'),
    arc: fn('arc'),
    fill: fn('fill'),
    stroke: fn('stroke'),
    translate: fn('translate'),
    rotate: fn('rotate'),
    scale: fn('scale'),
    fillText: fn('fillText'),
    strokeText: fn('strokeText'),
    drawImage: fn('drawImage'),
    measureText: text => ({ width: String(text || '').length * 9 })
  };
}

test('Fase 1 (deck.js): baralho anti-repetição esgota todos os itens antes de repetir e suporta filtro', async () => {
  const { createShuffleDeck } = await importEsm('games/rinha-de-milhoes/js/deck.js');
  const rng = makeDetRng(13);
  const deck = createShuffleDeck(['a', 'b', 'c', 'd'], rng);

  const firstCycle = [deck.draw(), deck.draw(), deck.draw(), deck.draw()];
  assert.equal(new Set(firstCycle).size, 4);
  assert.equal(deck.remaining(), 0);

  // Próxima carta não repete imediatamente a última do ciclo anterior
  const next = deck.draw();
  assert.notEqual(next, firstCycle[3]);

  // Filtro condicional
  const filtered = createShuffleDeck(
    [{ id: 'rps', ok: true }, { id: 'rap', ok: false }],
    makeDetRng(5)
  );
  for (let i = 0; i < 6; i += 1) {
    assert.equal(filtered.draw(x => x.ok).id, 'rps');
  }
});

test('Fase 1 (sound.js): controle de mudo e fallback silencioso sem AudioContext', async () => {
  const { RinhaSound } = await importEsm('games/rinha-de-milhoes/js/sound.js');
  RinhaSound.setMuted(false);
  assert.equal(RinhaSound.isMuted(), false);
  assert.equal(RinhaSound.toggleMute(), true);
  assert.equal(RinhaSound.toggleMute(), false);

  // Sem window/AudioContext em Node deve executar sem lançar erro
  for (const ev of ['whistle', 'countdown_3', 'countdown_go', 'hit', 'heavy', 'explosion', 'slip', 'heal', 'red_card', 'bribe', 'laser', 'love', 'ko', 'champion']) {
    RinhaSound.playEvent(ev, { pitchScale: 1.45 });
  }
  RinhaSound.stopAll();
});

test('Fase 1 (arena-sim.js + dialogue.js): abertura 3-2-1-RINHA!, throttle 1.8s, slow-mo 0.65s no KO e humor físico', async () => {
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');
  const { createDialogueDirector } = await importEsm('games/rinha-de-milhoes/js/dialogue.js');

  const rng = makeDetRng(21);
  const fA = {
    id: 'fa',
    name: 'Rei Carijó',
    rooster: { colorId: 'gold', stickers: [{ id: 's1', emoji: '👑', kind: 'fun' }, { id: 's2', emoji: '🥊', kind: 'power' }] }
  };
  const fB = {
    id: 'fb',
    name: 'Zé Óculos',
    rooster: { colorId: 'crimson', stickers: [{ id: 's3', emoji: '🕶️', kind: 'fun' }, { id: 's4', emoji: '🍌', kind: 'power' }] }
  };

  const sim = simMod.createFightSim(fA, fB, rng, { dialogueDirector: createDialogueDirector(rng) });
  assert.equal(sim.subState, 'intro_banter');
  assert.equal(sim.countdownLabel, '3');
  assert.equal(sim.balloons.length, 2);

  // Avança abertura até entrar em combate
  for (let i = 0; i < 60 && sim.subState === 'intro_banter'; i += 1) {
    simMod.stepFightSim(sim, 0.05);
  }
  assert.equal(sim.subState, 'combat');
  assert.equal(sim.countdownLabel, '');

  // Throttle mínimo de 1.8s no narrador
  simMod.pushNarrator(sim, 'Mensagem 1', 'high');
  const seq1 = sim.narratorSeq;
  simMod.pushNarrator(sim, 'Mensagem bloqueada por throttle', 'low');
  assert.equal(sim.narratorSeq, seq1);
  simMod.pushNarrator(sim, 'Mensagem urgente fura fila', 'high');
  assert.equal(sim.narratorSeq, seq1 + 1);

  // Força KO para validar slow-mo de 0.65s antes de sim.finished = true
  sim.fighters[1].hp = 0;
  simMod.stepFightSim(sim, 0.05);
  assert.equal(sim.subState, 'ko_slowmo');
  assert.equal(sim.finished, false);
  assert.ok(sim.koSlowMoTimer > 0);

  for (let i = 0; i < 20 && !sim.finished; i += 1) {
    simMod.stepFightSim(sim, 0.05);
  }
  assert.equal(sim.subState, 'finished');
  assert.equal(sim.finished, true);
  assert.equal(sim.winnerId, 'fa');
});

test('Fase 2 (cards.js + arena-sim.js): Cartas na Manga acumuláveis e Modificadores combinatórios', async () => {
  const { ROUND_CARDS, CARD_MODIFIERS, drawCardOffers, parseCardChoiceId, formatCardLabel } =
    await importEsm('games/rinha-de-milhoes/js/cards.js');
  const { createShuffleDeck } = await importEsm('games/rinha-de-milhoes/js/deck.js');
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');

  const rng = makeDetRng(33);
  const offers = drawCardOffers(createShuffleDeck(ROUND_CARDS, rng), createShuffleDeck(CARD_MODIFIERS, rng), 3);
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map(o => o.cardId)).size, 3);

  const parsed = parseCardChoiceId(offers[0].choiceId);
  assert.ok(parsed && parsed.cardId && parsed.modId);
  assert.ok(formatCardLabel(parsed).length > 3);

  const fA = {
    id: 'ca',
    name: 'Galo Caos',
    cards: [
      { cardId: 'giant', modId: 'turbo' },
      { cardId: 'minions', modId: 'sneaky' },
      { cardId: 'pinball', modId: null }
    ],
    rooster: { colorId: 'gold', stickers: [{ id: 'hat', emoji: '🎩', kind: 'fun' }] }
  };
  const fB = {
    id: 'cb',
    name: 'Galo Balão',
    cards: [
      { cardId: 'balloon', modId: 'hat_bet' },
      { cardId: 'bomb_rain', modId: 'unlucky' },
      { cardId: 'red_card', modId: null }
    ],
    rooster: { colorId: 'indigo', stickers: [{ id: 'sun', emoji: '🕶️', kind: 'fun' }] }
  };

  const sim = simMod.createFightSim(fA, fB, makeDetRng(99), { skipIntro: true });
  assert.equal(sim.turboMode, true);
  assert.equal(sim.pinballMode, true);
  assert.ok(sim.fighters[0].scale > 1.2);
  assert.equal(sim.delayedCards.length, 1);

  // Após 3.2s a carta "na Sacanagem" dispara e gera 3 Mini-Galos com vida finita (9s)
  for (let i = 0; i < 70; i += 1) simMod.stepFightSim(sim, 0.05);
  assert.equal(sim.delayedCards.length, 0);
  assert.ok(sim.minions.length >= 1 && sim.minions.length <= 3);
  for (let i = 0; i < 200 && sim.minions.length > 0; i += 1) simMod.stepFightSim(sim, 0.05);
  assert.equal(sim.minions.length, 0);
});

test('Fase 2 e 3 (minigames.js): Jo-Ken-Pô, Rinha de Caranguejos e regra condicional da Batalha de Rima', async () => {
  const mini = await importEsm('games/rinha-de-milhoes/js/minigames.js');
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');

  assert.equal(mini.resolveRps('fire', 'metal'), 'a');
  assert.equal(mini.resolveRps('fire', 'wood'), 'a');
  assert.equal(mini.resolveRps('water', 'fire'), 'a');
  assert.equal(mini.resolveRps('water', 'metal'), 'a');
  assert.equal(mini.resolveRps('earth', 'water'), 'a');
  assert.equal(mini.resolveRps('earth', 'fire'), 'a');
  assert.equal(mini.resolveRps('wood', 'earth'), 'a');
  assert.equal(mini.resolveRps('wood', 'water'), 'a');
  assert.equal(mini.resolveRps('metal', 'wood'), 'a');
  assert.equal(mini.resolveRps('metal', 'earth'), 'a');
  assert.equal(mini.resolveRps('fire', 'water'), 'b');
  assert.equal(mini.resolveRps('fire', 'fire'), 'draw');

  // Regra condicional estrita: Batalha de Rima exige >= 2 humanos fora da luta
  const rapSpec = mini.HIJACK_TYPES.find(h => h.id === 'rap');
  assert.equal(mini.isHijackEligible(rapSpec, { nonFightingHumans: 0 }), false);
  assert.equal(mini.isHijackEligible(rapSpec, { nonFightingHumans: 1 }), false);
  assert.equal(mini.isHijackEligible(rapSpec, { nonFightingHumans: 2 }), true);
  const [pA, pB] = mini.pickRapRhymePairs(2, makeDetRng(7));
  assert.ok(pA && pB && pA.id !== pB.id && pA.end1 && pA.end2);
  const botRap = mini.buildBotRapText(pA);
  assert.ok(botRap.includes(pA.end1) && botRap.includes(pA.end2) && botRap.includes('\n'));
  const proto = await import('../games/rinha-de-milhoes/js/protocol.js');
  const parsedRap = proto.parseClientMessage({ type: 'prompt_choice', promptId: 'pr1', choiceId: pA.id, text: `Cheguei com minha ${pA.end1}\nPisando na ${pA.end2}` });
  assert.ok(parsedRap && parsedRap.text.includes(pA.end1));

  // Rinha de Caranguejos com Faca resolve em física top-down leve
  const rng = makeDetRng(55);
  const crab = mini.createCrabSim(() => 0.9);
  for (let i = 0; i < 140 && !crab.winner; i += 1) {
    mini.stepCrabSim(crab, 0.05, rng);
  }
  assert.ok(crab.winner === 'red' || crab.winner === 'blue');
  const loserCrab = crab.crabs.find(c => c.id !== crab.winner);
  assert.ok(Math.hypot(loserCrab.x, loserCrab.y) > crab.radius, 'Perdedor deve realmente sair da arena para a água');

  // Revolta rara dos caranguejos: param de brigar e fogem pro octógono
  const revoltCrab = mini.createCrabSim(() => 0.05);
  for (let i = 0; i < 120 && !revoltCrab.winner; i += 1) {
    mini.stepCrabSim(revoltCrab, 0.05, rng);
  }
  assert.equal(revoltCrab.winner, 'revolt');

  // Cenário próprio top-down dos Caranguejos e overlay de RPS executam sem erros
  const ctx = makeFakeCtx();
  mini.drawCrabArenaScene(ctx, 1280, 720, { hijack: { id: 'crabs', emoji: '🦀', title: 'Caranguejos', crabSim: crab } });
  mini.drawMinigameOverlay(ctx, 1280, 720, { id: 'rps', emoji: '🔮', title: 'RPS', phase: 'resolve', choiceA: 'fire', choiceB: 'wood', winner: 'a' });
  assert.ok(ctx.calls.length > 10);

  // Sequestro de Gênero no arena-sim pausa e retorna para combat
  const sim = simMod.createFightSim(
    { id: 'a', name: 'A', rooster: { colorId: 'gold', stickers: [] } },
    { id: 'b', name: 'B', rooster: { colorId: 'crimson', stickers: [] } },
    makeDetRng(12),
    { skipIntro: true, enableHijack: true }
  );
  simMod.startGenreHijack(sim, mini.HIJACK_TYPES[0]);
  assert.equal(sim.subState, 'hijack_whistle');
  assert.ok(sim.balloons.some(b => b.ownerId === 'referee'));
  for (let i = 0; i < 72; i += 1) simMod.stepFightSim(sim, 0.05);
  assert.equal(sim.subState, 'hijack_choice');
  simMod.resolveHijackChoices(sim, { a: 'fire', b: 'wood' });
  assert.equal(sim.subState, 'hijack_resolve');
  assert.equal(sim.fighters[1].hp, 100); // dano só entra quando a magia de emojis acerta!
  for (let i = 0; i < 44; i += 1) simMod.stepFightSim(sim, 0.05);
  assert.ok(sim.fighters[1].hp < 100);
});

test('Fase 3 (game-state.js + secret-endings.js): Final do Amor (Pintinho Filho), Golpe do Juiz e Prêmios de Zoeira', async () => {
  const sec = await importEsm('games/rinha-de-milhoes/js/secret-endings.js');
  const simMod = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');

  const f1 = { id: 'p1', name: 'Galo Pai', rooster: { id: 'p1', name: 'Galo Pai', colorId: 'gold', stickers: [{ id: 'a1', emoji: '👑', kind: 'fun' }] } };
  const f2 = { id: 'p2', name: 'Galo Mãe', rooster: { id: 'p2', name: 'Galo Mãe', colorId: 'crimson', stickers: [{ id: 'b1', emoji: '🕶️', kind: 'fun' }] } };
  const f3 = { id: 'p3', name: 'Rival 1', rooster: { id: 'p3', name: 'Rival 1', colorId: 'indigo', stickers: [] } };
  const f4 = { id: 'p4', name: 'Rival 2', rooster: { id: 'p4', name: 'Rival 2', colorId: 'emerald', stickers: [] } };

  const bracket = RinhaState.buildTournamentBracket([f1, f2, f3, f4]);
  const sim = simMod.createFightSim(f1, f2, makeDetRng(7), { skipIntro: true });
  simMod.triggerSecretEnding(sim, 'love', '1');
  assert.equal(sim.subState, 'secret_ending');
  assert.ok(sim.replacementFighter);
  assert.equal(sim.replacementFighter.name, 'Pintinho Filho');
  assert.deepEqual(sim.replacementFighter.rooster.stickers.map(s => s.emoji), ['👑', '🕶️', '🥊']);

  for (let i = 0; i < 100 && !sim.finished; i += 1) simMod.stepFightSim(sim, 0.05);
  assert.equal(sim.finished, true);

  // Pintinho Filho assume a vaga na semifinal e chega a Campeão!
  RinhaState.recordMatchWinner(bracket, 'r1-m1', sim.winnerId, sim.replacementFighter);
  assert.equal(bracket.rounds[1][0].fighterA.name, 'Pintinho Filho');
  RinhaState.recordMatchWinner(bracket, 'r1-m2', 'p3');
  RinhaState.recordMatchWinner(bracket, 'r2-m1', sim.replacementFighter.id);
  const champ = RinhaState.getChampion(bracket);
  assert.equal(champ.name, 'Pintinho Filho');

  // Golpe de Estado do Juiz: luta como 🐥 e não duplica outro Juiz na arena
  const simCoup = simMod.createFightSim(f3, f4, makeDetRng(8), { skipIntro: true });
  simMod.triggerSecretEnding(simCoup, 'referee_coup', '2');
  assert.equal(simCoup.replacementFighter.name, 'Juiz Pintinho');
  assert.equal(simCoup.replacementFighter.rooster.species, 'referee');
  assert.equal(sim.replacementFighter.rooster.species, 'baby_chick');

  const simRefFight = simMod.createFightSim(simCoup.replacementFighter, f1, makeDetRng(9), { skipIntro: true });
  assert.equal(simRefFight.referee, null);
  simMod.stepFightSim(simRefFight, 0.05);

  // Overlay de finais secretos
  const ctx = makeFakeCtx();
  for (const e of sec.SECRET_ENDINGS) {
    sec.drawSecretEndingOverlay(ctx, 1280, 720, { id: e.id, elapsed: 1.5 });
  }
  assert.ok(ctx.calls.length > 5);

  // Prêmios automáticos de zoeira
  const awards = sec.computeTournamentAwards(
    {
      slipsByPlayer: { p1: 3 },
      wrongBetsByPlayer: { aud1: 2 },
      closestWin: { id: 'p3', name: 'Rival 1', hp: 9 }
    },
    [f1, f2, f3, f4],
    [{ id: 'aud1', name: 'Zé Palpite' }]
  );
  assert.equal(awards.length, 3);
  assert.equal(awards[0].title, 'Rei do Escorregão');
  assert.equal(awards[1].title, 'Pé Frio Oficial');
  assert.equal(awards[2].title, 'Vitória no Sufoco');
});

test('Fase 3 (protocol.js): valida cheer, prompt_choice, bracket_bet, bribe_referee e join como audience', async () => {
  const proto = await importEsm('games/rinha-de-milhoes/js/protocol.js');

  assert.deepEqual(proto.parseClientMessage({ type: 'join', name: 'Ana', role: 'audience' }), {
    type: 'join',
    name: 'Ana',
    role: 'audience'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'cheer', emoji: '🔥' }), {
    type: 'cheer',
    emoji: '🔥',
    targetId: ''
  });
  assert.equal(proto.parseClientMessage({ type: 'cheer', emoji: '<script>' }), null);
  assert.deepEqual(proto.parseClientMessage({ type: 'prompt_choice', promptId: 'pr-1', choiceId: 'fire' }), {
    type: 'prompt_choice',
    promptId: 'pr-1',
    choiceId: 'fire'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'bracket_bet', matchId: 'r1-m1', fighterId: 'p1' }), {
    type: 'bracket_bet',
    matchId: 'r1-m1',
    fighterId: 'p1'
  });
  assert.deepEqual(proto.parseClientMessage({ type: 'bribe_referee', matchId: 'r1-m1' }), {
    type: 'bribe_referee',
    matchId: 'r1-m1'
  });
});


test('game-state.js: chaves de 5 e 6 galos avançam sem softlock até o Campeão', () => {
  for (const count of [5, 6]) {
    const fighters = Array.from({ length: count }, (_, i) => ({
      id: `f-${i + 1}`,
      name: `Galo ${i + 1}`,
      rooster: { id: `f-${i + 1}`, name: `Galo ${i + 1}`, colorId: 'gold', stickers: [] }
    }));
    const bracket = RinhaState.buildTournamentBracket(fighters);
    let safety = 0;
    while (!RinhaState.getChampion(bracket) && safety < 12) {
      safety += 1;
      const next = RinhaState.getNextMatch(bracket);
      assert.ok(next, `Softlock detectado em chave de ${count} galos na iteração ${safety}`);
      RinhaState.recordMatchWinner(bracket, next.id, next.fighterA.id);
    }
    assert.ok(RinhaState.getChampion(bracket), `Chave de ${count} galos deve gerar campeão`);
  }
});
