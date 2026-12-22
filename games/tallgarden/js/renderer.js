// Tallgarden — Renderizador Canvas 2D Noir Tabletop Colorido (zoom dinâmico +30%, halos quentes, HP crítico, etiquetas com badge separado e leader line)
import { createSpriteAtlas } from './sprites.js';

export const CANVAS_W = 480;
export const CANVAS_H = 270;
export const TILE_W = 40;
export const TILE_H = 20;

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
 * Zoom dinâmico (~+25% a +30% sobre a base 40x20) usando múltiplos de 4 para manter
 * halfW e halfH inteiros exatos (zero serrilhado subpixel) e preencher o palco 480x270 sem cortar paredes!
 */
export function getRoomMetrics(room) {
  if (!room) return { tileW: 48, tileH: 24, originX: 240, originY: 36 };
  const w = room.width || 9;
  const h = room.height || 9;
  const span = w + h;

  let tileW = 44;
  if (span <= 16) tileW = 52;
  else if (span <= 18) tileW = 48;
  else if (span <= 20) tileW = 44;
  else tileW = 40;

  const tileH = tileW / 2;
  const isoH = span * (tileH / 2);
  const topWallAllowance = room.biome === 'cais' ? Math.round(tileH * 0.45) : Math.round(tileH * 0.92);
  const originX = Math.round(CANVAS_W / 2 + ((h - w) * (tileW / 4)));
  const idealOriginY = Math.round((CANVAS_H - isoH + topWallAllowance) / 2);
  const originY = Math.max(topWallAllowance + 6, Math.min(CANVAS_H - isoH - 8, idealOriginY));
  return { tileW, tileH, originX, originY };
}

export function getRoomOrigin(room) {
  const m = getRoomMetrics(room);
  return { x: m.originX, y: m.originY, tileW: m.tileW, tileH: m.tileH };
}

export function tileToScreen(x, y, origin) {
  const tw = origin?.tileW || TILE_W;
  const th = origin?.tileH || TILE_H;
  return {
    sx: Math.round(origin.x + (x - y) * (tw / 2)),
    sy: Math.round(origin.y + (x + y) * (th / 2))
  };
}

/**
 * Formata etiqueta compacta de Canvas para Heróis e NPCs:
 * - Separa o indicador (`!`, `?`, `..`, `+`) em badge próprio para que `!` + `BRAM` nunca pareça `IBRAM`;
 * - Nunca trunca em palavras de cenário (`Sobrevivente do Cais (Nêmesis)` -> `NÊM`, `Vigia (...)` -> `VIG`, `Reforço` -> `REF`, `Líder Infiltrado` -> `LÍD`);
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

    const badgeSpace = badge ? 9 : 0;
    return {
      kind: 'hero',
      badge,
      badgeBg,
      text,
      criticalHp,
      w: Math.max(20, text.length * 5 + 7 + badgeSpace),
      h: 10,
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
    const badgeSpace = badge ? 9 : 0;

    return {
      kind: 'npc',
      badge,
      badgeBg,
      text: shortNpc,
      criticalHp: false,
      w: Math.max(22, shortNpc.length * 5 + 7 + badgeSpace),
      h: 10,
      borderColor: isHostile ? '#eb4d4b' : isInfo ? '#f7c948' : '#525f76',
      textColor: isHostile ? '#ffb3b3' : isInfo ? '#f7c948' : '#c8d1e0'
    };
  }

  return null;
}

/**
 * Resolve colisões 2D entre etiquetas vizinhas buscando deslocamentos curtos laterais/superiores
 * e sinalizando `displaced: true` quando precisa desenhar leader line até a cabeça do sprite.
 */
export function layoutCanvasLabels(items, canvasW = CANVAS_W, canvasH = CANVAS_H) {
  const placed = [];
  const candidateOffsets = [
    [0, 0],
    [0, -11],
    [-16, -8],
    [16, -8],
    [-22, 0],
    [22, 0],
    [0, -22],
    [-18, -19],
    [18, -19]
  ];

  const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) =>
    ax < bx + bw + 2 &&
    ax + aw + 2 > bx &&
    ay < by + bh + 1 &&
    ay + ah + 1 > by;

  for (const item of items) {
    const baseBx = Math.round(item.sx - item.w / 2);
    const baseBy = Math.round(item.topY - item.h - 2);
    let chosenBx = Math.max(3, Math.min(canvasW - item.w - 3, baseBx));
    let chosenBy = Math.max(3, Math.min(canvasH - item.h - 3, baseBy));

    for (const [ox, oy] of candidateOffsets) {
      const tx = Math.max(3, Math.min(canvasW - item.w - 3, baseBx + ox));
      const ty = Math.max(3, Math.min(canvasH - item.h - 3, baseBy + oy));
      const hit = placed.some(p => overlaps(tx, ty, item.w, item.h, p.bx, p.by, p.w, p.h));
      if (!hit) {
        chosenBx = tx;
        chosenBy = ty;
        break;
      }
    }

    const centerX = chosenBx + item.w / 2;
    const bottomY = chosenBy + item.h;
    const anchorX = Math.round(item.sx);
    const anchorY = Math.round(item.topY - 1);
    const distMoved = Math.hypot(centerX - anchorX, bottomY - anchorY);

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
      if (typeof opts.onAtlasReady === 'function') {
        opts.onAtlasReady();
      }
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
    const { tileW, tileH } = origin;
    const halfW = Math.floor(tileW / 2);
    const seed = stateRef?.seed || 7402;
    const windowCoords = new Set((room.wallWindows || []).map(w => `${w.x},${w.y}`));

    for (let y = 0; y < room.height; y += 1) {
      for (let x = 0; x < room.width; x += 1) {
        const tile = room.tiles[y][x];
        const { sx, sy } = tileToScreen(x, y, origin);
        const hVal = tileVariantHash(x, y, seed);
        if (tile === 'wall') {
          const wallVar = windowCoords.has(`${x},${y}`) ? 3 : (hVal % 3);
          const spr = atlas.getTile('wall', room.biome, wallVar, tileW, tileH);
          const lift = spr?._wallLift ?? Math.round(tileH * 1.06);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy - lift);
        } else if (tile === 'water') {
          const waterVar = (hVal & 3) * 2; // frame 0 da variação espacial 0..3
          const spr = atlas.getTile('water', room.biome, waterVar, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        } else if (tile === 'exit') {
          const spr = atlas.getTile('exit', room.biome, 0, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        } else {
          const floorVar = hVal & 3;
          const spr = atlas.getTile('floor', room.biome, floorVar, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        }
      }
    }
    cachedRoomKey = `${seed}_${room.biome}_${room.name}_${room.width}x${room.height}`;
  }

  function drawArtDecoBox(targetCtx, x, y, w, h, borderColor = '#f7c948', bgColor = '#0d111a') {
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(x, y, w, h);
    targetCtx.strokeStyle = borderColor;
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    targetCtx.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
    targetCtx.fillStyle = borderColor;
    targetCtx.fillRect(x + 1, y + 1, 5, 5);
    targetCtx.fillRect(x + w - 6, y + 1, 5, 5);
    targetCtx.fillRect(x + 1, y + h - 6, 5, 5);
    targetCtx.fillRect(x + w - 6, y + h - 6, 5, 5);
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(x + 3, y + 3, 2, 2);
    targetCtx.fillRect(x + w - 5, y + 3, 2, 2);
    targetCtx.fillRect(x + 3, y + h - 5, 2, 2);
    targetCtx.fillRect(x + w - 5, y + h - 5, 2, 2);
  }

  function drawIsoHighlight(gx, gy, origin, color = '#f7c948', isTarget = false) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    const hw = origin.tileW / 2 - 2;
    const hh = origin.tileH / 2 - 1;
    const cy = sy + origin.tileH / 2;

    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, cy - hh);
    ctx.lineTo(sx + hw, cy);
    ctx.lineTo(sx, cy + hh);
    ctx.lineTo(sx - hw, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = isTarget ? 1.5 : 2;
    if (isTarget) ctx.setLineDash([3, 2]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isTarget) {
      ctx.fillStyle = color;
      ctx.fillRect(sx - 1, cy - hh - 2, 3, 3);
      ctx.fillRect(sx - 1, cy + hh - 1, 3, 3);
      ctx.fillRect(sx - hw - 1, cy - 1, 3, 3);
      ctx.fillRect(sx + hw - 1, cy - 1, 3, 3);
    }
    ctx.restore();
  }

  function drawCriticalHpRing(gx, gy, origin, now) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    const pulse = isReducedMotion() ? 0 : Math.sin(now * 0.008) * 1.2;
    const hw = Math.max(8, origin.tileW * 0.34 + pulse);
    const hh = Math.max(4, origin.tileH * 0.34 + pulse * 0.5);
    const cy = sy + Math.round(origin.tileH * 0.58);

    ctx.save();
    ctx.strokeStyle = '#eb4d4b';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(sx, cy - hh);
    ctx.lineTo(sx + hw, cy);
    ctx.lineTo(sx, cy + hh);
    ctx.lineTo(sx - hw, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawActionLink(actorPos, targetPos, origin, color = '#f7c948') {
    const a = tileToScreen(actorPos.x, actorPos.y, origin);
    const b = tileToScreen(targetPos.x, targetPos.y, origin);
    const ay = a.sy + Math.round(origin.tileH * 0.45);
    const by = b.sy + Math.round(origin.tileH * 0.45);

    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();
    ctx.setLineDash([]);

    const angle = Math.atan2(by - ay, b.sx - a.sx);
    const headLen = 6;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle - 0.55), by - headLen * Math.sin(angle - 0.55));
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle + 0.55), by - headLen * Math.sin(angle + 0.55));
    ctx.stroke();
    ctx.restore();
  }

  function drawDeconflictedLabels(items) {
    const placed = layoutCanvasLabels(items, CANVAS_W, CANVAS_H);

    // 1) Primeiro desenha as leader lines sutis das etiquetas que precisaram desviar de vizinhas
    for (const p of placed) {
      if (!p.displaced) continue;
      const fromX = Math.max(p.bx + 3, Math.min(p.bx + p.w - 3, p.anchorX));
      const fromY = p.by + p.h;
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

    // 2) Desenha as caixas das etiquetas com célula de badge separada à esquerda
    for (const p of placed) {
      ctx.fillStyle = '#090b10';
      ctx.fillRect(p.bx, p.by, p.w, p.h);
      ctx.strokeStyle = p.borderColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(p.bx + 0.5, p.by + 0.5, p.w - 1, p.h - 1);

      let textAreaX = p.bx;
      let textAreaW = p.w;

      if (p.badge) {
        const bw = 7;
        ctx.fillStyle = p.badgeBg || p.borderColor;
        ctx.fillRect(p.bx + 1, p.by + 1, bw, p.h - 2);
        // Divisória escura de 2px entre o badge (! / ? / ..) e a primeira letra do nome!
        ctx.fillStyle = '#090b10';
        ctx.fillRect(p.bx + 1 + bw, p.by + 1, 2, p.h - 2);

        ctx.fillStyle = p.badge === '…' ? '#090b10' : '#f2efe9';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.badge === '…' ? '·' : p.badge, p.bx + 1 + bw / 2, p.by + 7.5);

        textAreaX = p.bx + bw + 2;
        textAreaW = p.w - (bw + 2);
      }

      ctx.fillStyle = p.textColor;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, textAreaX + textAreaW / 2, p.by + 7.5);
    }
  }

  function drawIntroVignette(now) {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const stars = [[24, 22], [58, 14], [134, 20], [210, 16], [390, 24], [446, 18], [418, 42]];
    ctx.fillStyle = '#8e9db5';
    for (const [sx, sy] of stars) ctx.fillRect(sx, sy, 1, 1);

    const lhX = 76;
    const lhY = 48;

    const sweep = isReducedMotion() ? 0 : Math.sin(now * 0.0016) * 16;
    for (let x = lhX + 8; x < CANVAS_W - 12; x += 2) {
      const t = (x - lhX) / 380;
      const halfSpread = 5 + t * 44;
      const cy = lhY + 8 + sweep * t;
      for (let y = Math.floor(cy - halfSpread); y < Math.floor(cy + halfSpread); y += 2) {
        if (y > 194) continue;
        if ((x + y) % 4 === 0) {
          ctx.fillStyle = t < 0.35 ? '#f7c948' : '#8e9db5';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    ctx.fillStyle = '#0b2239';
    ctx.fillRect(0, 198, CANVAS_W, CANVAS_H - 198);
    ctx.fillStyle = '#1b4965';
    ctx.fillRect(0, 198, CANVAS_W, 2);

    for (let y = 205; y < CANVAS_H - 4; y += 8) {
      const shift = isReducedMotion() ? 0 : Math.floor((now * 0.018 + y * 3) % 28);
      ctx.fillStyle = y < 224 ? '#3fa7d6' : '#1b4965';
      for (let x = 0; x < CANVAS_W; x += 28) {
        ctx.fillRect((x + shift) % CANVAS_W, y, 11, 1);
      }
    }

    ctx.fillStyle = '#181f2c';
    ctx.beginPath();
    ctx.moveTo(0, 204);
    ctx.lineTo(18, 174);
    ctx.lineTo(52, 166);
    ctx.lineTo(98, 168);
    ctx.lineTo(132, 192);
    ctx.lineTo(142, 204);
    ctx.closePath();
    ctx.fill();

    const houses = [[18, 156, 16, 16], [36, 152, 18, 18], [100, 158, 16, 16]];
    for (const [hx, hy, hw, hh] of houses) {
      ctx.fillStyle = '#222936';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.fillStyle = '#090b10';
      ctx.fillRect(hx - 1, hy - 3, hw + 2, 3);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(hx + 4, hy + 5, 2, 3);
      ctx.fillRect(hx + hw - 6, hy + 5, 2, 3);
    }

    for (let y = 0; y < 112; y += 1) {
      const halfW = 6 + Math.floor((y / 112) * 6);
      const isRedBand = (y >= 24 && y < 42) || (y >= 64 && y < 82);
      ctx.fillStyle = isRedBand ? '#a8202c' : '#e6e1d6';
      ctx.fillRect(lhX - halfW, lhY + 18 + y, halfW * 2, 1);
      ctx.fillStyle = isRedBand ? '#6e141c' : '#8e9db5';
      ctx.fillRect(lhX + Math.floor(halfW * 0.35), lhY + 18 + y, Math.ceil(halfW * 0.65), 1);
    }
    ctx.fillStyle = '#222936';
    ctx.fillRect(lhX - 10, lhY + 14, 20, 4);
    ctx.fillRect(lhX - 8, lhY - 2, 16, 4);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(lhX - 6, lhY + 2, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lhX - 3, lhY + 5, 6, 6);

    const ep = stateRef?.episode;
    drawArtDecoBox(ctx, 148, 34, 310, 154, '#f7c948', '#0d111a');
    ctx.fillStyle = '#8e9db5';
    ctx.textAlign = 'center';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(`EPISÓDIO #${ep?.episodeNum || 1} • SEED #${stateRef?.seed || 7402}`, 303, 56);

    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(ep?.title || 'TALLGARDEN', 303, 82);

    ctx.fillStyle = '#cf8e55';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`FACÇÃO: ${String(ep?.faction || '').toUpperCase()}`, 303, 105);
    ctx.fillStyle = '#8e9db5';
    ctx.fillText(`CONFLITO: ${String(ep?.conflict || '').toUpperCase()}`, 303, 121);

    ctx.fillStyle = '#a8202c';
    ctx.fillRect(197, 134, 212, 22);
    ctx.strokeStyle = '#f7c948';
    ctx.strokeRect(197.5, 134.5, 211, 21);
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`[!] TABU DA NOITE: [${String(ep?.taboo || 'FOGO').toUpperCase()}]`, 303, 149);

    ctx.fillStyle = '#48c78e';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('PRESSIONE ENTER PARA INICIAR O ATO I', 303, 174);
  }

  function triggerImpactFx(now) {
    if (isReducedMotion()) return;
    flashUntil = now + 70;
    shakeUntil = now + 180;
  }

  function spawnExplosionParticles(origin, gx, gy) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    for (let i = 0; i < 20; i += 1) {
      const angle = (Math.PI * 2 * i) / 20;
      const speed = 0.65 + (i % 4) * 0.45;
      particles.push({
        x: sx,
        y: sy + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        color: i % 2 === 0 ? '#f7c948' : '#eb4d4b',
        life: 26
      });
    }
  }

  function startEvent(evt, now) {
    activeEvent = evt;
    eventElapsed = 0;
    const origin = getRoomOrigin(stateRef?.room);

    // Atualiza banner ANTES de opts.onEvent para a TV saber se há banner central ativo
    if (evt.type === 'BANNER') {
      bannerText = evt.text;
      bannerUntil = now + 1300;
    } else if (evt.type === 'TABOO_ALERT') {
      bannerText = `[!] TABU VIOLADO: [${String(evt.tag).toUpperCase()}]`;
      bannerUntil = now + 1600;
      triggerImpactFx(now);
    }

    if (typeof opts.onEvent === 'function') {
      opts.onEvent(evt, { activeBannerText: now < bannerUntil ? bannerText : '' });
    }

    if (evt.type === 'ROLL_D20') {
      focusLink = {
        actorId: evt.actorId || null,
        targetId: evt.targetId || null,
        verb: evt.verb || ''
      };
      d20Overlay = { ...evt, startedAt: now };
      if (evt.outcome === 'CRIT_FAIL' || evt.outcome === 'CRIT_SUCCESS') {
        triggerImpactFx(now);
      }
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
          y: sy - 14,
          text: evt.type === 'HEAL' ? `+${evt.amount}` : `-${evt.amount}`,
          color: evt.type === 'HEAL' ? '#48c78e' : '#eb4d4b',
          life: 36
        });
      }
    }
  }

  function getEventDuration(evt) {
    if (!evt) return 0;
    const reduced = isReducedMotion();
    if (evt.type === 'ROLL_D20') return reduced ? 550 : 950;
    if (evt.type === 'MOVE') return reduced ? 180 : Math.min(540, (evt.path?.length || 2) * 120);
    if (evt.type === 'BUMP' || evt.type === 'PROJECTILE') return reduced ? 180 : 360;
    if (evt.type === 'EXPLOSION' || evt.type === 'TABOO_ALERT') return reduced ? 450 : 800;
    if (evt.type === 'BANNER') return 650;
    if (evt.type === 'NARRATION') return reduced ? 520 : 820;
    return 180;
  }

  function advanceChoreography(dt, now) {
    if (!activeEvent && eventQueue.length > 0) {
      startEvent(eventQueue.shift(), now);
    }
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
      if (activeEvent.type === 'ROLL_D20') {
        d20Overlay = null;
      }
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
    const bx = 10;
    const by = 10;
    const bw = 134;
    const bh = 64;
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
    ctx.font = 'bold 8px monospace';
    const header = `${String(d20Overlay.actorName || '').toUpperCase().slice(0, 8)} → ${d20Overlay.verb}`;
    ctx.fillText(header, cx, by + 16);

    const spin = !isReducedMotion() && (now - d20Overlay.startedAt) < 260;
    const shownRoll = spin ? ((Math.floor(now / 40) % 20) + 1) : d20Overlay.roll;
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 18px monospace';
    const modStr = d20Overlay.mod >= 0 ? `+${d20Overlay.mod}` : `${d20Overlay.mod}`;
    ctx.fillText(`D20:${shownRoll}(${modStr})`, cx, by + 37);

    ctx.fillStyle = borderCol;
    ctx.font = 'bold 8px monospace';
    const label = d20Overlay.outcome === 'CRIT_SUCCESS'
      ? '★ CRÍTICO!'
      : d20Overlay.outcome === 'CRIT_FAIL'
        ? '✕ FALHA CRÍTICA!'
        : d20Overlay.outcome === 'SUCCESS'
          ? `✓ SUCESSO • CD ${d20Overlay.dc}`
          : `✕ FALHOU • CD ${d20Overlay.dc}`;
    ctx.fillText(label, cx, by + 53);
  }

  function renderRoomFrame(now) {
    const room = stateRef?.room;
    if (!room) return;
    const seed = stateRef?.seed || 7402;

    const key = `${seed}_${room.biome}_${room.name}_${room.width}x${room.height}`;
    if (key !== cachedRoomKey) {
      renderStaticRoom(room);
    }

    ctx.save();
    if (now < shakeUntil && !isReducedMotion()) {
      const dx = ((animTick % 2) === 0 ? 1 : -1) * 3;
      const dy = ((animTick % 3) === 0 ? 1 : -1) * 2;
      ctx.translate(dx, dy);
    }

    ctx.drawImage(staticLayer, 0, 0);

    const origin = getRoomOrigin(room);
    const frame = Math.floor(now / 440) % 2;
    const halfTileW = Math.floor(origin.tileW / 2);

    // Água animada no Cais preservando variação espacial determinística por (x, y)
    if (room.biome === 'cais' && frame === 1) {
      for (let y = 0; y < room.height; y += 1) {
        for (let x = 0; x < room.width; x += 1) {
          if (room.tiles[y][x] === 'water') {
            const waterVar = (tileVariantHash(x, y, seed) & 3) * 2 + 1;
            const waterSpr = atlas.getTile('water', room.biome, waterVar, origin.tileW, origin.tileH);
            const { sx, sy } = tileToScreen(x, y, origin);
            ctx.drawImage(waterSpr, sx - halfTileW, sy);
          }
        }
      }
    }

    // Halos quentes suaves sob os postes, lareiras e tochas (atmosfera noir sem chuvisco!)
    const warmHalo = atlas.get('halo_warm');
    if (warmHalo) {
      for (const light of room.lights || []) {
        const { sx, sy } = tileToScreen(light.x, light.y, origin);
        const rScale = light.size === 'small' ? 0.72 : 1.05;
        const dw = Math.round(warmHalo.width * rScale);
        const dh = Math.round(warmHalo.height * rScale * 0.72);
        ctx.drawImage(warmHalo, Math.round(sx - dw / 2), Math.round(sy + origin.tileH * 0.3 - dh / 2), dw, dh);
      }
    }

    // Sinal discreto de HP crítico (<= 30%) no tile de heróis feridos
    for (const ent of Object.values(stateRef.entities || {})) {
      if (ent && ent.kind === 'hero' && ent.hp > 0 && ent.hp / Math.max(1, ent.maxHp || 20) <= 0.3) {
        const pos = getEntityLivePos(ent);
        drawCriticalHpRing(pos.x, pos.y, origin, now);
      }
    }

    // Destaques isométricos de ação (ator -> alvo)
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
      if (actorPos) drawIsoHighlight(actorPos.x, actorPos.y, origin, actorCol, false);
      if (targetPos && (!actorEnt || targetEnt.id !== actorEnt.id)) {
        drawIsoHighlight(targetPos.x, targetPos.y, origin, targetCol, true);
      }
    }

    // Entidades ordenadas por profundidade (x + y), garantindo que relíquia apoiada desenhe SOBRE seu suporte
    const entities = Object.values(stateRef.entities || {})
      .filter(e => e && (e.hp > 0 || (e.kind === 'object' && e.tags?.includes('quebrado'))))
      .map(e => {
        const pos = getEntityLivePos(e);
        return { ent: e, x: pos.x, y: pos.y };
      })
      .sort((a, b) => {
        const depthDiff = (a.x + a.y) - (b.x + b.y);
        if (depthDiff !== 0) return depthDiff;
        const aSup = a.ent.supportedBy ? 1 : 0;
        const bSup = b.ent.supportedBy ? 1 : 0;
        return aSup - bSup;
      });

    const labelQueue = [];

    for (const item of entities) {
      const { ent, x, y } = item;
      const { sx, sy } = tileToScreen(x, y, origin);
      const isBoatOnWater = ent.sprite === 'prop_barco' && room.tiles[Math.round(y)]?.[Math.round(x)] === 'water';
      const supportEnt = ent.supportedBy ? stateRef.entities?.[ent.supportedBy] : null;
      const isSupportedIntact = Boolean(supportEnt && supportEnt.hp > 0 && !supportEnt.tags?.includes('quebrado'));

      const elevationLift = isSupportedIntact ? Math.round(origin.tileH * 0.55) : 0;
      const waterSink = isBoatOnWater ? 3 : 0;
      const footY = sy + Math.round(origin.tileH * 0.64) - elevationLift + waterSink;

      if (ent.tags?.includes('escorregadio')) {
        const poca = atlas.get('fx_poca', 0);
        if (poca) {
          const ax = poca._anchorX ?? Math.round(poca.width / 2);
          const ay = poca._anchorY ?? Math.round(poca.height / 2);
          ctx.drawImage(poca, sx - ax, footY - ay);
        }
      }

      let spr = null;
      if (ent.kind === 'object' && ent.tags?.includes('quebrado')) {
        spr =
          (atlas.hasAtlasSprite(`${ent.sprite}_quebrado`) && atlas.get(`${ent.sprite}_quebrado`, frame)) ||
          (ent.fallbackSprite && atlas.hasAtlasSprite(`${ent.fallbackSprite}_quebrado`) && atlas.get(`${ent.fallbackSprite}_quebrado`, frame)) ||
          atlas.get('prop_quebrado', frame);
      } else if (ent.tags?.includes('saida') && !ent.tags?.includes('trancada') && atlas.hasAtlasSprite(`${ent.sprite}_aberta`)) {
        spr = atlas.get(`${ent.sprite}_aberta`, frame);
      } else {
        spr = atlas.get(ent.sprite, frame, ent.fallbackSprite || null);
      }

      let spriteTopY = footY - 18;
      if (spr) {
        const anchorX = spr._anchorX ?? Math.round(spr.width / 2);
        const anchorY = spr._anchorY ?? (spr.height - 2);
        const ox = Math.round(sx - anchorX);
        const oy = Math.round(footY - anchorY);
        ctx.drawImage(spr, ox, oy);
        spriteTopY = oy;
      }

      if (ent.tags?.includes('fogo') && !ent.tags?.includes('luz')) {
        const fire = atlas.get('fx_fogo', frame);
        if (fire) {
          const ax = fire._anchorX ?? Math.round(fire.width / 2);
          ctx.drawImage(fire, sx - ax, spriteTopY - 5);
        }
      }

      const labelSpec = formatEntityCanvasLabel(ent);
      if (labelSpec) {
        labelQueue.push({
          ...labelSpec,
          sx,
          topY: spriteTopY
        });
      }
    }

    // Projétil em arco colorido
    if (activeEvent?.type === 'PROJECTILE') {
      const from = stateRef.entities[activeEvent.fromId];
      const to = stateRef.entities[activeEvent.toId];
      if (from && to) {
        const dur = getEventDuration(activeEvent);
        const t = Math.min(1, eventElapsed / Math.max(1, dur));
        const a = tileToScreen(from.x, from.y, origin);
        const b = tileToScreen(to.x, to.y, origin);
        const px = Math.round(a.sx + (b.sx - a.sx) * t);
        const py = Math.round(a.sy + (b.sy - a.sy) * t - Math.sin(t * Math.PI) * 28);
        ctx.fillStyle = '#090b10';
        ctx.fillRect(px - 4, py - 4, 8, 8);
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
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 4, 4);
      ctx.fillStyle = p.color || '#f7c948';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Camada 3: Vinheta Noir Atmosférica Suave nos cantos + recortes limpos nas luzes
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    const vig = lightCtx.createRadialGradient(
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_H * 0.34,
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_W * 0.66
    );
    vig.addColorStop(0, 'rgba(5, 7, 12, 0.14)');
    vig.addColorStop(0.65, 'rgba(5, 7, 12, 0.48)');
    vig.addColorStop(1, 'rgba(4, 5, 10, 0.82)');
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
      if (ent && ent.hp > 0 && (ent.tags?.includes('fogo') || ent.kind === 'hero' || ent.tags?.includes('saida'))) {
        const pos = getEntityLivePos(ent);
        const { sx, sy } = tileToScreen(pos.x, pos.y, origin);
        const halo = ent.tags?.includes('fogo') ? largeHalo : smallHalo;
        if (halo) lightCtx.drawImage(halo, Math.round(sx - halo.width / 2), Math.round(sy - halo.height / 2));
      }
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightLayer, 0, 0);

    // Etiquetas anti-sobreposição com badge separado e leader line sutil
    drawDeconflictedLabels(labelQueue);

    // Números flutuantes de dano/cura coloridos
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatingTexts[i];
      ft.y -= 0.35;
      ft.life -= 1;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(Math.round(ft.x - 13), Math.round(ft.y - 9), 26, 12);
      ctx.strokeStyle = ft.color || '#f2efe9';
      ctx.strokeRect(Math.round(ft.x - 13) + 0.5, Math.round(ft.y - 9) + 0.5, 25, 11);
      ctx.fillStyle = ft.color || '#f2efe9';
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    drawD20Card(now);

    if (bannerText && now < bannerUntil) {
      const isAlert = bannerText.includes('TABU') || bannerText.includes('COLAPSO');
      drawArtDecoBox(ctx, 84, 226, 312, 32, isAlert ? '#eb4d4b' : '#f7c948', isAlert ? '#240b10' : '#0d111a');
      ctx.fillStyle = '#f2efe9';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(bannerText.slice(0, 40), 240, 246);
    }

    if (now < flashUntil && !isReducedMotion()) {
      ctx.fillStyle = 'rgba(247, 201, 72, 0.22)';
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
      if (stateRef.phase === 'INTRO') {
        drawIntroVignette(now);
      } else if (stateRef.room) {
        renderRoomFrame(now);
      }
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
