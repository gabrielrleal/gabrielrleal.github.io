// Tallgarden — Geradores Procedurais Determinísticos por Zonas, Micro-Prefabs e Sockets (Mulberry32 + BFS, zero DOM)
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
  NPC_CATALOG,
  NPC_ROLES,
  NPC_TEMPERAMENTS,
  ROLES,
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

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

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

function buildInteriorLayout(width, height, rng) {
  const tiles = Array.from({ length: height }, () => Array.from({ length: width }, () => 'floor'));

  // Parede em L: fundo (y=0) e lateral esquerda (x=0)
  for (let x = 0; x < width; x += 1) tiles[0][x] = 'wall';
  for (let y = 0; y < height; y += 1) tiles[y][0] = 'wall';

  // Vão real na parede do fundo para a Porta dos Fundos (entre jambas de parede)
  const exitX = width - 2;
  const exitPos = { x: exitX, y: 0 };
  tiles[0][exitX] = 'exit';

  // Janelas na parede em L (metadados arquiteturais longe da porta e da lareira)
  const fireplacePos = { x: Math.min(5, width - 4), y: 1 };
  const wallWindows = [
    { x: Math.max(2, exitX - 2), y: 0, axis: 'top' },
    { x: 0, y: Math.max(3, Math.floor(height / 2)), axis: 'left' }
  ];

  return {
    tiles,
    shape: 'L_HALL',
    exitPos,
    exitApproach: { x: exitX, y: 1 },
    lightPos: fireplacePos,
    wallWindows,
    entranceAnchor: { x: 1, y: height - 2 }
  };
}

function buildCaisLayout(width, height, rng) {
  const pierShape = rng.chance(0.5) ? 'L' : 'T';
  // Começa tudo como água e esculpe o deck de madeira do píer em L ou T (cercado de água em 2–3 lados)
  const tiles = Array.from({ length: height }, () => Array.from({ length: width }, () => 'water'));

  let exitPos;
  let exitApproach;

  if (pierShape === 'L') {
    // Braço terrestre superior-esquerdo + braço longo avançando até a ponta direita e braço sul à esquerda
    const deckH = Math.max(3, Math.min(4, Math.floor(height * 0.44)));
    const stemW = Math.max(3, Math.min(4, Math.floor(width * 0.44)));

    // Braço norte (horizontal): x = 0..width-2, y = 0..deckH
    for (let y = 0; y <= deckH; y += 1) {
      for (let x = 0; x <= width - 2; x += 1) {
        tiles[y][x] = 'floor';
      }
    }
    // Braço oeste (vertical): x = 1..stemW, y = 0..height-2 (deixa água em x=0 na metade sul e água em y=height-1 e x=width-1 + baía interna!)
    for (let y = deckH + 1; y <= height - 2; y += 1) {
      for (let x = 1; x <= stemW; x += 1) {
        tiles[y][x] = 'floor';
      }
    }
    // Mureta/pilastra baixa APENAS no canto terrestre (0,0)-(1,0) (sem muralhão fechando o cais!)
    tiles[0][0] = 'wall';
    tiles[0][1] = 'wall';

    // Barco de Fuga ancorado NA ÁGUA exatamente ao lado da ponta sul ou leste do píer (oposto à entrada superior-esquerda!)
    if (rng.chance(0.5)) {
      exitApproach = { x: stemW, y: height - 2 };
      exitPos = { x: stemW + 1, y: height - 2 }; // tile 'water' colado na borda do braço sul
    } else {
      exitApproach = { x: width - 2, y: deckH };
      exitPos = { x: width - 1, y: deckH }; // tile 'water' na ponta leste do píer
    }
  } else {
    // Píer em 'T': cabeçalho terrestre estreito no topo e passarela central cercada de água à esquerda, à direita e ao sul (3 lados!)
    const headH = 2;
    const stemLeft = Math.max(2, Math.floor((width - 4) / 2));
    const stemRight = Math.min(width - 3, stemLeft + 3);

    for (let y = 0; y <= headH; y += 1) {
      for (let x = 1; x <= width - 2; x += 1) {
        tiles[y][x] = 'floor';
      }
    }
    for (let y = headH + 1; y <= height - 2; y += 1) {
      for (let x = stemLeft; x <= stemRight; x += 1) {
        tiles[y][x] = 'floor';
      }
    }
    // Pilastras baixas apenas no canto superior-esquerdo
    tiles[0][0] = 'wall';
    tiles[0][1] = 'wall';

    // Barco de Fuga na água na ponta sul do T (oposto à entrada no topo)
    const boatX = Math.min(stemRight, stemLeft + 2);
    exitApproach = { x: boatX, y: height - 2 };
    exitPos = { x: boatX, y: height - 1 }; // tile 'water' encostado na ponta do T
  }

  // Garante que exitApproach é 'floor' e exitPos permanece 'water'
  tiles[exitApproach.y][exitApproach.x] = 'floor';
  tiles[exitPos.y][exitPos.x] = 'water';

  // Poste de luz na borda do píer próximo ao miolo do depósito
  let lightPos = { x: 2, y: 2 };
  for (let y = 2; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (
        tiles[y][x] === 'floor' &&
        !(x === exitApproach.x && y === exitApproach.y) &&
        DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === 'water') &&
        manhattan({ x, y }, { x: 1, y: 1 }) >= 3
      ) {
        lightPos = { x, y };
        break;
      }
    }
  }

  return {
    tiles,
    shape: `PIER_${pierShape}`,
    exitPos,
    exitApproach,
    lightPos,
    wallWindows: [],
    entranceAnchor: { x: 2, y: 1 }
  };
}

function buildRuinasLayout(width, height, rng) {
  const tiles = Array.from({ length: height }, () => Array.from({ length: width }, () => 'floor'));

  // Paredes de pedra quebradas com brechas reais e dentes irregulares
  const topBreachX = Math.max(2, Math.floor(width * 0.35));
  const leftBreachY = Math.max(2, Math.floor(height * 0.45));
  for (let x = 0; x < width; x += 1) {
    tiles[0][x] = x === topBreachX ? 'floor' : 'wall';
  }
  for (let y = 0; y < height; y += 1) {
    tiles[y][0] = y === leftBreachY ? 'floor' : 'wall';
  }

  // Dentes de pedra / contrafortes arruinados ao longo das paredes norte e oeste (sem obstruir a frente da câmera!)
  tiles[1][1] = 'wall';
  if (width >= 9) tiles[1][Math.min(width - 4, topBreachX + 1)] = 'wall';
  if (height >= 9) tiles[Math.min(height - 3, leftBreachY + 1)][1] = 'wall';
  tiles[1][width - 1] = 'wall';
  tiles[height - 1][1] = 'wall';

  // Escadaria de saída dentro de um arco/vão aberto real na parede norte-leste (flanqueada por paredes)
  const exitX = width - 2;
  tiles[0][exitX - 1] = 'wall';
  tiles[0][exitX] = 'exit';
  tiles[0][exitX + 1] = 'wall';
  tiles[1][exitX] = 'floor';

  // Tocha encostada em parede intacta
  let lightPos = { x: 2, y: 1 };
  for (let x = 2; x < exitX - 1; x += 1) {
    if (tiles[1][x] === 'floor' && tiles[0][x] === 'wall') {
      lightPos = { x, y: 1 };
      break;
    }
  }

  return {
    tiles,
    shape: 'IRREGULAR_RUINS',
    exitPos: { x: exitX, y: 0 },
    exitApproach: { x: exitX, y: 1 },
    lightPos,
    wallWindows: [],
    entranceAnchor: { x: 1, y: height - 2 }
  };
}

function carveCorridor(room, entities, from, to, protectedCoords = new Set()) {
  let cx = from.x;
  let cy = from.y;
  const entityList = Object.values(entities);

  while (cx !== to.x || cy !== to.y) {
    if (cx !== to.x) {
      cx += cx < to.x ? 1 : -1;
    } else if (cy !== to.y) {
      cy += cy < to.y ? 1 : -1;
    }
    if (cx === to.x && cy === to.y) break;
    if (cx <= 0 || cy <= 0 || cx >= room.width - 1 || cy >= room.height - 1) continue;
    const coordKey = `${cx},${cy}`;
    if (protectedCoords.has(coordKey)) continue;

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

  const width = biome.id === 'cais' ? rng.int(9, 11) : rng.int(8, 11);
  const height = biome.id === 'cais' ? rng.int(9, 11) : rng.int(8, 11);

  const layout = biome.id === 'interior'
    ? buildInteriorLayout(width, height, rng)
    : biome.id === 'cais'
      ? buildCaisLayout(width, height, rng)
      : buildRuinasLayout(width, height, rng);

  const { tiles, exitPos, exitApproach, lightPos, entranceAnchor } = layout;

  const occupied = new Set([
    `${exitPos.x},${exitPos.y}`,
    `${exitApproach.x},${exitApproach.y}`,
    `${lightPos.x},${lightPos.y}`
  ]);
  const entities = {};
  const lights = [];
  const prefabs = [];
  let propSeq = 0;

  const isFloorInBounds = (x, y) =>
    x >= 0 && y >= 0 && x < width && y < height && tiles[y][x] === 'floor';

  const isFree = (x, y) => isFloorInBounds(x, y) && !occupied.has(`${x},${y}`);

  const hasAdjacentTileType = (x, y, targetType) =>
    DIRS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === targetType);

  const hasWalkableNeighbor = (x, y) =>
    DIRS.some(([dx, dy]) => isFloorInBounds(x + dx, y + dy));

  const addPropEntity = (tmpl, pos, extraTags = [], extraFields = {}) => {
    propSeq += 1;
    const id = extraFields.id || `obj_${act}_${propSeq}`;
    occupied.add(`${pos.x},${pos.y}`);
    const tags = Array.from(new Set([...(tmpl.tags || []), ...extraTags]));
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
      stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 },
      ...extraFields
    };
    return entities[id];
  };

  const findCandidates = filterFn => {
    const out = [];
    for (let y = 1; y < height; y += 1) {
      for (let x = 1; x < width; x += 1) {
        if (!isFree(x, y)) continue;
        if (filterFn(x, y)) out.push({ x, y });
      }
    }
    return out;
  };

  const claimCandidate = (filterFn, fallbackFn = null) => {
    const list = findCandidates(filterFn);
    if (list.length > 0) {
      const picked = rng.pick(list);
      occupied.add(`${picked.x},${picked.y}`);
      return picked;
    }
    if (fallbackFn) {
      const fb = findCandidates(fallbackFn);
      if (fb.length > 0) {
        const picked = rng.pick(fb);
        occupied.add(`${picked.x},${picked.y}`);
        return picked;
      }
    }
    const any = findCandidates(() => true);
    const picked = any[0] || { x: exitApproach.x, y: exitApproach.y };
    occupied.add(`${picked.x},${picked.y}`);
    return picked;
  };

  // 1. Fonte fixa de luz do bioma (socket estrito: parede em interior/ruinas, borda d'água no cais)
  lights.push({ x: lightPos.x, y: lightPos.y, size: 'large' });
  const lightId = `obj_luz_a${act}`;
  entities[lightId] = {
    id: lightId,
    name: biome.lightName,
    kind: 'object',
    sprite: biome.lightSprite,
    anchorSocket: biome.id === 'cais' ? 'water_edge' : 'wall',
    x: lightPos.x,
    y: lightPos.y,
    hp: 20,
    maxHp: 20,
    blocks: true,
    tags: biome.id === 'cais' ? ['luz', 'fragil'] : ['luz', 'fogo'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // 2. Entidade de saída no socket arquitetural (água adjacente ao píer no cais; vão real da parede nos demais)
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
    x: exitPos.x,
    y: exitPos.y,
    hp: 15,
    maxHp: 15,
    blocks: false,
    tags: exitLocked ? ['saida', 'trancada'] : ['saida'],
    stats: { FOR: 0, DES: 0, INT: 0, CAR: 0 }
  };

  // 3. Zona de entrada dos 4 heróis agrupados na extremidade oposta à saída
  const roles = partyRoles.length > 0 ? partyRoles : ['guerreiro', 'ladra', 'mago', 'clerigo'];
  const heroSpawns = [];
  const minDistFromExit = Math.max(5, Math.floor((width + height) * 0.45));
  for (let i = 0; i < roles.length; i += 1) {
    const candidates = findCandidates(
      (x, y) =>
        manhattan({ x, y }, entranceAnchor) <= 3 &&
        manhattan({ x, y }, exitPos) >= minDistFromExit
    ).sort((a, b) => manhattan(a, entranceAnchor) - manhattan(b, entranceAnchor));

    let pos;
    if (candidates.length > 0) {
      pos = candidates[0];
      occupied.add(`${pos.x},${pos.y}`);
    } else {
      pos = claimCandidate(
        (x, y) => manhattan({ x, y }, entranceAnchor) <= 4,
        (x, y) => manhattan({ x, y }, exitPos) >= 5
      );
    }
    heroSpawns.push(pos);
  }

  const isSafeMidTile = (x, y) =>
    isFree(x, y) &&
    manhattan({ x, y }, exitApproach) >= 2 &&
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

  // 4. Micro-Prefabs Semânticos por Bioma (substituem props espalhados sem contexto)
  const supportEntityIds = [];
  let reservedInnkeeperSlot = null;

  const propBySprite = spriteKey =>
    biome.props.find(p => p.sprite === spriteKey) || biome.props[0];

  if (biome.id === 'interior') {
    // Micro-Prefab A: Canto do Balcão (balcão em linha + barril atrás na parede + taverneiro atrás)
    const barRowY = 2;
    const bar1Pos = isFree(2, barRowY) ? { x: 2, y: barRowY } : claimCandidate((x, y) => y === 2 && x <= 4);
    const bar1 = addPropEntity(propBySprite('prop_balcao'), bar1Pos, [], { prefab: 'canto_do_balcao' });
    supportEntityIds.push(bar1.id);

    const bar2Pos = isFree(bar1Pos.x + 1, barRowY) ? { x: bar1Pos.x + 1, y: barRowY } : null;
    if (bar2Pos && manhattan(bar2Pos, exitApproach) >= 2) {
      addPropEntity(propBySprite('prop_balcao'), bar2Pos, [], { prefab: 'canto_do_balcao' });
    }

    const barrelBehindPos = isFree(1, 1)
      ? { x: 1, y: 1 }
      : claimCandidate((x, y) => hasAdjacentTileType(x, y, 'wall') && y <= 3);
    const barrelTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
    addPropEntity(propBySprite('prop_barril'), barrelBehindPos, barrelTags, { prefab: 'canto_do_balcao' });

    if (isFree(bar1Pos.x, 1)) {
      reservedInnkeeperSlot = { x: bar1Pos.x, y: 1 };
      occupied.add(`${reservedInnkeeperSlot.x},${reservedInnkeeperSlot.y}`);
    }
    prefabs.push({ id: 'canto_do_balcao', anchor: bar1Pos });

    // Micro-Prefab B: Mesa de Jogatina (mesa central + banquetas + jarro/caneca agrupados)
    const tablePos = claimCandidate(
      (x, y) => isSafeMidTile(x, y) && x >= 3 && x <= width - 3 && y >= 3 && y <= height - 3,
      (x, y) => isSafeMidTile(x, y)
    );
    const table = addPropEntity(propBySprite('prop_mesa'), tablePos, [], { prefab: 'mesa_de_jogatina' });
    supportEntityIds.unshift(table.id); // Mesa é suporte preferencial para relíquia no interior

    const adjTable = DIRS
      .map(([dx, dy]) => ({ x: tablePos.x + dx, y: tablePos.y + dy }))
      .filter(p => isFree(p.x, p.y) && manhattan(p, exitApproach) >= 1);

    if (adjTable[0]) {
      addPropEntity(propBySprite('prop_cadeira'), adjTable[0], [], { prefab: 'mesa_de_jogatina' });
    }
    if (adjTable[1]) {
      addPropEntity(propBySprite('prop_cadeira'), adjTable[1], [], { prefab: 'mesa_de_jogatina' });
    }
    if (adjTable[2]) {
      const mugTags = act === 1 && episode?.hook === 'DESCOBERTA_ACIDENTAL' ? ['segredo'] : [];
      addPropEntity(propBySprite('prop_jarro'), adjTable[2], mugTags, { prefab: 'mesa_de_jogatina' });
    }
    prefabs.push({ id: 'mesa_de_jogatina', anchor: tablePos });

    // Cofre Oculto encostado na parede lateral/fundo
    const safeWallSlots = findCandidates((x, y) => hasAdjacentTileType(x, y, 'wall') && isSafeMidTile(x, y));
    if (safeWallSlots.length > 0) {
      const safePos = rng.pick(safeWallSlots);
      const safeEnt = addPropEntity(propBySprite('prop_cofre'), safePos, [], { anchorSocket: 'wall' });
      supportEntityIds.push(safeEnt.id);
    }
  } else if (biome.id === 'cais') {
    // Micro-Prefab: Depósito do Cais (pilha de 2 caixotes + poste de luz + tonel/corda/balde na borda d'água)
    const crate1Pos = claimCandidate(
      (x, y) => isSafeMidTile(x, y) && manhattan({ x, y }, lightPos) <= 2,
      (x, y) => isSafeMidTile(x, y)
    );
    const crate1 = addPropEntity(propBySprite('prop_caixote'), crate1Pos, [], { prefab: 'deposito_do_cais' });
    supportEntityIds.push(crate1.id);

    const crate2Adj = DIRS
      .map(([dx, dy]) => ({ x: crate1Pos.x + dx, y: crate1Pos.y + dy }))
      .find(p => isSafeMidTile(p.x, p.y));
    if (crate2Adj) {
      addPropEntity(propBySprite('prop_caixote'), crate2Adj, [], { prefab: 'deposito_do_cais' });
    }

    const waterEdgePick = () =>
      claimCandidate(
        (x, y) => isSafeMidTile(x, y) && hasAdjacentTileType(x, y, 'water'),
        (x, y) => isFree(x, y) && hasAdjacentTileType(x, y, 'water')
      );

    const barrelTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
    addPropEntity(propBySprite('prop_tonel'), waterEdgePick(), barrelTags, {
      prefab: 'deposito_do_cais',
      anchorSocket: 'water_edge'
    });
    addPropEntity(propBySprite('prop_corda'), waterEdgePick(), [], {
      prefab: 'deposito_do_cais',
      anchorSocket: 'water_edge'
    });
    addPropEntity(propBySprite('prop_balde'), waterEdgePick(), [], {
      prefab: 'deposito_do_cais',
      anchorSocket: 'water_edge'
    });

    if (rng.chance(0.75)) {
      const netSlots = findCandidates((x, y) => isSafeMidTile(x, y) && hasAdjacentTileType(x, y, 'water'));
      if (netSlots.length > 0) {
        addPropEntity(propBySprite('prop_redes'), rng.pick(netSlots), [], { anchorSocket: 'water_edge' });
      }
    }
    prefabs.push({ id: 'deposito_do_cais', anchor: crate1Pos });
  } else {
    // Micro-Prefab: Altar do Farol (pedestal/altar + par de pilares formando corredor visual + tocha de parede)
    const altarPos = claimCandidate(
      (x, y) =>
        isSafeMidTile(x, y) &&
        x >= Math.max(4, Math.floor(width / 2)) &&
        x <= width - 3 &&
        y >= 2 &&
        y <= 3,
      (x, y) => isSafeMidTile(x, y)
    );
    const altar = addPropEntity(propBySprite('prop_altar'), altarPos, [], { prefab: 'altar_do_farol' });
    supportEntityIds.unshift(altar.id);

    // Par de pilares flanqueando o corredor visual da entrada (sudoeste) até o altar (nordeste)
    const leftPillarCandidates = [
      { x: altarPos.x - 2, y: altarPos.y },
      { x: altarPos.x - 2, y: altarPos.y + 1 },
      { x: altarPos.x - 1, y: altarPos.y + 2 }
    ];
    const rightPillarCandidates = [
      { x: altarPos.x, y: altarPos.y + 2 },
      { x: altarPos.x + 1, y: altarPos.y + 2 },
      { x: altarPos.x + 1, y: altarPos.y + 1 }
    ];
    const leftPillar = leftPillarCandidates.find(p => isSafeMidTile(p.x, p.y));
    if (leftPillar) addPropEntity(propBySprite('prop_pilar'), leftPillar, [], { prefab: 'altar_do_farol' });
    const rightPillar = rightPillarCandidates.find(p => isSafeMidTile(p.x, p.y));
    if (rightPillar) addPropEntity(propBySprite('prop_pilar'), rightPillar, [], { prefab: 'altar_do_farol' });

    // Tocha secundária encostada na parede oeste formando o eixo de luz
    const westWallTorch = findCandidates(
      (x, y) => x === 1 && tiles[y][0] === 'wall' && isSafeMidTile(x, y) && y >= 2 && y <= height - 3
    );
    if (westWallTorch.length > 0) {
      const tPos = westWallTorch[0];
      lights.push({ x: tPos.x, y: tPos.y, size: 'small' });
      addPropEntity(
        { name: 'Tocha do Corredor', sprite: 'prop_tocha', placement: 'wall', hp: 14, blocks: true, tags: ['luz', 'fogo'] },
        tPos,
        [],
        { prefab: 'altar_do_farol', anchorSocket: 'wall' }
      );
    }

    // Urna e Pia nas laterais das ruínas
    const wallUrnSlots = findCandidates((x, y) => hasAdjacentTileType(x, y, 'wall') && isSafeMidTile(x, y));
    if (wallUrnSlots.length > 0) {
      const urnTags = act === 1 && episode?.hook === 'IN_MEDIA_RES' ? ['fogo'] : [];
      addPropEntity(propBySprite('prop_urna'), rng.pick(wallUrnSlots), urnTags, { anchorSocket: 'wall' });
    }
    const basinSlots = findCandidates((x, y) => isSafeMidTile(x, y));
    if (basinSlots.length > 0) {
      addPropEntity(propBySprite('prop_pia'), rng.pick(basinSlots));
    }
    prefabs.push({ id: 'altar_do_farol', anchor: altarPos });
  }

  // 5. Item bônus se informante foi ajudado no ato anterior
  if (helpedInformant && act > 1) {
    const bonusPos = claimCandidate(
      (x, y) => heroSpawns.some(sp => manhattan({ x, y }, sp) <= 2),
      () => true
    );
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

  // 6. Elemento-chave obrigatório no Ato III (SOCKET ESTRITO: apoiado em altar/mesa/cofre/caixote ou com NPC!)
  let keyEntityId = null;
  if (act === 3 && episode?.keyElement) {
    const ke = episode.keyElement;
    keyEntityId = ke.kind === 'npc' ? `npc_chave_a${act}` : `obj_chave_a${act}`;

    if (ke.kind === 'npc') {
      const bossPos = claimCandidate(
        (x, y) => manhattan({ x, y }, exitApproach) <= 3 && manhattan({ x, y }, entranceAnchor) >= 4,
        (x, y) => manhattan({ x, y }, entranceAnchor) >= 4
      );
      entities[keyEntityId] = {
        id: keyEntityId,
        name: ke.name,
        kind: 'npc',
        gender: 'M',
        sprite: ke.sprite,
        fallbackSprite: ke.fallbackSprite || null,
        anchorSocket: 'npc',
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
      // Escolhe suporte físico real (Altar, Mesa, Cofre, Balcão ou Caixote) que tenha tile adjacente caminhável
      let supportEnt = supportEntityIds
        .map(id => entities[id])
        .find(e => e && hasWalkableNeighbor(e.x, e.y));

      if (!supportEnt) {
        const pedPos = claimCandidate((x, y) => isSafeMidTile(x, y));
        supportEnt = addPropEntity(
          { name: 'Pedestal de Pedra', sprite: 'prop_altar', placement: 'center', hp: 12, blocks: true, tags: ['cobertura'] },
          pedPos
        );
      }

      entities[keyEntityId] = {
        id: keyEntityId,
        name: ke.name,
        kind: 'object',
        sprite: ke.sprite,
        fallbackSprite: ke.fallbackSprite || null,
        anchorSocket: 'support',
        supportedBy: supportEnt.id,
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

  // 7. Elenco de NPCs distribuído entre o miolo e a saída (com concordância de gênero!)
  const npcCount = rng.int(2, 3) + (memList.includes('covarde_fugiu') && act === 2 ? 1 : 0);
  for (let i = 0; i < Math.min(4, npcCount); i += 1) {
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
          manhattan({ x, y }, entranceAnchor) >= 4 &&
          heroSpawns.every(sp => manhattan({ x, y }, sp) >= 3),
        (x, y) => heroSpawns.every(sp => manhattan({ x, y }, sp) >= 2)
      );
    }

    const temperament = rng.pick(NPC_TEMPERAMENTS);
    let roleTag = NPC_ROLES[i % NPC_ROLES.length];
    if (act === 1 && i === 0 && episode?.hook === 'CHAMADO_DIRETO') {
      roleTag = 'refem';
    }
    const id = `npc_${act}_${i + 1}`;
    const tags = [temperament, roleTag];

    if (
      (act === 1 && i === 0 && episode?.hook === 'IN_MEDIA_RES') ||
      (act === 2 && i === npcCount - 1 && memList.includes('covarde_fugiu')) ||
      (i === 0 && episode?.chronicleHostileFaction)
    ) {
      if (!tags.includes('hostil')) tags.push('hostil');
    }

    const npcPerson = pickNpcEntry();
    const isNemesis = act === 2 && i === 0 && chronicle?.nemesis;
    const displayName = isNemesis
      ? `${chronicle.nemesis} (Nêmesis)`
      : formatNpcDisplayName(arch, npcPerson);
    if (isNemesis && !tags.includes('hostil')) tags.push('hostil');

    entities[id] = {
      id,
      name: displayName,
      shortNpcName: isNemesis ? 'NÊM' : npcPerson.name,
      gender: npcPerson.gender,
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

  // Luz suave na saída em salas amplas
  if (width >= 10 || height >= 10) {
    lights.push({ x: exitApproach.x, y: exitApproach.y, size: 'small' });
  }

  const room = {
    biome: biome.id,
    biomeLabel: biome.label,
    shape: layout.shape,
    name: rng.pick(biome.names),
    width,
    height,
    tiles,
    lights,
    wallWindows: layout.wallWindows,
    prefabs,
    exitId,
    exitApproach,
    entranceAnchor,
    keyEntityId,
    heroSpawns,
    smoky: memList.some(m => m.includes('incendio')) && act > 1
  };

  // Protege sockets críticos durante qualquer abertura emergencial de corredor BFS
  const protectedCoords = new Set([`${exitPos.x},${exitPos.y}`]);
  for (const ent of Object.values(entities)) {
    if (ent.sprite === 'prop_lareira' || ent.sprite === 'prop_tocha') {
      const adjWall = DIRS
        .map(([dx, dy]) => ({ x: ent.x + dx, y: ent.y + dy }))
        .find(p => room.tiles[p.y]?.[p.x] === 'wall');
      if (adjWall) protectedCoords.add(`${adjWall.x},${adjWall.y}`);
    }
  }

  const mustReach = [exitPos, exitApproach];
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
        carveCorridor(room, entities, spawn, exitApproach, protectedCoords);
        carveCorridor(room, entities, exitApproach, target, protectedCoords);
        path = findPath(room, entities, spawn, target, { allowGoalBlocked: true });
        if (!path) {
          // Desbloqueia móveis intermediários mantendo paredes de socket e água do barco intactas
          for (const ent of Object.values(entities)) {
            if (ent.kind === 'object' && ent.blocks && ent.id !== lightId) {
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
  const entList = Object.values(entities || {});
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
