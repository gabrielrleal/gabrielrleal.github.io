import test from 'node:test';
import assert from 'node:assert/strict';
import { StoryState, CLIMAX_CHAPTER } from '../games/masmorra-do-caos/game-state.js';

function makeFixedRng(val = 0.25) {
  return () => val;
}

test('game-state branches: submitChoice em fase errada retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // phase = scene_setup

  // Tentar escolher em scene_setup (errado, deve ser scene_choose)
  const res = state.submitChoice('p1', 'caos');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Aguarde o momento de escolher.');
});

test('game-state branches: submitChoice com playerId inexistente retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices(); // phase = scene_choose

  const res = state.submitChoice('p999', 'caos');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Jogador não encontrado.');
});

test('game-state branches: submitChoice com optionId inválido retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();

  const res = state.submitChoice('p1', 'opcao_inexistente');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Escolha inválida.');
});

test('game-state branches: fillMissingChoices sem currentScene é no-op', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  // Não chamou skipIntro(), currentScene = null
  state.phase = 'scene_choose'; // força fase mas sem cena
  
  // Não deve lançar erro
  state.fillMissingChoices();
  assert.equal(state.choices.size, 0);
});

test('game-state branches: fillMissingChoices preenche apenas players sem escolha', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();

  // p1 já escolheu
  state.submitChoice('p1', 'caos');
  // p2 não escolheu
  state.fillMissingChoices();

  assert.ok(state.choices.has('p1'));
  assert.ok(state.choices.has('p2'));
  assert.equal(state.choices.get('p1'), 'caos');
  // p2 deve ter uma escolha válida (uma das 4 opções)
  const p2Opts = state.getOptionsForPlayer('p2').map(o => o.id);
  assert.ok(p2Opts.includes(state.choices.get('p2')));
});

test('game-state branches: resolveNextVote empate escolhe primeiro destino', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();
  state.submitChoice('p1', 'caos');
  state.submitChoice('p2', 'fuga');
  state.beginReveal();
  while (state.phase === 'scene_reveal') state.advanceReveal();

  // phase = chapter_end, nextDestinations tem 2+ destinos
  assert.ok(state.nextDestinations.length >= 2);
  const dest1 = state.nextDestinations[0].id;
  const dest2 = state.nextDestinations[1].id;

  // p1 vota dest1, p2 vota dest2 → empate
  state.submitNextVote('p1', dest1);
  state.submitNextVote('p2', dest2);
  const beforeChapter = state.chapterNumber;
  state.resolveNextVote();

  // Deve ter avançado para o primeiro destino (desempate por ordem)
  assert.equal(state.chapterNumber, beforeChapter + 1);
  assert.equal(state.currentScene.place.id, dest1);
});

test('game-state branches: resolveNextVote com __finish__ vence se maioria', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.addPlayer({ id: 'p3', name: 'Lulu' });
  state.startStory();
  state.skipIntro();
  state.openChoices();
  state.submitChoice('p1', 'caos');
  state.submitChoice('p2', 'caos');
  state.submitChoice('p3', 'caos');
  state.beginReveal();
  while (state.phase === 'scene_reveal') state.advanceReveal();

  // 2 votam finish, 1 vota destino
  state.submitNextVote('p1', '__finish__');
  state.submitNextVote('p2', '__finish__');
  state.submitNextVote('p3', state.nextDestinations[0].id);
  state.resolveNextVote();

  assert.equal(state.phase, 'chronicle');
  assert.ok(state.storyTitle.length > 0);
});

test('game-state branches: startNextChapter destino inválido no capítulo 0 cai em taverna', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // chapter 1 = taverna (chapterNumber === 1)

  // No capítulo 1 (chapterNumber === 1), nextDestinations está vazio
  // Código cai no else: resolvedPlaceId = targetPlaceId || 'taverna'
  const res = state.startNextChapter('lugar_inexistente');
  assert.equal(res.ok, true);
  // Deve cair em taverna (fallback do else)
  assert.equal(state.currentScene.place.id, 'taverna');
});

test('game-state branches: startNextChapter capítulo 0 sem target usa taverna', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // chapter 0 → taverna

  assert.equal(state.chapterNumber, 1);
  assert.equal(state.currentScene.place.id, 'taverna');
});

test('game-state branches: addPlayer nome duplicado case-insensitive retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  
  const res = state.addPlayer({ id: 'p2', name: 'ANA' });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Já existe alguém com esse nome!');
});

test('game-state branches: addPlayer nome com tags HTML tem tags removidas', () => {
  const state = new StoryState(makeFixedRng(0.1));
  
  const res = state.addPlayer({ id: 'p1', name: '  <b>Ana</b>  ' });
  assert.equal(res.ok, true);
  // sanitizeName remove < e >, faz trim, slice(14)
  // '<b>Ana</b>' -> 'bAna/b' (remove < >, sobra 'bAna/b')
  assert.equal(res.player.name, 'bAna/b');
});

test('game-state branches: removePlayer último líder promove próximo', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' }); // líder
  state.addPlayer({ id: 'p2', name: 'Beto' });
  
  state.removePlayer('p1');
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].isLeader, true);
  assert.equal(state.players[0].name, 'Beto');
});

test('game-state branches: removePlayer remove jogador e promove líder se necessário', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' }); // líder
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // phase = scene_setup
  
  // removePlayer sempre remove do array (splice), não marca disconnected
  const removed = state.removePlayer('p1');
  assert.equal(removed, true);
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].name, 'Beto');
  assert.equal(state.players[0].isLeader, true);
});

test('game-state branches: beginReveal sem currentScene retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();
  state.currentScene = null; // força erro

  const res = state.beginReveal();
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Não está na fase de escolha.');
});

test('game-state branches: advanceReveal em fase errada retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // phase = scene_setup

  const res = state.advanceReveal();
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Não está revelando a cena.');
});

test('game-state branches: submitNextVote em fase errada retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // phase = scene_setup

  const res = state.submitNextVote('p1', 'mercado');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Não está na votação de destino.');
});

test('game-state branches: submitNextVote targetId inválido retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();
  state.submitChoice('p1', 'caos');
  state.submitChoice('p2', 'fuga');
  state.beginReveal();
  while (state.phase === 'scene_reveal') state.advanceReveal();

  const res = state.submitNextVote('p1', 'destino_inexistente');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Destino inválido.');
});

test('game-state branches: advanceIntro em fase errada retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory(); // phase = intro_title
  
  state.phase = 'lobby'; // força fase errada
  const res = state.advanceIntro();
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Não está na abertura.');
});

test('game-state branches: skipIntro em fase errada retorna erro', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro(); // já pulou, phase = scene_setup

  const res = state.skipIntro();
  assert.equal(res.ok, false);
  assert.equal(res.error, 'Não está na abertura.');
});

test('game-state branches: fillWithBots respeita MIN_PLAYERS e MAX_PLAYERS', () => {
  const state = new StoryState(makeFixedRng(0.1));
  
  // targetCount < MIN_PLAYERS (2) → deve criar 2
  state.fillWithBots(1);
  assert.equal(state.players.length, 2);
  
  state.reset();
  // targetCount > MAX_PLAYERS (6) → deve criar 6
  state.fillWithBots(10);
  assert.equal(state.players.length, 6);
});

test('game-state branches: fillWithBots não duplica nomes', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' }); // Ana já existe
  
  state.fillWithBots(4);
  const anas = state.players.filter(p => p.name.toLowerCase() === 'ana');
  assert.equal(anas.length, 1);
});

test('game-state branches: getOptionsForPlayer sem currentScene retorna array vazio', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.currentScene = null;
  
  const opts = state.getOptionsForPlayer('p1');
  assert.deepEqual(opts, []);
});

test('game-state branches: getOptionsForPlayer playerId inexistente retorna array vazio', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.startStory();
  state.skipIntro();
  
  const opts = state.getOptionsForPlayer('p999');
  assert.deepEqual(opts, []);
});