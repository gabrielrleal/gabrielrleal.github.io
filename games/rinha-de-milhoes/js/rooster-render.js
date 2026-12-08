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

function drawWoodcutSun(ctx, cx, cy, radius, suddenDeath) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.58);
  const rayStroke = suddenDeath ? 'rgba(239, 83, 88, 0.38)' : 'rgba(242, 207, 102, 0.34)';
  const rayFill = suddenDeath ? 'rgba(184, 41, 45, 0.22)' : 'rgba(212, 175, 55, 0.16)';
  const coreFill = suddenDeath ? 'rgba(143, 29, 32, 0.20)' : 'rgba(212, 175, 55, 0.11)';

  // 16 raios triangulares alternados estilo xilogravura de cordel
  const rays = 16;
  ctx.fillStyle = rayFill;
  ctx.strokeStyle = rayStroke;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const baseR = radius * 0.54;
    const tipR = isMajor ? radius * 1.16 : radius * 0.90;
    const halfSpread = isMajor ? 0.11 : 0.07;

    ctx.beginPath();
    ctx.moveTo(Math.cos(a - halfSpread) * baseR, Math.sin(a - halfSpread) * baseR);
    ctx.lineTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
    ctx.lineTo(Math.cos(a + halfSpread) * baseR, Math.sin(a + halfSpread) * baseR);
    ctx.closePath();
    if (isMajor) ctx.fill();
    ctx.stroke();
  }

  // Medalhão solar duplo no centro
  ctx.fillStyle = coreFill;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawWoodcutPlanks(ctx, cx, cy, rx, ry) {
  const kx = rx * (OCTAGON_CORNER_LIMIT - 1);
  const ky = ry * (OCTAGON_CORNER_LIMIT - 1);
  const rows = 9;
  const spans = [];
  for (let i = 1; i < rows; i += 1) {
    const y = cy - ry + (i / rows) * (ry * 2);
    const dy = Math.abs(y - cy);
    let halfSpan = rx;
    if (dy > ky) {
      const t = Math.min(1, (dy - ky) / Math.max(1, ry - ky));
      halfSpan = rx - t * (rx - kx);
    }
    spans.push({ y, inset: halfSpan * 0.94 });
  }

  ctx.save();
  // Sulco escuro entalhado
  ctx.strokeStyle = 'rgba(12, 7, 4, 0.30)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const s of spans) {
    ctx.moveTo(cx - s.inset, s.y);
    ctx.lineTo(cx + s.inset, s.y);
  }
  ctx.stroke();

  // Filete claro de relevo logo abaixo do sulco
  ctx.strokeStyle = 'rgba(244, 224, 178, 0.095)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const s of spans) {
    ctx.moveTo(cx - s.inset, s.y + 1.6);
    ctx.lineTo(cx + s.inset, s.y + 1.6);
  }
  ctx.stroke();
  ctx.restore();
}

function projectPostPoint(p, cx, rx, height, lv, flareX) {
  return {
    x: p.x + ((p.x - cx) / rx) * flareX * lv,
    y: p.y - height * lv
  };
}

function drawRopeSegment(ctx, p1, p2, height, color, cx, rx, flareX) {
  const levels = [0.92, 0.60, 0.28];

  // Sombra da corda projetada na borda do tablado
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y + 2);
  ctx.lineTo(p2.x, p2.y + 2);
  ctx.stroke();

  // Contorno escuro inferior de volume
  ctx.strokeStyle = '#0c0807';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (const lv of levels) {
    const a = projectPostPoint(p1, cx, rx, height, lv, flareX);
    const b = projectPostPoint(p2, cx, rx, height, lv, flareX);
    ctx.moveTo(a.x, a.y + 1.5);
    ctx.lineTo(b.x, b.y + 1.5);
  }
  ctx.stroke();

  // Corda principal colorida
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (const lv of levels) {
    const a = projectPostPoint(p1, cx, rx, height, lv, flareX);
    const b = projectPostPoint(p2, cx, rx, height, lv, flareX);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  // Fio de luz superior
  ctx.strokeStyle = 'rgba(255, 241, 194, 0.48)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const lv of levels) {
    const a = projectPostPoint(p1, cx, rx, height, lv, flareX);
    const b = projectPostPoint(p2, cx, rx, height, lv, flareX);
    ctx.moveTo(a.x, a.y - 1);
    ctx.lineTo(b.x, b.y - 1);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCornerPost(ctx, p, height, accentColor, cx, rx, flareX) {
  const half = 7;
  const top = projectPostPoint(p, cx, rx, height, 1.06, flareX);
  const bot = { x: p.x, y: p.y + 3 };

  ctx.save();
  // Sombra elíptica ancorada no chão
  ctx.save();
  ctx.translate(p.x, p.y + 3);
  ctx.scale(1, 0.42);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.arc(0, 0, half + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Corpo de madeira escura acompanhando a perspectiva trapezoidal
  ctx.fillStyle = '#1b120d';
  ctx.beginPath();
  ctx.moveTo(bot.x - half, bot.y);
  ctx.lineTo(top.x - half, top.y);
  ctx.lineTo(top.x + half, top.y);
  ctx.lineTo(bot.x + half, bot.y);
  ctx.closePath();
  ctx.fill();

  // Chanfro iluminado à esquerda
  ctx.fillStyle = '#422b1d';
  ctx.beginPath();
  ctx.moveTo(bot.x - half + 1, bot.y - 1);
  ctx.lineTo(top.x - half + 1, top.y + 1);
  ctx.lineTo(top.x - half + 5, top.y + 1);
  ctx.lineTo(bot.x - half + 5, bot.y - 1);
  ctx.closePath();
  ctx.fill();

  // Faixa de destaque no centro do poste
  const bandTop = projectPostPoint(p, cx, rx, height, 0.68, flareX);
  const bandBot = projectPostPoint(p, cx, rx, height, 0.50, flareX);
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(bandBot.x - half + 1, bandBot.y);
  ctx.lineTo(bandTop.x - half + 1, bandTop.y);
  ctx.lineTo(bandTop.x + half - 1, bandTop.y);
  ctx.lineTo(bandBot.x + half - 1, bandBot.y);
  ctx.closePath();
  ctx.fill();

  // Moldura dourada
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bot.x - half, bot.y);
  ctx.lineTo(top.x - half, top.y);
  ctx.lineTo(top.x + half, top.y);
  ctx.lineTo(bot.x + half, bot.y);
  ctx.closePath();
  ctx.stroke();

  // Chapéu piramidal dourado no topo do poste
  ctx.fillStyle = '#d4af37';
  ctx.beginPath();
  ctx.moveTo(top.x - half - 2, top.y);
  ctx.lineTo(top.x, top.y - 7);
  ctx.lineTo(top.x + half + 2, top.y);
  ctx.closePath();
  ctx.fill();

  // 3 rebites dourados exatamente nos pontos de fixação das cordas
  ctx.fillStyle = '#fff1b8';
  for (const lv of [0.92, 0.60, 0.28]) {
    const rv = projectPostPoint(p, cx, rx, height, lv, flareX);
    ctx.beginPath();
    ctx.arc(rv.x, rv.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintArenaBackdrop(ctx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH, flareX) {
  // Base elevada (saia de madeira entalhada sob a borda frontal do octógono)
  const skirtH = Math.max(16, Math.round(height * 0.032));
  ctx.save();
  ctx.fillStyle = '#140c08';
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
  ctx.strokeStyle = '#8a6520';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Frisos verticais da saia do tablado
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.26)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (const [a, b] of [[pts[6], pts[5]], [pts[5], pts[4]], [pts[4], pts[3]]]) {
    const steps = 4;
    for (let s = 1; s < steps; s += 1) {
      const px = a.x + ((b.x - a.x) * s) / steps;
      const py = a.y + ((b.y - a.y) * s) / steps;
      ctx.moveTo(px, py + 2);
      ctx.lineTo(px, py + skirtH - 2);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Piso quente de barro batido / madeira escura com holofote central
  ctx.save();
  tracePoly(ctx, pts);
  const floorGrad = ctx.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx * 1.02);
  if (suddenDeath) {
    floorGrad.addColorStop(0, '#6b1d1f');
    floorGrad.addColorStop(0.54, '#390e11');
    floorGrad.addColorStop(1, '#160608');
  } else {
    floorGrad.addColorStop(0, '#5a3a22');
    floorGrad.addColorStop(0.52, '#352013');
    floorGrad.addColorStop(1, '#150c08');
  }
  ctx.fillStyle = floorGrad;
  ctx.fill();

  // Moldura dupla chanfrada na borda do tablado
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3d2614';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = suddenDeath ? '#ef5358' : '#d4af37';
  ctx.stroke();

  // Veios entalhados de tábuas dentro do octógono
  drawWoodcutPlanks(ctx, cx, cy, rx, ry);

  // Anéis octogonais concêntricos + talhos marcantes de xilogravura na moldura interna
  const innerRim = getOctagonPoints(cx, cy, rx * 0.93, ry * 0.91);
  const midRim = getOctagonPoints(cx, cy, rx * 0.86, ry * 0.84);
  tracePoly(ctx, innerRim);
  ctx.lineWidth = 2;
  ctx.strokeStyle = suddenDeath ? 'rgba(239, 83, 88, 0.44)' : 'rgba(212, 175, 55, 0.42)';
  ctx.stroke();

  tracePoly(ctx, midRim);
  ctx.save();
  ctx.setLineDash([9, 7]);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = suddenDeath ? 'rgba(239, 83, 88, 0.30)' : 'rgba(212, 175, 55, 0.28)';
  ctx.stroke();
  ctx.restore();

  // 5 talhos radiais de moldura de cordel por face entre midRim e innerRim
  ctx.strokeStyle = suddenDeath ? 'rgba(239, 83, 88, 0.34)' : 'rgba(212, 175, 55, 0.36)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a1 = midRim[i];
    const a2 = midRim[(i + 1) % 8];
    const b1 = innerRim[i];
    const b2 = innerRim[(i + 1) % 8];
    for (let t = 1; t <= 5; t += 1) {
      const f = t / 6;
      ctx.moveTo(a1.x + (a2.x - a1.x) * f, a1.y + (a2.y - a1.y) * f);
      ctx.lineTo(b1.x + (b2.x - b1.x) * f, b1.y + (b2.y - b1.y) * f);
    }
  }
  ctx.stroke();

  // Sol de cordel gravado no centro
  drawWoodcutSun(ctx, cx, cy, rx * 0.34, suddenDeath);
  ctx.restore();

  // Grade traseira e laterais (cordas primeiro, depois postes traseiros sem duplicar vértices)
  drawRopeSegment(ctx, pts[7], pts[0], railH, '#d4af37', cx, rx, flareX);
  drawRopeSegment(ctx, pts[0], pts[1], railH, '#d4af37', cx, rx, flareX);
  drawRopeSegment(ctx, pts[1], pts[2], railH, '#b8292d', cx, rx, flareX);
  drawRopeSegment(ctx, pts[2], pts[3], railH, '#b8292d', cx, rx, flareX);
  drawRopeSegment(ctx, pts[6], pts[7], railH, '#d4af37', cx, rx, flareX);

  drawCornerPost(ctx, pts[0], railH, '#8f1d20', cx, rx, flareX);
  drawCornerPost(ctx, pts[1], railH, '#8f1d20', cx, rx, flareX);
  drawCornerPost(ctx, pts[7], railH, '#d4af37', cx, rx, flareX);
  drawCornerPost(ctx, pts[2], railH, '#8f1d20', cx, rx, flareX);
}

function paintArenaFrontRail(ctx, pts, railH, cx, rx, flareX) {
  ctx.save();
  ctx.globalAlpha = 0.78;
  drawRopeSegment(ctx, pts[3], pts[4], railH, '#b8292d', cx, rx, flareX);
  drawRopeSegment(ctx, pts[4], pts[5], railH, '#d4af37', cx, rx, flareX);
  drawRopeSegment(ctx, pts[5], pts[6], railH, '#d4af37', cx, rx, flareX);

  drawCornerPost(ctx, pts[6], railH, '#d4af37', cx, rx, flareX);
  drawCornerPost(ctx, pts[3], railH, '#8f1d20', cx, rx, flareX);
  drawCornerPost(ctx, pts[5], railH, '#d4af37', cx, rx, flareX);
  drawCornerPost(ctx, pts[4], railH, '#8f1d20', cx, rx, flareX);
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
  const railH = Math.max(24, Math.round(height * 0.062));
  const flareX = Math.max(14, Math.round(rx * 0.042));
  const pts = getOctagonPoints(cx, cy, rx, ry);

  paintArenaBackdrop(offCtx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH, flareX);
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
  const railH = Math.max(24, Math.round(height * 0.062));
  const flareX = Math.max(14, Math.round(rx * 0.042));
  const pts = getOctagonPoints(cx, cy, rx, ry);

  paintArenaFrontRail(offCtx, pts, railH, cx, rx, flareX);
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
  const railH = Math.max(24, Math.round(height * 0.062));
  const flareX = Math.max(14, Math.round(rx * 0.042));

  const pts = getOctagonPoints(cx, cy, rx, ry);

  const cachedBackdrop = typeof ctx.drawImage === 'function'
    ? getArenaBackdropCanvas(width, height, sim.suddenDeath)
    : null;
  if (cachedBackdrop) {
    ctx.drawImage(cachedBackdrop, 0, 0);
  } else {
    paintArenaBackdrop(ctx, width, height, sim.suddenDeath, pts, cx, cy, rx, ry, railH, flareX);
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
    paintArenaFrontRail(ctx, pts, railH, cx, rx, flareX);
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
