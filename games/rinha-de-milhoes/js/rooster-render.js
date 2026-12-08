import { getColorById } from './data.js';
import { OCTAGON_CORNER_LIMIT, OCTAGON_HALF_H, OCTAGON_HALF_W } from './arena-sim.js';

const tintedCache = new Map();
const backdropCache = new Map();
const frontRailCache = new Map();

export const STICKER_OFFSET_RATIO = 0.50;
export const STICKER_FONT_RATIO = 0.24;

export function clearRenderCaches() {
  tintedCache.clear();
  backdropCache.clear();
  frontRailCache.clear();
}

export function getTintedRoosterCanvas(colorId) {
  if (typeof document === 'undefined') return null;
  const color = getColorById(colorId);
  if (tintedCache.has(color.id)) return tintedCache.get(color.id);

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Máscara offscreen para preservar contorno e transparência exata do emoji
  const mask = document.createElement('canvas');
  mask.width = size;
  mask.height = size;
  const maskCtx = mask.getContext('2d');
  if (maskCtx) {
    maskCtx.textAlign = 'center';
    maskCtx.textBaseline = 'middle';
    maskCtx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    maskCtx.fillText('🐓', size / 2, size / 2 + 4);
    ctx.drawImage(mask, 0, 0);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🐓', size / 2, size / 2 + 4);
  }

  const isShadow = color.id === 'natural';
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color.shade || color.tint;
  ctx.globalAlpha = isShadow ? 0.92 : 0.88;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = color.tint;
  ctx.globalAlpha = isShadow ? 0.28 : 0.22;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  if (maskCtx) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.globalAlpha = 1;
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
  }

  tintedCache.set(color.id, canvas);
  return canvas;
}

export function drawRooster(ctx, rooster, {
  cx,
  cy,
  size = 92,
  facing = 1,
  hopOffset = 0,
  flash = false,
  fury = false,
  stunned = false,
  shielded = false,
  knockedOut = false,
  showGroundRing = true,
  ringColorOverride = null,
  tilt = 0
} = {}) {
  const color = getColorById(rooster?.colorId);
  const ringColor = ringColorOverride || color.ring;
  const sprite = getTintedRoosterCanvas(color.id);
  const scale = size / 128;
  const effectiveTilt = knockedOut ? Math.PI * 0.44 * (facing > 0 ? 1 : -1) : tilt;
  const effectiveCy = knockedOut ? cy + size * 0.14 : cy - hopOffset;

  if (showGroundRing) {
    ctx.save();
    ctx.translate(cx, cy + size * 0.21);
    ctx.scale(1, 0.4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.33, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = fury ? '#ff7849' : ringColor;
    ctx.lineWidth = fury ? 5 : 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, effectiveCy);
  ctx.rotate(effectiveTilt);

  if (fury) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 120, 73, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (shielded) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  // O emoji padrão 🐓 olha para a esquerda; invertemos somente o galo quando facing > 0
  ctx.scale(facing > 0 ? -1 : 1, 1);

  if (knockedOut) {
    ctx.globalAlpha = 0.72;
  } else if (flash) {
    ctx.globalAlpha = 0.68;
  }

  if (sprite) {
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(86 * scale)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText('🐓', 0, 4 * scale);
  }
  ctx.restore();

  // Desenha adesivos em fidelidade 1:1 com a oficina (espelhando apenas se facing < 0)
  const dir = facing > 0 ? 1 : -1;
  const stickers = Array.isArray(rooster?.stickers) ? rooster.stickers : [];
  for (const st of stickers) {
    ctx.save();
    if (knockedOut) ctx.globalAlpha = 0.72;
    else if (flash) ctx.globalAlpha = 0.68;

    const sx = (st.x || 0) * dir * (size * STICKER_OFFSET_RATIO);
    const sy = (st.y || 0) * (size * STICKER_OFFSET_RATIO);
    ctx.translate(sx, sy);
    ctx.scale(dir, 1);
    ctx.rotate(((st.rotation || 0) * Math.PI) / 180);
    if (st.flipX) ctx.scale(-1, 1);

    const stSize = Math.round(size * STICKER_FONT_RATIO * (st.scale || 1));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${stSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(st.emoji, 0, 0);
    ctx.restore();
  }

  if (knockedOut || stunned) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(24 * scale)}px sans-serif`;
    ctx.fillText(knockedOut ? '😵' : '💫', 0, -size * 0.54);
    ctx.restore();
  }

  ctx.restore();
}

function getOctagonPoints(cx, cy, rx, ry) {
  const kx = rx * (OCTAGON_CORNER_LIMIT - 1);
  const ky = ry * (OCTAGON_CORNER_LIMIT - 1);
  return [
    { x: cx - kx, y: cy - ry },
    { x: cx + kx, y: cy - ry },
    { x: cx + rx, y: cy - ky },
    { x: cx + rx, y: cy + ky },
    { x: cx + kx, y: cy + ry },
    { x: cx - kx, y: cy + ry },
    { x: cx - rx, y: cy + ky },
    { x: cx - rx, y: cy - ky }
  ];
}

function tracePoly(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawWoodPlankRail(ctx, p1, p2, height) {
  const plankH = Math.max(8, Math.round(height * 0.23));
  const levels = [0.80, 0.40];

  ctx.save();
  for (const lv of levels) {
    const y1 = p1.y - height * lv;
    const y2 = p2.y - height * lv;
    const half = plankH / 2;

    // Régua sólida de madeira 2D
    ctx.fillStyle = '#7a4b2a';
    ctx.beginPath();
    ctx.moveTo(p1.x, y1 - half);
    ctx.lineTo(p2.x, y2 - half);
    ctx.lineTo(p2.x, y2 + half);
    ctx.lineTo(p1.x, y1 + half);
    ctx.closePath();
    ctx.fill();

    // Brilho superior quente da madeira
    ctx.fillStyle = '#9c653c';
    ctx.beginPath();
    ctx.moveTo(p1.x, y1 - half);
    ctx.lineTo(p2.x, y2 - half);
    ctx.lineTo(p2.x, y2 - half + 2.5);
    ctx.lineTo(p1.x, y1 - half + 2.5);
    ctx.closePath();
    ctx.fill();

    // Contorno escuro estilo ilustração 2D
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p1.x, y1 - half);
    ctx.lineTo(p2.x, y2 - half);
    ctx.lineTo(p2.x, y2 + half);
    ctx.lineTo(p1.x, y1 + half);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSideWoodWall(ctx, pTop, pBot, topH, botH, sideDir) {
  const wallW = 8;
  const ox = sideDir * (wallW / 2);

  ctx.save();
  ctx.fillStyle = '#683f22';
  ctx.beginPath();
  ctx.moveTo(pTop.x - ox, pTop.y - topH * 0.85);
  ctx.lineTo(pBot.x - ox, pBot.y - botH * 0.85);
  ctx.lineTo(pBot.x + ox, pBot.y);
  ctx.lineTo(pTop.x + ox, pTop.y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Filete superior de madeira acompanhando o caimento do cercado
  ctx.strokeStyle = '#9c653c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pTop.x, pTop.y - topH * 0.82);
  ctx.lineTo(pBot.x, pBot.y - botH * 0.82);
  ctx.stroke();
  ctx.restore();
}

function drawWoodPost(ctx, p, height) {
  const w = 16;
  const half = w / 2;
  const topY = p.y - height - 4;
  const postH = height + 7;

  ctx.save();
  // Sombra oval macia na base do mourão
  ctx.save();
  ctx.translate(p.x, p.y + 3);
  ctx.scale(1, 0.42);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.arc(0, 0, half + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Mourão 100% vertical (2.5D estilo Paper Mario / Castle Crashers)
  ctx.fillStyle = '#5e381e';
  ctx.fillRect(p.x - half, topY, w, postH);

  // Chanfro iluminado à esquerda
  ctx.fillStyle = '#7d4d2c';
  ctx.fillRect(p.x - half + 1, topY + 1, 5, postH - 2);

  // Topo chanfrado simples de madeira
  ctx.fillStyle = '#8c5a36';
  ctx.fillRect(p.x - half - 1, topY - 3, w + 2, 5);
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(p.x - half, topY, w, postH);
  ctx.strokeRect(p.x - half - 1, topY - 3, w + 2, 5);

  // Pregos metálicos onde as 2 réguas prendem
  ctx.fillStyle = '#d4af37';
  for (const lv of [0.80, 0.40]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y - height * lv, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintArenaBackdrop(ctx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH) {
  // Base sólida elevada do tablado sob a borda frontal
  const skirtH = Math.max(18, Math.round(height * 0.034));
  ctx.save();
  ctx.fillStyle = '#3b2314';
  ctx.beginPath();
  ctx.moveTo(pts[3].x, pts[3].y);
  ctx.lineTo(pts[4].x, pts[4].y);
  ctx.lineTo(pts[5].x, pts[5].y);
  ctx.lineTo(pts[6].x, pts[6].y);
  ctx.lineTo(pts[6].x, pts[6].y + skirtH);
  ctx.lineTo(pts[5].x, pts[5].y + skirtH);
  ctx.lineTo(pts[4].x, pts[4].y + skirtH);
  ctx.lineTo(pts[3].x, pts[3].y + skirtH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Piso limpo de terreiro de barro batido (sem ruído de sol/anéis/talhos)
  ctx.save();
  tracePoly(ctx, pts);
  const floorGrad = ctx.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx * 1.02);
  if (suddenDeath) {
    floorGrad.addColorStop(0, '#782222');
    floorGrad.addColorStop(0.55, '#4a1214');
    floorGrad.addColorStop(1, '#23080a');
  } else {
    floorGrad.addColorStop(0, '#6a462b');
    floorGrad.addColorStop(0.55, '#4a2e1b');
    floorGrad.addColorStop(1, '#2a180e');
  }
  ctx.fillStyle = floorGrad;
  ctx.fill();

  // Borda grossa de madeira limpa ao redor do terreiro
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#26160d';
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = suddenDeath ? '#d84348' : '#8c5a36';
  ctx.stroke();

  // Apenas 1 círculo central bem discreto de marcação de chão
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.56);
  ctx.strokeStyle = suddenDeath ? 'rgba(255, 180, 180, 0.16)' : 'rgba(244, 236, 216, 0.12)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Cercado rústico de madeira 2D atrás e nas laterais (100% reto na vertical)
  drawWoodPlankRail(ctx, pts[7], pts[0], railH);
  drawWoodPlankRail(ctx, pts[0], pts[1], railH);
  drawWoodPlankRail(ctx, pts[1], pts[2], railH);

  drawSideWoodWall(ctx, pts[7], pts[6], railH, railH * 0.45, -1);
  drawSideWoodWall(ctx, pts[2], pts[3], railH, railH * 0.45, 1);

  drawWoodPost(ctx, pts[0], railH);
  drawWoodPost(ctx, pts[1], railH);
  drawWoodPost(ctx, pts[7], railH);
  drawWoodPost(ctx, pts[2], railH);
}

function paintArenaFrontRail(ctx, pts, railH) {
  const lowH = Math.round(railH * 0.45);
  ctx.save();
  // Borda frontal bem rente ao piso (frente 100% aberta para nunca tampar galos nem placas)
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(pts[6].x, pts[6].y);
  ctx.lineTo(pts[5].x, pts[5].y);
  ctx.lineTo(pts[4].x, pts[4].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.stroke();

  ctx.strokeStyle = '#8c5a36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pts[6].x, pts[6].y - 1);
  ctx.lineTo(pts[5].x, pts[5].y - 1);
  ctx.lineTo(pts[4].x, pts[4].y - 1);
  ctx.lineTo(pts[3].x, pts[3].y - 1);
  ctx.stroke();

  // Apenas 2 mourões baixos nos cantos laterais da frente
  drawWoodPost(ctx, pts[6], lowH);
  drawWoodPost(ctx, pts[3], lowH);
  ctx.restore();
}

export function getArenaBackdropCanvas(width, height, suddenDeath) {
  if (typeof document === 'undefined') return null;
  const key = `${width}x${height}-${suddenDeath ? 'sd' : 'norm'}`;
  if (backdropCache.has(key)) return backdropCache.get(key);

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const offCtx = off.getContext('2d');
  if (!offCtx) return null;

  const cx = width * 0.5;
  const cy = height * 0.54;
  const rx = width * 0.42;
  const ry = height * 0.33;
  const railH = Math.max(26, Math.round(height * 0.068));
  const pts = getOctagonPoints(cx, cy, rx, ry);

  paintArenaBackdrop(offCtx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH);
  backdropCache.set(key, off);
  return off;
}

export function getArenaFrontRailCanvas(width, height) {
  if (typeof document === 'undefined') return null;
  const key = `${width}x${height}`;
  if (frontRailCache.has(key)) return frontRailCache.get(key);

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const offCtx = off.getContext('2d');
  if (!offCtx) return null;

  const cx = width * 0.5;
  const cy = height * 0.54;
  const rx = width * 0.42;
  const ry = height * 0.33;
  const railH = Math.max(26, Math.round(height * 0.068));
  const pts = getOctagonPoints(cx, cy, rx, ry);

  paintArenaFrontRail(offCtx, pts, railH);
  frontRailCache.set(key, off);
  return off;
}

export function drawArena(ctx, width, height, sim) {
  if (!ctx || !sim) return;
  ctx.clearRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.54;
  const rx = width * 0.42;
  const ry = height * 0.33;
  const railH = Math.max(26, Math.round(height * 0.068));

  const pts = getOctagonPoints(cx, cy, rx, ry);

  const cachedBackdrop = typeof ctx.drawImage === 'function'
    ? getArenaBackdropCanvas(width, height, sim.suddenDeath)
    : null;
  if (cachedBackdrop) {
    ctx.drawImage(cachedBackdrop, 0, 0);
  } else {
    paintArenaBackdrop(ctx, width, height, sim.suddenDeath, pts, cx, cy, rx, ry, railH);
  }

  const toScreen = (nx, ny) => ({
    x: cx + (nx / OCTAGON_HALF_W) * (rx * 0.83),
    y: cy + (ny / OCTAGON_HALF_H) * (ry * 0.78)
  });

  // Riscos / cascas no chão
  for (const h of sim.hazards) {
    const pos = toScreen(h.x, h.y);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(height * 0.055)}px sans-serif`;
    ctx.fillText(h.emoji, pos.x, pos.y);
    ctx.restore();
  }

  // Ordenação por Y para sensação 2.5D e distinção de cor se ambos tiverem a mesma cor
  const [fA, fB] = sim.fighters;
  const sameColor = Boolean(fA && fB && fA.color.id === fB.color.id);
  const altRingColor = fB?.color?.id === 'crimson' ? '#6ca0ff' : '#e04f54';
  const sortedFighters = [...sim.fighters].sort((a, b) => a.y - b.y);
  const roosterSize = Math.round(Math.min(width * 0.16, height * 0.28));

  for (const f of sortedFighters) {
    const pos = toScreen(f.x, f.y);
    const ringColor = sameColor && f === fB ? altRingColor : f.color.ring;
    const isKo = f.hp <= 0;
    const hop = isKo || f.stunTimer > 0 || f.eatTimer > 0
      ? 0
      : Math.abs(Math.sin(f.hopPhase)) * (roosterSize * 0.15);
    const tilt = f.stunTimer > 0
      ? Math.sin(sim.elapsed * 18) * 0.22
      : Math.sin(f.hopPhase) * 0.06 * f.facing;

    drawRooster(ctx, f.rooster, {
      cx: pos.x,
      cy: pos.y,
      size: roosterSize,
      facing: f.facing,
      hopOffset: hop,
      flash: f.flashTimer > 0,
      fury: f.furyTimer > 0,
      stunned: f.stunTimer > 0,
      shielded: f.shieldHits > 0,
      knockedOut: isKo,
      showGroundRing: true,
      ringColorOverride: ringColor,
      tilt
    });

    // Placa de nome com fundo escuro abaixo do aro sem cobrir os pés
    ctx.save();
    const fontSize = Math.max(15, Math.round(height * 0.026));
    ctx.font = `700 ${fontSize}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelY = pos.y + roosterSize * 0.49;
    const padW = Math.max(110, f.name.length * (fontSize * 0.62) + 22);
    const padH = fontSize + 10;
    ctx.fillStyle = 'rgba(9, 11, 20, 0.88)';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(pos.x - padW / 2, labelY - padH / 2, padW, padH);
    ctx.strokeRect(pos.x - padW / 2, labelY - padH / 2, padW, padH);
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(f.name, pos.x, labelY);
    ctx.restore();
  }

  // Projéteis (💥, 💣)
  for (const p of sim.projectiles) {
    const pos = toScreen(p.x, p.y);
    const bounce = p.kind === 'bomb' ? Math.abs(Math.sin(p.life * 10)) * 18 : 0;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(height * 0.06)}px sans-serif`;
    ctx.fillText(p.emoji, pos.x, pos.y - bounce);
    ctx.restore();
  }

  // Penas voando (🪶)
  for (const pt of sim.feathers) {
    const pos = toScreen(pt.x, pt.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.translate(pos.x, pos.y - pt.z * 90);
    ctx.rotate(pt.rot);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(height * 0.04)}px sans-serif`;
    ctx.fillText('🪶', 0, 0);
    ctx.restore();
  }

  // Grade frontal em cache offscreen (1 drawImage/frame na TV fraca)
  const cachedFrontRail = typeof ctx.drawImage === 'function'
    ? getArenaFrontRailCanvas(width, height)
    : null;
  if (cachedFrontRail) {
    ctx.drawImage(cachedFrontRail, 0, 0);
  } else {
    paintArenaFrontRail(ctx, pts, railH);
  }

  // Textos cômicos flutuantes
  for (const pop of sim.popups) {
    const pos = toScreen(pop.x, pop.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.font = `800 ${Math.max(16, Math.round(height * 0.036))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pos.x, pos.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pos.x, pos.y);
    ctx.restore();
  }
}

export function renderRoosterThumb(canvas, rooster, facing = 1) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  drawRooster(ctx, rooster, {
    cx: w / 2,
    cy: h / 2 + 2,
    size: Math.min(w, h) * 0.76,
    facing,
    showGroundRing: false
  });
}
