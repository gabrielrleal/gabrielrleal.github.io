const refCache = new Map();

export function clearRefereeCache() {
  refCache.clear();
}

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Gera sprite do Juiz Pintinho baseado no emoji 🐥 + apito 2D leve em cache offscreen.
 * Renderização em runtime custa apenas 1 drawImage().
 */
export function getRefereeCanvas(angry = false) {
  const key = angry ? 'angry' : 'normal';
  if (refCache.has(key)) return refCache.get(key);
  const c = createOffscreen(96, 96);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.translate(48, 52);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Halo vermelho suave quando atropelado/bravo
  if (angry) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
    ctx.beginPath();
    ctx.arc(0, -2, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Emoji do pintinho
  ctx.font = '56px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🐥', 0, 2);

  // Cordão preto do apito
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.lineTo(0, 12);
  ctx.lineTo(10, -2);
  ctx.stroke();

  // Apito metálico de juiz no peito/bico
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 14, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(4, 10, 10, 5);
  ctx.strokeRect(4, 10, 10, 5);

  // Detalhe interno do apito
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 14, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Cartão vermelho erguido + sinal de raiva quando bravo
  if (angry) {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 2.2;
    ctx.fillRect(20, -28, 14, 20);
    ctx.strokeRect(20, -28, 14, 20);
    ctx.font = '20px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('💢', -22, -26);
  }

  refCache.set(key, c);
  return c;
}

export function drawRefereeChick(ctx, x, y, refState, scale = 1) {
  if (!refState) return;
  const sprite = getRefereeCanvas(Boolean(refState.angryTimer > 0 || refState.redCardTimer > 0));
  const size = Math.round(76 * scale);

  ctx.save();
  ctx.translate(x, y);
  if (refState.spinAngle) ctx.rotate(refState.spinAngle);
  if (refState.facing < 0) ctx.scale(-1, 1);

  if (sprite) {
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  } else {
    ctx.font = `${Math.round(size * 0.65)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐥', 0, 0);
  }

  ctx.restore();
}

export function drawSpeechBalloon(ctx, x, y, text, opts = {}) {
  if (!text) return;
  const fontSize = opts.fontSize || 18;
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const textW = typeof ctx.measureText === 'function'
    ? ctx.measureText(text).width
    : String(text).length * (fontSize * 0.56);
  const padX = 12;
  const boxW = Math.min(opts.maxWidth || 280, Math.ceil(textW) + padX * 2);
  const boxH = fontSize + 14;
  const bx = Math.round(x - boxW / 2);
  const by = Math.round(y - boxH);

  ctx.fillStyle = opts.bg || '#fdf6e3';
  ctx.strokeStyle = opts.border || '#140b07';
  ctx.lineWidth = 2.5;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.fillStyle = opts.color || '#140b07';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 1, boxW - 10);
  ctx.restore();
}

export function drawCountdownOverlay(ctx, width, height, label) {
  if (!label) return;
  ctx.save();
  const isGo = label === 'RINHA!';
  ctx.font = `900 ${isGo ? 86 : 96}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#140b07';
  ctx.fillStyle = isGo ? '#ef4444' : '#f4c95d';
  ctx.strokeText(label, width / 2, height * 0.34);
  ctx.fillText(label, width / 2, height * 0.34);
  ctx.restore();
}
