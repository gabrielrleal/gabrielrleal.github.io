export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const ALLOWED_REACTIONS = Object.freeze(['😂', '😱', '💀', '🔥']);

export const LIMITS = Object.freeze({
  name: 16,
  cardName: 40,
  question: 140,
  startText: 160,
  endText: 160
});

export function sanitizeText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength).trim();
}

/**
 * Valida e normaliza mensagens enviadas pelo Celular (Controller) para a TV (Host).
 * Retorna null se o payload for inválido ou desconhecido.
 */
export function parseClientMessage(raw, validSealIds = []) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return null;

  switch (raw.type) {
    case 'join': {
      const name = sanitizeText(raw.name, LIMITS.name) || 'Viajante';
      return { type: 'join', name };
    }
    case 'host_start_from_phone':
      return { type: 'host_start_from_phone' };

    case 'host_reveal_control':
      if (raw.action !== 'toggle_pause' && raw.action !== 'next') return null;
      return { type: 'host_reveal_control', action: raw.action };

    case 'host_new_round_from_phone':
      return { type: 'host_new_round_from_phone' };

    case 'submit_step1':
      return {
        type: 'submit_step1',
        cardName: sanitizeText(raw.cardName, LIMITS.cardName),
        question: sanitizeText(raw.question, LIMITS.question)
      };

    case 'submit_step2':
      return {
        type: 'submit_step2',
        startText: sanitizeText(raw.startText, LIMITS.startText)
      };

    case 'submit_step3': {
      const sealId = typeof raw.sealId === 'string' && validSealIds.includes(raw.sealId)
        ? raw.sealId
        : null;
      return {
        type: 'submit_step3',
        endText: sanitizeText(raw.endText, LIMITS.endText),
        sealId
      };
    }

    case 'submit_vote': {
      if (!Number.isInteger(raw.cardIdx) || raw.cardIdx < 0 || raw.cardIdx >= MAX_PLAYERS) return null;
      return { type: 'submit_vote', cardIdx: raw.cardIdx };
    }

    case 'send_reaction':
      if (!ALLOWED_REACTIONS.includes(raw.emoji)) return null;
      return { type: 'send_reaction', emoji: raw.emoji };

    default:
      return null;
  }
}

/**
 * Valida mensagens enviadas pela TV (Host) para o Celular (Controller).
 * Retorna null se o payload for inválido.
 */
export function parseHostMessage(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return null;

  switch (raw.type) {
    case 'error':
      return { type: 'error', message: sanitizeText(raw.message, 160) || 'Erro de conexão.' };

    case 'joined':
      if (!Number.isInteger(raw.playerIdx) || raw.playerIdx < 0 || raw.playerIdx >= MAX_PLAYERS) return null;
      return {
        type: 'joined',
        playerIdx: raw.playerIdx,
        name: sanitizeText(raw.name, LIMITS.name) || 'Viajante',
        isLeader: Boolean(raw.isLeader),
        roomCode: sanitizeText(raw.roomCode, 8)
      };

    case 'lobby_update': {
      if (!Number.isInteger(raw.count) || raw.count < 0 || raw.count > MAX_PLAYERS) return null;
      const out = { type: 'lobby_update', count: raw.count, canStart: Boolean(raw.canStart) };
      if (Array.isArray(raw.players)) {
        out.players = raw.players
          .slice(0, MAX_PLAYERS)
          .map(name => sanitizeText(name, LIMITS.name) || 'Viajante');
      }
      return out;
    }

    case 'timer_sync':
      if (typeof raw.timeLeft !== 'number' || !Number.isFinite(raw.timeLeft) || raw.timeLeft < 0) return null;
      return { type: 'timer_sync', timeLeft: Math.floor(raw.timeLeft) };

    case 'phase_step1': {
      if (!Array.isArray(raw.emojis) || raw.emojis.length < 2) return null;
      if (typeof raw.timeLeft !== 'number' || !Number.isFinite(raw.timeLeft)) return null;
      const out = {
        type: 'phase_step1',
        emojis: raw.emojis.slice(0, 2),
        timeLeft: Math.max(0, Math.floor(raw.timeLeft))
      };
      if (typeof raw.packId === 'string' && raw.packId.trim()) {
        out.packId = sanitizeText(raw.packId, 24);
      }
      return out;
    }

    case 'phase_step2':
      if (!Array.isArray(raw.emojis) || raw.emojis.length < 2) return null;
      if (typeof raw.timeLeft !== 'number' || !Number.isFinite(raw.timeLeft)) return null;
      return {
        type: 'phase_step2',
        emojis: raw.emojis.slice(0, 2),
        cardName: sanitizeText(raw.cardName, LIMITS.cardName),
        timeLeft: Math.max(0, Math.floor(raw.timeLeft))
      };

    case 'phase_step3':
      if (!Array.isArray(raw.emojis) || raw.emojis.length < 2) return null;
      if (typeof raw.timeLeft !== 'number' || !Number.isFinite(raw.timeLeft)) return null;
      return {
        type: 'phase_step3',
        emojis: raw.emojis.slice(0, 2),
        cardName: sanitizeText(raw.cardName, LIMITS.cardName),
        startText: sanitizeText(raw.startText, LIMITS.startText),
        bridgeId: typeof raw.bridgeId === 'string' ? raw.bridgeId : '',
        timeLeft: Math.max(0, Math.floor(raw.timeLeft))
      };

    case 'phase_wait': {
      const out = {
        type: 'phase_wait',
        title: sanitizeText(raw.title, 80) || 'Olhe para a TV!',
        sub: sanitizeText(raw.sub, 160)
      };
      if ('allowReactions' in raw) out.allowReactions = Boolean(raw.allowReactions);
      if ('showRevealControls' in raw) out.showRevealControls = Boolean(raw.showRevealControls);
      if ('autoRevealPaused' in raw) out.autoRevealPaused = Boolean(raw.autoRevealPaused);
      return out;
    }

    case 'reveal_control_state':
      return { type: 'reveal_control_state', paused: Boolean(raw.paused) };

    case 'phase_vote':
      if (!Array.isArray(raw.readings) || !Number.isInteger(raw.myIdx)) return null;
      return { type: 'phase_vote', readings: raw.readings, myIdx: raw.myIdx };

    case 'phase_gallery': {
      const hasReadings = Array.isArray(raw.readings);
      const hasVotes = Array.isArray(raw.votes);
      if (!hasReadings && !hasVotes) return null;
      const out = {
        type: 'phase_gallery',
        readings: hasReadings ? raw.readings : null,
        votes: hasVotes ? raw.votes : null
      };
      if ('canStartNewRound' in raw) out.canStartNewRound = Boolean(raw.canStartNewRound);
      return out;
    }

    default:
      return null;
  }
}

/**
 * Aplica delta de votos sobre as leituras já cacheadas no celular,
 * evitando reenviar todas as profecias completas na transição vote -> gallery.
 */
export function applyVotesDelta(cachedReadings, votesDelta) {
  if (!Array.isArray(cachedReadings)) return [];
  if (!Array.isArray(votesDelta)) return cachedReadings;
  return cachedReadings.map((reading, i) => ({
    ...reading,
    votes: Number.isInteger(votesDelta[i]) ? votesDelta[i] : reading.votes
  }));
}
