import test from 'node:test';
import assert from 'node:assert/strict';
import { StoryState, CLIMAX_CHAPTER } from '../games/masmorra-do-caos/game-state.js';

// Polyfill localStorage for Node.js tests
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => store[key] || null,
    setItem: (key, value) => { store[key] = value.toString(); },
    removeItem: (key) => { delete store[key]; },
    clear: () => { store = {}; },
    get length() { return Object.keys(store).length; },
    key: (i) => Object.keys(store)[i] || null
  };
})();

globalThis.localStorage = localStorageMock;

function makeFixedRng(val = 0.25) {
  return () => val;
}

test('persistence: toJSON/fromJSON mantém estado completo', () => {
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
  
  const json = state.toJSON();
  assert.equal(json.version, 1);
  assert.equal(json.phase, 'chapter_end');
  assert.equal(json.chapterNumber, 1);
  assert.equal(json.players.length, 2);
  assert.equal(json.nightGoal, state.nightGoal);
  
  // Restaura
  const restored = StoryState.fromJSON(json, makeFixedRng(0.1));
  assert.equal(restored.phase, 'chapter_end');
  assert.equal(restored.chapterNumber, 1);
  assert.equal(restored.players.length, 2);
  assert.equal(restored.players[0].name, 'Ana');
  assert.equal(restored.nightGoal, state.nightGoal);
  assert.equal(restored.currentHook, state.currentHook);
  assert.equal(restored.visitedPlaceIds.length, 1);
  assert.equal(restored.routeNames[0], 'Taverna');
});

test('persistence: saveToStorage/loadFromStorage roundtrip', () => {
  const key = 'arcana_euv_test_campaign';
  
  const state = new StoryState(makeFixedRng(0.2));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  
  // Salva
  const saved = state.saveToStorage(key);
  assert.equal(saved, true);
  
  // Carrega
  const loaded = StoryState.loadFromStorage(key, makeFixedRng(0.2));
  assert.ok(loaded);
  assert.equal(loaded.phase, 'scene_setup');
  assert.equal(loaded.chapterNumber, 1);
  assert.equal(loaded.players.length, 2);
  assert.equal(loaded.players[0].name, 'Ana');
  assert.equal(loaded.nightGoal, state.nightGoal);
  
  // Limpa
  StoryState.clearStorage(key);
  const afterClear = StoryState.loadFromStorage(key, makeFixedRng(0.2));
  assert.equal(afterClear, null);
});

test('persistence: hasSavedCampaign detecta campanha válida', () => {
  const key = 'arcana_euv_test_campaign2';
  StoryState.clearStorage(key);
  
  // Sem campanha
  assert.equal(StoryState.hasSavedCampaign(key), false);
  
  // Campanha no lobby (não deve contar)
  const state1 = new StoryState(makeFixedRng(0.3));
  state1.addPlayer({ id: 'p1', name: 'Ana' });
  state1.addPlayer({ id: 'p2', name: 'Beto' });
  state1.saveToStorage(key);
  assert.equal(StoryState.hasSavedCampaign(key), false);
  
  // Campanha em andamento
  const state2 = new StoryState(makeFixedRng(0.3));
  state2.addPlayer({ id: 'p1', name: 'Ana' });
  state2.addPlayer({ id: 'p2', name: 'Beto' });
  state2.startStory();
  state2.skipIntro();
  state2.saveToStorage(key);
  assert.equal(StoryState.hasSavedCampaign(key), true);
  
  // Campanha finalizada (chronicle)
  const state3 = new StoryState(makeFixedRng(0.3));
  state3.addPlayer({ id: 'p1', name: 'Ana' });
  state3.addPlayer({ id: 'p2', name: 'Beto' });
  state3.startStory();
  state3.skipIntro();
  state3.openChoices();
  state3.submitChoice('p1', 'caos');
  state3.submitChoice('p2', 'caos');
  state3.beginReveal();
  while (state3.phase === 'scene_reveal') state3.advanceReveal();
  state3.finishStory();
  state3.saveToStorage(key);
  assert.equal(StoryState.hasSavedCampaign(key), false);
  
  StoryState.clearStorage(key);
});

test('persistence: fromJSON com versão inválida retorna null', () => {
  const badData = { version: 2, phase: 'scene_setup' };
  const result = StoryState.fromJSON(badData, makeFixedRng(0.1));
  assert.equal(result, null);
  
  const noVersion = { phase: 'scene_setup' };
  const result2 = StoryState.fromJSON(noVersion, makeFixedRng(0.1));
  assert.equal(result2, null);
  
  const nullData = null;
  const result3 = StoryState.fromJSON(nullData, makeFixedRng(0.1));
  assert.equal(result3, null);
});

test('persistence: clearStorage remove dados', () => {
  const key = 'arcana_euv_test_campaign3';
  const state = new StoryState(makeFixedRng(0.4));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory(); // phase = 'intro_title'
  state.saveToStorage(key);
  
  // Campanha em andamento (não lobby) deve ser detectada
  assert.equal(StoryState.hasSavedCampaign(key), true);
  assert.ok(localStorage.getItem(key));
  
  StoryState.clearStorage(key);
  assert.equal(StoryState.hasSavedCampaign(key), false);
  assert.equal(localStorage.getItem(key), null);
});