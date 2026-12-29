// Validação e sanitização de payloads P2P para Rima Torta

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turns:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export const MSG_TYPES = {
  JOIN: 'join',
  LEAVE: 'leave',
  SUBMIT_THEME: 'submit_theme',
  SUBMIT_THEME_VOTE: 'submit_theme_vote',
  SUBMIT_SEED: 'submit_seed',
  SUBMIT_RHYME: 'submit_rhyme',
  SUBMIT_VERSE: 'submit_verse',
  SUBMIT_VOTE: 'submit_vote',
  STATE_SYNC: 'state_sync',
  ERROR: 'error',
};

// Circular pode ter até 10 versos e Batalha até 8 (1 por jogador) — a faixa real é validada no estado
export const MAX_SLOTS = 16;

export function sanitizeText(value, maxLen = 80) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateClientMessage(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload inválido.' };
  }

  const type = raw.type;
  switch (type) {
    case MSG_TYPES.JOIN: {
      const name = sanitizeText(raw.name, 18);
      if (!name) return { ok: false, error: 'Nome obrigatório.' };
      return { ok: true, type, name };
    }

    case MSG_TYPES.LEAVE:
      return { ok: true, type };

    case MSG_TYPES.SUBMIT_THEME: {
      const text = sanitizeText(raw.text, 60);
      if (!text) return { ok: false, error: 'Digite um tema.' };
      return { ok: true, type, text };
    }

    case MSG_TYPES.SUBMIT_THEME_VOTE: {
      const themeId = sanitizeText(raw.themeId, 40);
      if (!themeId) return { ok: false, error: 'Tema inválido.' };
      return { ok: true, type, themeId };
    }

    case MSG_TYPES.SUBMIT_SEED: {
      const word = sanitizeText(raw.word, 24);
      if (!word) return { ok: false, error: 'Digite uma palavra-base.' };
      return { ok: true, type, word };
    }

    case MSG_TYPES.SUBMIT_RHYME: {
      const word = sanitizeText(raw.word, 24);
      if (!word) return { ok: false, error: 'Digite uma palavra que rime.' };
      return { ok: true, type, word };
    }

    case MSG_TYPES.SUBMIT_VERSE: {
      const slotIndex = Number(raw.slotIndex);
      const text = sanitizeText(raw.text, 90);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= MAX_SLOTS) {
        return { ok: false, error: 'Índice de verso inválido.' };
      }
      if (!text) {
        return { ok: false, error: 'Escreva o começo do verso.' };
      }
      return { ok: true, type, slotIndex, text };
    }

    case MSG_TYPES.SUBMIT_VOTE: {
      const targetSlot = Number(raw.targetSlot);
      if (!Number.isInteger(targetSlot) || targetSlot < 0 || targetSlot >= MAX_SLOTS) {
        return { ok: false, error: 'Voto inválido.' };
      }
      return { ok: true, type, targetSlot };
    }

    default:
      return { ok: false, error: 'Tipo de mensagem desconhecido.' };
  }
}
