// Tallgarden — Geradores 100% Procedurais Determinísticos (Mulberry32 + BFS, zero DOM)
import {
  BIOMES,
  BIOME_IDS,
  CONFLICTS,
  EPISODE_TITLE_PREFIXES,
  EPISODE_TITLE_SUFFIXES,
  FACTIONS,
  HOOKS,
  KEY_ELEMENTS,
  NPC_ARCHETYPES,
  NPC_NAMES,
  NPC_ROLES,
  NPC_TEMPERAMENTS,
  ROLES,
  TABOOS
} from './data.js';

export function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.abs(Math.floor(seed)) % 9000) + 1000;
  }
  const str = String(seed || '').trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return (Math.abs(Math.floor(n)) % 9000) + 1000;
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h >>> 0) % 9000) + 1000;
}

export function createRng(seed) {
  let state = (Number(seed) >>> 0) || 1;
  function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    int(min, max) {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick(arr) {
      if (!Array.isArray(arr) || arr.length === 0) return null;
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      const copy = Array.from(arr);
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
    chance(p) {
      return next() < p;
    }
  };
}

export function deriveNextSeed(seed, worldMemory = []) {
  let h = (Number(seed) >>> 0) ^ 0x9e3779b9;
  const list = Array.isArray(worldMemory) ? worldMemory : [];
  for (const item of list) {
    const str = String(item);
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  h ^= list.length * 2654435761;
  const next = (Math.abs(h >>> 0) % 9000) + 1000;
  return next === normalizeSeed(seed) ? ((next + 137) % 9000) + 1000 : next;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

export function findPath(room, entities, start, goal, opts = {}) {
  if (!room || !start || !goal) return null;
  const { width, height, tiles } = room;
  const allowGoalBlocked = opts.allowGoalBlocked !== false;
  const ignoreEntityIds = new Set(opts.ignoreEntityIds || []);

  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const blocked = new Set();
  if (entities) {
    const list = Array.isArray(entities) ? entities : Object.values(entities);
    for (const ent of list) {
      if (!ent || !ent.blocks || ent.hp <= 0) continue;
      if (ignoreEntityIds.has(ent.id)) continue;
      if (ent.tags && (ent.tags.includes('quebrado') || ent.tags.includes('saida'))) continue;
      blocked.add(`${ent.x},${ent.y}`);
    }
  }

  const queue = [{ x: start.x, y: start.y }];
  const visited = new Set([`${start.x},${start.y}`]);
  const parent = new Map();

  while (queue.length > 0) {
    const curr = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;

      const isGoal = nx === goal.x && ny === goal.y;
      const tile = tiles[ny]?.[nx];
      if (!isGoal && (tile === 'wall' || tile === 'water')) continue;
      if (tile === 'wall' && !isGoal) continue;
      if (!isGoal && blocked.has(key)) continue;
      if (isGoal && !allowGoalBlocked && (tile === 'wall' || tile === 'water' || blocked.has(key))) {
        continue;
      }

      visited.add(key);
      parent.set(key, curr);

      if (isGoal) {
        const path = [{ x: nx, y: ny }];
        let p = curr;
        while (p) {
          path.push({ x: p.x, y: p.y });
          p = parent.get(`${p.x},${p.y}`);
        }
        return path.reverse();
      }

      queue.push({ x: nx, y: ny });
    }
  }

  return null;
}

export function generateEpisode(seed, chronicle = null) {
  const cleanSeed = normalizeSeed(seed);
  const rng = createRng(cleanSeed ^ 0x51a7);
  const hookObj = rng.pick(HOOKS);
  const factionObj = rng.pick(FACTIONS);
  const conflict = rng.pick(CONFLICTS);
  const taboo = rng.pick(TABOOS);
  const keyElement = rng.pick(KEY_ELEMENTS);
  const biomes = rng.shuffle(BIOME_IDS);

  const prefix = rng.pick(EPISODE_TITLE_PREFIXES);
  const suffix = rng.pick(EPISODE_TITLE_SUFFIXES);
  const episodeNum = chronicle && Number.isFinite(chronicle.episodeNum) ? chronicle.episodeNum + 1 : 1;

  return {
    seed: cleanSeed,
    episodeNum,
    title: `${prefix} ${suffix}`,
    hook: hookObj.id,
    hookLabel: hookObj.label,
    hookText: hookObj.text,
    faction: factionObj.name,
    factionId: factionObj.id,
    factionPreferredNpc: factionObj.preferredNpc,
    conflict,
    taboo,
    keyElementName: keyElement.name,
    keyElement,
    biomes,
    chronicleHostileFaction: Boolean(chronicle?.factionStatus?.[factionObj.id] === 'vingativa')
  };
}

function carveCorridor(room, entities, from, to) {
  let cx = from.x;
  let cy = from.y;
  const entityList = Object.values(entities);

  while (cx !== to.x || cy !== to.y) {
    if (cx !== to.x) {
      cx += cx < to.x ? 1 : -1;
    } else if (cy !== to.y) {
      cy += cy < to.y ? 1 : -1;
    }
    if (cx <= 0 || cy <= 0 || cx >= room.width - 1 || cy >= room.height - 1) continue;
    if (room.tiles[cy][cx] === 'wall' || room.tiles[cy][cx] === 'water') {
      room.tiles[cy][cx] = 'floor';
    }
    for (const ent of entityList) {
      if (ent.x === cx && ent.y === cy && ent.kind === 'object' && ent.blocks && !ent.tags.includes('saida')) {
        ent.blocks = false;
      }
    }
  }
}

export function generateRoom(seed, biomeId, actIndex, worldMemory = [], partyRoles = [], chronicle = null, episode = null) {
  const cleanSeed = normalizeSeed(seed);
  const act = Math.max(1, Math.min(3, Number(actIndex) || 1));
  const biome = BIOMES[biomeId] || BIOMES.interior;
  const rng = createRng((cleanSeed * 31 + act * 997 + biome.id.charCodeAt(0) * 17) >>> 0);

  const width = rng.int(8, 11);
  const height = rng.int(8, 11);
  const tiles = Array.from({ length: height }, () => Array.from({ length: width }, () => 'floor'));

  // Arquitetura por bioma
  if (biome.id === 'interior') {
    // Paredes em L no topo (y=0) e esquerda (x=0)
    for (let x = 0; x < width; x += 1) tiles[0][x] = 'wall';
    for (let y = 0; y < height; y += 1) tiles[y][0] = 'wall';
  } else if (biome.id === 'cais') {
    // Borda de água em baixo (y=height-1) e direita parcial (x=width-1)
    for (let x = 0; x < width; x += 1) tiles[height - 1][x] = 'water';
    for (let y = 2; y < height; y += 1) tiles[y][width - 1] = 'water';
    // Pequeno cais / parede de doca no topo
    for (let x = 0; x < Math.min(4, width); x += 1) tiles[0][x] = 'wall';
  } else {
    // Ruínas: paredes em L quebradas + pilares internos
    for (let x = 0; x < width; x += 1) {
      tiles[0][x] = x === Math.floor(width / 2) ? 'floor' : 'wall';
    }
    for (let y = 0; y < height; y += 1) {
      tiles[y][0] = y === Math.floor(height / 2) ? 'floor' : 'wall';
    }
  }

  // Saída garantida em tile arquitetonicamente coerente (junto à água no cais, junto à parede nos demais)
  let exitPos;
  if (biome.id === 'cais') {
    exitPos = { x: width - 2, y: 2 };
  } else {
    exitPos = { x: width - 2, y: 1 };
  }
  tiles[exitPos.y][exitPos.x] = 'exit';

  const occupied = new Set([`${exitPos.x},${exitPos.y}`]);
  const entities = {};
  const lights = [];

  const isFree = (x, y) => {
    if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
    if (tiles[y][x] !== 'floor') return false;
    return !occupied.has(`${x},${y}`);
  };

  const hasAdjacentTileType = (x, y, targetType) =>
    DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === targetType);

  const claimFreeTile = (minX = 1, maxX = width - 2, minY = 1, maxY = height - 2) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const x = rng.int(minX, maxX);
      const y = rng.int(minY, maxY);
      if (isFree(x, y)) {
        occupied.add(`${x},${y}`);
        return { x, y };
      }
    }
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (isFree(x, y)) {
          occupied.add(`${x},${y}`);
          return { x, y };
        }
      }
    }
    return { x: 2, y: 2 };
  };

  // Posiciona objeto respeitando sua âncora espacial no cenário (parede, borda d'água, centro ou perto de mesa)
  const claimPlacedTile = (placement = 'any') => {
    const candidates = [];
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!isFree(x, y)) continue;
        // Evita colar imediatamente na saída para não congestionar a porta
        if (Math.abs(x - exitPos.x) + Math.abs(y - exitPos.y) <= 1) continue;

        if (placement === 'wall' && hasAdjacentTileType(x, y, 'wall')) {
          candidates.push({ x, y });
        } else if (placement === 'water_edge' && hasAdjacentTileType(x, y, 'water')) {
          candidates.push({ x, y });
        } else if (
          placement === 'center' &&
          x >= 2 &&
          x <= width - 3 &&
          y >= 2 &&
          y <= height - 3
        ) {
          candidates.push({ x, y });
        } else if (placement === 'near_table') {
          const nearTable = Object.values(entities).some(
            e =>
              (e.sprite === 'prop_mesa' || e.sprite === 'prop_balcao') &&
              Math.abs(e.x - x) + Math.abs(e.y - y) === 1
          );
          if (nearTable) candidates.push({ x, y });
        }
      }
    }
    if (candidates.length > 0) {
      const chosen = rng.pick(candidates);
      occupied.add(`${chosen.x},${chosen.y}`);
      return chosen;
    }
    return claimFreeTile(1, width - 2, 1, height - 2);
  };

  // Fonte fixa de luz do bioma (ancorada na parede para lareira/tocha ou borda do píer para poste)
  const lightPos = claimPlacedTile(biome.lightPlacement || 'wall');
  lights.push({ x: lightPos.x, y: lightPos.y, size: 'large' });
  const lightId = `obj_luz_a${act}`;
  entities[lightId] = {
    id: lightId,
    name: biome.lightName,
    kind: 'object',
    sprite: biome.lightSprite,
    x: lightPos.x,
    y: lightPos.y,
    hp: 20,
    maxHp: 20,
    blocks: true,
    tags: biome.id === 'cais' ? ['luz', 'fragil'] : ['luz', 'fogo'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // Entidade de saída
  const memList = Array.isArray(worldMemory) ? worldMemory : [];
  const helpedInformant = memList.some(m => m.includes('informante_ajudado'));
  const exitLocked =
    !helpedInformant &&
    ((act === 1 && episode?.hook === 'SITUACAO_FORCADA') || (act === 3) || rng.chance(0.45));
  const exitId = `obj_saida_a${act}`;
  entities[exitId] = {
    id: exitId,
    name: biome.exitName,
    kind: 'object',
    sprite: biome.exitSprite,
    x: exitPos.x,
    y: exitPos.y,
    hp: 15,
    maxHp: 15,
    blocks: false,
    tags: exitLocked ? ['saida', 'trancada'] : ['saida'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // Posições de spawn dos heróis (quadrante inferior esquerdo)
  const roles = partyRoles.length > 0 ? partyRoles : ['guerreiro', 'ladra', 'mago', 'clerigo'];
  const heroSpawns = [];
  for (let i = 0; i < roles.length; i += 1) {
    const pos = claimFreeTile(1, Math.min(4, width - 2), Math.max(2, height - 4), height - 2);
    heroSpawns.push(pos);
  }

  // Objetos do bioma (4 a 6 objetos) — ordena mesas antes de near_table para cadeiras/jarros acharem a mesa
  const propCount = rng.int(4, 6);
  const shuffledProps = rng.shuffle(biome.props).slice(0, propCount);
  shuffledProps.sort((a, b) => (a.placement === 'near_table' ? 1 : 0) - (b.placement === 'near_table' ? 1 : 0));
  for (let i = 0; i < shuffledProps.length; i += 1) {
    const tmpl = shuffledProps[i];
    const pos = claimPlacedTile(tmpl.placement || 'any');
    const id = `obj_${act}_${i + 1}`;
    const tags = [...tmpl.tags];
    if (act === 1 && i === 0 && episode?.hook === 'IN_MEDIA_RES' && tags.includes('inflamavel') && !tags.includes('fogo')) {
      tags.push('fogo');
    }
    if (act === 1 && i === 1 && episode?.hook === 'DESCOBERTA_ACIDENTAL' && !tags.includes('segredo')) {
      tags.push('segredo');
    }
    entities[id] = {
      id,
      name: tmpl.name,
      kind: 'object',
      sprite: tmpl.sprite,
      fallbackSprite: tmpl.fallbackSprite || null,
      placement: tmpl.placement || 'any',
      x: pos.x,
      y: pos.y,
      hp: tmpl.hp,
      maxHp: tmpl.hp,
      blocks: Boolean(tmpl.blocks),
      tags,
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
    };
  }

  // Se ajudou informante no ato anterior, gera item útil extra (Frasco Curativo)
  if (helpedInformant && act > 1) {
    const bonusPos = claimFreeTile(1, Math.min(5, width - 2), Math.max(2, height - 4), height - 2);
    const bonusId = `obj_ajuda_a${act}`;
    entities[bonusId] = {
      id: bonusId,
      name: 'Frasco do Informante',
      kind: 'object',
      sprite: 'prop_frasco',
      fallbackSprite: 'prop_barril',
      x: bonusPos.x,
      y: bonusPos.y,
      hp: 4,
      maxHp: 4,
      blocks: false,
      tags: ['liquido', 'cura', 'arremessavel'],
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
    };
  }

  // Elemento-chave obrigatório no Ato III
  let keyEntityId = null;
  if (act === 3 && episode?.keyElement) {
    const ke = episode.keyElement;
    const pos = claimPlacedTile(ke.placement || 'center');
    keyEntityId = ke.kind === 'npc' ? `npc_chave_a${act}` : `obj_chave_a${act}`;
    entities[keyEntityId] = {
      id: keyEntityId,
      name: ke.name,
      kind: ke.kind,
      sprite: ke.sprite,
      fallbackSprite: ke.fallbackSprite || null,
      x: pos.x,
      y: pos.y,
      hp: ke.kind === 'npc' ? 16 : 12,
      maxHp: ke.kind === 'npc' ? 16 : 12,
      blocks: true,
      tags: [...ke.tags, 'chave_ato3'],
      faction: episode.faction,
      stats: ke.kind === 'npc' ? { FOR: 2, DES: 1, INT: 1, CAR: 1 } : { FOR: 0, DES: 0, INT: 0, CAR: 0 }
    };
  }

  // Elenco de NPCs (2 a 4 por ato)
  const npcCount = rng.int(2, 3) + (memList.includes('covarde_fugiu') && act === 2 ? 1 : 0);
  const usedNames = new Set();
  const pickNpcName = () => {
    for (let k = 0; k < 20; k += 1) {
      const n = rng.pick(NPC_NAMES);
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
    return `Desconhecido ${usedNames.size + 1}`;
  };

  for (let i = 0; i < Math.min(4, npcCount); i += 1) {
    const arch = i === 0 && episode?.factionPreferredNpc
      ? NPC_ARCHETYPES.find(a => a.id === episode.factionPreferredNpc) || rng.pick(NPC_ARCHETYPES)
      : rng.pick(NPC_ARCHETYPES);
    const temperament = rng.pick(NPC_TEMPERAMENTS);
    let roleTag = NPC_ROLES[i % NPC_ROLES.length];
    if (act === 1 && i === 0 && episode?.hook === 'CHAMADO_DIRETO') {
      roleTag = 'refem';
    }
    const pos = claimFreeTile(2, width - 2, 1, height - 2);
    const id = `npc_${act}_${i + 1}`;
    const tags = [temperament, roleTag];

    // Mutações por gancho, memória ou crônica
    if (
      (act === 1 && i === 0 && episode?.hook === 'IN_MEDIA_RES') ||
      (act === 2 && i === npcCount - 1 && memList.includes('covarde_fugiu')) ||
      (i === 0 && episode?.chronicleHostileFaction)
    ) {
      if (!tags.includes('hostil')) tags.push('hostil');
    }

    const baseName = pickNpcName();
    const isNemesis = act === 2 && i === 0 && chronicle?.nemesis;
    const displayName = isNemesis ? `${chronicle.nemesis} (Nêmesis)` : `${arch.label} ${baseName}`;
    if (isNemesis && !tags.includes('hostil')) tags.push('hostil');

    entities[id] = {
      id,
      name: displayName,
      kind: 'npc',
      archetype: arch.id,
      sprite: arch.sprite,
      x: pos.x,
      y: pos.y,
      hp: arch.hp,
      maxHp: arch.hp,
      blocks: true,
      tags,
      faction: i === 0 ? (episode?.faction || 'Guarda do Sal') : null,
      stats: { ...arch.stats }
    };
  }

  // Luz secundária se sala grande
  if (width >= 10 || height >= 10) {
    lights.push({ x: exitPos.x, y: exitPos.y, size: 'small' });
  }

  const room = {
    biome: biome.id,
    biomeLabel: biome.label,
    name: rng.pick(biome.names),
    width,
    height,
    tiles,
    lights,
    exitId,
    keyEntityId,
    heroSpawns,
    smoky: memList.some(m => m.includes('incendio')) && act > 1
  };

  // Garantia de jogabilidade (BFS): todos os spawns alcançam a saída e o elemento-chave / segredos
  const mustReach = [exitPos];
  if (keyEntityId && entities[keyEntityId]) {
    mustReach.push({ x: entities[keyEntityId].x, y: entities[keyEntityId].y });
  }
  for (const ent of Object.values(entities)) {
    if (ent.tags.includes('segredo')) {
      mustReach.push({ x: ent.x, y: ent.y });
    }
  }

  for (const spawn of heroSpawns) {
    for (const target of mustReach) {
      let path = findPath(room, entities, spawn, target, { allowGoalBlocked: true });
      if (!path) {
        carveCorridor(room, entities, spawn, target);
        path = findPath(room, entities, spawn, target, { allowGoalBlocked: true });
        if (!path) {
          // Fallback extremo: garante linha limpa no piso
          for (let y = 1; y < height - 1; y += 1) {
            for (let x = 1; x < width - 1; x += 1) {
              if (room.tiles[y][x] === 'wall') room.tiles[y][x] = 'floor';
            }
          }
        }
      }
    }
  }

  return { room, entities };
}

export function generateSecretObjectives(rng, players, episode, entities) {
  const entList = Object.values(entities || {});
  const informant = entList.find(e => e.kind === 'npc' && e.tags.includes('informante'))
    || entList.find(e => e.kind === 'npc');
  const keyProp = entList.find(e => e.kind === 'object' && (e.tags.includes('alcool') || e.tags.includes('segredo')))
    || entList.find(e => e.kind === 'object');
  const tagChoice = rng.pick(['fogo', 'escorregadio', 'quebrado']);

  const pool = [
    {
      id: 'interrogate_peaceful',
      text: `Arranque informação de ${informant ? informant.name : 'um informante'} sem deixá-lo [hostil].`,
      targetId: informant?.id || null
    },
    {
      id: 'apply_tag',
      text: `Faça ${keyProp ? keyProp.name : 'um alvo'} ou um inimigo sofrer [${tagChoice}] antes do epílogo.`,
      targetId: keyProp?.id || null,
      requiredTag: tagChoice
    },
    {
      id: 'keep_taboo',
      text: `Chegue ao Ato III sem acionar o Tabu (${episode.faction}: [${episode.taboo}]).`,
      taboo: episode.taboo
    },
    {
      id: 'env_knockout',
      text: 'Derrube um inimigo usando o cenário (empurrão, arremesso ou reação de tag).'
    },
    {
      id: 'secret_in_combat',
      text: 'Examine um objeto [segredo] ou destranque uma saída durante o episódio.'
    },
    {
      id: 'save_ally',
      text: 'Cure ou proteja um aliado ferido (HP abaixo de 50%) antes do fim.'
    }
  ];

  const shuffled = rng.shuffle(pool);
  return players.map((p, idx) => {
    const obj = shuffled[idx % shuffled.length];
    return {
      playerId: p.id,
      ...obj
    };
  });
}

export function getRoleTemplate(roleId) {
  return ROLES[roleId] || ROLES.guerreiro;
}
