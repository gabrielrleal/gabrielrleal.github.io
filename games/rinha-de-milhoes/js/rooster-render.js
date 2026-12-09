import { getColorById } from './data.js';
import { OCTAGON_CORNER_LIMIT, OCTAGON_HALF_H, OCTAGON_HALF_W } from './arena-sim.js';
import {
  clearRefereeCache,
  drawCountdownOverlay,
  drawRefereeChick,
  drawRefereeSpotlight,
  drawSpeechBalloon
} from './referee-render.js';
import { drawCrabArenaScene, drawMinigameOverlay } from './minigames.js';
import { drawSecretEndingOverlay } from './secret-endings.js';

const tintedCache = new Map();
const backdropCache = new Map();
const frontRailCache = new Map();

export const STICKER_OFFSET_RATIO = 0.50;
export const STICKER_FONT_RATIO = 0.24;

export function clearRenderCaches() {
  tintedCache.clear();
  backdropCache.clear();
  frontRailCache.clear();
  clearRefereeCache();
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
  tilt = 0,
  scaleX = 1,
  scaleY = 1,
  telegraphEmoji = null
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
  if (scaleX !== 1 || scaleY !== 1) {
    ctx.scale(scaleX, scaleY);
  }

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

  const species = rooster?.species || 'rooster';
  if (species === 'referee' || species === 'baby_chick') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(84 * scale)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(species === 'referee' ? '🐥' : '🐣', 0, 4 * scale);
  } else if (sprite) {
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
    ctx.font = `${Math.round(26 * scale)}px sans-serif`;
    ctx.fillText(knockedOut ? '😵' : '💫', 0, -size * 0.54);
    ctx.restore();
  } else if (telegraphEmoji) {
    ctx.save();
    const badgeY = -size * 0.56;
    ctx.fillStyle = 'rgba(20, 11, 7, 0.82)';
    ctx.strokeStyle = '#f4c95d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, badgeY, Math.round(18 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(24 * scale)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(telegraphEmoji, 0, badgeY + 1);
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

function makeArenaRng(seed = 4207) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isInsideOctagonNorm(nx, ny, margin = 0.88) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  return ax <= margin && ay <= margin && ax + ay <= OCTAGON_CORNER_LIMIT * margin;
}

function drawDirtTexture(ctx, cx, cy, rx, ry, suddenDeath) {
  const rng = makeArenaRng(suddenDeath ? 9137 : 4207);

  ctx.save();
  // 1. Manchas orgânicas de terra batida (claras e escuras)
  for (let i = 0; i < 24; i += 1) {
    const nx = (rng() - 0.5) * 1.75;
    const ny = (rng() - 0.5) * 1.75;
    if (!isInsideOctagonNorm(nx, ny, 0.86)) continue;
    const px = cx + nx * rx;
    const py = cy + ny * ry;
    const rad = (0.045 + rng() * 0.08) * rx;
    const isLight = rng() > 0.48;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, 0.52);
    ctx.fillStyle = isLight
      ? (suddenDeath ? 'rgba(170, 68, 52, 0.14)' : 'rgba(156, 108, 66, 0.14)')
      : 'rgba(18, 9, 4, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Grãos de terra e pedrinhas espalhadas
  for (let i = 0; i < 72; i += 1) {
    const nx = (rng() - 0.5) * 1.82;
    const ny = (rng() - 0.5) * 1.82;
    if (!isInsideOctagonNorm(nx, ny, 0.90)) continue;
    const px = cx + nx * rx;
    const py = cy + ny * ry;
    const r = 1.2 + rng() * 2.1;
    ctx.fillStyle = rng() > 0.52 ? 'rgba(20, 10, 5, 0.36)' : 'rgba(178, 128, 82, 0.28)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Marcas de garras raspadas na terra (7 grupos de 3 riscos paralelos)
  const clawSpots = [
    { nx: -0.44, ny: -0.26, ang: 0.35 },
    { nx: 0.42, ny: -0.22, ang: -0.45 },
    { nx: -0.52, ny: 0.24, ang: -0.25 },
    { nx: 0.48, ny: 0.28, ang: 0.55 },
    { nx: -0.14, ny: 0.48, ang: 0.15 },
    { nx: 0.18, ny: -0.46, ang: -0.2 },
    { nx: 0.04, ny: 0.16, ang: 0.4 }
  ];
  for (const spot of clawSpots) {
    const sx = cx + spot.nx * rx;
    const sy = cy + spot.ny * ry;
    const len = rx * 0.055;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(spot.ang);
    for (let k = -1; k <= 1; k += 1) {
      const yOff = k * 5.5;
      const xShift = Math.abs(k) * 3;
      ctx.strokeStyle = 'rgba(18, 9, 4, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5 + xShift, yOff);
      ctx.lineTo(len * 0.5 - xShift * 0.4, yOff + k * 1.4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(164, 114, 72, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5 + xShift, yOff + 1.6);
      ctx.lineTo(len * 0.5 - xShift * 0.4, yOff + k * 1.4 + 1.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Penas soltas espalhadas pelas bordas do terreiro
  const featherSpots = [
    { nx: -0.64, ny: -0.18, rot: -0.5, col: '#e8d8b8' },
    { nx: 0.62, ny: -0.24, rot: 0.7, col: '#d9483b' },
    { nx: -0.56, ny: 0.36, rot: 0.4, col: '#e6b422' },
    { nx: 0.58, ny: 0.34, rot: -0.8, col: '#e8d8b8' },
    { nx: -0.24, ny: -0.58, rot: 1.1, col: '#d9483b' },
    { nx: 0.28, ny: 0.56, rot: -0.3, col: '#e6b422' },
    { nx: -0.06, ny: -0.52, rot: 0.2, col: '#cbd5e1' }
  ];
  for (const ft of featherSpots) {
    const fx = cx + ft.nx * rx;
    const fy = cy + ft.ny * ry;
    const fl = Math.max(10, rx * 0.028);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(ft.rot);
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = ft.col;
    ctx.beginPath();
    ctx.moveTo(-fl, 0);
    ctx.lineTo(-fl * 0.2, -fl * 0.36);
    ctx.lineTo(fl * 0.75, -fl * 0.16);
    ctx.lineTo(fl, 0);
    ctx.lineTo(fl * 0.75, fl * 0.16);
    ctx.lineTo(-fl * 0.2, fl * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 11, 7, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Haste central da pena
    ctx.beginPath();
    ctx.moveTo(-fl * 1.15, 0);
    ctx.lineTo(fl * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawChalkCenterRing(ctx, cx, cy, rx, suddenDeath) {
  const chalkColor = suddenDeath ? 'rgba(255, 210, 195, 0.46)' : 'rgba(244, 236, 216, 0.44)';
  const chalkSoft = suddenDeath ? 'rgba(255, 190, 175, 0.22)' : 'rgba(244, 236, 216, 0.22)';
  const r = rx * 0.24;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.56);

  // Traço principal de giz quebrado
  ctx.strokeStyle = chalkColor;
  ctx.lineWidth = 4.2;
  ctx.setLineDash([18, 7, 9, 5, 24, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // Segunda passada irregular de giz para textura de pó
  ctx.strokeStyle = chalkSoft;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([11, 10, 6, 8]);
  ctx.beginPath();
  ctx.arc(2, -1.5, r + 3, 0.3, Math.PI * 2 + 0.3);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cruz/marca de giz no centro da arena
  ctx.strokeStyle = chalkSoft;
  ctx.lineWidth = 3;
  const mark = r * 0.16;
  ctx.beginPath();
  ctx.moveTo(-mark, -mark);
  ctx.lineTo(mark, mark);
  ctx.moveTo(mark, -mark);
  ctx.lineTo(-mark, mark);
  ctx.stroke();

  // Poeirinha de giz ao redor do aro
  const rng = makeArenaRng(7711);
  ctx.fillStyle = chalkSoft;
  for (let i = 0; i < 28; i += 1) {
    const a = rng() * Math.PI * 2;
    const dr = r + (rng() - 0.5) * 12;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dr, Math.sin(a) * dr, 1.4 + rng() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStageSpotlight(ctx, width, height, cx, cy, rx, ry, suddenDeath) {
  ctx.save();
  // Feixe suave do holofote descendo do topo-centro com fade radial sem borda dura na base
  const beamGrad = ctx.createRadialGradient(cx, height * 0.22, rx * 0.06, cx, cy + ry * 0.12, rx * 0.78);
  if (suddenDeath) {
    beamGrad.addColorStop(0, 'rgba(255, 145, 95, 0.11)');
    beamGrad.addColorStop(0.65, 'rgba(255, 120, 75, 0.045)');
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    beamGrad.addColorStop(0, 'rgba(255, 232, 175, 0.10)');
    beamGrad.addColorStop(0.65, 'rgba(255, 214, 140, 0.04)');
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.09, 0);
  ctx.lineTo(cx + width * 0.09, 0);
  ctx.lineTo(cx + rx * 0.78, cy + ry * 0.65);
  ctx.lineTo(cx - rx * 0.78, cy + ry * 0.65);
  ctx.closePath();
  ctx.fill();

  // Pool de luz concentrado no centro da arena
  ctx.save();
  ctx.translate(cx, cy - ry * 0.04);
  ctx.scale(1, 0.62);
  const spotGrad = ctx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx * 0.74);
  if (suddenDeath) {
    spotGrad.addColorStop(0, 'rgba(255, 196, 132, 0.24)');
    spotGrad.addColorStop(0.55, 'rgba(255, 120, 73, 0.08)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    spotGrad.addColorStop(0, 'rgba(255, 232, 172, 0.24)');
    spotGrad.addColorStop(0.55, 'rgba(255, 206, 128, 0.08)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = spotGrad;
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.74, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function paintArenaBackdrop(ctx, width, height, suddenDeath, pts, cx, cy, rx, ry, railH) {
  // Vinheta dramática de palco ao fundo escurecendo as bordas
  ctx.save();
  const stageVignette = ctx.createRadialGradient(cx, cy, rx * 0.25, cx, cy, Math.max(width, height) * 0.72);
  stageVignette.addColorStop(0, suddenDeath ? 'rgba(92, 24, 18, 0.14)' : 'rgba(116, 78, 40, 0.12)');
  stageVignette.addColorStop(0.62, 'rgba(9, 11, 20, 0.04)');
  stageVignette.addColorStop(1, 'rgba(5, 6, 12, 0.58)');
  ctx.fillStyle = stageVignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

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

  // Piso de terreiro de barro batido com foco de luz no centro e bordas sombreadas
  ctx.save();
  tracePoly(ctx, pts);
  const floorGrad = ctx.createRadialGradient(cx, cy - ry * 0.05, rx * 0.06, cx, cy, rx * 1.04);
  if (suddenDeath) {
    floorGrad.addColorStop(0, '#8a2b24');
    floorGrad.addColorStop(0.52, '#4d1416');
    floorGrad.addColorStop(1, '#1d0709');
  } else {
    floorGrad.addColorStop(0, '#7c5333');
    floorGrad.addColorStop(0.52, '#4b2f1c');
    floorGrad.addColorStop(1, '#21130b');
  }
  ctx.fillStyle = floorGrad;
  ctx.fill();

  // Textura de terra batida, marcas de garras, círculo de giz e penas soltas
  drawDirtTexture(ctx, cx, cy, rx, ry, suddenDeath);
  drawChalkCenterRing(ctx, cx, cy, rx, suddenDeath);

  // Borda grossa de madeira limpa ao redor do terreiro
  tracePoly(ctx, pts);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#26160d';
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = suddenDeath ? '#d84348' : '#8c5a36';
  ctx.stroke();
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

  // Iluminação de palco (spotlight vindo de cima sobre o centro)
  drawStageSpotlight(ctx, width, height, cx, cy, rx, ry, suddenDeath);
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

  // Cenário próprio e leve para Rinha de Caranguejos (sem desenhar o octógono por baixo)
  if (sim.hijack && sim.hijack.id === 'crabs' && sim.hijack.crabSim) {
    drawCrabArenaScene(ctx, width, height, sim);
    return;
  }

  const cx = width * 0.5;
  const cy = height * 0.54;
  const rx = width * 0.42;
  const ry = height * 0.33;
  const railH = Math.max(26, Math.round(height * 0.068));

  const pts = getOctagonPoints(cx, cy, rx, ry);

  // Screen shake proporcional à força do impacto
  const shaking = sim.shakeTimer > 0 && sim.shakeIntensity > 0;
  ctx.save();
  if (shaking) {
    const mag = sim.shakeIntensity * Math.min(1, sim.shakeTimer * 6);
    const sx = Math.sin(sim.elapsed * 95) * mag;
    const sy = Math.cos(sim.elapsed * 110) * mag * 0.65;
    ctx.translate(sx, sy);
  }

  const cachedBackdrop = typeof ctx.drawImage === 'function'
    ? getArenaBackdropCanvas(width, height, sim.suddenDeath)
    : null;
  if (cachedBackdrop) {
    ctx.drawImage(cachedBackdrop, 0, 0);
  } else {
    paintArenaBackdrop(ctx, width, height, sim.suddenDeath, pts, cx, cy, rx, ry, railH);
  }

  const toScreen = (nx, ny) => ({
    x: cx + (nx / OCTAGON_HALF_W) * (rx * 0.78),
    y: cy + (ny / OCTAGON_HALF_H) * (ry * 0.72)
  });

  // Poeira de movimento e impacto no chão
  if (Array.isArray(sim.dust)) {
    for (const d of sim.dust) {
      const pos = toScreen(d.x, d.y);
      const ratio = Math.max(0, d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio * 0.42;
      ctx.fillStyle = '#c89b6e';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y + 12, d.size * (1.35 - ratio * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Riscos / cascas no chão
  for (const h of sim.hazards) {
    const pos = toScreen(h.x, h.y);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(height * 0.062)}px sans-serif`;
    ctx.fillText(h.emoji, pos.x, pos.y);
    ctx.restore();
  }

  // Juiz Pintinho na borda superior da arena (1 drawImage em cache offscreen)
  if (sim.referee) {
    const refPos = toScreen(sim.referee.x, sim.referee.y);
    const refBob = Math.abs(Math.sin(sim.referee.bobPhase || 0)) * 4;
    drawRefereeChick(ctx, refPos.x, refPos.y - refBob, sim.referee, Math.min(1.05, height / 680));
  }

  // Ordenação por Y para sensação 2.5D e distinção de cor se ambos tiverem a mesma cor
  const [fA, fB] = sim.fighters;
  const sameColor = Boolean(fA && fB && fA.color.id === fB.color.id);
  const altRingColor = fB?.color?.id === 'crimson' ? '#6ca0ff' : '#e04f54';
  const sortedFighters = [...sim.fighters].sort((a, b) => a.y - b.y);
  const roosterSize = Math.round(Math.min(width * 0.215, height * 0.375));

  for (const f of sortedFighters) {
    const pos = toScreen(f.x, f.y);
    const ringColor = sameColor && f === fB ? altRingColor : f.color.ring;
    const isKo = f.hp <= 0;
    const hopSin = Math.abs(Math.sin(f.hopPhase));
    const balloonLift = f.balloon && !isKo ? 16 + Math.sin(sim.elapsed * 5) * 6 : 0;
    const hop = (isKo || f.stunTimer > 0 || f.eatTimer > 0
      ? 0
      : hopSin * (roosterSize * 0.13)) + balloonLift;
    const spinTilt = f.spinTimer > 0 ? (f.spinTimer / 0.72) * Math.PI * 2 : 0;
    const tilt = spinTilt || (f.stunTimer > 0
      ? Math.sin(sim.elapsed * 18) * 0.22
      : (f.windupTimer > 0
        ? -0.14 * f.facing
        : (f.lungeTimer > 0 ? 0.18 * f.facing : Math.sin(f.hopPhase) * 0.055 * f.facing)));

    // Squash & stretch + wall splat
    let scaleX = 1;
    let scaleY = 1;
    if (!isKo) {
      if (f.splatTimer > 0) {
        scaleX = 0.72;
        scaleY = 1.24;
      } else if (f.flashTimer > 0) {
        scaleX = 1.14;
        scaleY = 0.86;
      } else if (f.windupTimer > 0) {
        scaleX = 0.90;
        scaleY = 1.10;
      } else if (f.lungeTimer > 0) {
        scaleX = 1.16;
        scaleY = 0.88;
      } else if (hop > 2) {
        scaleX = 0.96 + (1 - hopSin) * 0.06;
        scaleY = 1.04 - (1 - hopSin) * 0.06;
      }
    }

    const telegraphEmoji = f.windupTimer > 0 && f.pendingPower && f.pendingPower !== 'bicada'
      ? f.pendingPower
      : null;

    const visibleRooster = f.lostStickerIds?.length
      ? {
          ...f.rooster,
          stickers: (f.rooster?.stickers || []).filter(s => !f.lostStickerIds.includes(s.id))
        }
      : f.rooster;

    drawRooster(ctx, visibleRooster, {
      cx: pos.x,
      cy: pos.y,
      size: Math.round(roosterSize * (f.scale || 1)),
      facing: f.facing,
      hopOffset: hop,
      flash: f.flashTimer > 0,
      fury: f.furyTimer > 0,
      stunned: f.stunTimer > 0,
      shielded: f.shieldHits > 0,
      knockedOut: isKo,
      showGroundRing: true,
      ringColorOverride: ringColor,
      tilt,
      scaleX,
      scaleY,
      telegraphEmoji
    });

    // Placa de nome com clamp seguro dentro da arena (sem cortar na cerca ou bordas)
    ctx.save();
    const fontSize = Math.max(15, Math.round(height * 0.026));
    ctx.font = `700 ${fontSize}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const padW = Math.max(114, f.name.length * (fontSize * 0.62) + 22);
    const padH = fontSize + 10;
    const labelX = Math.max(padW / 2 + 12, Math.min(width - padW / 2 - 12, pos.x));
    const maxLabelY = Math.min(height - padH / 2 - 14, cy + ry - padH / 2 - 6);
    const labelY = Math.min(maxLabelY, pos.y + roosterSize * 0.40);
    ctx.fillStyle = 'rgba(9, 11, 20, 0.88)';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(labelX - padW / 2, labelY - padH / 2, padW, padH);
    ctx.strokeRect(labelX - padW / 2, labelY - padH / 2, padW, padH);
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(f.name, labelX, labelY);
    ctx.restore();
  }

  // Mini-Galos auxiliares (desenhados na frente dos galos para nunca ficarem escondidos atrás)
  if (Array.isArray(sim.minions) && sim.minions.length) {
    ctx.save();
    ctx.font = `${Math.round(height * 0.062)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const m of sim.minions) {
      const pos = toScreen(m.x, m.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y + 14, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText('🐣', pos.x, pos.y);
    }
    ctx.restore();
  }

  // Ondas de impacto expansivas
  if (Array.isArray(sim.impacts)) {
    for (const imp of sim.impacts) {
      const pos = toScreen(imp.x, imp.y);
      const progress = 1 - Math.max(0, imp.life / imp.maxLife);
      const radius = Math.max(10, imp.maxRadius * rx * (0.28 + progress * 0.85));
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.78;
      ctx.strokeStyle = imp.color;
      ctx.lineWidth = Math.max(2, (1 - progress) * 7);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Projéteis (💥, 💣)
  for (const p of sim.projectiles) {
    const pos = toScreen(p.x, p.y);
    const bounce = p.kind === 'bomb' ? Math.abs(Math.sin(p.life * 10)) * 20 : 0;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(height * 0.068)}px sans-serif`;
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
    ctx.font = `${Math.round(height * 0.044)}px sans-serif`;
    ctx.fillText('🪶', 0, 0);
    ctx.restore();
  }

  // Acessórios voando em golpe crítico / Valendo o Chapéu
  if (Array.isArray(sim.flyingAccessories) && sim.flyingAccessories.length) {
    for (const acc of sim.flyingAccessories) {
      const pos = toScreen(acc.x, acc.y);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(acc.rot);
      ctx.font = `${Math.round(height * 0.058)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(acc.emoji, 0, 0);
      ctx.restore();
    }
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

  // Overlays de Sequestro de Gênero e Finais Secretos
  if (sim.hijack) drawMinigameOverlay(ctx, width, height, sim.hijack);
  if (sim.secretEnding) drawSecretEndingOverlay(ctx, width, height, sim.secretEnding);

  // Balões de diálogo/grito estilo emoji (💬 / 🗯️)
  if (Array.isArray(sim.balloons) && sim.balloons.length) {
    for (const b of sim.balloons) {
      let bx = width * 0.5;
      let by = height * 0.24;
      if (b.ownerId === 'referee' && sim.referee) {
        const rp = toScreen(sim.referee.x, sim.referee.y);
        bx = rp.x;
        by = Math.max(54, rp.y - 44);
      } else {
        const owner = sim.fighters.find(f => f.id === b.ownerId);
        if (owner) {
          const op = toScreen(owner.x, owner.y);
          bx = op.x;
          by = Math.max(60, op.y - roosterSize * 0.58);
        }
      }
      drawSpeechBalloon(ctx, bx, by, b.text, {
        fontSize: Math.max(14, Math.round(height * 0.025)),
        canvasWidth: width
      });
    }
  }

  // Momento especial de destaque do Juiz Pintinho (pausa a luta com instrução clara)
  if (sim.refSpotlight) {
    drawRefereeSpotlight(ctx, width, height, sim.refSpotlight);
  }

  // Contagem 3-2-1-RINHA!
  if (sim.countdownLabel) {
    drawCountdownOverlay(ctx, width, height, sim.countdownLabel);
  }

  ctx.restore();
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
