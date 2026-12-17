import { MAX_GROUP_HP, MAX_MANA, MAX_SUMMONS_PER_PLAYER } from './data.js';

function sanitizeShortText(value, maxLen) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Valida e sanitiza mensagens P2P recebidas do Grimório (Celular).
 */
export function validateClientMessage(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') {
    return null;
  }

  switch (raw.type) {
    case 'join': {
      const name = sanitizeShortText(raw.name, 14);
      if (!name) return null;
      const reconnectId = sanitizeShortText(raw.reconnectId, 40);
      return { type: 'join', name, reconnectId };
    }
    case 'leave':
      return { type: 'leave' };
    case 'tap_mana':
      return { type: 'tap_mana' };
    case 'summon': {
      const text = sanitizeShortText(raw.text, 36);
      if (!text) return null;
      return { type: 'summon', text };
    }
    case 'restart_game':
      return { type: 'restart_game' };
    case 'ping': {
      const t = Number(raw.t);
      if (!Number.isFinite(t) || t < 0) return null;
      const rttRaw = raw.rtt;
      const rtt =
        rttRaw !== undefined && rttRaw !== null && Number.isFinite(Number(rttRaw))
          ? Math.max(0, Math.min(9999, Math.round(Number(rttRaw))))
          : null;
      return { type: 'ping', t, rtt };
    }
    default:
      return null;
  }
}

/**
 * Delta leve enviado da TV para o Grimório no celular (zero posições físicas).
 */
export function buildGrimoireDelta(state, playerId) {
  const player = state?.getPlayer?.(playerId) || null;
  const wave = state?.currentWave || null;
  return {
    type: 'state',
    phase: state?.phase || 'lobby',
    waveNumber: wave?.number || 1,
    totalWaves: state?.waves?.length || 3,
    waveTitle: wave?.title || '',
    restrictionLabel: wave?.restriction?.label || '',
    groupHp: state?.groupHp ?? MAX_GROUP_HP,
    maxGroupHp: state?.maxGroupHp ?? MAX_GROUP_HP,
    mana: player ? Math.floor(player.mana) : 0,
    maxMana: MAX_MANA,
    activeSummons: player ? player.summonIds.length : 0,
    maxSummons: MAX_SUMMONS_PER_PLAYER,
    recentSpells: player ? [...player.recentSpells] : [],
    wordCounts: state?.wordCounts ? Object.fromEntries(state.wordCounts.entries()) : {},
    playerName: player?.name || '',
    playerColor: player?.color?.fill || '#e05a47'
  };
}
