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
 * Gera sprite 2D leve do Juiz Pintinho em cache offscreen (normal ou vermelho de raiva).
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

  // Perninhas
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-8, 22);
  ctx.lineTo(-10, 34);
  ctx.moveTo(8, 22);
  ctx.lineTo(10, 34);
  ctx.stroke();

  // Corpo (camisa listrada de juiz)
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#140b07';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 10, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Listras pretas da camisa
  ctx.fillStyle = '#18181b';
  ctx.fillRect(-11, -3, 4, 24);
  ctx.fillRect(-2, -5, 4, 28);
  ctx.fillRect(7, -3, 4, 24);

  // Cabeça do pintinho (amarela ou vermelha de raiva)
  ctx.fillStyle = angry ? '#ef4444' : '#fde047';
  ctx.beginPath();
  ctx.arc(0, -14, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Topetinho
  ctx.fillStyle = angry ? '#dc2626' : '#facc15';
  ctx.beginPath();
  ctx.moveTo(-4, -28);
  ctx.lineTo(0, -37);
  ctx.lineTo(5, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Olhos
  ctx.fillStyle = '#140b07';
  ctx.beginPath();
  ctx.arc(-5, -16, 2.5, 0, Math.PI * 2);
  ctx.arc(6, -16, 2.5, 0, Math.PI * 2);
  ctx.fill();

  if (angry) {
    // Sobrancelha brava
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, -22);
    ctx.lineTo(-2, -18);
    ctx.moveTo(11, -22);
    ctx.lineTo(3, -18);
    ctx.stroke();
  }

  // Biquinho
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-3, -11);
  ctx.lineTo(3, -11);
  ctx.lineTo(0, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Apito pendurado
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cartão vermelho erguido quando bravo
  if (angry) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(16, -24, 12, 17);
    ctx.strokeRect(16, -24, 12, 17);
  }

  refCache.set(key, c);
  return c;
}

export function drawRefereeChick(ctx, x, y, refState, scale = 1) {
  if (!refState) return;
  const sprite = getRefereeCanvas(Boolean(refState.angryTimer > 0 || refState.redCardTimer > 0));
  const size = Math.round(74 * scale);

  ctx.save();
  ctx.translate(x, y);
  if (refState.spinAngle) ctx.rotate(refState.spinAngle);
  if (refState.facing < 0) ctx.scale(-1, 1);

  if (sprite) {
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = refState.angryTimer > 0 ? '#ef4444' : '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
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
