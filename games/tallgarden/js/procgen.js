// Tallgarden — Gerador Procedural Top-Down 20x12 por Zonas, Penumbra, Micro-Prefabs e Sockets (Mulberry32 + BFS, zero DOM)
import {
  BIOMES,
  BIOME_IDS,
  CHARACTER_ADORNS,
  CONFLICTS,
  EPISODE_TITLE_PREFIXES,
  EPISODE_TITLE_SUFFIXES,
  FACTIONS,
  GRID_H,
  GRID_W,
  HOOKS,
  KEY_ELEMENTS,
  NPC_ARCHETYPES,
  NPC_CATALOG,
  NPC_ROLES,
  NPC_TEMPERAMENTS,
  PILOT_PHENOMENA,
  POETIC_MATERIAL_IDS,
  ROLES,
  SURFACE_STAMPS,
  TABOOS,
  formatNpcDisplayName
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

const BIOME_MATERIALS = {
  interior: ['padrao', 'madeira_naufragio', 'marmore_burocratico', 'oleo_memoria'],
  cais: ['padrao', 'cobre_maritimo', 'sal_falante', 'madeira_naufragio'],
  ruinas: ['padrao', 'vidro_cansado', 'sal_falante', 'oleo_memoria']
};

const SURREAL_NPC_SPRITES = {
  interior: ['npc_escrivao', 'npc_gato', 'npc_nobre'],
  cais: ['npc_pescador', 'npc_marinheiro', 'npc_corvo'],
  ruinas: ['npc_fantasma', 'npc_fungo', 'npc_automato']
};

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function findPath(room, entities, start, goal, opts = {}) {
  if (!room || !start || !goal) return null;
  const { width, height, tiles } = room;
  const allowGoalBlocked = opts.allowGoalBlocked !== false;
  const ignorePenumbraDoors = Boolean(opts.ignorePenumbraDoors);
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
      if (ignorePenumbraDoors && ent.tags?.includes('penumbra_porta')) continue;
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

function makeZoneGrid(width, height, fill = 'z_main') {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function fillRect(grid, x1, y1, x2, y2, val) {
  for (let y = y1; y <= y2; y += 1) {
    if (!grid[y]) continue;
    for (let x = x1; x <= x2; x += 1) {
      if (grid[y][x] !== undefined) grid[y][x] = val;
    }
  }
}

function buildPenumbraEnclosure(tiles, zoneGrid, x1, y1, x2, y2, door, zoneId, zoneName) {
  fillRect(tiles, x1, y1, x2, y2, 'wall');
  fillRect(tiles, x1 + 1, y1 + 1, x2 - 1, y2 - 1, 'floor');
  tiles[door.y][door.x] = 'floor';
  fillRect(zoneGrid, x1 + 1, y1 + 1, x2 - 1, y2 - 1, zoneId);
  return {
    id: zoneId,
    name: zoneName,
    revealed: false,
    doorPos: { x: door.x, y: door.y },
    bounds: { x1: x1 + 1, y1: y1 + 1, x2: x2 - 1, y2: y2 - 1 }
  };
}

function buildInteriorLayout(rng) {
  const tiles = Array.from({ length: GRID_H }, () => Array.from({ length: GRID_W }, () => 'floor'));
  const zoneGrid = makeZoneGrid(GRID_W, GRID_H, 'z_main');
  for (let x = 0; x < GRID_W; x += 1) { tiles[0][x] = 'wall'; tiles[GRID_H - 1][x] = 'wall'; }
  for (let y = 0; y < GRID_H; y += 1) { tiles[y][0] = 'wall'; tiles[y][GRID_W - 1] = 'wall'; }
  const exitX = 16;
  tiles[0][exitX] = 'exit';

  const door1 = { x: 14, y: 8, zoneId: 'z_anexo_1', name: 'Porta da Despensa' };
  const z1 = buildPenumbraEnclosure(tiles, zoneGrid, 14, 6, 19, 11, door1, 'z_anexo_1', 'Despensa Fechada');
  const zones = [{ id: 'z_main', name: 'Salão Principal', revealed: true, bounds: { x1: 1, y1: 1, x2: 18, y2: 10 } }, z1];
  const penumbraDoors = [door1];

  if (rng.chance(0.55)) {
    const door2 = { x: 9, y: 3, zoneId: 'z_anexo_2', name: 'Porta do Escritório' };
    zones.push(buildPenumbraEnclosure(tiles, zoneGrid, 7, 0, 11, 3, door2, 'z_anexo_2', 'Escritório Selado'));
    penumbraDoors.push(door2);
  }

  return {
    tiles, zoneGrid, zones, penumbraDoors,
    shape: 'L_HALL',
    exitPos: { x: exitX, y: 0 },
    exitApproach: { x: exitX, y: 1 },
    lightPos: { x: 5, y: 1 },
    wallWindows: [{ x: 3, y: 0, axis: 'top' }, { x: 14, y: 0, axis: 'top' }, { x: 0, y: 5, axis: 'left' }],
    entranceAnchor: { x: 2, y: 9 }
  };
}

function buildCaisLayout(rng) {
  const pierShape = rng.chance(0.5) ? 'L' : 'T';
  const tiles = Array.from({ length: GRID_H }, () => Array.from({ length: GRID_W }, () => 'water'));
  const zoneGrid = makeZoneGrid(GRID_W, GRID_H, 'z_main');
  let door1;
  let z1;
  let entranceAnchor;

  if (pierShape === 'L') {
    fillRect(tiles, 1, 2, 17, 6, 'floor');
    fillRect(tiles, 1, 6, 8, 10, 'floor');
    door1 = { x: 13, y: 3, zoneId: 'z_anexo_1', name: 'Porta da Cabine' };
    z1 = buildPenumbraEnclosure(tiles, zoneGrid, 13, 1, 17, 4, door1, 'z_anexo_1', 'Cabine do Cais');
    entranceAnchor = { x: 2, y: 9 };
  } else {
    fillRect(tiles, 1, 3, 17, 7, 'floor');
    fillRect(tiles, 7, 7, 13, 10, 'floor');
    door1 = { x: 14, y: 4, zoneId: 'z_anexo_1', name: 'Porta do Galpão' };
    z1 = buildPenumbraEnclosure(tiles, zoneGrid, 12, 1, 16, 4, door1, 'z_anexo_1', 'Galpão da Alfândega');
    entranceAnchor = { x: 2, y: 5 };
  }

  const exitApproach = { x: 17, y: 6 };
  const exitPos = { x: 18, y: 6 };
  tiles[exitApproach.y][exitApproach.x] = 'floor';
  tiles[exitPos.y][exitPos.x] = 'water';

  let lightPos = { x: 9, y: 6 };
  for (let x = 7; x <= 12; x += 1) {
    for (let y = 2; y <= 8; y += 1) {
      if (tiles[y][x] === 'floor' && zoneGrid[y][x] === 'z_main' && !(x === exitApproach.x && y === exitApproach.y) && DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === 'water')) {
        lightPos = { x, y };
        break;
      }
    }
  }

  return {
    tiles, zoneGrid,
    zones: [{ id: 'z_main', name: 'Píer Aberto', revealed: true, bounds: { x1: 1, y1: 2, x2: 17, y2: 10 } }, z1],
    penumbraDoors: [door1],
    shape: `PIER_${pierShape}`,
    exitPos, exitApproach, lightPos,
    wallWindows: [],
    entranceAnchor
  };
}

function buildRuinasLayout(rng) {
  const tiles = Array.from({ length: GRID_H }, () => Array.from({ length: GRID_W }, () => 'floor'));
  const zoneGrid = makeZoneGrid(GRID_W, GRID_H, 'z_main');
  for (let x = 0; x < GRID_W; x += 1) { tiles[0][x] = x === 6 ? 'floor' : 'wall'; tiles[GRID_H - 1][x] = x === 10 ? 'floor' : 'wall'; }
  for (let y = 0; y < GRID_H; y += 1) { tiles[y][0] = y === 5 ? 'floor' : 'wall'; tiles[y][GRID_W - 1] = 'wall'; }
  tiles[1][1] = 'wall'; tiles[1][7] = 'wall'; tiles[10][1] = 'wall'; tiles[1][18] = 'wall';

  const exitX = 16;
  tiles[0][exitX - 1] = 'wall'; tiles[0][exitX] = 'exit'; tiles[0][exitX + 1] = 'wall'; tiles[1][exitX] = 'floor';

  const door1 = { x: 14, y: 8, zoneId: 'z_anexo_1', name: 'Grade da Cripta' };
  const z1 = buildPenumbraEnclosure(tiles, zoneGrid, 14, 6, 19, 11, door1, 'z_anexo_1', 'Cripta do Sal');
  const zones = [{ id: 'z_main', name: 'Nave das Ruínas', revealed: true, bounds: { x1: 1, y1: 1, x2: 18, y2: 10 } }, z1];
  const penumbraDoors = [door1];

  if (rng.chance(0.5)) {
    const door2 = { x: 5, y: 2, zoneId: 'z_anexo_2', name: 'Arco Selado' };
    zones.push(buildPenumbraEnclosure(tiles, zoneGrid, 0, 0, 5, 3, door2, 'z_anexo_2', 'Alcova das Cinzas'));
    penumbraDoors.push(door2);
  }

  return {
    tiles, zoneGrid, zones, penumbraDoors,
    shape: 'IRREGULAR_RUINS',
    exitPos: { x: exitX, y: 0 },
    exitApproach: { x: exitX, y: 1 },
    lightPos: { x: 9, y: 1 },
    wallWindows: [],
    entranceAnchor: { x: 2, y: 9 }
  };
}

function buildPulseTiles(biomeId, tiles, zoneGrid, heroSpawns, exitPos, rng) {
  const phenomenon = PILOT_PHENOMENA[biomeId] || PILOT_PHENOMENA.interior;
  const candidates = [];
  for (let y = 2; y < GRID_H - 2; y += 1) {
    for (let x = 4; x < GRID_W - 3; x += 1) {
      if (tiles[y][x] !== 'floor' || zoneGrid[y][x] !== 'z_main') continue;
      if (heroSpawns.some(sp => manhattan(sp, { x, y }) <= 2)) continue;
      if (manhattan(exitPos, { x, y }) <= 1) continue;
      const bonus = biomeId === 'cais' && DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === 'water') ? 2 : 0;
      candidates.push({ x, y, weight: bonus });
    }
  }
  const ordered = rng.shuffle(candidates).sort((a, b) => b.weight - a.weight);
  const picked = [];
  for (const c of ordered) {
    if (picked.length >= 7) break;
    if (picked.every(p => manhattan(p, c) >= 2)) {
      picked.push({ x: c.x, y: c.y, tag: phenomenon.tag });
    }
  }
  return { phenomenon, pulseTiles: picked };
}

function carveCorridor(room, entities, from, to, protectedCoords = new Set()) {
  let cx = from.x;
  let cy = from.y;
  const entityList = Object.values(entities);

  while (cx !== to.x || cy !== to.y) {
    if (cx !== to.x) cx += cx < to.x ? 1 : -1;
    else if (cy !== to.y) cy += cy < to.y ? 1 : -1;
    if (cx === to.x && cy === to.y) break;
    if (cx <= 0 || cy <= 0 || cx >= room.width - 1 || cy >= room.height - 1) continue;
    const coordKey = `${cx},${cy}`;
    if (protectedCoords.has(coordKey)) continue;

    if (room.tiles[cy][cx] === 'wall' || room.tiles[cy][cx] === 'water') {
      room.tiles[cy][cx] = 'floor';
    }
    for (const ent of entityList) {
      if (ent.x === cx && ent.y === cy && ent.kind === 'object' && ent.blocks && !ent.tags.includes('saida') && !ent.tags.includes('penumbra_porta')) {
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

  const width = GRID_W;
  const height = GRID_H;
  const layout = biome.id === 'interior'
    ? buildInteriorLayout(rng)
    : biome.id === 'cais'
      ? buildCaisLayout(rng)
      : buildRuinasLayout(rng);

  const { tiles, zoneGrid, zones, penumbraDoors, exitPos, exitApproach, lightPos, entranceAnchor } = layout;

  const occupied = new Set([
    `${exitPos.x},${exitPos.y}`,
    `${exitApproach.x},${exitApproach.y}`,
    `${lightPos.x},${lightPos.y}`
  ]);
  for (const d of penumbraDoors) {
    occupied.add(`${d.x},${d.y}`);
    // Protege a soleira (tile em z_main imediatamente em frente à porta de Penumbra) contra móveis/NPCs bloqueando a entrada
    for (const [dx, dy] of DIRS) {
      const ax = d.x + dx;
      const ay = d.y + dy;
      if (tiles[ay]?.[ax] === 'floor' && zoneGrid[ay]?.[ax] === 'z_main') {
        occupied.add(`${ax},${ay}`);
      }
    }
  }

  const entities = {};
  const lights = [];
  const prefabs = [];
  let propSeq = 0;

  const isFloorInBounds = (x, y) =>
    x >= 0 && y >= 0 && x < width && y < height && tiles[y][x] === 'floor';

  const isFree = (x, y, zoneId = 'z_main') =>
    isFloorInBounds(x, y) && !occupied.has(`${x},${y}`) && (!zoneId || zoneGrid[y][x] === zoneId);

  const hasAdjacentTileType = (x, y, targetType) =>
    DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === targetType);

  const hasWalkableNeighbor = (x, y) =>
    DIRS.some(([dx, dy]) => isFloorInBounds(x + dx, y + dy));

  const pickStampFor = spriteKey => {
    if (spriteKey === 'prop_mesa') return rng.pick(['stamp_cartas', 'stamp_vela', 'stamp_garrafa', 'stamp_relogio']);
    if (spriteKey === 'prop_balcao') return rng.pick(['stamp_garrafa', 'stamp_balanca', 'stamp_processo']);
    if (spriteKey === 'prop_altar') return rng.pick(['stamp_vela', 'stamp_calice', 'stamp_livro']);
    if (spriteKey === 'prop_cofre') return rng.pick(['stamp_carimbo', 'stamp_chave']);
    if (spriteKey === 'prop_caixote') return rng.pick(['stamp_processo', 'stamp_garrafa', 'stamp_relogio', 'stamp_carimbo']);
    return rng.pick(SURFACE_STAMPS);
  };

  const addPropEntity = (tmpl, pos, extraTags = [], extraFields = {}) => {
    propSeq += 1;
    const id = extraFields.id || `obj_${act}_${propSeq}`;
    occupied.add(`${pos.x},${pos.y}`);
    const tags = Array.from(new Set([...(tmpl.tags || []), ...extraTags]));
    const zId = extraFields.zoneId || zoneGrid[pos.y]?.[pos.x] || 'z_main';
    const isSurface = ['prop_mesa', 'prop_balcao', 'prop_altar', 'prop_cofre', 'prop_caixote'].includes(tmpl.sprite);
    entities[id] = {
      id,
      name: tmpl.name,
      kind: 'object',
      sprite: tmpl.sprite,
      fallbackSprite: tmpl.fallbackSprite || null,
      placement: tmpl.placement || 'any',
      zoneId: zId,
      stamp: extraFields.stamp !== undefined ? extraFields.stamp : (isSurface ? pickStampFor(tmpl.sprite) : null),
      x: pos.x,
      y: pos.y,
      hp: tmpl.hp,
      maxHp: tmpl.hp,
      blocks: Boolean(tmpl.blocks),
      tags,
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 },
      ...extraFields
    };
    return entities[id];
  };

  const findCandidates = (filterFn, zoneId = 'z_main') => {
    const out = [];
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!isFree(x, y, zoneId)) continue;
        if (filterFn(x, y)) out.push({ x, y });
      }
    }
    return out;
  };

  const claimCandidate = (filterFn, fallbackFn = null, zoneId = 'z_main') => {
    const list = findCandidates(filterFn, zoneId);
    if (list.length > 0) {
      const picked = rng.pick(list);
      occupied.add(`${picked.x},${picked.y}`);
      return picked;
    }
    if (fallbackFn) {
      const fb = findCandidates(fallbackFn, zoneId);
      if (fb.length > 0) {
        const picked = rng.pick(fb);
        occupied.add(`${picked.x},${picked.y}`);
        return picked;
      }
    }
    const any = findCandidates(() => true, zoneId);
    const picked = any[0] || { x: exitApproach.x, y: exitApproach.y };
    occupied.add(`${picked.x},${picked.y}`);
    return picked;
  };

  // 1. Fonte de luz fixa (socket estrito: parede em interior/ruinas, borda d'água no cais)
  lights.push({ x: lightPos.x, y: lightPos.y, size: 'large' });
  const lightId = `obj_luz_a${act}`;
  entities[lightId] = {
    id: lightId,
    name: biome.lightName,
    kind: 'object',
    sprite: biome.lightSprite,
    anchorSocket: biome.id === 'cais' ? 'water_edge' : 'wall',
    zoneId: 'z_main',
    x: lightPos.x,
    y: lightPos.y,
    hp: 20,
    maxHp: 20,
    blocks: true,
    tags: biome.id === 'cais' ? ['luz', 'fragil'] : ['luz', 'fogo'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // 2. Saída no socket arquitetural (água adjacente ao píer no cais; vão real da parede nos demais)
  const memList = Array.isArray(worldMemory) ? worldMemory : [];
  const helpedInformant = memList.some(m => m.includes('informante_ajudado'));
  const exitLocked =
    !helpedInformant &&
    ((act === 1 && episode?.hook === 'SITUACAO_FORCADA') || act === 3 || rng.chance(0.45));
  const exitId = `obj_saida_a${act}`;
  entities[exitId] = {
    id: exitId,
    name: biome.exitName,
    kind: 'object',
    sprite: biome.exitSprite,
    anchorSocket: biome.id === 'cais' ? 'water' : 'wall_gap',
    zoneId: 'z_main',
    x: exitPos.x,
    y: exitPos.y,
    hp: 15,
    maxHp: 15,
    blocks: false,
    tags: exitLocked ? ['saida', 'trancada'] : ['saida'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // 2B. Portas de Penumbra na divisória entre z_main e cada anexo fechado (visíveis desde o Turno 1!)
  penumbraDoors.forEach((d, idx) => {
    const dId = `obj_penumbra_a${act}_${idx + 1}`;
    entities[dId] = {
      id: dId,
      name: d.name,
      kind: 'object',
      sprite: 'prop_porta_penumbra',
      fallbackSprite: 'prop_porta',
      anchorSocket: 'zone_door',
      zoneId: 'z_main',
      targetZoneId: d.zoneId,
      x: d.x,
      y: d.y,
      hp: 8,
      maxHp: 8,
      blocks: true,
      tags: ['penumbra_porta', 'fragil', 'trancada'],
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
    };
  });

  // 3. Zona de entrada dos 4 heróis em formação 2x2 aberta na extremidade esquerda (nenhum herói tranca o outro!)
  const roles = partyRoles.length > 0 ? partyRoles : ['guerreiro', 'ladra', 'mago', 'clerigo'];
  const heroSpawns = [];
  const preferredFormation = [
    { x: entranceAnchor.x, y: entranceAnchor.y },
    { x: entranceAnchor.x + 1, y: entranceAnchor.y },
    { x: entranceAnchor.x, y: entranceAnchor.y - 1 },
    { x: entranceAnchor.x + 1, y: entranceAnchor.y - 1 }
  ];
  for (let i = 0; i < roles.length; i += 1) {
    const pref = preferredFormation[i];
    let pos = null;
    if (pref && isFree(pref.x, pref.y, 'z_main')) {
      pos = pref;
      occupied.add(`${pos.x},${pos.y}`);
    } else {
      const candidates = findCandidates(
        (x, y) =>
          manhattan({ x, y }, entranceAnchor) <= 3 &&
          manhattan({ x, y }, exitPos) >= 10,
        'z_main'
      ).sort((a, b) => manhattan(a, entranceAnchor) - manhattan(b, entranceAnchor));
      if (candidates.length > 0) {
        pos = candidates[0];
        occupied.add(`${pos.x},${pos.y}`);
      } else {
        pos = claimCandidate(
          (x, y) => manhattan({ x, y }, entranceAnchor) <= 4,
          (x, y) => manhattan({ x, y }, exitPos) >= 8,
          'z_main'
        );
      }
    }
    heroSpawns.push(pos);
  }

  const isSafeMidTile = (x, y) =>
    isFree(x, y, 'z_main') &&
    manhattan({ x, y }, exitApproach) >= 2 &&
    penumbraDoors.every(d => manhattan({ x, y }, d) >= 2) &&
    heroSpawns.every(sp => manhattan({ x, y }, sp) >= 2);

  const usedNpcNames = new Set();
  const pickNpcEntry = () => {
    const shuffled = rng.shuffle(NPC_CATALOG);
    for (const item of shuffled) {
      if (!usedNpcNames.has(item.name)) {
        usedNpcNames.add(item.name);
        return item;
      }
    }
    return { name: `Errante ${usedNpcNames.size + 1}`, gender: 'M' };
  };

  // 4. Micro-Prefabs Semânticos por Bioma (mantendo z_main limpo ~8–11 alvos visíveis no Turno 1!)
  const supportEntityIds = [];
  let reservedInnkeeperSlot = null;
  const propBySprite = spriteKey => biome.props.find(p => p.sprite === spriteKey) || biome.props[0];

  if (biome.id === 'interior') {
    // Micro-Prefab A: Canto do Balcão (noroeste)
    const barPos = isFree(2, 2, 'z_main') ? { x: 2, y: 2 } : claimCandidate((x, y) => y <= 3 && x <= 4);
    const bar1 = addPropEntity(propBySprite('prop_balcao'), barPos, [], { prefab: 'canto_do_balcao' });
    supportEntityIds.push(bar1.id);
    if (isFree(barPos.x + 1, barPos.y, 'z_main')) {
      addPropEntity(propBySprite('prop_balcao'), { x: barPos.x + 1, y: barPos.y }, [], { prefab: 'canto_do_balcao' });
    }
    const barrelPos = isFree(1, 1, 'z_main') ? { x: 1, y: 1 } : claimCandidate((x, y) => hasAdjacentTileType(x, y, 'wall') && y <= 3);
    const barrelTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
    addPropEntity(propBySprite('prop_barril'), barrelPos, barrelTags, { prefab: 'canto_do_balcao' });
    if (isFree(barPos.x, 1, 'z_main')) {
      reservedInnkeeperSlot = { x: barPos.x, y: 1 };
      occupied.add(`${reservedInnkeeperSlot.x},${reservedInnkeeperSlot.y}`);
    }
    prefabs.push({ id: 'canto_do_balcao', anchor: barPos });

    // Micro-Prefab B: Mesa de Jogatina (miolo do salão)
    const tablePos = claimCandidate(
      (x, y) => isSafeMidTile(x, y) && x >= 6 && x <= 11 && y >= 6 && y <= 9,
      (x, y) => isSafeMidTile(x, y)
    );
    const table = addPropEntity(propBySprite('prop_mesa'), tablePos, [], { prefab: 'mesa_de_jogatina' });
    supportEntityIds.unshift(table.id);
    const adjTable = DIRS.map(([dx, dy]) => ({ x: tablePos.x + dx, y: tablePos.y + dy })).filter(p => isSafeMidTile(p.x, p.y));
    if (adjTable[0]) addPropEntity(propBySprite('prop_cadeira'), adjTable[0], [], { prefab: 'mesa_de_jogatina' });
    if (adjTable[1]) {
      const mugTags = act === 1 && episode?.hook === 'DESCOBERTA_ACIDENTAL' ? ['segredo'] : [];
      addPropEntity(propBySprite('prop_jarro'), adjTable[1], mugTags, { prefab: 'mesa_de_jogatina' });
    }
    prefabs.push({ id: 'mesa_de_jogatina', anchor: tablePos });
  } else if (biome.id === 'cais') {
    // Micro-Prefab: Depósito do Cais
    const crate1Pos = claimCandidate(
      (x, y) => isSafeMidTile(x, y) && manhattan({ x, y }, lightPos) <= 3,
      (x, y) => isSafeMidTile(x, y)
    );
    const crate1 = addPropEntity(propBySprite('prop_caixote'), crate1Pos, [], { prefab: 'deposito_do_cais' });
    supportEntityIds.push(crate1.id);
    const crate2Adj = DIRS.map(([dx, dy]) => ({ x: crate1Pos.x + dx, y: crate1Pos.y + dy })).find(p => isSafeMidTile(p.x, p.y));
    if (crate2Adj) addPropEntity(propBySprite('prop_caixote'), crate2Adj, [], { prefab: 'deposito_do_cais' });

    const waterEdgePick = () =>
      claimCandidate(
        (x, y) => isSafeMidTile(x, y) && hasAdjacentTileType(x, y, 'water'),
        (x, y) => isFree(x, y, 'z_main') && hasAdjacentTileType(x, y, 'water')
      );
    const barrelTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
    addPropEntity(propBySprite('prop_tonel'), waterEdgePick(), barrelTags, { prefab: 'deposito_do_cais', anchorSocket: 'water_edge' });
    addPropEntity(propBySprite('prop_corda'), waterEdgePick(), [], { prefab: 'deposito_do_cais', anchorSocket: 'water_edge' });
    addPropEntity(propBySprite('prop_balde'), waterEdgePick(), [], { prefab: 'deposito_do_cais', anchorSocket: 'water_edge' });
    prefabs.push({ id: 'deposito_do_cais', anchor: crate1Pos });
  } else {
    // Micro-Prefab: Altar do Farol + corredores de pilares
    const altarPos = claimCandidate(
      (x, y) => isSafeMidTile(x, y) && x >= 10 && x <= 14 && y >= 2 && y <= 4,
      (x, y) => isSafeMidTile(x, y)
    );
    const altar = addPropEntity(propBySprite('prop_altar'), altarPos, [], { prefab: 'altar_do_farol' });
    supportEntityIds.unshift(altar.id);

    const pLeft = { x: altarPos.x - 2, y: altarPos.y + 1 };
    const pRight = { x: altarPos.x + 1, y: altarPos.y + 2 };
    if (isSafeMidTile(pLeft.x, pLeft.y)) addPropEntity(propBySprite('prop_pilar'), pLeft, [], { prefab: 'altar_do_farol' });
    if (isSafeMidTile(pRight.x, pRight.y)) addPropEntity(propBySprite('prop_pilar'), pRight, [], { prefab: 'altar_do_farol' });

    // Tocha secundária encostada na parede oeste/norte
    const wallTorchSlots = findCandidates((x, y) => hasAdjacentTileType(x, y, 'wall') && isSafeMidTile(x, y) && x <= 8);
    if (wallTorchSlots.length > 0) {
      const tPos = wallTorchSlots[0];
      lights.push({ x: tPos.x, y: tPos.y, size: 'small' });
      addPropEntity(
        { name: 'Tocha do Corredor', sprite: 'prop_tocha', placement: 'wall', hp: 14, blocks: true, tags: ['luz', 'fogo'] },
        tPos,
        [],
        { prefab: 'altar_do_farol', anchorSocket: 'wall' }
      );
    }
    const urnSlots = findCandidates((x, y) => hasAdjacentTileType(x, y, 'wall') && isSafeMidTile(x, y));
    if (urnSlots.length > 0) {
      const urnTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
      addPropEntity(propBySprite('prop_urna'), rng.pick(urnSlots), urnTags, { anchorSocket: 'wall' });
    }
    const piaSlots = findCandidates((x, y) => isSafeMidTile(x, y));
    if (piaSlots.length > 0) addPropEntity(propBySprite('prop_pia'), rng.pick(piaSlots));
    prefabs.push({ id: 'altar_do_farol', anchor: altarPos });
  }

  // 4B. Conteúdo oculto dentro das salas de Penumbra (escondido até abrir/espiar a porta!)
  for (const z of zones) {
    if (z.revealed) continue;
    const zSlots = findCandidates(() => true, z.id);
    if (zSlots.length > 0) {
      const lootPos = rng.pick(zSlots);
      const lootTmpl = biome.id === 'interior'
        ? propBySprite('prop_cofre')
        : biome.id === 'cais'
          ? propBySprite('prop_redes')
          : propBySprite('prop_estatua');
      addPropEntity(lootTmpl, lootPos, ['segredo'], { zoneId: z.id });
    }
    const zSlots2 = findCandidates(() => true, z.id);
    if (zSlots2.length > 0) {
      const secondPos = rng.pick(zSlots2);
      const secondTmpl = biome.id === 'interior'
        ? propBySprite('prop_barril')
        : biome.id === 'cais'
          ? propBySprite('prop_tonel')
          : propBySprite('prop_urna');
      addPropEntity(secondTmpl, secondPos, [], { zoneId: z.id });
    }
  }

  // 5. Item bônus se informante foi ajudado no ato anterior
  if (helpedInformant && act > 1) {
    const bonusPos = claimCandidate(
      (x, y) => heroSpawns.some(sp => manhattan({ x, y }, sp) <= 3),
      () => true,
      'z_main'
    );
    const bonusId = `obj_ajuda_a${act}`;
    entities[bonusId] = {
      id: bonusId,
      name: 'Frasco do Informante',
      kind: 'object',
      sprite: 'prop_frasco',
      fallbackSprite: 'prop_barril',
      zoneId: 'z_main',
      x: bonusPos.x,
      y: bonusPos.y,
      hp: 4,
      maxHp: 4,
      blocks: false,
      tags: ['liquido', 'cura', 'arremessavel'],
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
    };
  }

  // 6. Elemento-chave obrigatório no Ato III (SOCKET ESTRITO em z_main: apoiado em suporte ou com NPC!)
  let keyEntityId = null;
  if (act === 3 && episode?.keyElement) {
    const ke = episode.keyElement;
    keyEntityId = ke.kind === 'npc' ? `npc_chave_a${act}` : `obj_chave_a${act}`;

    if (ke.kind === 'npc') {
      const bossPos = claimCandidate(
        (x, y) => manhattan({ x, y }, exitApproach) <= 5 && manhattan({ x, y }, entranceAnchor) >= 8,
        (x, y) => manhattan({ x, y }, entranceAnchor) >= 6,
        'z_main'
      );
      entities[keyEntityId] = {
        id: keyEntityId,
        name: ke.name,
        kind: 'npc',
        gender: 'M',
        sprite: ke.sprite,
        fallbackSprite: ke.fallbackSprite || null,
        adorn: 'adorn_coroa_sal',
        anchorSocket: 'npc',
        zoneId: 'z_main',
        x: bossPos.x,
        y: bossPos.y,
        hp: 16,
        maxHp: 16,
        blocks: true,
        tags: [...ke.tags, 'chave_ato3'],
        faction: episode.faction,
        stats: { FOR: 2, DES: 1, INT: 1, CAR: 1 }
      };
    } else {
      let supportEnt = supportEntityIds
        .map(id => entities[id])
        .find(e => e && e.zoneId === 'z_main' && hasWalkableNeighbor(e.x, e.y));
      if (!supportEnt) {
        const pedPos = claimCandidate((x, y) => isSafeMidTile(x, y), null, 'z_main');
        supportEnt = addPropEntity(
          { name: 'Pedestal de Pedra', sprite: 'prop_altar', placement: 'center', hp: 12, blocks: true, tags: ['cobertura'] },
          pedPos,
          [],
          { zoneId: 'z_main', stamp: null }
        );
      } else {
        supportEnt.stamp = null;
      }
      entities[keyEntityId] = {
        id: keyEntityId,
        name: ke.name,
        kind: 'object',
        sprite: ke.sprite,
        fallbackSprite: ke.fallbackSprite || null,
        anchorSocket: 'support',
        supportedBy: supportEnt.id,
        zoneId: 'z_main',
        x: supportEnt.x,
        y: supportEnt.y,
        hp: 12,
        maxHp: 12,
        blocks: false,
        tags: [...ke.tags, 'chave_ato3'],
        faction: episode.faction,
        stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
      };
    }
  }

  // 7. Elenco de NPCs (2–3 visíveis em z_main + 1 opcional oculto na Penumbra)
  const mainNpcCount = 2 + (memList.includes('covarde_fugiu') && act === 2 ? 1 : 0);
  for (let i = 0; i < mainNpcCount; i += 1) {
    let arch;
    let pos;
    if (biome.id === 'interior' && i === 1 && reservedInnkeeperSlot) {
      arch = NPC_ARCHETYPES.find(a => a.id === 'estalajadeiro') || rng.pick(NPC_ARCHETYPES);
      pos = reservedInnkeeperSlot;
    } else {
      arch = i === 0 && episode?.factionPreferredNpc
        ? NPC_ARCHETYPES.find(a => a.id === episode.factionPreferredNpc) || rng.pick(NPC_ARCHETYPES)
        : rng.pick(NPC_ARCHETYPES);
      pos = claimCandidate(
        (x, y) =>
          manhattan({ x, y }, entranceAnchor) >= 6 &&
          heroSpawns.every(sp => manhattan({ x, y }, sp) >= 4),
        (x, y) => heroSpawns.every(sp => manhattan({ x, y }, sp) >= 2),
        'z_main'
      );
    }

    const temperament = rng.pick(NPC_TEMPERAMENTS);
    let roleTag = NPC_ROLES[i % NPC_ROLES.length];
    if (act === 1 && i === 0 && episode?.hook === 'CHAMADO_DIRETO') roleTag = 'refem';
    const id = `npc_${act}_${i + 1}`;
    const tags = [temperament, roleTag];

    if (
      (act === 1 && i === 0 && episode?.hook === 'IN_MEDIA_RES') ||
      (act === 2 && i === mainNpcCount - 1 && memList.includes('covarde_fugiu')) ||
      (i === 0 && episode?.chronicleHostileFaction)
    ) {
      if (!tags.includes('hostil')) tags.push('hostil');
    }

    const npcPerson = pickNpcEntry();
    const isNemesis = act === 2 && i === 0 && chronicle?.nemesis;
    const displayName = isNemesis ? `${chronicle.nemesis} (Nêmesis)` : formatNpcDisplayName(arch, npcPerson);
    if (isNemesis && !tags.includes('hostil')) tags.push('hostil');

    // Adorno surreal de 2ª camada em ~50% dos NPCs para leitura imediata de Realismo Mágico
    const adorn = i === 0 ? rng.pick(CHARACTER_ADORNS) : (rng.chance(0.45) ? rng.pick(CHARACTER_ADORNS) : null);

    entities[id] = {
      id,
      name: displayName,
      shortNpcName: isNemesis ? 'NÊM' : npcPerson.name,
      gender: npcPerson.gender,
      kind: 'npc',
      archetype: arch.id,
      sprite: arch.sprite,
      adorn,
      zoneId: 'z_main',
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

  // NPC misterioso/surreal escondido na primeira sala de Penumbra (revelado ao abrir/espiar!)
  const hiddenZone = zones.find(z => !z.revealed);
  if (hiddenZone) {
    const hiddenSlots = findCandidates(() => true, hiddenZone.id);
    if (hiddenSlots.length > 0) {
      const hPos = rng.pick(hiddenSlots);
      const arch = rng.pick(NPC_ARCHETYPES);
      const npcPerson = pickNpcEntry();
      const surrealSprite = rng.pick(SURREAL_NPC_SPRITES[biome.id] || SURREAL_NPC_SPRITES.interior);
      const hidId = `npc_${act}_penumbra`;
      entities[hidId] = {
        id: hidId,
        name: formatNpcDisplayName(arch, npcPerson),
        shortNpcName: npcPerson.name,
        gender: npcPerson.gender,
        kind: 'npc',
        archetype: arch.id,
        sprite: surrealSprite || arch.sprite,
        fallbackSprite: arch.sprite,
        adorn: rng.pick(CHARACTER_ADORNS),
        zoneId: hiddenZone.id,
        x: hPos.x,
        y: hPos.y,
        hp: arch.hp,
        maxHp: arch.hp,
        blocks: true,
        tags: [rng.pick(NPC_TEMPERAMENTS), 'informante'],
        faction: null,
        stats: { ...arch.stats }
      };
    }
  }

  lights.push({ x: exitApproach.x, y: exitApproach.y, size: 'small' });

  // Material poético da sala + Telegrafia de Pulso no chão
  const matPool = BIOME_MATERIALS[biome.id] || POETIC_MATERIAL_IDS;
  const material = rng.pick(matPool);
  const { phenomenon, pulseTiles } = buildPulseTiles(biome.id, tiles, zoneGrid, heroSpawns, exitPos, rng);

  const room = {
    biome: biome.id,
    biomeLabel: biome.label,
    shape: layout.shape,
    material,
    name: rng.pick(biome.names),
    width,
    height,
    tiles,
    zoneGrid,
    zones,
    lights,
    wallWindows: layout.wallWindows,
    prefabs,
    phenomenon,
    pulseTiles,
    exitId,
    exitApproach,
    entranceAnchor,
    keyEntityId,
    heroSpawns,
    smoky: memList.some(m => m.includes('incendio')) && act > 1
  };

  // Garante conectividade BFS 100% em z_main + acesso a cada porta de Penumbra e saída (sem furar paredes de anexos!)
  const protectedCoords = new Set([`${exitPos.x},${exitPos.y}`]);
  for (const d of penumbraDoors) protectedCoords.add(`${d.x},${d.y}`);
  for (const z of zones) {
    if (z.revealed || !z.bounds) continue;
    for (let y = z.bounds.y1 - 1; y <= z.bounds.y2 + 1; y += 1) {
      for (let x = z.bounds.x1 - 1; x <= z.bounds.x2 + 1; x += 1) {
        if (room.tiles[y]?.[x] === 'wall') protectedCoords.add(`${x},${y}`);
      }
    }
  }
  for (const ent of Object.values(entities)) {
    if (ent.sprite === 'prop_lareira' || ent.sprite === 'prop_tocha') {
      const adjWall = DIRS.map(([dx, dy]) => ({ x: ent.x + dx, y: ent.y + dy })).find(p => room.tiles[p.y]?.[p.x] === 'wall');
      if (adjWall) protectedCoords.add(`${adjWall.x},${adjWall.y}`);
    }
  }

  const mustReach = [exitPos, exitApproach, ...penumbraDoors.map(d => ({ x: d.x, y: d.y }))];
  if (keyEntityId && entities[keyEntityId]) {
    mustReach.push({ x: entities[keyEntityId].x, y: entities[keyEntityId].y });
  }

  for (const spawn of heroSpawns) {
    for (const target of mustReach) {
      let path = findPath(room, entities, spawn, target, { allowGoalBlocked: true });
      if (!path) {
        carveCorridor(room, entities, spawn, target, protectedCoords);
        path = findPath(room, entities, spawn, target, { allowGoalBlocked: true });
        if (!path) {
          for (const ent of Object.values(entities)) {
            if (ent.kind === 'object' && ent.blocks && ent.id !== lightId && !ent.tags.includes('penumbra_porta')) {
              ent.blocks = false;
            }
          }
        }
      }
    }
  }

  return { room, entities };
}

export function generateSecretObjectives(rng, players, episode, entities) {
  const entList = Object.values(entities || {}).filter(e => !e.zoneId || e.zoneId === 'z_main');
  const informant = entList.find(e => e.kind === 'npc' && e.tags.includes('informante'))
    || entList.find(e => e.kind === 'npc');
  const keyProp = entList.find(e => e.kind === 'object' && (e.tags.includes('alcool') || e.tags.includes('segredo')))
    || entList.find(e => e.kind === 'object');
  const tagChoice = rng.pick(['fogo', 'escorregadio', 'quebrado']);
  const pronoun = informant?.gender === 'F' ? 'deixá-la' : 'deixá-lo';

  const pool = [
    {
      id: 'interrogate_peaceful',
      text: `Arranque informação de ${informant ? informant.name : 'um informante'} sem ${pronoun} [hostil].`,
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
      text: 'Examine um objeto [segredo], porta de Penumbra ou destranque uma saída.'
    },
    {
      id: 'save_ally',
      text: 'Cure ou proteja um aliado ferido (HP abaixo de 50%) antes do fim.'
    }
  ];

  const shuffled = rng.shuffle(pool);
  return players.map((p, idx) => ({
    playerId: p.id,
    ...shuffled[idx % shuffled.length]
  }));
}

export function getRoleTemplate(roleId) {
  return ROLES[roleId] || ROLES.guerreiro;
}
