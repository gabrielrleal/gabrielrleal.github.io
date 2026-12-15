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
 * Gera sprite do Juiz Pintinho baseado apenas no emoji 🐥 em cache offscreen.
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

  // Emoji do pintinho (sem apito desenhado)
  ctx.font = '56px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🐥', 0, 2);

  // Cartão vermelho erguido + sinal de raiva quando bravo
  if (angry) {
    ctx.save();
    ctx.translate(23, -13);
    ctx.rotate((15 * Math.PI) / 180);
    ctx.font = '22px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🟥', 0, 0);
    ctx.restore();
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
  const isShout = Boolean(opts.shout || (/!|—/.test(text) && text === text.toUpperCase()));
  const displayText = `${isShout ? '🗯️' : '💬'} ${text}`;

  // Quebra em até 2 linhas para rimas/falas mais longas ficarem 100% legíveis do sofá
  let lines = [displayText];
  if (displayText.length > 34) {
    const mid = Math.floor(displayText.length / 2);
    const splitIdx = displayText.indexOf(' ', mid - 4);
    if (splitIdx > 8 && splitIdx < displayText.length - 4) {
      lines = [displayText.slice(0, splitIdx), displayText.slice(splitIdx + 1)];
    }
  }

  ctx.save();
  ctx.font = `${isShout ? 800 : 700} ${fontSize}px system-ui, -apple-system, sans-serif`;
  const measure = s => (typeof ctx.measureText === 'function' ? ctx.measureText(s).width : s.length * fontSize * 0.56);
  const longestW = Math.max(...lines.map(measure));
  const padX = 14;
  const maxW = opts.maxWidth || (lines.length > 1 ? 390 : 310);
  const boxW = Math.min(maxW, Math.ceil(longestW) + padX * 2);
  const lineH = fontSize + 6;
  const boxH = lines.length * lineH + 10;
  const maxX = opts.canvasWidth ? opts.canvasWidth - boxW / 2 - 12 : x;
  const minX = boxW / 2 + 12;
  const clampedX = opts.canvasWidth ? Math.max(minX, Math.min(maxX, x)) : x;
  const bx = Math.round(clampedX - boxW / 2);
  const by = Math.round(Math.max(10, y - boxH));

  ctx.fillStyle = isShout ? '#fff1b8' : (opts.bg || '#fdf6e3');
  ctx.strokeStyle = isShout ? '#b5262a' : (opts.border || '#140b07');
  ctx.lineWidth = isShout ? 3 : 2.5;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.beginPath();
  ctx.moveTo(clampedX - 7, by + boxH);
  ctx.lineTo(clampedX, by + boxH + 8);
  ctx.lineTo(clampedX + 7, by + boxH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isShout ? '#7f1d1d' : (opts.color || '#140b07');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, bx + boxW / 2, by + 12 + idx * lineH + fontSize * 0.35, boxW - 14);
  });
  ctx.restore();
}

export function drawRefereeSpotlight(ctx, width, height, spotlight) {
  if (!spotlight) return;
  ctx.save();
  // Escurece suavemente o fundo para dar 100% de foco ao Juiz Pintinho
  ctx.fillStyle = 'rgba(9, 11, 20, 0.74)';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.5;
  const cardW = Math.min(width - 64, 720);
  const cardH = Math.min(height - 64, 240);
  const bx = Math.round(cx - cardW / 2);
  const by = Math.round(cy - cardH / 2);

  // Cartaz central estilo cordel
  ctx.fillStyle = '#fdf6e3';
  ctx.strokeStyle = spotlight.angry ? '#dc2626' : '#d4af37';
  ctx.lineWidth = 5;
  ctx.fillRect(bx, by, cardW, cardH);
  ctx.strokeRect(bx, by, cardW, cardH);

  // Juiz Pintinho grande em destaque no topo do cartaz
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '78px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(spotlight.angry ? '💢🐥🟥' : '🐥', cx, by + 58);

  // Título do anúncio
  ctx.fillStyle = spotlight.angry ? '#991b1b' : '#140b07';
  ctx.font = `900 ${Math.max(24, Math.round(height * 0.048))}px Georgia, serif`;
  ctx.fillText(spotlight.title || 'ATENÇÃO!', cx, by + 132, cardW - 36);

  // Instrução clara do que vai acontecer / o que fazer no celular
  if (spotlight.instruction) {
    ctx.fillStyle = '#3b2416';
    ctx.font = `700 ${Math.max(18, Math.round(height * 0.032))}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spotlight.instruction, cx, by + 186, cardW - 44);
  }
  ctx.restore();
}

export function drawCountdownOverlay(ctx, width, height, label) {
  if (!label) return;
  ctx.save();
  const isGo = label === 'RINHA!';
  ctx.font = `900 ${isGo ? 76 : 86}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#140b07';
  ctx.fillStyle = isGo ? '#ef4444' : '#f4c95d';
  // Posicionado no centro inferior livre do ringue para não cobrir o Juiz 🐥 nem os balões
  ctx.strokeText(label, width / 2, height * 0.58);
  ctx.fillText(label, width / 2, height * 0.58);
  ctx.restore();
}
