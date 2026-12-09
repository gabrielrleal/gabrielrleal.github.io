(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RinhaState = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PHASES = Object.freeze([
    'landing',
    'lobby',
    'workshop',
    'bracket',
    'fight',
    'champion',
    'phone_join',
    'phone_workshop',
    'phone_spectator'
  ]);

  const TV_PHASES = Object.freeze([
    'lobby',
    'workshop',
    'bracket',
    'fight',
    'champion'
  ]);

  const TV_TRANSITIONS = Object.freeze({
    lobby: ['workshop', 'bracket'],
    workshop: ['bracket', 'lobby'],
    bracket: ['fight', 'champion', 'lobby'],
    fight: ['bracket', 'champion', 'lobby'],
    champion: ['workshop', 'lobby']
  });

  function validatePhase(phase) {
    return PHASES.includes(phase);
  }

  function canTransition(from, to) {
    return validatePhase(from) && validatePhase(to) &&
      (TV_TRANSITIONS[from] || []).includes(to);
  }

  class TvPhaseController {
    constructor(viewMap) {
      if (!viewMap) throw new TypeError('viewMap is required');
      this.viewMap = viewMap;
      this.phase = 'lobby';
      this.onChange = null;
    }

    setPhase(nextPhase) {
      if (!TV_PHASES.includes(nextPhase)) {
        throw new RangeError('Fase da TV inválida: ' + nextPhase);
      }
      if (nextPhase !== this.phase && !canTransition(this.phase, nextPhase)) {
        throw new RangeError(`Transição inválida: ${this.phase} -> ${nextPhase}`);
      }

      this.phase = nextPhase;
      const visibleViewId = this.viewMap[nextPhase];
      new Set(Object.values(this.viewMap)).forEach(id => {
        const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
        if (el) el.classList.toggle('hidden', id !== visibleViewId);
      });

      if (typeof this.onChange === 'function') this.onChange(nextPhase);
      return nextPhase;
    }

    visibleViewId() {
      return this.viewMap[this.phase] || null;
    }
  }

  function nextBracketSize(count) {
    if (count <= 2) return 2;
    if (count <= 4) return 4;
    return 8;
  }

  function buildTournamentBracket(fighters) {
    const list = Array.isArray(fighters) ? fighters.filter(Boolean).slice(0, 8) : [];
    if (list.length < 2) {
      throw new RangeError('É necessário pelo menos 2 galos para o torneio.');
    }

    const size = nextBracketSize(list.length);
    const totalRounds = Math.log2(size);
    const rounds = [];

    const half = size / 2;
    const spreadByes = list.length > half && list.length < size - 1;
    const firstRound = [];
    for (let i = 0; i < half; i += 1) {
      const fighterA = (spreadByes ? list[i] : list[i * 2]) || null;
      const fighterB = (spreadByes ? list[i + half] : list[i * 2 + 1]) || null;
      firstRound.push({
        id: `r1-m${i + 1}`,
        round: 1,
        index: i,
        fighterA,
        fighterB,
        winnerId: fighterA && !fighterB ? fighterA.id : null
      });
    }
    rounds.push(firstRound);

    for (let r = 2; r <= totalRounds; r += 1) {
      const prevRound = rounds[r - 2];
      const matchCount = prevRound.length / 2;
      const roundMatches = [];
      for (let i = 0; i < matchCount; i += 1) {
        const leftPrev = prevRound[i * 2];
        const rightPrev = prevRound[i * 2 + 1];
        const autoA = leftPrev?.winnerId
          ? [leftPrev.fighterA, leftPrev.fighterB].find(f => f && f.id === leftPrev.winnerId) || null
          : null;
        const autoB = rightPrev?.winnerId
          ? [rightPrev.fighterA, rightPrev.fighterB].find(f => f && f.id === rightPrev.winnerId) || null
          : null;
        roundMatches.push({
          id: `r${r}-m${i + 1}`,
          round: r,
          index: i,
          fighterA: autoA,
          fighterB: autoB,
          winnerId: null
        });
      }
      rounds.push(roundMatches);
    }

    return {
      size,
      totalRounds,
      rounds,
      championId: null
    };
  }

  function findFighterInMatch(match, fighterId) {
    if (!match || !fighterId) return null;
    if (match.fighterA && match.fighterA.id === fighterId) return match.fighterA;
    if (match.fighterB && match.fighterB.id === fighterId) return match.fighterB;
    return null;
  }

  function getNextMatch(bracket) {
    if (!bracket || !Array.isArray(bracket.rounds)) return null;
    for (const round of bracket.rounds) {
      for (const match of round) {
        if (!match.winnerId && match.fighterA && match.fighterB) {
          return match;
        }
      }
    }
    return null;
  }

  function recordMatchWinner(bracket, matchId, winnerId, replacementFighter = null) {
    if (!bracket || !Array.isArray(bracket.rounds)) {
      throw new TypeError('Chaveamento inválido');
    }

    let targetMatch = null;
    let roundIdx = -1;
    let matchIdx = -1;

    for (let r = 0; r < bracket.rounds.length; r += 1) {
      const idx = bracket.rounds[r].findIndex(m => m.id === matchId);
      if (idx !== -1) {
        roundIdx = r;
        matchIdx = idx;
        targetMatch = bracket.rounds[r][idx];
        break;
      }
    }

    if (!targetMatch) {
      throw new RangeError('Luta não encontrada na chave: ' + matchId);
    }

    const winner = replacementFighter && typeof replacementFighter === 'object' && replacementFighter.id
      ? replacementFighter
      : findFighterInMatch(targetMatch, winnerId);
    if (!winner) {
      throw new RangeError('Vencedor inválido para a luta: ' + winnerId);
    }

    targetMatch.winnerId = winner.id;
    targetMatch.winnerFighter = winner;

    if (roundIdx + 1 < bracket.rounds.length) {
      const nextRound = bracket.rounds[roundIdx + 1];
      const nextMatch = nextRound[Math.floor(matchIdx / 2)];
      if (matchIdx % 2 === 0) {
        nextMatch.fighterA = winner;
      } else {
        nextMatch.fighterB = winner;
      }
    } else {
      bracket.championId = winner.id;
      bracket.championFighter = winner;
    }

    return bracket;
  }

  function getChampion(bracket) {
    if (!bracket || !bracket.championId || !bracket.rounds.length) return null;
    if (bracket.championFighter && bracket.championFighter.id === bracket.championId) {
      return bracket.championFighter;
    }
    const finalMatch = bracket.rounds[bracket.rounds.length - 1][0];
    if (finalMatch?.winnerFighter && finalMatch.winnerFighter.id === bracket.championId) {
      return finalMatch.winnerFighter;
    }
    return findFighterInMatch(finalMatch, bracket.championId);
  }

  return {
    PHASES,
    TV_PHASES,
    TV_TRANSITIONS,
    validatePhase,
    canTransition,
    TvPhaseController,
    nextBracketSize,
    buildTournamentBracket,
    getNextMatch,
    recordMatchWinner,
    getChampion
  };
});
