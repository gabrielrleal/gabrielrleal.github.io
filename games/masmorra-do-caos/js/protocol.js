export function sanitizeName(raw) {
  return String(raw || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 14);
}

const ALLOWED_EMOJIS = ['😂', '😱', '👏', '💀'];
const ALLOWED_VIP_CMDS = ['start', 'skip_intro', 'finish', 'play_again'];
const MAX_SELFIE_DATA_LEN = 26000; // <= ~18 KB binário em base64

export function sanitizeAvatarPhoto(raw) {
  if (typeof raw !== 'string') return null;
  if (!/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(raw)) return null;
  if (raw.length > MAX_SELFIE_DATA_LEN) return null;
  return raw;
}

export function validateClientMessage(msg) {
  if (!msg || typeof msg !== 'object') {
    return { ok: false, error: 'Mensagem inválida' };
  }

  switch (msg.type) {
    case 'join': {
      const name = sanitizeName(msg.name);
      if (!name) return { ok: false, error: 'Digite seu nome' };
      const styleId = typeof msg.styleId === 'string' ? msg.styleId.slice(0, 20) : null;
      const reconnectId = typeof msg.reconnectId === 'string' ? msg.reconnectId.slice(0, 64) : null;
      const avatarPhoto = sanitizeAvatarPhoto(msg.avatarPhoto);
      return { ok: true, payload: { type: 'join', name, styleId, reconnectId, avatarPhoto } };
    }
    case 'leave':
      return { ok: true, payload: { type: 'leave' } };
    case 'choose': {
      const optionId = typeof msg.optionId === 'string' ? msg.optionId.slice(0, 32) : '';
      if (!optionId) return { ok: false, error: 'Escolha inválida' };
      return { ok: true, payload: { type: 'choose', optionId } };
    }
    case 'vote_next': {
      const targetId = typeof msg.targetId === 'string' ? msg.targetId.slice(0, 32) : '';
      if (!targetId) return { ok: false, error: 'Destino inválido' };
      return { ok: true, payload: { type: 'vote_next', targetId } };
    }
    case 'react': {
      const emoji = ALLOWED_EMOJIS.includes(msg.emoji) ? msg.emoji : null;
      if (!emoji) return { ok: false, error: 'Reação inválida' };
      return { ok: true, payload: { type: 'react', emoji } };
    }
    case 'vip_cmd': {
      const cmd = ALLOWED_VIP_CMDS.includes(msg.cmd) ? msg.cmd : null;
      if (!cmd) return { ok: false, error: 'Comando inválido' };
      return { ok: true, payload: { type: 'vip_cmd', cmd } };
    }
    default:
      return { ok: false, error: 'Tipo de mensagem desconhecido' };
  }
}

export function buildStateDelta(snapshot, recipientPlayerId = null) {
  const options =
    (recipientPlayerId && snapshot.scene?.optionsByPlayer?.[recipientPlayerId]) ||
    snapshot.scene?.options ||
    [];

  return {
    type: 'state',
    phase: snapshot.phase,
    nightGoal: snapshot.nightGoal || '',
    goalVerdict: snapshot.goalVerdict || '',
    chapterNumber: snapshot.chapterNumber,
    isClimaxMoment: Boolean(snapshot.isClimaxMoment),
    narration: snapshot.narration,
    scene: snapshot.scene
      ? {
          id: snapshot.scene.id,
          title: snapshot.scene.title,
          options: options.map(o => ({
            id: o.id,
            label: o.label,
            icon: o.icon
          }))
        }
      : null,
    nextDestinations: snapshot.nextDestinations || [],
    nextVoteCounts: snapshot.nextVoteCounts || {},
    votedPlayerIds: snapshot.votedPlayerIds || [],
    chosenPlayerIds: snapshot.chosenPlayerIds || [],
    dominantVibe: snapshot.dominantVibe || null,
    players: (snapshot.players || []).map(p => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isLeader: p.isLeader
    })),
    storyTitle: snapshot.storyTitle || '',
    chapters: snapshot.chapters || [],
    awards: snapshot.awards || [],
    shareText: snapshot.shareText || ''
  };
}
