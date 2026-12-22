// Tallgarden — Máquina de Estados Pura, Event Bus de Tags e Diretor Emergente (zero DOM)
import {
  HERO_MOVE_RANGE,
  MAX_PLAYERS,
  MAX_TURNS_PER_ACT,
  ROLE_ORDER,
  ROLES,
  TOTAL_ACTS,
  VERBS,
  VERB_LIST,
  BOT_NAMES,
  assignUniqueEpithets,
  clampNarration,
  formatActTransitionNarration,
  formatChainNarration,
  formatCritFailNarration,
  formatDirectorCollapseNarration,
  formatDirectorEscalationNarration,
  formatDirectorProvocation,
  formatOpeningNarration,
  formatTabooNarration,
  translateWorldMemoryMark
} from './js/data.js';
import {
  createRng,
  deriveNextSeed,
  findPath,
  generateEpisode,
  generateRoom,
  generateSecretObjectives,
  getRoleTemplate,
  normalizeSeed
} from './js/procgen.js';

function addTag(entity, tag) {
  if (!entity || !tag) return false;
  if (!Array.isArray(entity.tags)) entity.tags = [];
  if (entity.tags.includes(tag)) return false;
  entity.tags.push(tag);
  return true;
}

function removeTag(entity, tag) {
  if (!entity || !Array.isArray(entity.tags)) return false;
  const idx = entity.tags.indexOf(tag);
  if (idx === -1) return false;
  entity.tags.splice(idx, 1);
  return true;
}

function hasTag(entity, tag) {
  return Boolean(entity && Array.isArray(entity.tags) && entity.tags.includes(tag));
}

function recordMemory(state, mark) {
  if (!mark) return;
  if (!state.worldMemory.includes(mark)) {
    state.worldMemory.push(mark);
  }
}

function nextRoll(state) {
  state.rngCounter += 1;
  const rng = createRng((state.seed * 7919 + state.rngCounter * 104729) >>> 0);
  return rng;
}

function rollD20(state) {
  return nextRoll(state).int(1, 20);
}

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function isEntityVisible(state, ent) {
  if (!ent) return false;
  if (ent.kind === 'hero' || hasTag(ent, 'penumbra_porta') || hasTag(ent, 'saida')) return true;
  if (!ent.zoneId || ent.zoneId === 'z_main') return true;
  const zones = state?.room?.zones;
  if (!Array.isArray(zones)) return true;
  const z = zones.find(item => item.id === ent.zoneId);
  return !z || Boolean(z.revealed);
}

export function revealZone(state, zoneId, actorName = '') {
  if (!state?.room?.zones || !zoneId) return false;
  const zone = state.room.zones.find(z => z.id === zoneId);
  if (!zone || zone.revealed) return false;
  zone.revealed = true;
  emit(state, { type: 'ZONE_REVEAL', zoneId: zone.id, zoneName: zone.name });
  const prefix = actorName ? `${actorName} abriu ` : 'A penumbra cede em ';
  emit(state, {
    type: 'NARRATION',
    text: clampNarration(`${prefix}${zone.name}: o cômodo oculto se revela!`)
  });
  return true;
}

function getLivingEntities(state, kind = null, opts = {}) {
  const visibleOnly = Boolean(opts.visibleOnly);
  return Object.values(state.entities).filter(e => {
    if (!e || e.hp <= 0) return false;
    if (kind && e.kind !== kind) return false;
    if (visibleOnly && !isEntityVisible(state, e)) return false;
    return true;
  });
}

function isTileWalkable(state, x, y, ignoreId = null) {
  if (!state.room) return false;
  if (x < 0 || y < 0 || x >= state.room.width || y >= state.room.height) return false;
  const tile = state.room.tiles[y]?.[x];
  if (tile === 'wall' || tile === 'water') return false;
  for (const ent of Object.values(state.entities)) {
    if (!ent || ent.hp <= 0 || ent.id === ignoreId) continue;
    if (ent.blocks && !hasTag(ent, 'quebrado') && !hasTag(ent, 'saida') && ent.x === x && ent.y === y) {
      return false;
    }
  }
  return true;
}

function findAdjacentFreeTile(state, target, from) {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  let best = null;
  let bestDist = Infinity;
  for (const [dx, dy] of dirs) {
    const nx = target.x + dx;
    const ny = target.y + dy;
    if (!isTileWalkable(state, nx, ny)) continue;
    const d = dist({ x: nx, y: ny }, from);
    if (d < bestDist) {
      bestDist = d;
      best = { x: nx, y: ny };
    }
  }
  return best;
}

function findAdjacentOccupiedEntity(state, center, excludeIds = []) {
  const excluded = new Set(excludeIds);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  for (const [dx, dy] of dirs) {
    const nx = center.x + dx;
    const ny = center.y + dy;
    const found = Object.values(state.entities).find(
      e => e && e.hp > 0 && !excluded.has(e.id) && e.x === nx && e.y === ny
    );
    if (found) return found;
  }
  // Fallback: entidade mais próxima que não seja excluída
  return getLivingEntities(state)
    .filter(e => !excluded.has(e.id) && e.kind !== 'hero')
    .sort((a, b) => dist(a, center) - dist(b, center))[0] || null;
}

export function createGameState(seed = 7402, chronicle = null) {
  const cleanSeed = normalizeSeed(seed);
  return {
    seed: cleanSeed,
    rngCounter: 0,
    phase: 'LANDING', // LANDING | LOBBY | INTRO | PLANNING | RESOLVING | EPILOGUE
    act: 1,
    turnInAct: 1,
    totalTurns: 1,
    tension: 0,
    episode: null,
    chronicle: chronicle ? { ...chronicle } : null,
    worldMemory: [],
    room: null,
    players: [],
    entities: {},
    pendingActions: {},
    turnEvents: [],
    lastNarration: '',
    history: [],
    actExitUsed: false,
    actObjectiveDone: false,
    turnNoiseCount: 0,
    actTabooCount: 0,
    directorFlags: { t30: false, t65: false, t90: false },
    statsTracker: {
      interrogatedPeacefully: new Set(),
      tagsApplied: new Set(),
      envKnockouts: new Set(),
      secretsExamined: new Set(),
      alliesSaved: new Set(),
      tabooViolated: false,
      critFails: {},
      firesStarted: {}
    },
    epilogue: null
  };
}

function getNextFreeRole(state, preferred = null) {
  const taken = new Set(state.players.map(p => p.roleId));
  if (preferred && ROLES[preferred] && !taken.has(preferred)) {
    return preferred;
  }
  return ROLE_ORDER.find(r => !taken.has(r)) || null;
}

export function addPlayer(state, payload = {}) {
  if (!state || state.players.length >= MAX_PLAYERS) {
    return { ok: false, error: 'Sala cheia (máximo 4 jogadores).' };
  }
  const cleanName = String(payload.name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
  if (!cleanName) {
    return { ok: false, error: 'Informe um nome válido.' };
  }
  const dup = state.players.find(p => p.name.toLowerCase() === cleanName.toLowerCase());
  if (dup) {
    if (!dup.connected && !dup.isBot) {
      return reconnectPlayerByName(state, { id: payload.id || dup.id, name: cleanName });
    }
    return { ok: false, error: 'Já existe um jogador com esse nome na sala.' };
  }
  const roleId = getNextFreeRole(state, payload.roleId || null);
  if (!roleId) {
    return { ok: false, error: 'Todos os arquétipos já estão ocupados.' };
  }

  const player = {
    id: payload.id || `p_${state.players.length + 1}_${Date.now()}`,
    name: cleanName,
    roleId,
    isBot: Boolean(payload.isBot),
    connected: true,
    entityId: `hero_${roleId}`,
    secret: null,
    secretDone: false
  };
  state.players.push(player);
  return { ok: true, player };
}

export function removePlayer(state, playerId) {
  const idx = state.players.findIndex(p => p.id === playerId);
  if (idx === -1) return false;
  if (state.phase === 'LOBBY' || state.phase === 'LANDING') {
    state.players.splice(idx, 1);
    return true;
  }
  state.players[idx].connected = false;
  return true;
}

export function reconnectPlayerByName(state, { id, name }) {
  const cleanName = String(name || '').trim().toLowerCase();
  const player = state.players.find(p => !p.isBot && p.name.toLowerCase() === cleanName);
  if (!player) {
    return { ok: false, error: 'Nenhum jogador desconectado com esse nome.' };
  }
  const oldId = player.id;
  if (id) player.id = id;
  player.connected = true;
  if (oldId && oldId !== player.id && state.pendingActions[oldId]) {
    state.pendingActions[player.id] = state.pendingActions[oldId];
    delete state.pendingActions[oldId];
  }
  return { ok: true, player, reconnected: true };
}

export function fillWithBots(state) {
  let idx = 0;
  while (state.players.length < MAX_PLAYERS && idx < BOT_NAMES.length) {
    const baseName = BOT_NAMES[idx];
    idx += 1;
    const exists = state.players.some(p => p.name.toLowerCase() === baseName.toLowerCase());
    const name = exists ? `${baseName} Bot` : baseName;
    const res = addPlayer(state, {
      id: `bot_${state.players.length + 1}`,
      name,
      isBot: true
    });
    if (!res.ok) break;
  }
  return state.players;
}

function spawnHeroesIntoAct(state, prevHeroSnapshots = null) {
  const spawns = state.room.heroSpawns || [];
  state.players.forEach((p, idx) => {
    const tmpl = getRoleTemplate(p.roleId);
    const prev = prevHeroSnapshots?.[p.entityId];
    const spawn = spawns[idx] || { x: 1 + (idx % 3), y: Math.max(1, state.room.height - 2) };
    const hp = prev ? Math.max(4, Math.min(tmpl.maxHp, prev.hp + 2)) : tmpl.maxHp;
    const persistentTags = prev
      ? prev.tags.filter(t => ['molhado', 'fogo'].includes(t))
      : [];
    state.entities[p.entityId] = {
      id: p.entityId,
      name: `${p.name} (${tmpl.name})`,
      shortName: p.name,
      roleId: p.roleId,
      kind: 'hero',
      sprite: tmpl.sprite,
      x: spawn.x,
      y: spawn.y,
      hp,
      maxHp: tmpl.maxHp,
      blocks: true,
      tags: [...persistentTags],
      equipTags: [...tmpl.equipTags],
      stats: { ...tmpl.stats }
    };
  });
}

function loadAct(state, actNumber, prevHeroSnapshots = null) {
  state.act = actNumber;
  state.turnInAct = 1;
  state.actExitUsed = false;
  state.actObjectiveDone = false;
  state.turnNoiseCount = 0;
  state.actTabooCount = 0;
  state.pendingActions = {};
  state.directorFlags = { t30: false, t65: false, t90: false };

  const biomeId = state.episode.biomes[(actNumber - 1) % state.episode.biomes.length];
  const partyRoles = state.players.map(p => p.roleId);
  const { room, entities } = generateRoom(
    state.seed,
    biomeId,
    actNumber,
    state.worldMemory,
    partyRoles,
    state.chronicle,
    state.episode
  );
  state.room = room;
  state.entities = entities;
  spawnHeroesIntoAct(state, prevHeroSnapshots);

  // Tensão inicial calibrada por gancho ou memória (evitando saturar 100% em atos comuns)
  if (actNumber === 1) {
    state.tension = state.episode.hook === 'IN_MEDIA_RES' ? 22 : 8;
  } else {
    state.tension = room.smoky ? 18 : 10;
  }
}

export function startMatch(state) {
  if (state.players.length === 0) {
    fillWithBots(state);
  }
  state.rngCounter = 0;
  state.totalTurns = 1;
  state.worldMemory = [];
  state.history = [];
  state.turnEvents = [];
  state.epilogue = null;
  state.statsTracker = {
    interrogatedPeacefully: new Set(),
    tagsApplied: new Set(),
    envKnockouts: new Set(),
    secretsExamined: new Set(),
    alliesSaved: new Set(),
    tabooViolated: false,
    critFails: {},
    firesStarted: {}
  };

  state.episode = generateEpisode(state.seed, state.chronicle);
  loadAct(state, 1, null);

  const secretRng = createRng((state.seed ^ 0x9913) >>> 0);
  const secrets = generateSecretObjectives(secretRng, state.players, state.episode, state.entities);
  for (const s of secrets) {
    const player = state.players.find(p => p.id === s.playerId);
    if (player) {
      player.secret = s;
      player.secretDone = false;
    }
  }

  state.phase = 'INTRO';
  state.lastNarration = formatOpeningNarration(
    state.episode.hookText,
    state.room.name,
    state.episode.faction
  );
  return state;
}

export function beginPlanning(state) {
  if (state.phase === 'EPILOGUE') return state;
  state.phase = 'PLANNING';
  state.pendingActions = {};
  return state;
}

export function submitAction(state, playerId, { targetId, verb }) {
  if (state.phase !== 'PLANNING') {
    return { ok: false, error: 'Aguarde a fase de planejamento.' };
  }
  const player = state.players.find(p => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Jogador não encontrado.' };
  }
  if (!VERBS[verb]) {
    return { ok: false, error: 'Verbo inválido.' };
  }
  const target = state.entities[targetId];
  if (!target || target.hp <= 0 || !isEntityVisible(state, target)) {
    return { ok: false, error: 'Alvo indisponível na sala atual.' };
  }
  state.pendingActions[playerId] = { targetId, verb };
  return { ok: true, action: state.pendingActions[playerId] };
}

export function allActionsReady(state) {
  const activeHumans = state.players.filter(p => !p.isBot && p.connected);
  if (activeHumans.length === 0) return true;
  return activeHumans.every(p => Boolean(state.pendingActions[p.id]));
}

export function chooseBotAction(state, player) {
  const hero = state.entities[player.entityId];
  const entities = getLivingEntities(state, null, { visibleOnly: true });
  const hostiles = entities.filter(e => e.kind === 'npc' && hasTag(e, 'hostil'));
  const npcs = entities.filter(e => e.kind === 'npc');
  const exit = state.entities[state.room?.exitId];
  const secrets = entities.filter(e => e.kind === 'object' && (hasTag(e, 'segredo') || hasTag(e, 'trancada')));
  const alcoholProps = entities.filter(e => e.kind === 'object' && (hasTag(e, 'alcool') || hasTag(e, 'inflamavel')));
  const coverProps = entities.filter(e => e.kind === 'object' && hasTag(e, 'cobertura'));
  const injuredAlly = entities.find(e => e.kind === 'hero' && e.hp > 0 && e.hp <= Math.ceil(e.maxHp * 0.5));

  if (player.roleId === 'clerigo') {
    if (injuredAlly) return { targetId: injuredAlly.id, verb: 'USAR' };
    if (hostiles.length > 0) return { targetId: hostiles[0].id, verb: 'FALAR' };
    if (npcs.length > 0) return { targetId: npcs[0].id, verb: 'FALAR' };
  }

  if (player.roleId === 'mago') {
    if (hostiles.length > 0 && alcoholProps.length > 0) {
      return { targetId: alcoholProps[0].id, verb: 'ARREMESSAR' };
    }
    if (hostiles.length > 0) return { targetId: hostiles[0].id, verb: 'ATACAR' };
    if (secrets.length > 0) return { targetId: secrets[0].id, verb: 'USAR' };
  }

  if (player.roleId === 'ladra') {
    if (hero && !hasTag(hero, 'oculto') && hostiles.length > 0 && coverProps.length > 0) {
      return { targetId: coverProps[0].id, verb: 'ESCONDER' };
    }
    if (secrets.length > 0) return { targetId: secrets[0].id, verb: 'USAR' };
    if (hostiles.length > 0) return { targetId: hostiles[0].id, verb: 'ARREMESSAR' };
  }

  // Guerreiro e fallback geral
  if (hostiles.length > 0) {
    const nearHazard = hostiles.find(h => {
      const nearWater = state.room?.tiles[h.y + 1]?.[h.x] === 'water' || state.room?.tiles[h.y]?.[h.x + 1] === 'water';
      return nearWater;
    });
    if (nearHazard) return { targetId: nearHazard.id, verb: 'EMPURRAR' };
    return { targetId: hostiles[0].id, verb: 'ATACAR' };
  }

  const informant = npcs.find(n => hasTag(n, 'informante'));
  if (informant && state.turnInAct <= 2) {
    return { targetId: informant.id, verb: 'FALAR' };
  }
  if (exit && exit.hp > 0) {
    return { targetId: exit.id, verb: 'USAR' };
  }
  const fallback = entities.find(e => e.id !== player.entityId) || hero;
  return { targetId: fallback.id, verb: 'USAR' };
}

function emit(state, evt) {
  if (evt?.type === 'NARRATION' && evt.text) {
    state.lastNarration = evt.text;
  }
  state.turnEvents.push(evt);
}

function addTension(state, amount) {
  state.tension = Math.max(0, Math.min(100, state.tension + amount));
}

function triggerTaboo(state, tag, actorPlayerId = null) {
  if (!state.episode || state.episode.taboo !== tag) return;
  const factionPresent = getLivingEntities(state, 'npc').some(n => n.faction === state.episode.faction);
  if (!factionPresent) return;

  state.actTabooCount = (state.actTabooCount || 0) + 1;
  addTension(state, state.actTabooCount === 1 ? 18 : 10);
  state.statsTracker.tabooViolated = true;
  recordMemory(state, 'tabu_violado');
  for (const npc of getLivingEntities(state, 'npc')) {
    if (npc.faction === state.episode.faction && addTag(npc, 'hostil')) {
      emit(state, { type: 'TAG_ADD', entityId: npc.id, tag: 'hostil' });
    }
  }
  emit(state, { type: 'TABOO_ALERT', faction: state.episode.faction, tag });
  const text = formatTabooNarration(tag, state.episode.faction);
  state.lastNarration = text;
  emit(state, { type: 'NARRATION', text });
  if (actorPlayerId && tag === 'fogo') {
    state.statsTracker.firesStarted[actorPlayerId] = (state.statsTracker.firesStarted[actorPlayerId] || 0) + 1;
  }
}

function triggerNoise(state, actorPlayerId = null) {
  state.turnNoiseCount = (state.turnNoiseCount || 0) + 1;
  addTension(state, state.turnNoiseCount === 1 ? 8 : 3);
  triggerTaboo(state, 'barulho', actorPlayerId);

  const exit = state.entities[state.room?.exitId];
  for (const npc of getLivingEntities(state, 'npc')) {
    if (hasTag(npc, 'covarde') && !hasTag(npc, 'hostil')) {
      if (exit) {
        const path = findPath(state.room, state.entities, npc, exit, {
          allowGoalBlocked: true,
          ignoreEntityIds: [npc.id]
        });
        if (path && path.length > 1) {
          let stepIdx = Math.min(2, path.length - 1);
          let dest = path[stepIdx];
          if (state.room.tiles[dest.y]?.[dest.x] === 'water' && dist(dest, exit) > 0 && stepIdx > 1) {
            stepIdx -= 1;
            dest = path[stepIdx];
          }
          npc.x = dest.x;
          npc.y = dest.y;
          emit(state, { type: 'MOVE', entityId: npc.id, path: path.slice(0, stepIdx + 1) });
          if (dist(npc, exit) <= 1) {
            npc.hp = 0;
            npc.blocks = false;
            recordMemory(state, 'covarde_fugiu');
            emit(state, { type: 'NARRATION', text: clampNarration(`${npc.name} fugiu pela saída em pânico!`) });
          }
        }
      }
    } else if (hasTag(npc, 'briguento')) {
      if (addTag(npc, 'hostil')) {
        emit(state, { type: 'TAG_ADD', entityId: npc.id, tag: 'hostil' });
      }
    }
  }
}

function damageEntity(state, target, amount, cause = 'direct', actorPlayerId = null) {
  if (!target || target.hp <= 0 || amount <= 0) return;
  target.hp = Math.max(0, target.hp - amount);
  emit(state, { type: 'DAMAGE', entityId: target.id, amount, hp: target.hp });

  if (target.hp <= 0) {
    target.blocks = false;
    if (target.kind === 'npc' && cause !== 'direct' && actorPlayerId) {
      state.statsTracker.envKnockouts.add(actorPlayerId);
    }
    if (target.kind === 'object' && hasTag(target, 'fragil')) {
      breakFragileObject(state, target, actorPlayerId);
    }
  }
}

function breakFragileObject(state, target, actorPlayerId = null) {
  if (hasTag(target, 'quebrado')) return;
  addTag(target, 'quebrado');
  target.blocks = false;
  emit(state, { type: 'BREAK', entityId: target.id });
  emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'quebrado' });

  if (hasTag(target, 'penumbra_porta') && target.targetZoneId) {
    removeTag(target, 'trancada');
    revealZone(state, target.targetZoneId, 'O impacto');
  }

  if (hasTag(target, 'alcool')) {
    addTag(target, 'escorregadio');
    emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'escorregadio' });
    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${target.name} estilhaçou: poça escorregadia de álcool!`)
    });
  }
  triggerNoise(state, actorPlayerId);
}

function triggerExplosion(state, center, originName, actorPlayerId = null) {
  emit(state, { type: 'EXPLOSION', x: center.x, y: center.y, radius: 1 });
  recordMemory(state, `incendio_ato_${state.act}`);
  if (actorPlayerId) {
    state.statsTracker.firesStarted[actorPlayerId] = (state.statsTracker.firesStarted[actorPlayerId] || 0) + 1;
  }

  for (const ent of getLivingEntities(state)) {
    if (dist(ent, center) <= 1) {
      damageEntity(state, ent, 6, 'explosion', actorPlayerId);
      if (ent.hp > 0 && addTag(ent, 'fogo')) {
        emit(state, { type: 'TAG_ADD', entityId: ent.id, tag: 'fogo' });
        state.statsTracker.tagsApplied.add(`${actorPlayerId || 'env'}:fogo`);
      }
      if (ent.kind === 'object' && hasTag(ent, 'fragil')) {
        breakFragileObject(state, ent, actorPlayerId);
      }
    }
  }
  const text = formatChainNarration(originName, center.name || 'álcool', state.room.name);
  state.lastNarration = text;
  emit(state, { type: 'NARRATION', text });
  triggerNoise(state, actorPlayerId);
  triggerTaboo(state, 'fogo', actorPlayerId);
}

export function applyTagReaction(state, target, incomingTag, originName = 'Ação', actorPlayerId = null) {
  if (!target || !incomingTag) return;

  if (actorPlayerId) {
    state.statsTracker.tagsApplied.add(`${actorPlayerId}:${incomingTag}`);
  }
  triggerTaboo(state, incomingTag, actorPlayerId);

  // fogo + alcool => Explosão em cruz
  if ((incomingTag === 'fogo' && hasTag(target, 'alcool')) || (incomingTag === 'alcool' && hasTag(target, 'fogo'))) {
    triggerExplosion(state, target, originName, actorPlayerId);
    return;
  }

  // liquido/agua + fogo => Apaga fogo
  if ((incomingTag === 'liquido' || incomingTag === 'agua') && hasTag(target, 'fogo')) {
    removeTag(target, 'fogo');
    emit(state, { type: 'TAG_REMOVE', entityId: target.id, tag: 'fogo' });
    emit(state, { type: 'NARRATION', text: clampNarration(`Vapor sobe: chamas em ${target.name} apagadas.`) });
    return;
  }

  // fogo + inflamavel => Pega fogo
  if (incomingTag === 'fogo' && (hasTag(target, 'inflamavel') || target.kind !== 'object')) {
    if (addTag(target, 'fogo')) {
      emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'fogo' });
    }
    return;
  }

  // impacto + fragil
  if (incomingTag === 'impacto' && hasTag(target, 'fragil') && target.hp <= 0) {
    breakFragileObject(state, target, actorPlayerId);
    return;
  }

  if (addTag(target, incomingTag)) {
    emit(state, { type: 'TAG_ADD', entityId: target.id, tag: incomingTag });
  }
}

function moveActorToward(state, actor, target, maxSteps = HERO_MOVE_RANGE) {
  if (!actor || !target || dist(actor, target) <= 1) return { slipped: false };
  const dest = findAdjacentFreeTile(state, target, actor);
  if (!dest) return { slipped: false };
  const path = findPath(state.room, state.entities, actor, dest, {
    allowGoalBlocked: false,
    ignoreEntityIds: [actor.id]
  });
  if (!path || path.length <= 1) return { slipped: false };

  const clipped = path.slice(0, Math.min(path.length, maxSteps + 1));
  const finalStep = clipped[clipped.length - 1];
  actor.x = finalStep.x;
  actor.y = finalStep.y;
  emit(state, { type: 'MOVE', entityId: actor.id, path: clipped });
  const enteredZone = state.room?.zoneGrid?.[actor.y]?.[actor.x];
  if (enteredZone && enteredZone !== 'z_main') {
    revealZone(state, enteredZone, actor.shortName || actor.name);
  }

  // Checa movimento sobre escorregadio
  const puddle = Object.values(state.entities).find(
    e => hasTag(e, 'escorregadio') && clipped.some(step => step.x === e.x && step.y === e.y)
  );
  if (puddle) {
    const roll = rollD20(state);
    const mod = actor.stats?.DES || 0;
    const total = roll + mod;
    if (total < 11) {
      damageEntity(state, actor, 1, 'slip');
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} escorregou na poça e caiu!`)
      });
      return { slipped: true };
    }
  }
  return { slipped: false };
}

function resolveSingleHeroAction(state, entry, flankTargets) {
  const { player, action } = entry;
  const actor = state.entities[player.entityId];
  const target = state.entities[action.targetId];
  if (!actor || actor.hp <= 0 || !target || target.hp <= 0) return;

  const verbDef = VERBS[action.verb];
  if (!verbDef) return;

  // Movimento prévio generoso (até HERO_MOVE_RANGE = 6 tiles) para ações corpo-a-corpo
  if (['ATACAR', 'EMPURRAR', 'USAR', 'FALAR'].includes(verbDef.id) && target.id !== actor.id) {
    const moveRes = moveActorToward(state, actor, target, HERO_MOVE_RANGE);
    if (moveRes.slipped) return;
  }

  // Checa se alvo está oculto ou ator está oculto
  let bonus = 0;
  if (hasTag(actor, 'oculto')) {
    bonus += 3;
    removeTag(actor, 'oculto');
    emit(state, { type: 'TAG_REMOVE', entityId: actor.id, tag: 'oculto' });
  }
  if ((verbDef.id === 'ATACAR' || verbDef.id === 'EMPURRAR') && flankTargets.has(target.id)) {
    bonus += 2;
  }
  if (state.chronicle?.relics?.length > 0 && verbDef.id === 'USAR') {
    bonus += 1;
  }

  const d20 = rollD20(state);
  const attrMod = actor.stats?.[verbDef.attr] || 0;
  const total = d20 + attrMod + bonus;
  const isCritSuccess = d20 === 20;
  const isCritFail = d20 === 1;
  const success = isCritSuccess || (!isCritFail && total >= verbDef.dc);
  const outcome = isCritSuccess
    ? 'CRIT_SUCCESS'
    : isCritFail
      ? 'CRIT_FAIL'
      : success
        ? 'SUCCESS'
        : 'FAIL';

  emit(state, {
    type: 'ROLL_D20',
    actorId: actor.id,
    targetId: target.id,
    actorName: actor.shortName || actor.name,
    verb: verbDef.id,
    targetName: target.name,
    roll: d20,
    mod: attrMod + bonus,
    dc: verbDef.dc,
    outcome
  });

  // Falha Crítica Física
  if (isCritFail) {
    addTension(state, 5);
    state.statsTracker.critFails[player.id] = (state.statsTracker.critFails[player.id] || 0) + 1;

    if (verbDef.id === 'ATACAR' || verbDef.id === 'ARREMESSAR') {
      const victim = findAdjacentOccupiedEntity(state, target, [actor.id, target.id]);
      if (victim) {
        emit(state, { type: 'BUMP', actorId: actor.id, targetId: victim.id });
        damageEntity(state, victim, 3, 'crit_fail', player.id);
        if (victim.kind === 'npc' && victim.hp > 0 && addTag(victim, 'hostil')) {
          emit(state, { type: 'TAG_ADD', entityId: victim.id, tag: 'hostil' });
        }
        const text = formatCritFailNarration(actor.shortName || actor.name, target.name, victim.name);
        state.lastNarration = text;
        emit(state, { type: 'NARRATION', text });
      } else {
        triggerNoise(state, player.id);
      }
    } else if (verbDef.id === 'EMPURRAR') {
      damageEntity(state, actor, 2, 'crit_fail');
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} perdeu o equilíbrio ao empurrar!`)
      });
    } else {
      triggerNoise(state, player.id);
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} fez um estrondo ao tentar ${verbDef.label}.`)
      });
    }
    return;
  }

  // Tabu furtivo
  if (verbDef.id === 'ESCONDER' || actor.equipTags?.includes('furtivo')) {
    if (verbDef.id === 'ESCONDER') triggerTaboo(state, 'furtivo', player.id);
  }

  if (!success) {
    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${actor.shortName || actor.name} falhou ao ${verbDef.label.toLowerCase()} ${target.name}.`)
    });
    return;
  }

  // Resolução de sucesso por verbo
  if (verbDef.id === 'ATACAR') {
    emit(state, { type: 'BUMP', actorId: actor.id, targetId: target.id });
    const baseDmg = Math.max(2, 3 + (actor.stats?.FOR || 0));
    const dmg = isCritSuccess ? baseDmg * 2 : baseDmg;
    damageEntity(state, target, dmg, 'direct', player.id);
    if (target.kind === 'npc' && target.hp > 0 && addTag(target, 'hostil')) {
      emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'hostil' });
    }
    if (isCritSuccess && target.kind === 'object' && hasTag(target, 'fragil')) {
      breakFragileObject(state, target, player.id);
    }
    for (const eqTag of actor.equipTags || []) {
      if (['fogo', 'liquido', 'alcool'].includes(eqTag)) {
        applyTagReaction(state, target, eqTag, actor.shortName || actor.name, player.id);
      }
    }
    if (hasTag(target, 'chave_ato3') && target.hp <= 0) {
      state.actObjectiveDone = true;
      recordMemory(state, 'elemento_chave_obtido');
    }
    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${actor.shortName || actor.name} acertou ${target.name} (${dmg} dano).`)
    });
    return;
  }

  if (verbDef.id === 'EMPURRAR') {
    emit(state, { type: 'BUMP', actorId: actor.id, targetId: target.id });
    const dx = Math.sign(target.x - actor.x) || 1;
    const dy = Math.sign(target.y - actor.y);
    const steps = isCritSuccess ? 2 : 1;
    for (let s = 0; s < steps; s += 1) {
      const nx = target.x + dx;
      const ny = target.y + dy;
      if (nx < 0 || ny < 0 || nx >= state.room.width || ny >= state.room.height) {
        damageEntity(state, target, 3, 'collision', player.id);
        break;
      }
      const tile = state.room.tiles[ny]?.[nx];
      if (tile === 'water') {
        target.x = nx;
        target.y = ny;
        emit(state, { type: 'MOVE', entityId: target.id, path: [{ x: target.x - dx, y: target.y - dy }, { x: nx, y: ny }] });
        damageEntity(state, target, 4, 'water', player.id);
        applyTagReaction(state, target, 'agua', 'Maré do Cais', player.id);
        addTag(target, 'molhado');
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${target.name} caiu na água gelada!`)
        });
        break;
      }
      if (!isTileWalkable(state, nx, ny, target.id)) {
        damageEntity(state, target, 3, 'collision', player.id);
        if (target.kind === 'object' && hasTag(target, 'fragil')) {
          breakFragileObject(state, target, player.id);
        }
        break;
      }
      const prev = { x: target.x, y: target.y };
      target.x = nx;
      target.y = ny;
      emit(state, { type: 'MOVE', entityId: target.id, path: [prev, { x: nx, y: ny }] });
    }
    if (target.kind === 'npc' && target.hp > 0 && addTag(target, 'hostil')) {
      emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'hostil' });
    }
    return;
  }

  if (verbDef.id === 'ARREMESSAR') {
    const throwTag = actor.equipTags?.find(t => ['fogo', 'liquido', 'alcool'].includes(t))
      || (hasTag(target, 'alcool') ? 'alcool' : 'impacto');
    emit(state, { type: 'PROJECTILE', fromId: actor.id, toId: target.id, tag: throwTag });
    const dmg = isCritSuccess ? 6 : 3;
    damageEntity(state, target, dmg, 'throw', player.id);
    applyTagReaction(state, target, throwTag, actor.shortName || actor.name, player.id);
    if (target.kind === 'npc' && target.hp > 0 && addTag(target, 'hostil')) {
      emit(state, { type: 'TAG_ADD', entityId: target.id, tag: 'hostil' });
    }
    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${actor.shortName || actor.name} arremessou contra ${target.name}.`)
    });
    return;
  }

  if (verbDef.id === 'ESCONDER') {
    if (hasTag(target, 'penumbra_porta') && target.targetZoneId) {
      moveActorToward(state, actor, target, HERO_MOVE_RANGE);
      state.statsTracker.secretsExamined.add(player.id);
      revealZone(state, target.targetZoneId, actor.shortName || actor.name);
      if (addTag(actor, 'oculto')) {
        emit(state, { type: 'TAG_ADD', entityId: actor.id, tag: 'oculto' });
      }
      return;
    }
    const cover = getLivingEntities(state, 'object', { visibleOnly: true })
      .filter(o => hasTag(o, 'cobertura'))
      .sort((a, b) => dist(a, actor) - dist(b, actor))[0];
    if (cover) {
      moveActorToward(state, actor, cover, HERO_MOVE_RANGE);
    }
    if (addTag(actor, 'oculto')) {
      emit(state, { type: 'TAG_ADD', entityId: actor.id, tag: 'oculto' });
    }
    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${actor.shortName || actor.name} sumiu nas sombras (+3 próximo turno).`)
    });
    return;
  }

  if (verbDef.id === 'FALAR') {
    if (target.kind === 'npc') {
      if (hasTag(target, 'hostil') && (hasTag(target, 'briguento') || hasTag(target, 'ganancioso') || isCritSuccess)) {
        removeTag(target, 'hostil');
        emit(state, { type: 'TAG_REMOVE', entityId: target.id, tag: 'hostil' });
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${actor.shortName || actor.name} acalmou ${target.name}.`)
        });
      } else if (hasTag(target, 'informante') || hasTag(target, 'refem')) {
        state.statsTracker.interrogatedPeacefully.add(player.id);
        recordMemory(state, 'informante_ajudado');
        const exit = state.entities[state.room?.exitId];
        if (exit && hasTag(exit, 'trancada')) {
          removeTag(exit, 'trancada');
          emit(state, { type: 'TAG_REMOVE', entityId: exit.id, tag: 'trancada' });
        }
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${target.name} revelou a rota e destrancou a saída.`)
        });
      } else {
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${actor.shortName || actor.name} distraiu ${target.name} na conversa.`)
        });
      }
    } else {
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} chamou atenção perto de ${target.name}.`)
      });
    }
    return;
  }

  if (verbDef.id === 'USAR') {
    // Cura em aliado (Clérigo ou objeto com cura)
    if (target.kind === 'hero' && (actor.equipTags?.includes('cura') || hasTag(target, 'cura'))) {
      const wasLow = target.hp <= Math.ceil(target.maxHp * 0.5);
      const healAmt = isCritSuccess ? 7 : 4;
      target.hp = Math.min(target.maxHp, target.hp + healAmt);
      emit(state, { type: 'HEAL', entityId: target.id, amount: healAmt, hp: target.hp });
      if (wasLow) state.statsTracker.alliesSaved.add(player.id);
      if (hasTag(target, 'fogo')) {
        applyTagReaction(state, target, 'liquido', actor.shortName || actor.name, player.id);
      }
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} curou ${target.shortName || target.name} (+${healAmt} PV).`)
      });
      return;
    }

    // Abrir porta de Penumbra (destranca, libera passagem e revela cômodo fechado!)
    if (hasTag(target, 'penumbra_porta')) {
      removeTag(target, 'trancada');
      addTag(target, 'aberta');
      target.blocks = false;
      emit(state, { type: 'TAG_REMOVE', entityId: target.id, tag: 'trancada' });
      state.statsTracker.secretsExamined.add(player.id);
      const revealed = revealZone(state, target.targetZoneId, actor.shortName || actor.name);
      if (!revealed) {
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${actor.shortName || actor.name} abriu ${target.name}.`)
        });
      }
      return;
    }

    // Destrancar saída ou objeto trancado
    if (hasTag(target, 'trancada')) {
      removeTag(target, 'trancada');
      emit(state, { type: 'TAG_REMOVE', entityId: target.id, tag: 'trancada' });
      state.statsTracker.secretsExamined.add(player.id);
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} destrancou ${target.name}!`)
      });
      return;
    }

    // Ativar saída destrancada
    if (hasTag(target, 'saida')) {
      state.actExitUsed = true;
      emit(state, { type: 'BANNER', text: `SAÍDA ABERTA: ${target.name.toUpperCase()}` });
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} guiou o grupo até ${target.name}.`)
      });
      return;
    }

    // Investigar segredo / elemento-chave
    if (hasTag(target, 'segredo') || hasTag(target, 'chave_ato3')) {
      state.statsTracker.secretsExamined.add(player.id);
      if (hasTag(target, 'chave_ato3')) {
        state.actObjectiveDone = true;
        recordMemory(state, 'elemento_chave_obtido');
      } else {
        recordMemory(state, `pista_ato_${state.act}`);
      }
      emit(state, {
        type: 'NARRATION',
        text: clampNarration(`${actor.shortName || actor.name} decifrou ${target.name}.`)
      });
      return;
    }

    // Aplicar tag de equipamento no objeto (ex: Mago acendendo barril)
    const eqTag = actor.equipTags?.find(t => ['fogo', 'liquido'].includes(t));
    if (eqTag) {
      applyTagReaction(state, target, eqTag, actor.shortName || actor.name, player.id);
      return;
    }

    emit(state, {
      type: 'NARRATION',
      text: clampNarration(`${actor.shortName || actor.name} manipulou ${target.name}.`)
    });
  }
}

function resolveEnvironmentAndNpcs(state) {
  // 3. Propagação ambiental: fogo contínuo e alastramento
  const burning = getLivingEntities(state).filter(e => hasTag(e, 'fogo') && !hasTag(e, 'luz'));
  for (const ent of burning) {
    damageEntity(state, ent, 2, 'fire');
    for (const other of getLivingEntities(state)) {
      if (other.id !== ent.id && dist(other, ent) <= 1 && (hasTag(other, 'inflamavel') || hasTag(other, 'alcool'))) {
        applyTagReaction(state, other, 'fogo', ent.name);
      }
    }
  }

  // 4. Reação dos NPCs hostis
  const livingHeroes = getLivingEntities(state, 'hero').filter(h => !hasTag(h, 'oculto'));
  const fallbackHeroes = livingHeroes.length > 0 ? livingHeroes : getLivingEntities(state, 'hero');

  for (const npc of getLivingEntities(state, 'npc', { visibleOnly: true })) {
    if (!hasTag(npc, 'hostil') || fallbackHeroes.length === 0) continue;
    const targetHero = fallbackHeroes.sort((a, b) => dist(a, npc) - dist(b, npc))[0];
    if (!targetHero) continue;

    moveActorToward(state, npc, targetHero, 2);
    if (dist(npc, targetHero) <= 2) {
      const roll = rollD20(state);
      const total = roll + (npc.stats?.FOR || 1);
      if (total >= 11) {
        emit(state, { type: 'BUMP', actorId: npc.id, targetId: targetHero.id });
        const dmg = roll === 20 ? 5 : 3;
        damageEntity(state, targetHero, dmg, 'npc');
        emit(state, {
          type: 'NARRATION',
          text: clampNarration(`${npc.name} golpeou ${targetHero.shortName || targetHero.name} (-${dmg} PV).`)
        });
      }
    }
  }
}

function findReinforcementSpawnTile(state) {
  const room = state.room;
  if (!room) return { x: 2, y: 2 };
  const occupied = new Set(
    getLivingEntities(state).map(e => `${e.x},${e.y}`)
  );
  const exitGoal = room.exitApproach || state.entities[room.exitId] || { x: room.width - 2, y: 1 };
  let best = null;
  let bestScore = Infinity;

  for (let y = 1; y < room.height - 1; y += 1) {
    for (let x = 1; x < room.width - 1; x += 1) {
      if (room.zoneGrid?.[y]?.[x] && room.zoneGrid[y][x] !== 'z_main') continue;
      if (!isTileWalkable(state, x, y)) continue;
      if (occupied.has(`${x},${y}`)) continue;
      const d = dist({ x, y }, exitGoal);
      if (d >= 1 && d < bestScore) {
        bestScore = d;
        best = { x, y };
      }
    }
  }
  return best || room.exitApproach || { x: 2, y: 2 };
}

function runTensionDirector(state) {
  addTension(state, 8);

  if (state.tension >= 30 && !state.directorFlags.t30) {
    state.directorFlags.t30 = true;
    const living = getLivingEntities(state, null, { visibleOnly: true });
    const troublemaker = living.find(
      n => n.kind === 'npc' && !hasTag(n, 'hostil') && (hasTag(n, 'briguento') || hasTag(n, 'culpado'))
    ) || living.find(n => n.kind === 'npc' && (hasTag(n, 'briguento') || hasTag(n, 'culpado')));

    if (troublemaker) {
      addTag(troublemaker, 'hostil');
      emit(state, { type: 'TAG_ADD', entityId: troublemaker.id, tag: 'hostil' });
      emit(state, { type: 'BANNER', text: 'TENSÃO 30+: PROVOCAÇÃO!' });
      const provText = formatDirectorProvocation(troublemaker.name, state.room?.biome, living);
      emit(state, { type: 'NARRATION', text: provText });
    } else {
      const fragile = living.find(o => o.kind === 'object' && hasTag(o, 'fragil') && !hasTag(o, 'quebrado'));
      if (fragile) {
        fragile.hp = 0;
        breakFragileObject(state, fragile);
      }
    }
  }

  if (state.tension >= 65 && !state.directorFlags.t65) {
    state.directorFlags.t65 = true;
    emit(state, { type: 'BANNER', text: 'TENSÃO 65+: ESCALADA!' });
    const id = `npc_reforco_a${state.act}`;
    const pos = findReinforcementSpawnTile(state);
    state.entities[id] = {
      id,
      name: `Vigia (${state.episode.faction})`,
      shortNpcName: 'VIG',
      kind: 'npc',
      archetype: state.episode.factionPreferredNpc || 'guarda',
      sprite: `npc_${state.episode.factionPreferredNpc || 'guarda'}`,
      x: pos.x,
      y: pos.y,
      hp: 13,
      maxHp: 13,
      blocks: true,
      tags: ['guardiao', 'hostil'],
      faction: state.episode.faction,
      stats: { FOR: 2, DES: 1, INT: 0, CAR: 0 }
    };
    emit(state, {
      type: 'NARRATION',
      text: formatDirectorEscalationNarration(state.episode.faction, state.room.name)
    });
  }

  if (state.tension >= 90 && !state.directorFlags.t90) {
    state.directorFlags.t90 = true;
    emit(state, { type: 'BANNER', text: 'COLAPSO IMINENTE!' });
    const exit = state.entities[state.room?.exitId];
    if (exit && hasTag(exit, 'trancada')) {
      removeTag(exit, 'trancada');
      emit(state, { type: 'TAG_REMOVE', entityId: exit.id, tag: 'trancada' });
    }
    const targetObj = getLivingEntities(state, 'object', { visibleOnly: true }).find(o => hasTag(o, 'inflamavel') && !hasTag(o, 'fogo'));
    if (targetObj) {
      const hadAlcohol = hasTag(targetObj, 'alcool');
      applyTagReaction(state, targetObj, 'fogo', 'Colapso');
      if (!hadAlcohol) {
        emit(state, {
          type: 'NARRATION',
          text: formatDirectorCollapseNarration(targetObj.name, state.room.name)
        });
      }
    } else {
      emit(state, {
        type: 'NARRATION',
        text: formatDirectorCollapseNarration('', state.room.name)
      });
    }
  }
}

export function resolveTurn(state) {
  state.phase = 'RESOLVING';
  state.turnEvents = [];
  state.turnNoiseCount = 0;

  // Preenche ações para bots e humanos que não confirmaram no timer
  for (const player of state.players) {
    const hero = state.entities[player.entityId];
    if (!hero || hero.hp <= 0) continue;
    if (player.isBot || !state.pendingActions[player.id]) {
      state.pendingActions[player.id] = chooseBotAction(state, player);
    }
  }

  // Monta fila ordenada por prioridade
  const queue = state.players
    .map((player, seatIndex) => ({
      player,
      seatIndex,
      action: state.pendingActions[player.id],
      hero: state.entities[player.entityId]
    }))
    .filter(item => item.action && item.hero && item.hero.hp > 0);

  queue.sort((a, b) => {
    const pa = VERBS[a.action.verb]?.priorityGroup || 2;
    const pb = VERBS[b.action.verb]?.priorityGroup || 2;
    if (pa !== pb) return pa - pb;
    const da = a.hero.stats?.DES || 0;
    const db = b.hero.stats?.DES || 0;
    if (da !== db) return db - da;
    return a.seatIndex - b.seatIndex;
  });

  // Detecta combo [FLANQUEADO]
  const attackCounts = new Map();
  for (const item of queue) {
    if (item.action.verb === 'ATACAR' || item.action.verb === 'EMPURRAR') {
      attackCounts.set(item.action.targetId, (attackCounts.get(item.action.targetId) || 0) + 1);
    }
  }
  const flankTargets = new Set();
  for (const [tid, count] of attackCounts.entries()) {
    if (count >= 2) {
      flankTargets.add(tid);
      const tName = state.entities[tid]?.name || 'ALVO';
      emit(state, { type: 'BANNER', text: `COMBO [FLANQUEADO] EM ${tName.toUpperCase()}!` });
    }
  }

  // Executa ações dos heróis
  for (const entry of queue) {
    resolveSingleHeroAction(state, entry, flankTargets);
  }

  // Propagação ambiental + NPCs + Diretor de Tensão
  resolveEnvironmentAndNpcs(state);
  runTensionDirector(state);

  state.pendingActions = {};
  if (!state.lastNarration) {
    state.lastNarration = clampNarration(`Turno ${state.turnInAct} concluído em ${state.room.name}.`);
  }

  return state.turnEvents;
}

function evaluateSecretsAndBuildEpilogue(state, defeated) {
  for (const player of state.players) {
    const sec = player.secret;
    if (!sec) continue;
    let done = false;
    if (sec.id === 'interrogate_peaceful') {
      done = state.statsTracker.interrogatedPeacefully.has(player.id);
    } else if (sec.id === 'apply_tag') {
      done = state.statsTracker.tagsApplied.has(`${player.id}:${sec.requiredTag}`);
    } else if (sec.id === 'keep_taboo') {
      done = !state.statsTracker.tabooViolated && state.act >= 3;
    } else if (sec.id === 'env_knockout') {
      done = state.statsTracker.envKnockouts.has(player.id);
    } else if (sec.id === 'secret_in_combat') {
      done = state.statsTracker.secretsExamined.has(player.id);
    } else if (sec.id === 'save_ally') {
      done = state.statsTracker.alliesSaved.has(player.id);
    }
    player.secretDone = done;
  }

  const nextSeed = deriveNextSeed(state.seed, state.worldMemory);
  const epithets = assignUniqueEpithets(state.players, state.statsTracker);

  const factionStatus = { ...(state.chronicle?.factionStatus || {}) };
  if (state.statsTracker.tabooViolated) {
    factionStatus[state.episode.factionId] = 'vingativa';
  }
  const relics = [...(state.chronicle?.relics || [])];
  if (state.worldMemory.includes('elemento_chave_obtido') && !relics.includes(state.episode.keyElementName)) {
    relics.push(state.episode.keyElementName);
  }
  const nemesis = state.worldMemory.includes('covarde_fugiu') ? 'Sobrevivente do Cais' : null;

  const nextChronicle = {
    episodeNum: state.episode.episodeNum,
    factionStatus,
    relics: relics.slice(-3),
    epithets,
    nemesis
  };

  const nextPreview = generateEpisode(nextSeed, nextChronicle);
  const teaser = state.statsTracker.tabooViolated
    ? `No próximo episódio (${nextPreview.title}): ${state.episode.faction} jura vingança na neblina.`
    : `No próximo episódio (${nextPreview.title}): o eco de ${state.episode.keyElementName} ecoa em Tallgarden.`;

  state.epilogue = {
    defeated,
    episodeTitle: state.episode.title,
    seed: state.seed,
    nextSeed,
    nextChronicle,
    teaser: clampNarration(teaser, 145),
    worldMemory: [...state.worldMemory],
    worldMemoryLog: state.worldMemory.map(translateWorldMemoryMark).filter(Boolean),
    history: [...state.history],
    players: state.players.map(p => ({
      id: p.id,
      name: p.name,
      roleId: p.roleId,
      secretText: p.secret?.text || '',
      secretDone: Boolean(p.secretDone),
      epithet: epithets[p.name] || null
    }))
  };
}

export function advanceActIfReady(state) {
  if (state.phase === 'EPILOGUE') return { transitioned: false, finished: true };

  const aliveHeroes = getLivingEntities(state, 'hero');
  if (aliveHeroes.length === 0) {
    state.history.push(`Ato ${state.act} (${state.room.name}): o grupo tombou na escuridão.`);
    evaluateSecretsAndBuildEpilogue(state, true);
    state.phase = 'EPILOGUE';
    return { transitioned: true, finished: true };
  }

  const shouldEndAct = state.actExitUsed || state.actObjectiveDone || state.turnInAct >= MAX_TURNS_PER_ACT;
  if (!shouldEndAct) {
    state.turnInAct += 1;
    state.totalTurns += 1;
    state.phase = 'PLANNING';
    return { transitioned: false, finished: false };
  }

  const prevRoomName = state.room.name;
  state.history.push(`Ato ${state.act} (${prevRoomName}): tensão final ${state.tension}%.`);

  if (state.act >= TOTAL_ACTS) {
    evaluateSecretsAndBuildEpilogue(state, false);
    state.phase = 'EPILOGUE';
    return { transitioned: true, finished: true };
  }

  const prevHeroes = {};
  for (const p of state.players) {
    const h = state.entities[p.entityId];
    if (h) prevHeroes[p.entityId] = { hp: h.hp, tags: [...h.tags] };
  }

  loadAct(state, state.act + 1, prevHeroes);
  state.totalTurns += 1;
  state.phase = 'PLANNING';

  const transText = formatActTransitionNarration(prevRoomName, state.room.name);
  state.lastNarration = transText;
  emit(state, {
    type: 'ACT_CHANGE',
    act: state.act,
    biome: state.room.biome,
    roomName: state.room.name,
    text: transText
  });
  return { transitioned: true, finished: false };
}

export function getActObjectiveText(state) {
  if (!state || !state.room) return '';
  const exit = state.entities?.[state.room.exitId];
  const turnsLeft = Math.max(1, MAX_TURNS_PER_ACT - (state.turnInAct || 1) + 1);
  if (state.act >= TOTAL_ACTS) {
    const keyName = state.episode?.keyElementName || 'a Relíquia-Chave';
    if (!state.actObjectiveDone) {
      return `META ATO III: Obtenha ${keyName} (USAR/ATACAR) ou resista ${turnsLeft} turno(s).`;
    }
    return `META ATO III: ${keyName} obtido(a)! Alcance ${exit?.name || 'a Saída'}.`;
  }
  if (exit && hasTag(exit, 'trancada')) {
    return `META ATO ${state.act}: Destranque ${exit.name} (USAR ou FALAR c/ Informante) ou resista ${turnsLeft} turno(s).`;
  }
  return `META ATO ${state.act}: Use ${exit?.name || 'a Saída'} p/ avançar ou resista ${turnsLeft} turno(s).`;
}

export function getPlayerView(state, playerId) {
  const player = state.players.find(p => p.id === playerId);
  if (!player) return null;
  const tmpl = getRoleTemplate(player.roleId);
  const hero = state.entities[player.entityId];
  const targets = getLivingEntities(state, null, { visibleOnly: true })
    .filter(e => e.id !== player.entityId || player.roleId === 'clerigo')
    .map(e => ({
      id: e.id,
      name: e.name,
      kind: e.kind,
      hp: e.hp,
      maxHp: e.maxHp,
      tags: [...(e.tags || [])]
    }));

  return {
    playerId: player.id,
    name: player.name,
    roleId: player.roleId,
    phase: state.phase,
    act: state.act,
    turn: state.totalTurns,
    roomName: state.room?.name || '',
    episodeTitle: state.episode?.title || '',
    hookText: state.episode?.hookText || '',
    actObjective: getActObjectiveText(state),
    taboo: state.episode?.taboo || '',
    faction: state.episode?.faction || '',
    phenomenon: state.room?.phenomenon ? {
      id: state.room.phenomenon.id,
      name: state.room.phenomenon.name,
      warningText: state.room.phenomenon.warningText
    } : null,
    zones: (state.room?.zones || []).map(z => ({ id: z.id, name: z.name, revealed: Boolean(z.revealed) })),
    hp: hero ? hero.hp : 0,
    maxHp: hero ? hero.maxHp : tmpl.maxHp,
    stats: hero ? { ...hero.stats } : { ...tmpl.stats },
    equipTags: hero ? [...(hero.equipTags || [])] : [...tmpl.equipTags],
    tags: hero ? [...hero.tags] : [],
    secret: player.secret?.text || '',
    secretDone: Boolean(player.secretDone),
    targets,
    verbs: [...VERB_LIST],
    locked: Boolean(state.pendingActions[player.id]),
    narration: state.lastNarration || ''
  };
}
