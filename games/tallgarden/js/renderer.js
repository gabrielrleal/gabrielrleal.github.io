// Tallgarden — Renderizador Canvas 2D Top-Down Oblíquo 3/4 (384x216 abrigando 20x12 exato = 320x192 px, Penumbra, Pulso e 2 Camadas)
import { GRID_H, GRID_W, STAGE_PX_H, STAGE_PX_W, TILE_SIZE } from './data.js';
import { isEntityVisible } from '../game-state.js';
import { createSpriteAtlas } from './sprites.js';

export const CANVAS_W = 384;
export const CANVAS_H = 216;
export const TILE_W = TILE_SIZE;
export const TILE_H = TILE_SIZE;

const ROLE_COLORS = {
  guerreiro: '#3fa7d6',
  ladra: '#48c78e',
  mago: '#b86bff',
  clerigo: '#f7c948'
};

const NPC_TITLE_STRIP_RE = /^(?:estalajadeir[oa]|guarda|viajante|mercadora?|fan[áa]tic[oa]|estivadora?)\s+/i;

export function tileVariantHash(x, y, seed = 7402) {
  let h = (Math.imul(x + 11, 73856093) ^ Math.imul(y + 17, 19349663) ^ Math.imul(Number(seed) || 7402, 83492791)) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * Métricas exatas 1:1 para o palco Top-Down 20x12 (320x192 px centralizado em 384x216 = 5x inteiro em 1080p!).
 */
export function getRoomMetrics(room) {
  const w = room?.width || GRID_W;
  const h = room?.height || GRID_H;
  const tileSize = TILE_SIZE;
  const mapW = w * tileSize;
  const mapH = h * tileSize;
  const originX = Math.round((CANVAS_W - mapW) / 2);
  const originY = Math.round((CANVAS_H - mapH) / 2);
  return { tileSize, tileW: tileSize, tileH: tileSize, mapW, mapH, originX, originY };
}

export function getRoomOrigin(room) {
  const m = getRoomMetrics(room);
  return { x: m.originX, y: m.originY, tileSize: m.tileSize, tileW: m.tileW, tileH: m.tileH };
}

export function tileToScreen(x, y, origin) {
  const ts = origin?.tileSize || TILE_SIZE;
  const px = Math.round((origin?.x ?? 32) + x * ts);
  const py = Math.round((origin?.y ?? 12) + y * ts);
  return {
    px,
    py,
    sx: px + Math.floor(ts / 2),
    sy: py + Math.floor(ts / 2)
  };
}

/**
 * Formata etiqueta compacta de Canvas para Heróis e NPCs:
 * - Separa o indicador (`!`, `?`, `…`, `+`) em badge próprio para que `!` + `BRAM` nunca pareça `IBRAM`;
 * - Nunca trunca em palavras de cenário (`Sobrevivente do Cais (Nêmesis)` -> `NÊM`, `Vigia (...)` -> `VIG`, `Reforço` -> `REF`);
 * - Marca `criticalHp: true` para heróis com PV <= 30%.
 */
export function formatEntityCanvasLabel(ent) {
  if (!ent || ent.hp <= 0) return null;

  if (ent.kind === 'hero') {
    const maxHp = Math.max(1, Number(ent.maxHp) || 20);
    const criticalHp = ent.hp / maxHp <= 0.3;
    const isHidden = Boolean(ent.tags?.includes('oculto'));
    const rawHero = String(ent.shortName || ent.name || 'HER')
      .replace(/\(.*\)/g, '')
      .trim()
      .split(/\s+/)[0] || 'HER';
    const text = rawHero.toUpperCase().slice(0, 3);
    const roleCol = ROLE_COLORS[ent.roleId] || '#f2efe9';

    let badge = '';
    let badgeBg = '';
    if (criticalHp) {
      badge = '+';
      badgeBg = '#eb4d4b';
    } else if (isHidden) {
      badge = '?';
      badgeBg = '#b86bff';
    }

    const badgeSpace = badge ? 8 : 0;
    return {
      kind: 'hero',
      badge,
      badgeBg,
      text,
      criticalHp,
      w: Math.max(19, text.length * 5 + 6 + badgeSpace),
      h: 9,
      borderColor: criticalHp ? '#eb4d4b' : roleCol,
      textColor: criticalHp ? '#ffb3b3' : '#f2efe9'
    };
  }

  if (ent.kind === 'npc') {
    const rawFull = String(ent.name || 'NPC').trim();
    let shortNpc = '';

    if (ent.shortNpcName) {
      shortNpc = String(ent.shortNpcName).trim().toUpperCase().slice(0, 4);
    } else if (/n[êe]mesis|sobrevivente/i.test(rawFull)) {
      shortNpc = 'NÊM';
    } else if (/^refor[çc]o\b/i.test(rawFull)) {
      shortNpc = 'REF';
    } else if (/^vigia\b/i.test(rawFull)) {
      shortNpc = 'VIG';
    } else if (/l[íi]der\b/i.test(rawFull)) {
      shortNpc = 'LÍD';
    } else {
      const cleaned = rawFull
        .replace(/\(.*\)/g, '')
        .replace(/\s+(?:do|da|dos|das|de)\s+.+$/i, '')
        .replace(NPC_TITLE_STRIP_RE, '')
        .trim();
      const token = (cleaned.split(/\s+/)[0] || 'NPC').toUpperCase();
      shortNpc = token.slice(0, 4);
    }

    const isHostile = Boolean(ent.tags?.includes('hostil'));
    const isInfo = Boolean(ent.tags?.includes('informante') || ent.tags?.includes('refem'));
    const badge = isHostile ? '!' : isInfo ? '…' : '';
    const badgeBg = isHostile ? '#eb4d4b' : isInfo ? '#f7c948' : '';
    const badgeSpace = badge ? 8 : 0;

    return {
      kind: 'npc',
      badge,
      badgeBg,
      text: shortNpc,
      criticalHp: false,
      w: Math.max(21, shortNpc.length * 5 + 6 + badgeSpace),
      h: 9,
      borderColor: isHostile ? '#eb4d4b' : isInfo ? '#f7c948' : '#525f76',
      textColor: isHostile ? '#ffb3b3' : isInfo ? '#f7c948' : '#c8d1e0'
    };
  }

  return null;
}

/**
 * Resolve colisões 2D entre etiquetas vizinhas em 384x216 (determinístico, também auditado pelo inspect-seed.mjs).
 */
export function layoutCanvasLabels(items, canvasW = CANVAS_W, canvasH = CANVAS_H) {
  const placed = [];
  const candidateOffsets = [
    [0, 0],
    [0, -10],
    [-16, -7],
    [16, -7],
    [-22, 0],
    [22, 0],
    [0, 26],
    [-18, 24],
    [18, 24],
    [0, -20],
    [-24, -15],
    [24, -15]
  ];

  const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) =>
    ax < bx + bw + 2 &&
    ax + aw + 2 > bx &&
    ay < by + bh + 1 &&
    ay + ah + 1 > by;

  for (const item of items) {
    const baseBx = Math.round(item.sx - item.w / 2);
    const baseBy = Math.round(item.topY - item.h - 2);
    let chosenBx = Math.max(2, Math.min(canvasW - item.w - 2, baseBx));
    let chosenBy = Math.max(2, Math.min(canvasH - item.h - 2, baseBy));

    for (const [ox, oy] of candidateOffsets) {
      const tx = Math.max(2, Math.min(canvasW - item.w - 2, baseBx + ox));
      const ty = Math.max(2, Math.min(canvasH - item.h - 2, baseBy + oy));
      const hit = placed.some(p => overlaps(tx, ty, item.w, item.h, p.bx, p.by, p.w, p.h));
      if (!hit) {
        chosenBx = tx;
        chosenBy = ty;
        break;
      }
    }

    const centerX = chosenBx + item.w / 2;
    const edgeY = chosenBy > item.topY ? chosenBy : chosenBy + item.h;
    const anchorX = Math.round(item.sx);
    const anchorY = Math.round(item.topY - 1);
    const distMoved = Math.hypot(centerX - anchorX, edgeY - anchorY);

    placed.push({
      ...item,
      bx: chosenBx,
      by: chosenBy,
      anchorX,
      anchorY,
      displaced: distMoved >= 6.5
    });
  }

  return placed;
}

export function createTallgardenRenderer(canvas, opts = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let cachedRoomKey = '';
  let stateRef = null;
  let rafId = null;
  let lastFrameTime = 0;
  let animTick = 0;
  let forceNextDraw = true;

  const atlas = createSpriteAtlas({
    ...opts.atlasOptions,
    onReady: () => {
      cachedRoomKey = '';
      forceNextDraw = true;
      if (typeof opts.onAtlasReady === 'function') opts.onAtlasReady();
    }
  });

  const staticLayer = document.createElement('canvas');
  staticLayer.width = CANVAS_W;
  staticLayer.height = CANVAS_H;
  const staticCtx = staticLayer.getContext('2d');
  staticCtx.imageSmoothingEnabled = false;

  const lightLayer = document.createElement('canvas');
  lightLayer.width = CANVAS_W;
  lightLayer.height = CANVAS_H;
  const lightCtx = lightLayer.getContext('2d');
  lightCtx.imageSmoothingEnabled = false;

  let eventQueue = [];
  let activeEvent = null;
  let eventElapsed = 0;
  let onQueueComplete = null;
  let focusLink = null;

  let flashUntil = 0;
  let shakeUntil = 0;
  let bannerText = '';
  let bannerUntil = 0;
  let d20Overlay = null;
  let floatingTexts = [];
  let particles = [];
  const entityPosOverride = new Map();

  function isReducedMotion() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function renderStaticRoom(room) {
    if (!room) return;
    staticCtx.fillStyle = '#090b10';
    staticCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const origin = getRoomOrigin(room);
    const ts = origin.tileSize;
    const seed = stateRef?.seed || 7402;
    const windowCoords = new Set((room.wallWindows || []).map(w => `${w.x},${w.y}`));

    for (let y = 0; y < room.height; y += 1) {
      for (let x = 0; x < room.width; x += 1) {
        const tile = room.tiles[y][x];
        const { px, py } = tileToScreen(x, y, origin);
        const hVal = tileVariantHash(x, y, seed);

        if (tile === 'wall') {
          const wallVar = windowCoords.has(`${x},${y}`) ? 3 : (hVal % 3);
          const spr = atlas.getTile('wall', room.biome, wallVar, ts);
          if (spr) staticCtx.drawImage(spr, px, py);
        } else if (tile === 'water') {
          const northIsFloor = y > 0 && room.tiles[y - 1]?.[x] === 'floor';
          const waterVar = (hVal & 3) * 2 + (northIsFloor ? 8 : 0);
          const spr = atlas.getTile('water', room.biome, waterVar, ts);
          if (spr) staticCtx.drawImage(spr, px, py);
        } else if (tile === 'exit') {
          const spr = atlas.getTile('exit', room.biome, 0, ts);
          if (spr) staticCtx.drawImage(spr, px, py);
        } else {
          const floorVar = hVal & 3;
          const spr = atlas.getTile('floor', room.biome, floorVar, ts);
          if (spr) staticCtx.drawImage(spr, px, py);
        }
      }
    }

    // Moldura fina Art Déco envolvendo exatamente a área 320x192 do palco 20x12
    staticCtx.strokeStyle = '#2b3347';
    staticCtx.lineWidth = 1;
    staticCtx.strokeRect(origin.x - 0.5, origin.y - 0.5, STAGE_PX_W + 1, STAGE_PX_H + 1);

    cachedRoomKey = `${seed}_${room.biome}_${room.name}_${room.width}x${room.height}_${room.material || 'padrao'}`;
  }

  function drawArtDecoBox(targetCtx, x, y, w, h, borderColor = '#f7c948', bgColor = '#0d111a') {
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(x, y, w, h);
    targetCtx.strokeStyle = borderColor;
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    targetCtx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
    targetCtx.fillStyle = borderColor;
    targetCtx.fillRect(x + 1, y + 1, 4, 4);
    targetCtx.fillRect(x + w - 5, y + 1, 4, 4);
    targetCtx.fillRect(x + 1, y + h - 5, 4, 4);
    targetCtx.fillRect(x + w - 5, y + h - 5, 4, 4);
  }

  function drawTileHighlight(gx, gy, origin, color = '#f7c948', isTarget = false) {
    const { px, py } = tileToScreen(gx, gy, origin);
    const ts = origin.tileSize;
    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = isTarget ? 1.5 : 2;
    if (isTarget) ctx.setLineDash([3, 2]);
    ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawCriticalHpRing(gx, gy, origin, now) {
    const { px, py } = tileToScreen(gx, gy, origin);
    const ts = origin.tileSize;
    const expand = isReducedMotion() ? 0 : Math.round(Math.sin(now * 0.008));
    ctx.save();
    ctx.strokeStyle = '#eb4d4b';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(px - expand + 0.5, py - expand + 0.5, ts + expand * 2 - 1, ts + expand * 2 - 1);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawActionLink(actorPos, targetPos, origin, color = '#f7c948') {
    const a = tileToScreen(actorPos.x, actorPos.y, origin);
    const b = tileToScreen(targetPos.x, targetPos.y, origin);
    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    ctx.setLineDash([]);

    const angle = Math.atan2(b.sy - a.sy, b.sx - a.sx);
    const headLen = 5;
    ctx.beginPath();
    ctx.moveTo(b.sx, b.sy);
    ctx.lineTo(b.sx - headLen * Math.cos(angle - 0.55), b.sy - headLen * Math.sin(angle - 0.55));
    ctx.moveTo(b.sx, b.sy);
    ctx.lineTo(b.sx - headLen * Math.cos(angle + 0.55), b.sy - headLen * Math.sin(angle + 0.55));
    ctx.stroke();
    ctx.restore();
  }

  function drawDeconflictedLabels(items) {
    const placed = layoutCanvasLabels(items, CANVAS_W, CANVAS_H);

    for (const p of placed) {
      if (!p.displaced) continue;
      const fromX = Math.max(p.bx + 2, Math.min(p.bx + p.w - 2, p.anchorX));
      const fromY = p.by > p.anchorY ? p.by : p.by + p.h;
      ctx.save();
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(p.anchorX, p.anchorY);
      ctx.stroke();

      ctx.strokeStyle = p.borderColor;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(p.anchorX, p.anchorY);
      ctx.stroke();
      ctx.fillStyle = p.borderColor;
      ctx.fillRect(p.anchorX - 1, p.anchorY - 1, 2, 2);
      ctx.restore();
    }

    for (const p of placed) {
      ctx.fillStyle = '#090b10';
      ctx.fillRect(p.bx, p.by, p.w, p.h);
      ctx.strokeStyle = p.borderColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(p.bx + 0.5, p.by + 0.5, p.w - 1, p.h - 1);

      let textAreaX = p.bx;
      let textAreaW = p.w;

      if (p.badge) {
        const bw = 6;
        ctx.fillStyle = p.badgeBg || p.borderColor;
        ctx.fillRect(p.bx + 1, p.by + 1, bw, p.h - 2);
        ctx.fillStyle = '#090b10';
        ctx.fillRect(p.bx + 1 + bw, p.by + 1, 2, p.h - 2);

        ctx.fillStyle = p.badge === '…' ? '#090b10' : '#f2efe9';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.badge === '…' ? '·' : p.badge, p.bx + 1 + bw / 2, p.by + 7);

        textAreaX = p.bx + bw + 2;
        textAreaW = p.w - (bw + 2);
      }

      ctx.fillStyle = p.textColor;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, textAreaX + textAreaW / 2, p.by + 7);
    }
  }

  function drawIntroVignette(now) {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const stars = [[20, 18], [48, 12], [108, 16], [170, 14], [312, 20], [356, 15], [336, 34]];
    ctx.fillStyle = '#8e9db5';
    for (const [sx, sy] of stars) ctx.fillRect(sx, sy, 1, 1);

    const lhX = 60;
    const lhY = 38;
    const sweep = isReducedMotion() ? 0 : Math.sin(now * 0.0016) * 12;
    for (let x = lhX + 6; x < CANVAS_W - 10; x += 2) {
      const t = (x - lhX) / 304;
      const halfSpread = 4 + t * 34;
      const cy = lhY + 6 + sweep * t;
      for (let y = Math.floor(cy - halfSpread); y < Math.floor(cy + halfSpread); y += 2) {
        if (y > 154) continue;
        if ((x + y) % 4 === 0) {
          ctx.fillStyle = t < 0.35 ? '#f7c948' : '#8e9db5';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Mar e ondas
    ctx.fillStyle = '#0b2239';
    ctx.fillRect(0, 158, CANVAS_W, CANVAS_H - 158);
    ctx.fillStyle = '#1b4965';
    ctx.fillRect(0, 158, CANVAS_W, 2);
    for (let y = 164; y < CANVAS_H - 4; y += 7) {
      const shift = isReducedMotion() ? 0 : Math.floor((now * 0.018 + y * 3) % 24);
      ctx.fillStyle = y < 180 ? '#3fa7d6' : '#1b4965';
      for (let x = 0; x < CANVAS_W; x += 24) {
        ctx.fillRect((x + shift) % CANVAS_W, y, 9, 1);
      }
    }

    // Promontório e Farol
    ctx.fillStyle = '#181f2c';
    ctx.beginPath();
    ctx.moveTo(0, 162);
    ctx.lineTo(14, 138);
    ctx.lineTo(42, 132);
    ctx.lineTo(78, 134);
    ctx.lineTo(106, 154);
    ctx.lineTo(114, 162);
    ctx.closePath();
    ctx.fill();

    for (let y = 0; y < 90; y += 1) {
      const halfW = 5 + Math.floor((y / 90) * 5);
      const isRedBand = (y >= 20 && y < 34) || (y >= 52 && y < 66);
      ctx.fillStyle = isRedBand ? '#a8202c' : '#e6e1d6';
      ctx.fillRect(lhX - halfW, lhY + 14 + y, halfW * 2, 1);
      ctx.fillStyle = isRedBand ? '#6e141c' : '#8e9db5';
      ctx.fillRect(lhX + Math.floor(halfW * 0.35), lhY + 14 + y, Math.ceil(halfW * 0.65), 1);
    }
    ctx.fillStyle = '#222936';
    ctx.fillRect(lhX - 8, lhY + 11, 16, 3);
    ctx.fillRect(lhX - 6, lhY - 2, 12, 3);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(lhX - 5, lhY + 1, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lhX - 2, lhY + 4, 4, 4);

    // Cartão do Episódio centralizado à direita em 384x216
    const ep = stateRef?.episode;
    drawArtDecoBox(ctx, 118, 24, 250, 128, '#f7c948', '#0d111a');
    ctx.fillStyle = '#8e9db5';
    ctx.textAlign = 'center';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(`EPISÓDIO #${ep?.episodeNum || 1} • SEED #${stateRef?.seed || 7402}`, 243, 42);

    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(ep?.title || 'TALLGARDEN', 243, 63);

    ctx.fillStyle = '#cf8e55';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(`FACÇÃO: ${String(ep?.faction || '').toUpperCase()}`, 243, 82);
    ctx.fillStyle = '#8e9db5';
    ctx.fillText(`CONFLITO: ${String(ep?.conflict || '').toUpperCase()}`, 243, 95);

    ctx.fillStyle = '#a8202c';
    ctx.fillRect(148, 104, 190, 20);
    ctx.strokeStyle = '#f7c948';
    ctx.strokeRect(148.5, 104.5, 189, 19);
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(`[!] TABU: [${String(ep?.taboo || 'FOGO').toUpperCase()}]`, 243, 117);

    ctx.fillStyle = '#48c78e';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('ENTER PARA INICIAR O ATO I', 243, 141);
  }

  function triggerImpactFx(now) {
    if (isReducedMotion()) return;
    flashUntil = now + 70;
    shakeUntil = now + 180;
  }

  function spawnExplosionParticles(origin, gx, gy) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    for (let i = 0; i < 18; i += 1) {
      const angle = (Math.PI * 2 * i) / 18;
      const speed = 0.55 + (i % 4) * 0.4;
      particles.push({
        x: sx,
        y: sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.4,
        color: i % 2 === 0 ? '#f7c948' : '#eb4d4b',
        life: 24
      });
    }
  }

  function startEvent(evt, now) {
    activeEvent = evt;
    eventElapsed = 0;
    const origin = getRoomOrigin(stateRef?.room);

    if (evt.type === 'BANNER') {
      bannerText = evt.text;
      bannerUntil = now + 1300;
    } else if (evt.type === 'TABOO_ALERT') {
      bannerText = `[!] TABU VIOLADO: [${String(evt.tag).toUpperCase()}]`;
      bannerUntil = now + 1600;
      triggerImpactFx(now);
    } else if (evt.type === 'ZONE_REVEAL') {
      bannerText = `PENUMBRA REVELADA: ${String(evt.zoneName || 'ANEXO').toUpperCase()}`;
      bannerUntil = now + 1400;
      flashUntil = now + 60;
    }

    if (typeof opts.onEvent === 'function') {
      opts.onEvent(evt, { activeBannerText: now < bannerUntil ? bannerText : '' });
    }

    if (evt.type === 'ROLL_D20') {
      focusLink = { actorId: evt.actorId || null, targetId: evt.targetId || null, verb: evt.verb || '' };
      d20Overlay = { ...evt, startedAt: now };
      if (evt.outcome === 'CRIT_FAIL' || evt.outcome === 'CRIT_SUCCESS') triggerImpactFx(now);
    } else if (evt.type === 'BUMP') {
      focusLink = { actorId: evt.actorId, targetId: evt.targetId, verb: focusLink?.verb || '' };
    } else if (evt.type === 'PROJECTILE') {
      focusLink = { actorId: evt.fromId, targetId: evt.toId, verb: focusLink?.verb || '' };
    } else if (evt.type === 'MOVE') {
      if (!focusLink || focusLink.actorId !== evt.entityId) {
        focusLink = { actorId: evt.entityId, targetId: null, verb: '' };
      }
    } else if (evt.type === 'EXPLOSION') {
      triggerImpactFx(now);
      spawnExplosionParticles(origin, evt.x, evt.y);
    } else if (evt.type === 'DAMAGE' || evt.type === 'HEAL') {
      const ent = stateRef?.entities?.[evt.entityId];
      if (ent) {
        const { sx, sy } = tileToScreen(ent.x, ent.y, origin);
        floatingTexts.push({
          x: sx,
          y: sy - 10,
          text: evt.type === 'HEAL' ? `+${evt.amount}` : `-${evt.amount}`,
          color: evt.type === 'HEAL' ? '#48c78e' : '#eb4d4b',
          life: 34
        });
      }
    }
  }

  function getEventDuration(evt) {
    if (!evt) return 0;
    const reduced = isReducedMotion();
    if (evt.type === 'ROLL_D20') return reduced ? 520 : 900;
    if (evt.type === 'MOVE') return reduced ? 160 : Math.min(520, (evt.path?.length || 2) * 100);
    if (evt.type === 'BUMP' || evt.type === 'PROJECTILE') return reduced ? 160 : 340;
    if (evt.type === 'EXPLOSION' || evt.type === 'TABOO_ALERT' || evt.type === 'ZONE_REVEAL') return reduced ? 420 : 760;
    if (evt.type === 'BANNER') return 620;
    if (evt.type === 'NARRATION') return reduced ? 480 : 780;
    return 160;
  }

  function advanceChoreography(dt, now) {
    if (!activeEvent && eventQueue.length > 0) startEvent(eventQueue.shift(), now);
    if (!activeEvent) return;

    eventElapsed += dt;
    const dur = getEventDuration(activeEvent);
    const t = dur > 0 ? Math.min(1, eventElapsed / dur) : 1;

    if (activeEvent.type === 'MOVE' && Array.isArray(activeEvent.path) && activeEvent.path.length > 1) {
      const segs = activeEvent.path.length - 1;
      const posFloat = t * segs;
      const idx = Math.min(segs - 1, Math.floor(posFloat));
      const frac = posFloat - idx;
      const a = activeEvent.path[idx];
      const b = activeEvent.path[idx + 1];
      entityPosOverride.set(activeEvent.entityId, {
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac
      });
    } else if (activeEvent.type === 'BUMP') {
      const actor = stateRef?.entities?.[activeEvent.actorId];
      const target = stateRef?.entities?.[activeEvent.targetId];
      if (actor && target) {
        const lunge = Math.sin(t * Math.PI) * 0.45;
        entityPosOverride.set(actor.id, {
          x: actor.x + (target.x - actor.x) * lunge,
          y: actor.y + (target.y - actor.y) * lunge
        });
      }
    }

    if (eventElapsed >= dur) {
      if (activeEvent.type === 'MOVE' || activeEvent.type === 'BUMP') {
        entityPosOverride.delete(activeEvent.entityId || activeEvent.actorId);
      }
      if (activeEvent.type === 'ROLL_D20') d20Overlay = null;
      activeEvent = null;
      if (eventQueue.length === 0) {
        focusLink = null;
        if (typeof onQueueComplete === 'function') {
          const cb = onQueueComplete;
          onQueueComplete = null;
          cb();
        }
      }
    }
  }

  function getEntityLivePos(ent) {
    if (!ent) return null;
    const ov = entityPosOverride.get(ent.id);
    return ov ? { x: ov.x, y: ov.y } : { x: ent.x, y: ent.y };
  }

  function drawD20Card(now) {
    if (!d20Overlay) return;
    const bx = 8;
    const by = 8;
    const bw = 118;
    const bh = 54;
    const borderCol = d20Overlay.outcome === 'CRIT_FAIL'
      ? '#eb4d4b'
      : d20Overlay.outcome === 'CRIT_SUCCESS'
        ? '#48c78e'
        : d20Overlay.outcome === 'SUCCESS'
          ? '#f7c948'
          : '#8e9db5';
    const bgCol = d20Overlay.outcome === 'CRIT_FAIL' ? '#240b10' : '#0d111a';
    drawArtDecoBox(ctx, bx, by, bw, bh, borderCol, bgCol);

    const cx = bx + Math.floor(bw / 2);
    ctx.fillStyle = '#cf8e55';
    ctx.textAlign = 'center';
    ctx.font = 'bold 7px monospace';
    ctx.fillText(`${String(d20Overlay.actorName || '').toUpperCase().slice(0, 7)} → ${d20Overlay.verb}`, cx, by + 14);

    const spin = !isReducedMotion() && (now - d20Overlay.startedAt) < 260;
    const shownRoll = spin ? ((Math.floor(now / 40) % 20) + 1) : d20Overlay.roll;
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 14px monospace';
    const modStr = d20Overlay.mod >= 0 ? `+${d20Overlay.mod}` : `${d20Overlay.mod}`;
    ctx.fillText(`D20:${shownRoll}(${modStr})`, cx, by + 31);

    ctx.fillStyle = borderCol;
    ctx.font = 'bold 7px monospace';
    const label = d20Overlay.outcome === 'CRIT_SUCCESS'
      ? '★ CRÍTICO!'
      : d20Overlay.outcome === 'CRIT_FAIL'
        ? '✕ FALHA CRÍTICA!'
        : d20Overlay.outcome === 'SUCCESS'
          ? `✓ SUCESSO • CD ${d20Overlay.dc}`
          : `✕ FALHOU • CD ${d20Overlay.dc}`;
    ctx.fillText(label, cx, by + 44);
  }

  function renderRoomFrame(now) {
    const room = stateRef?.room;
    if (!room) return;
    const seed = stateRef?.seed || 7402;
    const key = `${seed}_${room.biome}_${room.name}_${room.width}x${room.height}_${room.material || 'padrao'}`;
    if (key !== cachedRoomKey) renderStaticRoom(room);

    ctx.save();
    if (now < shakeUntil && !isReducedMotion()) {
      ctx.translate(((animTick % 2) === 0 ? 1 : -1) * 2, ((animTick % 3) === 0 ? 1 : -1) * 2);
    }

    ctx.drawImage(staticLayer, 0, 0);

    const origin = getRoomOrigin(room);
    const ts = origin.tileSize;
    const frame = Math.floor(now / 440) % 2;

    // 1. Água animada no Cais
    if (room.biome === 'cais' && frame === 1) {
      for (let y = 0; y < room.height; y += 1) {
        for (let x = 0; x < room.width; x += 1) {
          if (room.tiles[y][x] === 'water') {
            const northIsFloor = y > 0 && room.tiles[y - 1]?.[x] === 'floor';
            const waterVar = (tileVariantHash(x, y, seed) & 3) * 2 + 1 + (northIsFloor ? 8 : 0);
            const waterSpr = atlas.getTile('water', room.biome, waterVar, ts);
            const { px, py } = tileToScreen(x, y, origin);
            if (waterSpr) ctx.drawImage(waterSpr, px, py);
          }
        }
      }
    }

    // 2. Telegrafia de Pulso no chão (cantoneiras limpas na cor do fenômeno)
    if (Array.isArray(room.pulseTiles) && room.pulseTiles.length > 0) {
      const pColor = room.phenomenon?.color || '#3fa7d6';
      const pulseAlpha = isReducedMotion() ? 0.16 : 0.11 + Math.sin(now * 0.005) * 0.05;
      ctx.save();
      for (const pt of room.pulseTiles) {
        const { px, py } = tileToScreen(pt.x, pt.y, origin);
        ctx.fillStyle = pColor;
        ctx.globalAlpha = pulseAlpha;
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
        ctx.globalAlpha = 0.72;
        ctx.fillRect(px + 1, py + 1, 3, 1);
        ctx.fillRect(px + 1, py + 1, 1, 3);
        ctx.fillRect(px + ts - 4, py + ts - 2, 3, 1);
        ctx.fillRect(px + ts - 2, py + ts - 4, 1, 3);
      }
      ctx.restore();
    }

    // 3. Halos quentes suaves sob fontes de luz
    const warmHalo = atlas.get('halo_warm');
    if (warmHalo) {
      for (const light of room.lights || []) {
        const { sx, sy } = tileToScreen(light.x, light.y, origin);
        const rScale = light.size === 'small' ? 0.72 : 1.05;
        const dw = Math.round(warmHalo.width * rScale);
        const dh = Math.round(warmHalo.height * rScale);
        ctx.drawImage(warmHalo, Math.round(sx - dw / 2), Math.round(sy - dh / 2), dw, dh);
      }
    }

    // 4. Sinal discreto de HP crítico (<= 30%) em heróis feridos
    for (const ent of Object.values(stateRef.entities || {})) {
      if (ent && ent.kind === 'hero' && ent.hp > 0 && ent.hp / Math.max(1, ent.maxHp || 20) <= 0.3) {
        const pos = getEntityLivePos(ent);
        drawCriticalHpRing(pos.x, pos.y, origin, now);
      }
    }

    // 5. Destaques Top-Down de ação (ator -> alvo)
    if (focusLink) {
      const actorEnt = focusLink.actorId ? stateRef.entities?.[focusLink.actorId] : null;
      const targetEnt = focusLink.targetId ? stateRef.entities?.[focusLink.targetId] : null;
      const actorPos = getEntityLivePos(actorEnt);
      const targetPos = getEntityLivePos(targetEnt);
      const actorCol = ROLE_COLORS[actorEnt?.roleId] || '#f7c948';
      const targetCol = targetEnt?.tags?.includes('hostil') ? '#eb4d4b' : '#f7c948';

      if (actorPos && targetPos && actorEnt.id !== targetEnt.id) {
        drawActionLink(actorPos, targetPos, origin, actorCol);
      }
      if (actorPos) drawTileHighlight(actorPos.x, actorPos.y, origin, actorCol, false);
      if (targetPos && (!actorEnt || targetEnt.id !== actorEnt.id)) {
        drawTileHighlight(targetPos.x, targetPos.y, origin, targetCol, true);
      }
    }

    // 6. Entidades visíveis ordenadas por Y (2 Camadas + Material Poético + Penumbra ocultando salas fechadas)
    const entities = Object.values(stateRef.entities || {})
      .filter(e => e && (e.hp > 0 || (e.kind === 'object' && e.tags?.includes('quebrado'))) && isEntityVisible(stateRef, e))
      .map(e => {
        const pos = getEntityLivePos(e);
        return { ent: e, x: pos.x, y: pos.y };
      })
      .sort((a, b) => {
        if (a.y !== b.y) return a.y - b.y;
        const aSup = a.ent.supportedBy ? 1 : 0;
        const bSup = b.ent.supportedBy ? 1 : 0;
        if (aSup !== bSup) return aSup - bSup;
        return a.x - b.x;
      });

    const labelQueue = [];
    const roomMat = room.material || 'padrao';

    for (const item of entities) {
      const { ent, x, y } = item;
      const { px, py, sx } = tileToScreen(x, y, origin);
      const supportEnt = ent.supportedBy ? stateRef.entities?.[ent.supportedBy] : null;
      const isSupportedIntact = Boolean(supportEnt && supportEnt.hp > 0 && !supportEnt.tags?.includes('quebrado'));
      const liftY = isSupportedIntact ? -5 : 0;

      if (ent.tags?.includes('escorregadio')) {
        const poca = atlas.get('fx_poca', 0);
        if (poca) ctx.drawImage(poca, px, py);
      }

      let spr = null;
      if (ent.kind === 'object' && ent.tags?.includes('quebrado')) {
        const brokenKey = atlas.hasAtlasSprite(`${ent.sprite}_quebrado`)
          ? `${ent.sprite}_quebrado`
          : ent.fallbackSprite && atlas.hasAtlasSprite(`${ent.fallbackSprite}_quebrado`)
            ? `${ent.fallbackSprite}_quebrado`
            : 'prop_quebrado';
        spr = atlas.getComposed({ baseKey: brokenKey, frame, material: roomMat });
      } else if (ent.tags?.includes('penumbra_porta')) {
        const isOpen = ent.tags.includes('aberta') || !ent.blocks;
        spr = atlas.get(isOpen ? 'prop_porta_aberta' : 'prop_porta_penumbra', frame, 'prop_porta');
      } else if (ent.tags?.includes('saida') && !ent.tags?.includes('trancada') && atlas.hasAtlasSprite(`${ent.sprite}_aberta`)) {
        spr = atlas.get(`${ent.sprite}_aberta`, frame);
      } else if (ent.kind === 'object') {
        const applyMat = !ent.tags?.includes('luz') && !ent.tags?.includes('chave_ato3') ? roomMat : 'padrao';
        spr = atlas.getComposed({
          baseKey: ent.sprite,
          frame,
          fallbackKey: ent.fallbackSprite || null,
          material: applyMat,
          overlayKey: ent.stamp || null,
          overlayYOffset: -1
        });
      } else {
        // Heróis e NPCs (Camada 2A: adorno de personagem)
        spr = atlas.getComposed({
          baseKey: ent.sprite,
          frame,
          fallbackKey: ent.fallbackSprite || null,
          material: 'padrao',
          overlayKey: ent.adorn || null,
          overlayYOffset: 0
        });
      }

      const drawY = py + liftY;
      if (spr) ctx.drawImage(spr, px, drawY);

      // Marcador `?` convidativo sobre porta de Penumbra ainda fechada
      if (ent.tags?.includes('penumbra_porta') && ent.blocks) {
        const targetZone = room.zones?.find(z => z.id === ent.targetZoneId);
        if (targetZone && !targetZone.revealed) {
          ctx.fillStyle = '#090b10';
          ctx.fillRect(px + 9, py - 2, 7, 8);
          ctx.fillStyle = '#b86bff';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('?', px + 12.5, py + 5);
        }
      }

      if (ent.tags?.includes('fogo') && !ent.tags?.includes('luz')) {
        const fire = atlas.get('fx_fogo', frame);
        if (fire) ctx.drawImage(fire, px, drawY - 4);
      }

      const labelSpec = formatEntityCanvasLabel(ent);
      if (labelSpec) {
        labelQueue.push({
          ...labelSpec,
          sx,
          topY: drawY
        });
      }
    }

    // 7. Véu de Penumbra sobre zonas fechadas (mantém silhueta arquitetural visível, ocultando o interior)
    const closedZones = (room.zones || []).filter(z => !z.revealed);
    if (closedZones.length > 0 && Array.isArray(room.zoneGrid)) {
      const closedIds = new Set(closedZones.map(z => z.id));
      ctx.save();
      for (let y = 0; y < room.height; y += 1) {
        for (let x = 0; x < room.width; x += 1) {
          if (!closedIds.has(room.zoneGrid[y]?.[x])) continue;
          const { px, py } = tileToScreen(x, y, origin);
          ctx.fillStyle = 'rgba(7, 9, 18, 0.84)';
          ctx.fillRect(px, py, ts, ts);
          // Hachura arquitetural sutil indicando sala em Penumbra
          ctx.fillStyle = 'rgba(184, 107, 255, 0.14)';
          ctx.fillRect(px + 2, py + 2, 2, 2);
          ctx.fillRect(px + 10, py + 10, 2, 2);
        }
      }
      // Selo `?` discreto no centro de cada sala em Penumbra
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      for (const z of closedZones) {
        if (!z.bounds) continue;
        const cx = (z.bounds.x1 + z.bounds.x2 + 1) / 2;
        const cy = (z.bounds.y1 + z.bounds.y2 + 1) / 2;
        const pos = tileToScreen(cx - 0.5, cy - 0.5, origin);
        const tagText = `? ${String(z.name || 'PENUMBRA').split(/\s+/)[0].toUpperCase()}`;
        const bw = tagText.length * 4.5 + 8;
        ctx.fillStyle = 'rgba(9, 11, 16, 0.88)';
        ctx.fillRect(Math.round(pos.sx - bw / 2), Math.round(pos.sy - 5), Math.round(bw), 10);
        ctx.strokeStyle = '#6c4999';
        ctx.strokeRect(Math.round(pos.sx - bw / 2) + 0.5, Math.round(pos.sy - 5) + 0.5, Math.round(bw) - 1, 9);
        ctx.fillStyle = '#c8b4e8';
        ctx.fillText(tagText, pos.sx, pos.sy + 2.5);
      }
      ctx.restore();
    }

    // 8. Projétil e partículas
    if (activeEvent?.type === 'PROJECTILE') {
      const from = stateRef.entities[activeEvent.fromId];
      const to = stateRef.entities[activeEvent.toId];
      if (from && to) {
        const dur = getEventDuration(activeEvent);
        const t = Math.min(1, eventElapsed / Math.max(1, dur));
        const a = tileToScreen(from.x, from.y, origin);
        const b = tileToScreen(to.x, to.y, origin);
        const px = Math.round(a.sx + (b.sx - a.sx) * t);
        const py = Math.round(a.sy + (b.sy - a.sy) * t - Math.sin(t * Math.PI) * 20);
        ctx.fillStyle = '#090b10';
        ctx.fillRect(px - 3, py - 3, 6, 6);
        ctx.fillStyle = activeEvent.tag === 'fogo' ? '#f08a24' : activeEvent.tag === 'liquido' ? '#3fa7d6' : '#f7c948';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
      ctx.fillStyle = p.color || '#f7c948';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      if (p.life <= 0) particles.splice(i, 1);
    }

    // 9. Vinheta Noir Atmosférica suave + recortes limpos nas luzes
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    const vig = lightCtx.createRadialGradient(
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_H * 0.36,
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_W * 0.65
    );
    vig.addColorStop(0, 'rgba(5, 7, 12, 0.1)');
    vig.addColorStop(0.68, 'rgba(5, 7, 12, 0.42)');
    vig.addColorStop(1, 'rgba(4, 5, 10, 0.78)');
    lightCtx.fillStyle = vig;
    lightCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    lightCtx.globalCompositeOperation = 'destination-out';
    const largeHalo = atlas.get('halo_large');
    const smallHalo = atlas.get('halo_small');
    for (const light of room.lights || []) {
      const { sx, sy } = tileToScreen(light.x, light.y, origin);
      const halo = light.size === 'small' ? smallHalo : largeHalo;
      if (halo) lightCtx.drawImage(halo, Math.round(sx - halo.width / 2), Math.round(sy - halo.height / 2));
    }
    for (const ent of Object.values(stateRef.entities || {})) {
      if (ent && ent.hp > 0 && isEntityVisible(stateRef, ent) && (ent.tags?.includes('fogo') || ent.kind === 'hero' || ent.tags?.includes('saida'))) {
        const pos = getEntityLivePos(ent);
        const { sx, sy } = tileToScreen(pos.x, pos.y, origin);
        const halo = ent.tags?.includes('fogo') ? largeHalo : smallHalo;
        if (halo) lightCtx.drawImage(halo, Math.round(sx - halo.width / 2), Math.round(sy - halo.height / 2));
      }
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightLayer, 0, 0);

    // 10. Etiquetas anti-sobreposição + textos flutuantes + D20 + Banner
    drawDeconflictedLabels(labelQueue);

    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatingTexts[i];
      ft.y -= 0.3;
      ft.life -= 1;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(Math.round(ft.x - 11), Math.round(ft.y - 8), 22, 11);
      ctx.strokeStyle = ft.color || '#f2efe9';
      ctx.strokeRect(Math.round(ft.x - 11) + 0.5, Math.round(ft.y - 8) + 0.5, 21, 10);
      ctx.fillStyle = ft.color || '#f2efe9';
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    drawD20Card(now);

    if (bannerText && now < bannerUntil) {
      const isAlert = bannerText.includes('TABU') || bannerText.includes('COLAPSO');
      const isReveal = bannerText.includes('PENUMBRA');
      drawArtDecoBox(
        ctx,
        52,
        180,
        280,
        26,
        isAlert ? '#eb4d4b' : isReveal ? '#b86bff' : '#f7c948',
        isAlert ? '#240b10' : '#0d111a'
      );
      ctx.fillStyle = '#f2efe9';
      ctx.textAlign = 'center';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(bannerText.slice(0, 42), CANVAS_W / 2, 196);
    }

    if (now < flashUntil && !isReducedMotion()) {
      ctx.fillStyle = 'rgba(247, 201, 72, 0.2)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    ctx.restore();
  }

  function tick(now) {
    const dt = lastFrameTime ? Math.min(100, now - lastFrameTime) : 16;
    lastFrameTime = now;
    animTick += 1;

    advanceChoreography(dt, now);

    const hasMotion =
      forceNextDraw ||
      stateRef?.phase === 'INTRO' ||
      Boolean(activeEvent) ||
      eventQueue.length > 0 ||
      floatingTexts.length > 0 ||
      particles.length > 0 ||
      now < bannerUntil ||
      now < flashUntil ||
      now < shakeUntil ||
      animTick % 12 === 0;

    if (hasMotion && stateRef) {
      forceNextDraw = false;
      if (stateRef.phase === 'INTRO') drawIntroVignette(now);
      else if (stateRef.room) renderRoomFrame(now);
    }

    rafId = window.requestAnimationFrame(tick);
  }

  return {
    atlas,
    setState(state) {
      stateRef = state;
      cachedRoomKey = '';
      forceNextDraw = true;
    },
    playEvents(events, onComplete) {
      eventQueue = Array.isArray(events) ? [...events] : [];
      activeEvent = null;
      eventElapsed = 0;
      d20Overlay = null;
      focusLink = null;
      onQueueComplete = onComplete || null;
      forceNextDraw = true;
      if (eventQueue.length === 0 && typeof onQueueComplete === 'function') {
        const cb = onQueueComplete;
        onQueueComplete = null;
        cb();
      }
    },
    getActiveBannerText() {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return bannerText && now < bannerUntil ? bannerText : '';
    },
    setDebugOverlay({ d20 = null, link = null } = {}) {
      d20Overlay = d20 ? { ...d20, startedAt: 0 } : null;
      focusLink = link || null;
      forceNextDraw = true;
    },
    start() {
      if (rafId) return;
      lastFrameTime = 0;
      forceNextDraw = true;
      rafId = window.requestAnimationFrame(tick);
    },
    stop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }
  };
}
