// Tallgarden — Validação P2P, sanitização XSS e deltas mínimos (100% puro, zero DOM)
import { ROLES, VERBS } from './data.js';
import { getPlayerView } from '../game-state.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeName(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

export function sanitizeRoomCode(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function validateJoinPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Dados de entrada inválidos.' };
  }
  const name = sanitizeName(payload.name);
  if (name.length < 1 || name.length > 16) {
    return { ok: false, error: 'Use um nome de 1 a 16 caracteres.' };
  }
  let roleId = null;
  if (payload.roleId != null && payload.roleId !== '') {
    const cleanRole = String(payload.roleId).trim().toLowerCase();
    if (!ROLES[cleanRole]) {
      return { ok: false, error: 'Arquétipo inválido.' };
    }
    roleId = cleanRole;
  }
  return { ok: true, data: { name, roleId } };
}

export function validateActionPayload(payload, state, playerId) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Ação inválida.' };
  }
  if (!state || state.phase !== 'PLANNING') {
    return { ok: false, error: 'Aguarde o início do próximo turno.' };
  }
  if (Number(payload.act) !== state.act || Number(payload.turn) !== state.totalTurns) {
    return { ok: false, error: 'Turno desatualizado. Sincronizando...' };
  }
  const verb = String(payload.verb || '').toUpperCase();
  if (!VERBS[verb]) {
    return { ok: false, error: 'Verbo não permitido.' };
  }
  const targetId = String(payload.targetId || '').trim();
  const target = state.entities?.[targetId];
  if (!target || target.hp <= 0) {
    return { ok: false, error: 'Alvo indisponível na sala atual.' };
  }
  const player = state.players?.find(p => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Jogador não registrado nesta sala.' };
  }
  return { ok: true, data: { act: state.act, turn: state.totalTurns, targetId, verb } };
}

export function translatePeerError(err) {
  const type = typeof err === 'string' ? err : err?.type || '';
  if (type === 'peer-unavailable') {
    return 'Sala não encontrada na TV. Confira o código de 4 dígitos.';
  }
  if (type === 'network') {
    return 'Sem conexão com o servidor da sala. Verifique sua internet.';
  }
  if (type === 'disconnected') {
    return 'Conexão perdida com a TV. Toque em Tentar Reconectar.';
  }
  if (type === 'unavailable-id') {
    return 'Este código já está em uso. Gerando uma nova sala...';
  }
  if (type === 'webrtc') {
    return 'Falha na conexão direta com a TV. Tente novamente na mesma rede.';
  }
  return 'Não foi possível conectar agora. Tente novamente.';
}

export function buildWelcomeMessage(state, player) {
  return {
    type: 'welcome',
    payload: {
      playerId: player.id,
      name: player.name,
      roleId: player.roleId,
      takenRoles: state.players.map(p => p.roleId),
      phase: state.phase
    }
  };
}

export function buildLobbyDelta(state) {
  return {
    type: 'lobby_delta',
    payload: {
      seed: state.seed,
      players: state.players.map(p => ({
        name: p.name,
        roleId: p.roleId,
        isBot: Boolean(p.isBot),
        connected: Boolean(p.connected)
      })),
      canStart: state.players.length >= 1
    }
  };
}

export function buildTurnPrompt(state, playerId) {
  const view = getPlayerView(state, playerId);
  if (!view) return null;
  return {
    type: 'turn_prompt',
    payload: view
  };
}

export function buildActionAck(act, turn, targetId, verb) {
  return {
    type: 'action_ack',
    payload: {
      act,
      turn,
      locked: true,
      targetId,
      verb
    }
  };
}

export function buildTurnSummary(state, playerId, narration = '') {
  const view = getPlayerView(state, playerId);
  if (!view) return null;
  const payload = {
    act: state.act,
    turn: state.totalTurns,
    hp: view.hp,
    maxHp: view.maxHp,
    tags: view.tags,
    narration: narration || state.lastNarration || '',
    phase: state.phase
  };
  if (state.phase === 'EPILOGUE' && state.epilogue) {
    payload.epilogue = {
      defeated: state.epilogue.defeated,
      episodeTitle: state.epilogue.episodeTitle,
      teaser: state.epilogue.teaser,
      secretDone: view.secretDone
    };
  }
  return {
    type: 'turn_summary',
    payload
  };
}

export function buildHostError(code, message) {
  return {
    type: 'host_error',
    payload: {
      code: String(code || 'ERROR'),
      message: String(message || 'Erro inesperado na sala.')
    }
  };
}
