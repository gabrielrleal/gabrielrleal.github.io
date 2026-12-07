import { getColorById } from './data.js';
import { OCTAGON_CORNER_LIMIT, OCTAGON_HALF_H, OCTAGON_HALF_W } from './arena-sim.js';

const tintedCache = new Map();
const backdropCache = new Map();

export const STICKER_OFFSET_RATIO = 0.50;
export const STICKER_FONT_RATIO = 0.24;

export function clearRenderCaches() {
  tintedCache.clear();
  backdropCache.clear();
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

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText('🐓', size / 2, size / 2 + 4);

  if (color.id !== 'natural') {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = color.tint;
    ctx.globalAlpha = 0.52;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🐓', size / 2, size / 2 + 4);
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
    ctx.translate(cx, cy + size * 0.28);
    ctx.scale(1, 0.4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = fury ? '#ff7849' : ringColor;
    ctx.lineWidth = fury ? 5 : 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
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

function drawWoodcutSun(ctx, cx, cy, radius, suddenDeath) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.58);
  ctx.strokeStyle = suddenDeath ? 'rgba(224, 79, 84, 0.34)' : 'rgba(212, 175, 55, 0.25)';
  ctx.fillStyle = suddenDeath ? 'rgba(143, 29, 32, 0.16)' : 'rgba(212, 175, 55, 0.08)';
  ctx.lineWidth = 2;

  const rays = 16;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * Math.PI * 2;
    const inner = radius * 0.62;
    const outer = i % 2 === 0 ? radius * 1.15 : radius * 0.92;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawRailSegment(ctx, p1, p2, height, color, postColor) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y - height);
  ctx.lineTo(p2.x, p2.y - height);
  ctx.moveTo(p1.x, p1.y - height * 0.5);
  ctx.lineTo(p2.x, p2.y - height * 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244, 236, 216, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y - height);
  ctx.lineTo(p2.x, p2.y - height);
  ctx.stroke();

  for (const p of [p1, p2]) {
    ctx.fillStyle = postColor;
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2;
    ctx.fillRect(p.x - 5, p.y - height - 4, 10, height + 6);
    ctx.strokeRect(p.x - 5, p.y - height - 4, 10, height + 6);
  }
}

function paintArenaBackdrop(ctx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH) {
  ctx.save();
  tracePoly(ctx, pts);
  const floorGrad = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
  floorGrad.addColorStop(0, suddenDeath ? '#2b1015' : '#181c2e');
  floorGrad.addColorStop(1, '#0b0e18');
  ctx.fillStyle = floorGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d4af37';
  ctx.stroke();

  // Sol gravado no centro
  drawWoodcutSun(ctx, cx, cy, rx * 0.34, suddenDeath);

  // Marca d'água discreta na moldura superior, fora da zona das placas de nome
  ctx.fillStyle = suddenDeath ? 'rgba(224, 79, 84, 0.24)' : 'rgba(212, 175, 55, 0.2)';
  ctx.font = `700 ${Math.round(height * 0.024)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RINHA DE MILHÕES', cx, Math.max(18, (cy - ry - railH) * 0.5));
  ctx.restore();

  // Grade traseira (segmentos 7, 0, 1, 2, 3 e 6->7)
  drawRailSegment(ctx, pts[7], pts[0], railH, '#d4af37', '#1a1412');
  drawRailSegment(ctx, pts[0], pts[1], railH, '#d4af37', '#1a1412');
  drawRailSegment(ctx, pts[1], pts[2], railH, '#8f1d20', '#1a1412');
  drawRailSegment(ctx, pts[2], pts[3], railH, '#8f1d20', '#1a1412');
  drawRailSegment(ctx, pts[6], pts[7], railH, '#d4af37', '#1a1412');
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
  const cy = height * 0.55;
  const rx = width * 0.42;
  const ry = height * 0.34;
  const railH = Math.max(22, height * 0.065);
  const pts = getOctagonPoints(cx, cy, rx, ry);

  paintArenaBackdrop(offCtx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH);
  backdropCache.set(key, off);
  return off;
}

export function drawArena(ctx, width, height, sim) {
  if (!ctx || !sim) return;
  ctx.clearRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.55;
  const rx = width * 0.42;
  const ry = height * 0.34;
  const railH = Math.max(22, height * 0.065);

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
    x: cx + (nx / OCTAGON_HALF_W) * (rx * 0.9),
    y: cy + (ny / OCTAGON_HALF_H) * (ry * 0.85)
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
  const roosterSize = Math.round(Math.min(width * 0.125, height * 0.22));

  for (const f of sortedFighters) {
    const pos = toScreen(f.x, f.y);
    const ringColor = sameColor && f === fB ? altRingColor : f.color.ring;
    const isKo = f.hp <= 0;
    const hop = isKo || f.stunTimer > 0 || f.eatTimer > 0
      ? 0
      : Math.abs(Math.sin(f.hopPhase)) * (roosterSize * 0.16);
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
    const labelY = pos.y + roosterSize * 0.60;
    const padW = Math.max(110, f.name.length * (fontSize * 0.62) + 22);
    const padH = fontSize + 10;
    ctx.fillStyle = 'rgba(9, 11, 20, 0.86)';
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

  // Grade frontal semitransparente para leitura limpa
  ctx.save();
  ctx.globalAlpha = 0.72;
  drawRailSegment(ctx, pts[3], pts[4], railH * 0.78, '#8f1d20', '#1a1412');
  drawRailSegment(ctx, pts[4], pts[5], railH * 0.78, '#d4af37', '#1a1412');
  drawRailSegment(ctx, pts[5], pts[6], railH * 0.78, '#d4af37', '#1a1412');
  ctx.restore();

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
