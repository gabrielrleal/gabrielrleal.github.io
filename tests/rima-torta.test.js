import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  PHASES,
  MODES,
  createInitialState,
  setMode,
  addOrReconnectPlayer,
  removePlayer,
  startRound,
  submitThemeSuggestion,
  startThemeVote,
  submitThemeVote,
  finalizeThemeVoteAndBegin,
  submitSeedWord,
  startRhymeWheel,
  submitWheelRhyme,
  finalizeWheelAndStartVerses,
  submitVerse,
  areAllVersesSubmitted,
  fillMissingVerses,
  startReveal,
  advanceReveal,
  submitVote,
  getVotableSlots,
  finalizeResults,
  returnToLobby,
  assignVerseSlots,
} from '../games/rima-torta/game-state.js';

import {
  MSG_TYPES,
  sanitizeText,
  escapeHtml,
  validateClientMessage,
} from '../games/rima-torta/js/protocol.js';
import {
  GAME_CONFIG,
  RHYME_PAIRS,
  analyzePoemHighlights,
  getRhymeScheme,
} from '../games/rima-torta/js/data.js';

const MOTE = { line: 'Toda noite eu fico olhando pela janela', rhyme: 'panela' };
const CTX = { id: 'c', emoji: '🔄', title: 'Teste', situation: 'Teste' };
const NAMES = ['Ana', 'Beto', 'Caio', 'Duda', 'Eva', 'Fabi', 'Gil', 'Hugo'];

function withPlayers(n, mode = MODES.CIRCLE) {
  let state = setMode(createInitialState(), mode);
  for (let i = 0; i < n; i++) {
    state = addOrReconnectPlayer(state, { id: `p${i + 1}`, name: NAMES[i] }).state;
  }
  return state;
}

function startCircleVerses(n = 3) {
  let state = startRound(withPlayers(n, MODES.CIRCLE), MOTE, CTX).state;
  for (let i = 0; i < n; i++) {
    state = submitSeedWord(state, `p${i + 1}`, `palavra${i + 1}`);
  }
  state = startRhymeWheel(state);
  for (let i = 0; i < n; i++) {
    state = submitWheelRhyme(state, `p${i + 1}`, `rima${i + 1}`);
  }
  return finalizeWheelAndStartVerses(state);
}

describe('Rima Torta — Composição Circular', () => {
  it('fluxo completo pula tema e chega na votação', () => {
    let state = startRound(withPlayers(3, MODES.CIRCLE)).state;
    assert.equal(state.phase, PHASES.SEEDS);
    assert.ok(state.contextCard);

    state = submitSeedWord(state, 'p1', 'alada');
    state = submitSeedWord(state, 'p2', 'faca');
    state = submitSeedWord(state, 'p3', 'coração');
    state = startRhymeWheel(state);
    state = submitWheelRhyme(state, 'p2', 'calada');
    assert.equal(submitWheelRhyme(state, 'p2', 'Calada'), state); // duplicada ignorada
    state = finalizeWheelAndStartVerses(state);
    assert.equal(state.phase, PHASES.VERSES);
    assert.equal(state.verses.length, state.rhymeScheme.pattern.length);

    Object.entries(state.assignments).forEach(([pid, slots]) => {
      slots.forEach((s) => {
        state = submitVerse(state, pid, s, `linha ${s}`);
      });
    });
    assert.equal(areAllVersesSubmitted(state), true);

    state = startReveal(state);
    while (state.phase === PHASES.REVEAL) state = advanceReveal(state);
    assert.equal(state.phase, PHASES.VOTE);
  });

  for (const n of [5, 8]) {
    it(`com ${n} jogadores todo mundo recebe pelo menos 1 verso`, () => {
      let state = startRound(withPlayers(n, MODES.CIRCLE)).state;
      state = startRhymeWheel(state);
      state = finalizeWheelAndStartVerses(state);
      assert.ok(state.verses.length >= n);
      state.players.forEach((p) => assert.ok(state.assignments[p.id].length >= 1));
    });
  }

  it('getRhymeScheme respeita mínimo de linhas', () => {
    for (let i = 0; i < 20; i++) {
      assert.ok(getRhymeScheme(4, 8).pattern.length >= 8);
    }
    assert.ok(getRhymeScheme(2, 99).pattern.length >= 8); // fallback para o maior
  });

  it('assignVerseSlots distribui em round-robin', () => {
    const a = assignVerseSlots([{ id: 'a' }, { id: 'b' }], 5);
    assert.deepEqual(a, { a: [0, 2, 4], b: [1, 3] });
  });
});

describe('Rima Torta — Votação e Pontuação', () => {
  function toVote(n) {
    let state = startCircleVerses(n);
    state.players.forEach((p, idx) => {
      state = submitVerse(state, p.id, idx, `Verso ${idx}`);
    });
    state = fillMissingVerses(state);
    state = startReveal(state);
    while (state.phase === PHASES.REVEAL) state = advanceReveal(state);
    return state;
  }

  it('exige no mínimo 3 jogadores', () => {
    const res = startRound(withPlayers(2), MOTE, CTX);
    assert.ok(res.error);
    assert.equal(GAME_CONFIG.MIN_PLAYERS, 3);
  });

  it('bloqueia voto no próprio verso e em verso de tempo esgotado', () => {
    let state = startCircleVerses(3);
    state = submitVerse(state, 'p1', 0, 'Só eu escrevi');
    state = fillMissingVerses(state);
    state = startReveal(state);
    while (state.phase === PHASES.REVEAL) state = advanceReveal(state);
    assert.deepEqual(getVotableSlots(state, 'p1'), []);
    assert.ok(!getVotableSlots(state, 'p1').includes(2));
    assert.equal(submitVote(state, 'p1', 0).votes.p1, undefined);
    assert.equal(submitVote(state, 'p2', 1).votes.p2, undefined);
  });

  it('100 pts por voto + bônus de Verso da Rodada com desempate por envio', () => {
    let state = toVote(4);
    // slot 0 e 1 empatam com 2 votos; slot 0 foi enviado antes
    state = submitVote(state, 'p1', 1);
    state = submitVote(state, 'p2', 0);
    state = submitVote(state, 'p3', 0);
    state = submitVote(state, 'p4', 1);
    state = finalizeResults(state);
    assert.equal(state.phase, PHASES.RESULTS);
    assert.equal(state.lastResults.counts[0], 2);
    assert.equal(state.lastResults.counts[1], 2);
    assert.deepEqual(state.lastResults.winnerSlots, [0]);
    const score = (id) => state.players.find((p) => p.id === id).score;
    assert.equal(score('p1'), 200 + GAME_CONFIG.BEST_VERSE_BONUS);
    assert.equal(score('p2'), 200);
  });

  it('sem votos não há vencedor', () => {
    const state = finalizeResults(toVote(3));
    assert.deepEqual(state.lastResults.winnerSlots, []);
    assert.ok(state.players.every((p) => p.score === 0));
  });

  it('returnToLobby limpa a rodada', () => {
    const state = returnToLobby(finalizeResults(toVote(3)));
    assert.equal(state.phase, PHASES.LOBBY);
    assert.deepEqual(state.verses, []);
    assert.equal(state.mote, null);
  });
});

describe('Rima Torta — Jogadores e Reconexão', () => {
  it('remove no lobby e impede nome duplicado de jogador conectado', () => {
    let state = withPlayers(2);
    state = removePlayer(state, 'p2');
    assert.equal(state.players.length, 1);
    const dup = addOrReconnectPlayer(state, { id: 'x', name: 'ana' });
    assert.ok(dup.error);
  });

  it('reconecta só se o original estiver desconectado e migra o verso', () => {
    let state = startCircleVerses(3);
    state = submitVerse(state, 'p1', 0, 'Meu verso');
    assert.ok(addOrReconnectPlayer(state, { id: 'p1-new', name: 'Ana' }).error);

    state = removePlayer(state, 'p1');
    const res = addOrReconnectPlayer(state, { id: 'p1-new', name: 'ana' });
    assert.equal(res.reconnected, true);
    assert.deepEqual(res.state.assignments['p1-new'], [0, 3]);
    assert.equal(res.state.verses[0].authorId, 'p1-new');
  });

  it('bloqueia novos jogadores após o início e com sala cheia', () => {
    const started = startCircleVerses(3);
    assert.ok(addOrReconnectPlayer(started, { id: 'n', name: 'Novo' }).error);
    const full = withPlayers(8);
    assert.ok(addOrReconnectPlayer(full, { id: 'n', name: 'Nono' }).error);
  });

  it('preenche versos faltantes quando o tempo esgota', () => {
    let state = startCircleVerses(3);
    state = submitVerse(state, 'p1', 0, 'Apenas um verso');
    state = fillMissingVerses(state);
    assert.equal(areAllVersesSubmitted(state), true);
    assert.equal(state.verses[1].authorName, 'Tempo Esgotado');
  });
});

describe('Rima Torta — Protocolo, Dados e Sanitização', () => {
  it('sanitiza texto e escapa HTML', () => {
    assert.equal(sanitizeText('  oi \n  mundo  '), 'oi mundo');
    assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('valida mensagens do cliente, inclusive slots acima de 3', () => {
    assert.equal(validateClientMessage({ type: MSG_TYPES.JOIN, name: 'Ana' }).ok, true);
    assert.equal(validateClientMessage({ type: MSG_TYPES.JOIN, name: '' }).ok, false);
    assert.equal(validateClientMessage({ type: 'submit_endings', wordA: 'a', wordB: 'b' }).ok, false);
    assert.equal(validateClientMessage({ type: MSG_TYPES.SUBMIT_VERSE, slotIndex: 9, text: 'Brilha o' }).ok, true);
    assert.equal(validateClientMessage({ type: MSG_TYPES.SUBMIT_VERSE, slotIndex: 99, text: 'x' }).ok, false);
    assert.equal(validateClientMessage({ type: MSG_TYPES.SUBMIT_VOTE, targetSlot: 7 }).ok, true);
  });

  it('pares de rima são palavras únicas (sem locuções)', () => {
    RHYME_PAIRS.forEach((pair) => {
      assert.equal(pair.length, 2);
      pair.forEach((w) => assert.ok(!w.includes(' '), w));
    });
  });

  it('gera selos positivos para o placar final', () => {
    const highlights = analyzePoemHighlights([
      { slotIndex: 0, authorName: 'Ana', fullText: 'Curto' },
      { slotIndex: 1, authorName: 'Beto', fullText: 'Um verso bem mais longo aqui' },
    ]);
    assert.ok(highlights.some((h) => h.badge.includes('Direto ao Ponto')));
    assert.ok(highlights.some((h) => h.badge.includes('Textão Poético')));
  });
});
