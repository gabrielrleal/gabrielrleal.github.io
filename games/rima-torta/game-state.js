// Máquina de estados pura para Rima Torta (ESM, testável em Node)

import {
  GAME_CONFIG,
  getRhymeScheme,
  pickRandomContextCard,
  pickRandomMote,
  pickRandomRhymePairs,
  pickRandomVoteCategory,
} from './js/data.js';

export const PHASES = {
  LOBBY: 'LOBBY',
  THEME_SUBMIT: 'THEME_SUBMIT',
  THEME_VOTE: 'THEME_VOTE',
  SEEDS: 'SEEDS',
  RHYME_WHEEL: 'RHYME_WHEEL',
  VERSES: 'VERSES',
  REVEAL: 'REVEAL',
  VOTE: 'VOTE',
  RESULTS: 'RESULTS',
};

export const MODES = {
  BATTLE: 'battle', // Batalha de Mote: todos respondem ao MESMO mote e competem
  CIRCLE: 'circle', // Composição Circular: cada um escreve parte de um poema coletivo
};

export const TIMEOUT_AUTHOR_ID = 'timeout';

function roundReset() {
  return {
    themeSuggestions: [],
    themeVotes: {},
    seedWords: {},
    wheelTargets: {},
    wheelRhymes: {},
    rhymeScheme: null,
    endings: [],
    mote: null, // { line, rhyme } — só no modo Batalha
    contextCard: null,
    assignments: {},
    verses: [],
    votes: {},
    revealCount: 0,
    authorsRevealed: false,
    submitSeq: 0,
    lastResults: null, // { counts: number[], winnerSlots: number[] }
  };
}

export function createInitialState() {
  return {
    phase: PHASES.LOBBY,
    mode: MODES.CIRCLE,
    round: 0,
    players: [], // { id, name, isBot, connected, score }
    voteCategory: null,
    ...roundReset(),
  };
}

export function setMode(state, mode) {
  if (state.phase !== PHASES.LOBBY) return state;
  if (mode !== MODES.CIRCLE) return state;
  return { ...state, mode };
}

export function addOrReconnectPlayer(state, { id, name, isBot = false }) {
  const existingByName = state.players.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );

  if (existingByName) {
    // Só permite assumir a vaga se o dono original estiver desconectado (evita "sequestro")
    if (existingByName.isBot || existingByName.connected) {
      return { state, error: 'Esse nome já está em uso na sala. Escolha outro.' };
    }
    const players = state.players.map((p) =>
      p.id === existingByName.id ? { ...p, id, connected: true } : p
    );
    const oldId = existingByName.id;
    const remap = (obj) => {
      if (!obj || !(oldId in obj)) return obj;
      const { [oldId]: value, ...rest } = obj;
      return { ...rest, [id]: value };
    };
    const verses = state.verses.map((v) => (v && v.authorId === oldId ? { ...v, authorId: id } : v));
    return {
      state: {
        ...state,
        players,
        assignments: remap(state.assignments),
        votes: remap(state.votes),
        seedWords: remap(state.seedWords),
        wheelTargets: remap(state.wheelTargets),
        themeVotes: remap(state.themeVotes),
        verses,
      },
      player: { ...existingByName, id, connected: true },
      reconnected: true,
    };
  }

  if (state.phase !== PHASES.LOBBY) {
    return { state, error: 'Partida já começou. Aguarde a próxima rodada.' };
  }
  if (state.players.length >= GAME_CONFIG.MAX_PLAYERS) {
    return { state, error: 'Sala cheia.' };
  }

  const player = { id, name, isBot, connected: true, score: 0 };
  return {
    state: { ...state, players: [...state.players, player] },
    player,
    reconnected: false,
  };
}

export function removePlayer(state, playerId) {
  if (state.phase === PHASES.LOBBY) {
    return { ...state, players: state.players.filter((p) => p.id !== playerId) };
  }
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, connected: false } : p)),
  };
}

/**
 * Inicia uma rodada.
 * - Batalha: sugestão/voto de tema (2 fases) → versos. Com `customContext`, pula o tema.
 * - Circular: carta de contexto sorteada → sementes → roda de rimas (2 fases) → versos.
 */
export function startRound(state, customMote = null, customContext = null, customCategory = null) {
  if (state.players.length < GAME_CONFIG.MIN_PLAYERS) {
    return { state, error: `Mínimo de ${GAME_CONFIG.MIN_PLAYERS} jogadores (use os bots).` };
  }

  const nextRound = state.round + 1;
  const voteCategory = customCategory || pickRandomVoteCategory();

  if (state.mode === MODES.CIRCLE || customContext) {
    const ctx = customContext || pickRandomContextCard();
    return beginRoundWithContext(state, nextRound, ctx, voteCategory, customMote);
  }

  return {
    state: {
      ...state,
      ...roundReset(),
      phase: PHASES.THEME_SUBMIT,
      round: nextRound,
      voteCategory,
    },
  };
}

export function submitThemeSuggestion(state, playerId, text) {
  if (state.phase !== PHASES.THEME_SUBMIT) return state;
  const clean = text.trim();
  if (!clean) return state;
  const filtered = state.themeSuggestions.filter((t) => t.authorId !== playerId);
  return {
    ...state,
    themeSuggestions: [...filtered, { id: `theme-${playerId}`, authorId: playerId, text: clean }],
  };
}

export function startThemeVote(state) {
  if (state.phase !== PHASES.THEME_SUBMIT) return state;
  const suggestions = [...state.themeSuggestions];
  if (suggestions.length < 2) {
    const fallback = pickRandomContextCard();
    suggestions.push({
      id: `theme-fallback-${fallback.id}`,
      authorId: 'tv',
      text: `${fallback.title}: ${fallback.situation}`,
    });
  }
  return { ...state, phase: PHASES.THEME_VOTE, themeSuggestions: suggestions, themeVotes: {} };
}

export function submitThemeVote(state, voterId, themeId) {
  if (state.phase !== PHASES.THEME_VOTE) return state;
  const target = state.themeSuggestions.find((t) => t.id === themeId);
  if (!target) return state;
  const hasOther = state.themeSuggestions.some((t) => t.authorId !== voterId);
  if (target.authorId === voterId && hasOther) return state;
  return { ...state, themeVotes: { ...state.themeVotes, [voterId]: themeId } };
}

export function finalizeThemeVoteAndBegin(state, customMote = null) {
  if (state.phase !== PHASES.THEME_VOTE) return state;
  const counts = {};
  Object.values(state.themeVotes).forEach((id) => {
    counts[id] = (counts[id] || 0) + 1;
  });
  let winner = state.themeSuggestions[0];
  let best = -1;
  state.themeSuggestions.forEach((t) => {
    const c = counts[t.id] || 0;
    if (c > best) {
      best = c;
      winner = t;
    }
  });
  const chosenContext = winner
    ? { id: winner.id, emoji: '🎭', title: 'Tema Escolhido', situation: winner.text }
    : pickRandomContextCard();
  return beginRoundWithContext(state, state.round, chosenContext, state.voteCategory, customMote).state;
}

function beginRoundWithContext(state, roundNum, contextCard, voteCategory, customMote = null) {
  const base = {
    ...state,
    ...roundReset(),
    round: roundNum,
    contextCard,
    voteCategory,
  };

  if (state.mode === MODES.CIRCLE) {
    return { state: { ...base, phase: PHASES.SEEDS } };
  }

  // Batalha de Mote: TODOS respondem ao mesmo mote, 1 verso por jogador (sem sobrescrita, sem vagas vazias)
  const mote = customMote || pickRandomMote();
  const n = state.players.length;
  const assignments = Object.fromEntries(state.players.map((p, idx) => [p.id, [idx]]));

  return {
    state: {
      ...base,
      phase: PHASES.VERSES,
      mote,
      rhymeScheme: { name: 'Batalha de Mote', pattern: 'A'.repeat(n) },
      endings: Array(n).fill(mote.rhyme),
      assignments,
      verses: Array(n).fill(null),
    },
  };
}

export function submitSeedWord(state, playerId, word) {
  if (state.phase !== PHASES.SEEDS) return state;
  return { ...state, seedWords: { ...state.seedWords, [playerId]: word.trim() } };
}

export function startRhymeWheel(state, fallbackPairs = null) {
  if (state.phase !== PHASES.SEEDS) return state;
  const players = state.players;
  const seedWords = { ...state.seedWords };
  const fallback = fallbackPairs || pickRandomRhymePairs(players.length);

  players.forEach((p, idx) => {
    if (!seedWords[p.id]) seedWords[p.id] = fallback[idx % fallback.length][0];
  });

  const wheelTargets = {};
  const wheelRhymes = {};
  players.forEach((p, idx) => {
    const prevPlayer = players[(idx - 1 + players.length) % players.length];
    wheelTargets[p.id] = { fromPlayerId: prevPlayer.id, seedWord: seedWords[prevPlayer.id] };
    wheelRhymes[p.id] = [seedWords[p.id]];
  });

  return { ...state, phase: PHASES.RHYME_WHEEL, seedWords, wheelTargets, wheelRhymes };
}

export function submitWheelRhyme(state, playerId, rhymeWord) {
  if (state.phase !== PHASES.RHYME_WHEEL) return state;
  const target = state.wheelTargets[playerId];
  if (!target) return state;
  const word = rhymeWord.trim();
  if (!word) return state;
  const currentList = state.wheelRhymes[target.fromPlayerId] || [target.seedWord];
  if (currentList.some((w) => w.toLowerCase() === word.toLowerCase())) return state;
  return {
    ...state,
    wheelRhymes: { ...state.wheelRhymes, [target.fromPlayerId]: [...currentList, word] },
  };
}

export function finalizeWheelAndStartVerses(state) {
  if (state.phase !== PHASES.RHYME_WHEEL) return state;
  const families = Object.values(state.wheelRhymes);
  // Garante pelo menos 1 verso por jogador
  const scheme = getRhymeScheme(families.length, state.players.length);
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const familyCounters = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, G: 0, H: 0 };

  const endings = scheme.pattern.split('').map((letter) => {
    const famIdx = letters.indexOf(letter);
    const fam = families[famIdx % families.length] || ['rima'];
    const word = fam[familyCounters[letter] % fam.length];
    familyCounters[letter] += 1;
    return word;
  });

  return {
    ...state,
    phase: PHASES.VERSES,
    rhymeScheme: scheme,
    endings,
    assignments: assignVerseSlots(state.players, endings.length),
    verses: Array(endings.length).fill(null),
  };
}

export function assignVerseSlots(players, totalVerses = GAME_CONFIG.VERSES_PER_POEM) {
  const assignments = {};
  if (!players.length) return assignments;
  players.forEach((p) => {
    assignments[p.id] = [];
  });
  for (let slot = 0; slot < totalVerses; slot++) {
    assignments[players[slot % players.length].id].push(slot);
  }
  return assignments;
}

/** Envia ou EDITA (enquanto a fase durar) um verso do próprio jogador. */
export function submitVerse(state, playerId, slotIndex, middleText) {
  if (state.phase !== PHASES.VERSES) return state;
  const allowed = state.assignments[playerId] || [];
  if (!allowed.includes(slotIndex)) return state;

  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;

  const cleanMiddle = middleText.trim();
  if (!cleanMiddle) return state;
  const ending = state.endings[slotIndex] || '';
  const previous = state.verses[slotIndex];
  const seq = previous?.seq ?? state.submitSeq + 1;

  const verses = [...state.verses];
  verses[slotIndex] = {
    slotIndex,
    authorId: playerId,
    authorName: player.name,
    middle: cleanMiddle,
    ending,
    fullText: `${cleanMiddle} ${ending}`.trim(),
    seq,
  };

  return { ...state, verses, submitSeq: Math.max(state.submitSeq, seq) };
}

export function areAllVersesSubmitted(state) {
  return state.verses.length > 0 && state.verses.every((v) => v !== null);
}

export function fillMissingVerses(state, fallbackMiddle = '(silêncio constrangedor)...') {
  if (state.phase !== PHASES.VERSES) return state;
  const verses = state.verses.map((v, idx) => {
    if (v) return v;
    const ending = state.endings[idx] || '';
    return {
      slotIndex: idx,
      authorId: TIMEOUT_AUTHOR_ID,
      authorName: 'Tempo Esgotado',
      middle: fallbackMiddle,
      ending,
      fullText: `${fallbackMiddle} ${ending}`.trim(),
      seq: Infinity,
    };
  });
  return { ...state, verses };
}

export function startReveal(state) {
  if (state.phase !== PHASES.VERSES) return state;
  return { ...state, phase: PHASES.REVEAL, revealCount: 1, authorsRevealed: false };
}

export function advanceReveal(state) {
  if (state.phase !== PHASES.REVEAL) return state;
  if (state.revealCount < state.verses.length) {
    return { ...state, revealCount: state.revealCount + 1 };
  }
  return { ...state, phase: PHASES.VOTE, votes: {} };
}

/** Slots em que um jogador pode votar (nunca o próprio, nunca verso de tempo esgotado). */
export function getVotableSlots(state, voterId) {
  return state.verses
    .map((v, idx) => (v && v.authorId !== voterId && v.authorId !== TIMEOUT_AUTHOR_ID ? idx : -1))
    .filter((idx) => idx >= 0);
}

export function submitVote(state, voterId, targetSlot) {
  if (state.phase !== PHASES.VOTE) return state;
  if (!getVotableSlots(state, voterId).includes(targetSlot)) return state;
  return { ...state, votes: { ...state.votes, [voterId]: targetSlot } };
}

export function finalizeResults(state) {
  if (state.phase !== PHASES.VOTE) return state;

  const counts = Array(state.verses.length).fill(0);
  Object.values(state.votes).forEach((slot) => {
    if (slot >= 0 && slot < counts.length) counts[slot] += 1;
  });

  const pointsByPlayer = {};
  counts.forEach((voteCount, slot) => {
    const verse = state.verses[slot];
    if (verse && voteCount > 0) {
      pointsByPlayer[verse.authorId] =
        (pointsByPlayer[verse.authorId] || 0) + voteCount * GAME_CONFIG.POINTS_PER_VOTE;
    }
  });

  // Desempate do "Verso da Rodada": mais votos; empate → quem enviou primeiro
  const max = Math.max(0, ...counts);
  let winnerSlots = [];
  if (max > 0) {
    const tied = counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
    tied.sort((a, b) => (state.verses[a]?.seq ?? Infinity) - (state.verses[b]?.seq ?? Infinity));
    winnerSlots = [tied[0]];
    const winner = state.verses[tied[0]];
    if (winner) {
      pointsByPlayer[winner.authorId] =
        (pointsByPlayer[winner.authorId] || 0) + GAME_CONFIG.BEST_VERSE_BONUS;
    }
  }

  const players = state.players.map((p) => ({
    ...p,
    score: p.score + (pointsByPlayer[p.id] || 0),
  }));

  return {
    ...state,
    phase: PHASES.RESULTS,
    players,
    lastResults: { counts, winnerSlots },
  };
}

export function returnToLobby(state) {
  return { ...state, ...roundReset(), phase: PHASES.LOBBY, voteCategory: null };
}
