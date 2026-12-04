import {
  ALL_ALLOWED_EMOJIS,
  FUN_EMOJIS,
  MAX_FUN_STICKERS,
  MAX_POWER_STICKERS,
  MAX_STICKERS,
  POWER_EMOJI_SET,
  ROOSTER_COLORS,
  ROOSTER_NAMES
} from './data.js';

const VALID_COLOR_IDS = new Set(ROOSTER_COLORS.map(c => c.id));
const MAX_NAME_LENGTH = 18;

export function clamp(val, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeName(raw, fallback = 'Galo Anônimo') {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);
  return cleaned || fallback;
}

export function sanitizeSticker(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const emoji = typeof raw.emoji === 'string' ? raw.emoji.trim() : '';
  if (!ALL_ALLOWED_EMOJIS.has(emoji)) return null;

  const isPower = POWER_EMOJI_SET.has(emoji);
  return {
    id: typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 24)
      : `st-${index + 1}`,
    emoji,
    kind: isPower ? 'power' : 'fun',
    x: Number(clamp(raw.x ?? 0, -0.85, 0.85).toFixed(3)),
    y: Number(clamp(raw.y ?? 0, -0.85, 0.85).toFixed(3)),
    scale: Number(clamp(raw.scale ?? 1, 0.6, 1.6).toFixed(2)),
    rotation: Math.round(clamp(raw.rotation ?? 0, -180, 180)),
    flipX: Boolean(raw.flipX)
  };
}

export function sanitizeRooster(raw, fallbackName = ROOSTER_NAMES[0], fallbackId = 'rooster') {
  const source = raw && typeof raw === 'object' ? raw : {};
  const name = sanitizeName(source.name, fallbackName);
  const colorId = VALID_COLOR_IDS.has(source.colorId) ? source.colorId : ROOSTER_COLORS[0].id;

  const rawStickers = Array.isArray(source.stickers) ? source.stickers : [];
  const stickers = [];
  let powerCount = 0;
  let funCount = 0;

  for (let i = 0; i < rawStickers.length && stickers.length < MAX_STICKERS; i += 1) {
    const clean = sanitizeSticker(rawStickers[i], stickers.length);
    if (!clean) continue;
    if (clean.kind === 'power') {
      if (powerCount >= MAX_POWER_STICKERS) continue;
      powerCount += 1;
    } else if (FUN_EMOJIS.includes(clean.emoji)) {
      if (funCount >= MAX_FUN_STICKERS) continue;
      funCount += 1;
    }
    stickers.push(clean);
  }

  return {
    id: typeof source.id === 'string' && source.id.trim() ? source.id.trim().slice(0, 32) : fallbackId,
    name,
    colorId,
    stickers
  };
}

export function parseClientMessage(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') {
    return null;
  }

  switch (raw.type) {
    case 'join': {
      const name = sanitizeName(raw.name, '');
      if (!name) return null;
      return { type: 'join', name };
    }
    case 'submit_rooster': {
      const rooster = sanitizeRooster(raw.rooster, 'Galo Brabo');
      return { type: 'submit_rooster', rooster };
    }
    case 'leave':
      return { type: 'leave' };
    case 'host_start_tournament':
      return { type: 'host_start_tournament' };
    case 'host_bracket_control': {
      const action = raw.action === 'toggle_pause' ? 'toggle_pause' : 'start_now';
      return { type: 'host_bracket_control', action };
    }
    case 'host_rematch': {
      const mode = raw.mode === 'workshop' ? 'workshop' : 'lobby';
      return { type: 'host_rematch', mode };
    }
    case 'cheer': {
      // Reservado para a v2 (torcida pelo celular durante a luta)
      const targetId = typeof raw.targetId === 'string' ? raw.targetId.slice(0, 32) : '';
      return { type: 'cheer', targetId };
    }
    default:
      return null;
  }
}

export function summarizeFighter(player) {
  if (!player) return null;
  return {
    id: player.id,
    name: player.name,
    isBot: Boolean(player.isBot),
    ready: Boolean(player.ready),
    colorId: player.rooster?.colorId || 'gold',
    stickerEmojis: (player.rooster?.stickers || []).map(s => s.emoji)
  };
}

export function buildStateSyncPayload({
  phase,
  player,
  currentMatch = null,
  champion = null,
  players = [],
  isLeader = false,
  autoShowPaused = false,
  canStartTournament = false
}) {
  return {
    type: 'state_sync',
    phase,
    playerCount: players.length,
    isLeader: Boolean(isLeader),
    autoShowPaused: Boolean(autoShowPaused),
    canStartTournament: Boolean(canStartTournament),
    you: player
      ? {
          id: player.id,
          name: player.name,
          ready: Boolean(player.ready),
          rooster: player.rooster || null
        }
      : null,
    currentMatch: currentMatch
      ? {
          id: currentMatch.id,
          round: currentMatch.round,
          fighterA: summarizeFighter(currentMatch.fighterA),
          fighterB: summarizeFighter(currentMatch.fighterB),
          winnerId: currentMatch.winnerId || null
        }
      : null,
    champion: summarizeFighter(champion)
  };
}

export function translatePeerError(typeOrErr) {
  const type = typeof typeOrErr === 'string' ? typeOrErr : typeOrErr?.type;
  switch (type) {
    case 'peer-unavailable':
      return 'Sala não encontrada. Confira o código de 4 letras na TV.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
    case 'disconnected':
      return 'Sem conexão com o servidor. Verifique o Wi-Fi e tente de novo.';
    case 'browser-incompatible':
      return 'Este navegador não suporta o jogo. Use Chrome ou Safari atualizados.';
    default:
      return 'Não foi possível conectar à TV. Tente novamente.';
  }
}
