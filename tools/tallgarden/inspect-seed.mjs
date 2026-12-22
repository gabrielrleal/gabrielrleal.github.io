#!/usr/bin/env node
// Tallgarden — Olho Determinístico 1:1 (inspeção ASCII 20x12 + auditoria matemática de clipping, sobreposição, Penumbra e sockets sem browser!)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRID_H, GRID_W, POETIC_MATERIALS, ROLE_ORDER, ROLES, STAGE_PX_H, STAGE_PX_W, TILE_SIZE } from '../../games/tallgarden/js/data.js';
import { findPath, generateEpisode, generateRoom } from '../../games/tallgarden/js/procgen.js';
import { isEntityVisible } from '../../games/tallgarden/game-state.js';
import {
  CANVAS_H,
  CANVAS_W,
  formatEntityCanvasLabel,
  getRoomMetrics,
  getRoomOrigin,
  layoutCanvasLabels,
  tileToScreen
} from '../../games/tallgarden/js/renderer.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

export function renderRoomAscii(room, entities, opts = {}) {
  const revealPenumbra = Boolean(opts.revealPenumbra);
  const pulseSet = new Set((room.pulseTiles || []).map(p => `${p.x},${p.y}`));
  const closedZoneIds = new Set((room.zones || []).filter(z => !z.revealed).map(z => z.id));

  const grid = Array.from({ length: room.height }, (_, y) =>
    Array.from({ length: room.width }, (_, x) => {
      const tile = room.tiles[y][x];
      const zId = room.zoneGrid?.[y]?.[x] || 'z_main';
      if (!revealPenumbra && closedZoneIds.has(zId)) return '?';
      if (tile === 'wall') return '#';
      if (tile === 'water') return '~';
      if (tile === 'exit') return 'E';
      if (pulseSet.has(`${x},${y}`)) return ':';
      return '.';
    })
  );

  // Camada de entidades ordenadas por prioridade visual no ASCII
  const list = Object.values(entities || {});
  const stateShim = { room };

  // 1) Objetos comuns e superfícies
  for (const ent of list) {
    if (!ent || ent.hp <= 0 || ent.kind !== 'object') continue;
    if (!revealPenumbra && !isEntityVisible(stateShim, ent)) continue;
    if (ent.x < 0 || ent.y < 0 || ent.x >= room.width || ent.y >= room.height) continue;
    if (ent.tags?.includes('saida')) grid[ent.y][ent.x] = 'E';
    else if (ent.tags?.includes('penumbra_porta')) grid[ent.y][ent.x] = '+';
    else if (ent.tags?.includes('luz')) grid[ent.y][ent.x] = '*';
    else if (ent.tags?.includes('chave_ato3')) grid[ent.y][ent.x] = 'K';
    else grid[ent.y][ent.x] = ent.stamp ? 'S' : 'o';
  }

  // 2) NPCs
  for (const ent of list) {
    if (!ent || ent.hp <= 0 || ent.kind !== 'npc') continue;
    if (!revealPenumbra && !isEntityVisible(stateShim, ent)) continue;
    grid[ent.y][ent.x] = ent.tags?.includes('hostil') ? '!' : 'N';
  }

  // 3) Heróis (1..4)
  let heroNum = 1;
  for (const ent of list) {
    if (!ent || ent.hp <= 0 || ent.kind !== 'hero') continue;
    grid[ent.y][ent.x] = String(heroNum);
    heroNum += 1;
  }

  return grid.map(row => row.join('')).join('\n');
}

export function auditActLayout(seed, biomeId, actIndex, episode) {
  const { room, entities } = generateRoom(seed, biomeId, actIndex, [], ROLE_ORDER, null, episode);

  // Injeta os 4 heróis exatamente como startMatch faz
  const names = ['Lucas', 'Bia', 'Carla', 'Diego'];
  ROLE_ORDER.forEach((roleId, idx) => {
    const tmpl = ROLES[roleId];
    const sp = room.heroSpawns[idx] || { x: 2 + idx, y: room.height - 2 };
    entities[`hero_${roleId}`] = {
      id: `hero_${roleId}`,
      name: `${names[idx]} (${tmpl.name})`,
      shortName: names[idx],
      roleId,
      kind: 'hero',
      sprite: tmpl.sprite,
      x: sp.x,
      y: sp.y,
      hp: tmpl.maxHp,
      maxHp: tmpl.maxHp,
      blocks: true,
      tags: [],
      stats: { ...tmpl.stats }
    };
  });

  const stateShim = { room, entities };
  const metrics = getRoomMetrics(room);
  const origin = getRoomOrigin(room);
  const violations = [];

  // 1. Paridade exata 20x12 (320x192 px em 384x216)
  const gridParityOk =
    room.width === GRID_W &&
    room.height === GRID_H &&
    metrics.tileSize === TILE_SIZE &&
    metrics.mapW === STAGE_PX_W &&
    metrics.mapH === STAGE_PX_H &&
    metrics.originX >= 0 &&
    metrics.originY >= 0 &&
    metrics.originX + metrics.mapW <= CANVAS_W &&
    metrics.originY + metrics.mapH <= CANVAS_H;

  if (!gridParityOk) {
    violations.push(`grid_parity_failed:${room.width}x${room.height}`);
  }

  // 2. Auditoria de clipping de tiles e sobreposição 2D de etiquetas no Canvas 384x216
  let clippingViolations = 0;
  for (let y = 0; y < room.height; y += 1) {
    for (let x = 0; x < room.width; x += 1) {
      const { px, py } = tileToScreen(x, y, origin);
      if (px < 0 || py < 0 || px + TILE_SIZE > CANVAS_W || py + TILE_SIZE > CANVAS_H) {
        clippingViolations += 1;
      }
    }
  }

  const labelItems = [];
  for (const ent of Object.values(entities)) {
    if (!ent || ent.hp <= 0 || !isEntityVisible(stateShim, ent)) continue;
    const spec = formatEntityCanvasLabel(ent);
    if (!spec) continue;
    const { sx, py } = tileToScreen(ent.x, ent.y, origin);
    labelItems.push({ ...spec, sx, topY: py });
  }
  const placedLabels = layoutCanvasLabels(labelItems, CANVAS_W, CANVAS_H);
  let labelOverlapViolations = 0;
  for (let i = 0; i < placedLabels.length; i += 1) {
    const a = placedLabels[i];
    if (a.bx < 0 || a.by < 0 || a.bx + a.w > CANVAS_W || a.by + a.h > CANVAS_H) {
      clippingViolations += 1;
    }
    for (let j = i + 1; j < placedLabels.length; j += 1) {
      const b = placedLabels[j];
      const hit = a.bx < b.bx + b.w && a.bx + a.w > b.bx && a.by < b.by + b.h && a.by + a.h > b.by;
      if (hit) labelOverlapViolations += 1;
    }
  }
  if (clippingViolations > 0) violations.push(`clipping:${clippingViolations}`);
  if (labelOverlapViolations > 0) violations.push(`label_overlap:${labelOverlapViolations}`);

  // 3. Auditoria de Sockets & Penumbra
  const socketViolations = [];
  const exit = entities[room.exitId];
  if (!exit) {
    socketViolations.push('missing_exit');
  } else if (biomeId === 'cais') {
    if (room.tiles[exit.y]?.[exit.x] !== 'water') socketViolations.push('boat_not_on_water');
    if (!DIRS.some(([dx, dy]) => room.tiles[exit.y + dy]?.[exit.x + dx] === 'floor')) {
      socketViolations.push('boat_not_adjacent_pier');
    }
  } else {
    if (room.tiles[exit.y]?.[exit.x] !== 'exit') socketViolations.push('exit_not_in_wall_gap');
    if (room.tiles[exit.y]?.[exit.x - 1] !== 'wall' || room.tiles[exit.y]?.[exit.x + 1] !== 'wall') {
      socketViolations.push('exit_missing_jambs');
    }
  }

  for (const ent of Object.values(entities)) {
    if (ent.sprite === 'prop_lareira' || ent.sprite === 'prop_tocha') {
      const touchesWall = DIRS.some(([dx, dy]) => room.tiles[ent.y + dy]?.[ent.x + dx] === 'wall');
      if (!touchesWall) socketViolations.push(`light_not_on_wall:${ent.id}`);
    }
  }

  if (actIndex === 3) {
    const keyEnt = entities[room.keyEntityId];
    if (!keyEnt) socketViolations.push('missing_act3_key');
    else if (keyEnt.kind === 'object' && (!keyEnt.supportedBy || !entities[keyEnt.supportedBy])) {
      socketViolations.push('act3_key_floating');
    }
  }

  const closedZones = (room.zones || []).filter(z => !z.revealed);
  if (closedZones.length < 1) socketViolations.push('missing_penumbra_zone');
  for (const sv of socketViolations) violations.push(`socket:${sv}`);

  // 4. BFS conectividade 100%
  let bfsOk = true;
  const targetsToReach = [exit, ...Object.values(entities).filter(e => e.tags?.includes('penumbra_porta'))];
  if (actIndex === 3 && room.keyEntityId && entities[room.keyEntityId]) {
    targetsToReach.push(entities[room.keyEntityId]);
  }
  for (const sp of room.heroSpawns) {
    for (const t of targetsToReach) {
      if (!t) continue;
      const p = findPath(room, entities, sp, t, { allowGoalBlocked: true });
      if (!p || p.length < 2) {
        bfsOk = false;
        violations.push(`bfs_unreachable:${t.id}`);
      }
    }
  }

  const allNonHero = Object.values(entities).filter(e => e && e.hp > 0 && e.kind !== 'hero');
  const visibleEntities = allNonHero.filter(e => isEntityVisible(stateShim, e));
  const hiddenEntities = allNonHero.filter(e => !isEntityVisible(stateShim, e));
  const stampedSurfacesCount = Object.values(entities).filter(e => Boolean(e.stamp)).length;
  const adornedNpcsCount = Object.values(entities).filter(e => e.kind === 'npc' && Boolean(e.adorn)).length;

  return {
    act: actIndex,
    biome: biomeId,
    roomName: room.name,
    shape: room.shape,
    material: room.material,
    materialLabel: POETIC_MATERIALS[room.material]?.label || room.material,
    phenomenon: room.phenomenon?.name || '',
    gridSize: `${room.width}x${room.height}`,
    stagePx: `${metrics.mapW}x${metrics.mapH}`,
    gridParityOk,
    clippingViolations,
    labelOverlapViolations,
    socketViolations,
    bfsOk,
    penumbraZonesCount: closedZones.length,
    visibleTargetCount: visibleEntities.length,
    hiddenEntityCount: hiddenEntities.length,
    pulseTileCount: (room.pulseTiles || []).length,
    stampedSurfacesCount,
    adornedNpcsCount,
    asciiHidden: renderRoomAscii(room, entities, { revealPenumbra: false }),
    asciiRevealed: renderRoomAscii(room, entities, { revealPenumbra: true }),
    violations,
    ok: violations.length === 0
  };
}

export function inspectEpisodeSeed(seed) {
  const episode = generateEpisode(seed);
  const acts = episode.biomes.map((biomeId, idx) => auditActLayout(seed, biomeId, idx + 1, episode));
  const totalViolations = acts.reduce((sum, a) => sum + a.violations.length, 0);
  return {
    seed: episode.seed,
    rawSeed: seed,
    episode: {
      title: episode.title,
      faction: episode.faction,
      taboo: episode.taboo,
      conflict: episode.conflict,
      keyElementName: episode.keyElementName,
      biomes: episode.biomes
    },
    acts,
    totalViolations,
    ok: totalViolations === 0
  };
}

export function formatInspectionReport(report, opts = {}) {
  const showRevealed = Boolean(opts.revealPenumbra);
  const lines = [
    `=== TALLGARDEN INSPECT-SEED #${report.seed} ===`,
    `Episódio: "${report.episode.title}" | Facção: ${report.episode.faction} | Tabu: [${report.episode.taboo}] | Chave: ${report.episode.keyElementName}`,
    `Status Geral: ${report.ok ? 'OK (0 violações)' : `FALHA (${report.totalViolations} violações)`}`,
    'Legenda: # parede | ~ água | . piso | : pulso | ? penumbra | + porta | E saída | * luz | S mesa/superfície | o prop | N/! NPC | 1..4 heróis | K chave',
    ''
  ];

  for (const a of report.acts) {
    lines.push(
      `--- ATO ${a.act} • ${a.roomName} [${a.biome} / ${a.shape}] • Material: ${a.materialLabel} • Fenômeno: ${a.phenomenon} ---`
    );
    lines.push(
      `Grid: ${a.gridSize} (${a.stagePx}px em ${CANVAS_W}x${CANVAS_H}) | Alvos Visíveis T1: ${a.visibleTargetCount} | Ocultos em Penumbra: ${a.hiddenEntityCount} (${a.penumbraZonesCount} zona(s)) | Pulso: ${a.pulseTileCount} tiles | 2ª Camada: ${a.stampedSurfacesCount} carimbos, ${a.adornedNpcsCount} adornos`
    );
    lines.push(
      `Checks: Paridade=${a.gridParityOk ? 'OK' : 'ERR'} | Clipping=${a.clippingViolations} | SobreposiçãoEtiquetas=${a.labelOverlapViolations} | Sockets=${a.socketViolations.length} | BFS=${a.bfsOk ? 'OK' : 'ERR'}`
    );
    lines.push(showRevealed ? a.asciiRevealed : a.asciiHidden);
    if (a.violations.length > 0) {
      lines.push(`VIOLAÇÕES: ${a.violations.join(', ')}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const seedArg = args.find(a => !a.startsWith('--')) || '7402';
  const revealPenumbra = args.includes('--reveal');
  const asJson = args.includes('--json');
  const report = inspectEpisodeSeed(seedArg);
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatInspectionReport(report, { revealPenumbra }));
  }
  if (!report.ok) process.exit(1);
}
