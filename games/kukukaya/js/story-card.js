import { DESTINY_SEALS } from './data.js';
import { showToast, cleanStartText, formatBridgeWord, ensureEndPunctuation } from './utils.js';

export function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 6) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  const lines = [];
  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      line = words[n];
      if (lines.length >= maxLines - 1) break;
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

export function drawHighlightedProphecyCanvas(ctx, segments, centerX, startY, maxWidth, lineHeight, maxLines = 6) {
  const tokens = [];
  segments.forEach(seg => {
    const words = String(seg.text || '').trim().split(/\s+/).filter(Boolean);
    words.forEach(word => {
      tokens.push({ word, color: seg.color, font: seg.font });
    });
  });
  if (!tokens.length) return startY;

  const measureSpace = font => {
    ctx.font = font;
    return ctx.measureText(' ').width;
  };
  const measureToken = token => {
    ctx.font = token.font;
    return ctx.measureText(token.word).width;
  };

  const lines = [];
  let current = [];
  let currentWidth = 0;

  for (const token of tokens) {
    const tokenW = measureToken(token);
    const spaceW = current.length ? measureSpace(token.font) : 0;
    if (current.length && currentWidth + spaceW + tokenW > maxWidth && lines.length < maxLines - 1) {
      lines.push({ tokens: current, width: currentWidth });
      current = [token];
      currentWidth = tokenW;
    } else {
      current.push(token);
      currentWidth += spaceW + tokenW;
    }
  }
  if (current.length) lines.push({ tokens: current, width: currentWidth });

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  lines.forEach((line, rowIdx) => {
    let cursorX = centerX - line.width / 2;
    const y = startY + rowIdx * lineHeight;
    line.tokens.forEach((token, idx) => {
      if (idx > 0) cursorX += measureSpace(token.font);
      ctx.font = token.font;
      ctx.fillStyle = token.color;
      ctx.fillText(token.word, cursorX, y);
      cursorX += measureToken(token);
    });
  });
  ctx.textAlign = prevAlign;
  return startY + lines.length * lineHeight;
}

// Desenho vetorial nativo no Canvas para o símbolo da Carta da Bruxa (sem risco de taint)
export function drawWitchMotifCanvas(ctx, bridgeId, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = '#f4ecd8';
  ctx.fillStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (bridgeId === 'oposicao') {
    ctx.strokeStyle = '#d4af37';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.75, cy + r * 0.75); ctx.lineTo(cx + r * 0.75, cy - r * 0.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.75, cy + r * 0.42); ctx.lineTo(cx - r * 0.42, cy + r * 0.75); ctx.stroke();
    ctx.strokeStyle = '#f4ecd8';
    ctx.beginPath(); ctx.moveTo(cx + r * 0.75, cy + r * 0.75); ctx.lineTo(cx - r * 0.75, cy - r * 0.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + r * 0.42, cy + r * 0.75); ctx.lineTo(cx + r * 0.75, cy + r * 0.42); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#d4af37'; ctx.fill();
  } else if (bridgeId === 'segredo') {
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.quadraticCurveTo(cx, cy - r * 0.85, cx + r, cy); ctx.quadraticCurveTo(cx, cy + r * 0.85, cx - r, cy); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2); ctx.strokeStyle = '#d4af37'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2); ctx.fillStyle = '#f4ecd8'; ctx.fill();
  } else if (bridgeId === 'sentenca') {
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.8); ctx.lineTo(cx, cy + r * 0.85); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.8, cy - r * 0.45); ctx.lineTo(cx + r * 0.8, cy - r * 0.45); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - r * 0.65, cy + r * 0.15, 18, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + r * 0.65, cy + r * 0.15, 18, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 24, cy + r * 0.85); ctx.lineTo(cx + 24, cy + r * 0.85); ctx.stroke();
  } else if (bridgeId === 'espelho') {
    ctx.beginPath(); ctx.ellipse(cx, cy - 6, r * 0.6, r * 0.8, 0, 0, Math.PI * 2); ctx.strokeStyle = '#d4af37'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.75); ctx.lineTo(cx, cy + r); ctx.stroke();
    ctx.fillStyle = '#d4af37';
    ctx.beginPath(); ctx.arc(cx, cy - 10, 7, 0, Math.PI * 2); ctx.fill();
  } else if (bridgeId === 'condicao') {
    ctx.beginPath();
    ctx.rect(cx - r * 0.58, cy - r * 0.72, r * 1.16, r * 1.44);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.34, cy - r * 0.34); ctx.lineTo(cx + r * 0.34, cy - r * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.34, cy - r * 0.08); ctx.lineTo(cx + r * 0.28, cy - r * 0.08); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + r * 0.2, cy + r * 0.32, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(212,175,55,0.45)'; ctx.fill();
    ctx.strokeStyle = '#d4af37'; ctx.stroke();
  } else if (bridgeId === 'escolha') {
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.strokeStyle = '#d4af37'; ctx.stroke();
    ctx.strokeStyle = '#f4ecd8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.62); ctx.lineTo(cx + r * 0.16, cy - r * 0.16);
    ctx.lineTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.16, cy + r * 0.16);
    ctx.lineTo(cx, cy + r * 0.62); ctx.lineTo(cx - r * 0.16, cy + r * 0.16);
    ctx.lineTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.16, cy - r * 0.16);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#d4af37'; ctx.fill();
  } else {
    ctx.strokeStyle = '#d4af37';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.62, cy - r * 0.78); ctx.lineTo(cx + r * 0.62, cy - r * 0.78); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.62, cy + r * 0.78); ctx.lineTo(cx + r * 0.62, cy + r * 0.78); ctx.stroke();
    ctx.strokeStyle = '#f4ecd8';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.5, cy - r * 0.78); ctx.lineTo(cx + r * 0.5, cy - r * 0.78);
    ctx.lineTo(cx - r * 0.5, cy + r * 0.78); ctx.lineTo(cx + r * 0.5, cy + r * 0.78);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(212,175,55,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + r * 0.24); ctx.lineTo(cx - r * 0.34, cy + r * 0.74); ctx.lineTo(cx + r * 0.34, cy + r * 0.74);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Ilustração vetorial xilogravura da Carta III (Selo do Destino sobre pergaminho)
export function drawSealMotifCanvas(ctx, sealId, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = '#161210';
  ctx.fillStyle = 'rgba(22, 18, 16, 0.14)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (sealId === 'lua') {
    ctx.beginPath();
    ctx.arc(cx - r * 0.08, cy, r * 0.72, 0.55, Math.PI * 2 - 0.55, false);
    ctx.arc(cx + r * 0.28, cy, r * 0.54, Math.PI * 2 - 0.85, 0.85, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9b7215';
    ctx.beginPath(); ctx.arc(cx + r * 0.55, cy - r * 0.42, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.65, cy + r * 0.36, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (sealId === 'coroa') {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.78, cy + r * 0.42);
    ctx.lineTo(cx - r * 0.64, cy - r * 0.44);
    ctx.lineTo(cx - r * 0.22, cy - r * 0.02);
    ctx.lineTo(cx, cy - r * 0.65);
    ctx.lineTo(cx + r * 0.22, cy - r * 0.02);
    ctx.lineTo(cx + r * 0.64, cy - r * 0.44);
    ctx.lineTo(cx + r * 0.78, cy + r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#161210';
    ctx.fillRect(cx - r * 0.76, cy + r * 0.44, r * 1.52, r * 0.22);
    ctx.fillStyle = '#9b7215';
    ctx.beginPath(); ctx.arc(cx, cy - r * 0.74, 7, 0, Math.PI * 2); ctx.fill();
  } else if (sealId === 'caveira') {
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.14, r * 0.62, Math.PI, 0, false);
    ctx.lineTo(cx + r * 0.42, cy + r * 0.52);
    ctx.lineTo(cx - r * 0.42, cy + r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#161210';
    ctx.beginPath(); ctx.arc(cx - r * 0.24, cy - r * 0.08, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.24, cy - r * 0.08, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.18, cy + r * 0.52); ctx.lineTo(cx - r * 0.18, cy + r * 0.72);
    ctx.moveTo(cx, cy + r * 0.52); ctx.lineTo(cx, cy + r * 0.72);
    ctx.moveTo(cx + r * 0.18, cy + r * 0.52); ctx.lineTo(cx + r * 0.18, cy + r * 0.72);
    ctx.stroke();
  } else if (sealId === 'serpente') {
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.72);
    ctx.bezierCurveTo(cx + r * 0.85, cy - r * 0.55, cx + r * 0.72, cy - r * 0.05, cx, cy);
    ctx.bezierCurveTo(cx - r * 0.72, cy + r * 0.05, cx - r * 0.78, cy + r * 0.56, cx + r * 0.16, cy + r * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#161210';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.12, cy - r * 0.72, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
  } else if (sealId === 'ouro') {
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.44); ctx.lineTo(cx, cy + r * 0.44); ctx.stroke();
    ctx.fillStyle = '#9b7215';
    ctx.font = 'bold 42px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('$', cx, cy + 15);
  } else if (sealId === 'amor') {
    ctx.fillStyle = 'rgba(143, 29, 32, 0.25)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + r * 0.68);
    ctx.bezierCurveTo(cx - r * 0.9, cy + r * 0.15, cx - r * 0.82, cy - r * 0.55, cx, cy - r * 0.16);
    ctx.bezierCurveTo(cx + r * 0.82, cy - r * 0.55, cx + r * 0.9, cy + r * 0.15, cx, cy + r * 0.68);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.25, cy + r * 0.04); ctx.lineTo(cx + r * 0.25, cy + r * 0.04);
    ctx.moveTo(cx, cy - r * 0.16); ctx.lineTo(cx, cy + r * 0.34);
    ctx.stroke();
  } else if (sealId === 'galo') {
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.06, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.25, cy - r * 0.42);
    ctx.quadraticCurveTo(cx, cy - r * 0.85, cx + r * 0.25, cy - r * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#8f1d20';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.52, cy); ctx.lineTo(cx - r * 0.78, cy - r * 0.12); ctx.lineTo(cx - r * 0.52, cy + r * 0.14); ctx.closePath(); ctx.fill();
  } else {
    // bobo / fallback
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy - r * 0.12);
    ctx.quadraticCurveTo(cx - r * 0.35, cy - r * 0.78, cx, cy - r * 0.28);
    ctx.quadraticCurveTo(cx + r * 0.35, cy - r * 0.78, cx + r * 0.72, cy - r * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.3, r * 0.42, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - r * 0.15, cy + r * 0.22, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#161210'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.15, cy + r * 0.22, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.32, r * 0.18, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
}

export function renderStoryCardCanvas(reading, canvasEl = null) {
  const canvas = canvasEl || document.getElementById('story-canvas');
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1920;

  // 1. Fundo Azul-Noite
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#080a12');
  bgGrad.addColorStop(0.5, '#111528');
  bgGrad.addColorStop(1, '#070910');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Moldura Dupla Xilogravura
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 6;
  ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  // Área segura de Instagram Stories (~200px no topo, ~240px na base)
  if (reading.isWinner) {
    ctx.save();
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2.5;
    ctx.fillRect(W / 2 - 220, 118, 440, 48);
    ctx.strokeRect(W / 2 - 220, 118, 440, 48);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 22px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('👑  PROFECIA VENCEDORA  👑', W / 2, 150);
    ctx.restore();
  }

  // Lua no topo (posicionada dentro da zona segura)
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, 268, 138, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(244, 236, 216, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.restore();

  // Título
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 62px "Cinzel Decorative", Georgia, serif';
  ctx.fillText('KUKUKAYA', W / 2, 250);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'italic 28px "Playfair Display", Georgia, serif';
  ctx.fillText('O Jogo da Bruxa', W / 2, 294);

  // Pergunta Secreta
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 26px "Space Mono", monospace';
  ctx.fillText(`A SORTE DE ${String(reading.targetName || '').toUpperCase()}`, W / 2, 376);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'italic 38px "Playfair Display", Georgia, serif';
  wrapCanvasText(ctx, `“${reading.question || ''}”`, W / 2, 426, W - 180, 48, 3);

  // 2. AS 3 MINI-CARTAS VERTICAIS DE TARÔ (2:3 — 276 x 408 px cada)
  const cW = 276;
  const cH = 408;
  const gap = 36;
  const startX = (W - (cW * 3 + gap * 2)) / 2;
  const cardY = 582;

  // --- CARTA I (Azul-Noite) ---
  const x1 = startX;
  ctx.fillStyle = '#0e1326';
  ctx.fillRect(x1, cardY, cW, cH);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(x1, cardY, cW, cH);
  ctx.strokeStyle = 'rgba(212,175,55,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x1 + 12, cardY + 12, cW - 24, cH - 24);

  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 28px "Cinzel", Georgia, serif';
  ctx.fillText('I', x1 + cW / 2, cardY + 52);

  ctx.beginPath();
  ctx.arc(x1 + cW / 2, cardY + 188, 90, 0, Math.PI * 2);
  ctx.fillStyle = '#080b16';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = '72px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(`${reading.emojis[0]}${reading.emojis[1]}`, x1 + cW / 2, cardY + 214);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 22px "Cinzel", Georgia, serif';
  wrapCanvasText(ctx, String(reading.cardName || '').toUpperCase(), x1 + cW / 2, cardY + 336, cW - 36, 28, 2);

  // --- CARTA II (Vermelho-Sangue — Bruxa) ---
  const x2 = startX + cW + gap;
  const wGrad = ctx.createLinearGradient(x2, cardY, x2, cardY + cH);
  wGrad.addColorStop(0, '#961e21');
  wGrad.addColorStop(1, '#470b0d');
  ctx.fillStyle = wGrad;
  ctx.fillRect(x2, cardY, cW, cH);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(x2, cardY, cW, cH);
  ctx.strokeStyle = 'rgba(244,236,216,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x2 + 12, cardY + 12, cW - 24, cH - 24);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 28px "Cinzel", Georgia, serif';
  ctx.fillText('II', x2 + cW / 2, cardY + 52);

  drawWitchMotifCanvas(ctx, reading.bridge.id, x2 + cW / 2, cardY + 182, 62);

  ctx.fillStyle = '#f7df94';
  ctx.font = 'italic 22px "Playfair Display", Georgia, serif';
  ctx.fillText(reading.bridge.title, x2 + cW / 2, cardY + 318);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 25px "Cinzel Decorative", Georgia, serif';
  wrapCanvasText(ctx, formatBridgeWord(reading.bridge.word).toUpperCase(), x2 + cW / 2, cardY + 358, cW - 32, 30, 2);

  // --- CARTA III (Pergaminho — Destino) ---
  const x3 = startX + (cW + gap) * 2;
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(x3, cardY, cW, cH);
  ctx.strokeStyle = '#161210';
  ctx.lineWidth = 4;
  ctx.strokeRect(x3, cardY, cW, cH);
  ctx.lineWidth = 2;
  ctx.strokeRect(x3 + 12, cardY + 12, cW - 24, cH - 24);

  ctx.fillStyle = '#2b1e14';
  ctx.font = 'bold 28px "Cinzel", Georgia, serif';
  ctx.fillText('III', x3 + cW / 2, cardY + 52);

  const sealObj = DESTINY_SEALS.find(s => s.id === reading.sealId) || DESTINY_SEALS[0];
  drawSealMotifCanvas(ctx, sealObj.id, x3 + cW / 2, cardY + 184, 62);

  ctx.fillStyle = '#161210';
  ctx.font = 'bold 24px "Cinzel", Georgia, serif';
  ctx.fillText(sealObj.title.toUpperCase(), x3 + cW / 2, cardY + 350);

  // 3. FAIXA UNIFICADA DA INTERPRETAÇÃO DA BRUXA
  const boxY = cardY + cH + 44;
  const boxH = 445;
  ctx.fillStyle = '#101425';
  ctx.fillRect(92, boxY, W - 184, boxH);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(92, boxY, W - 184, boxH);
  ctx.strokeStyle = 'rgba(212,175,55,0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(106, boxY + 14, W - 212, boxH - 28);

  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 24px "Space Mono", monospace';
  ctx.fillText('✦  INTERPRETAÇÃO DA BRUXA  ✦', W / 2, boxY + 58);

  const bridgeUpper = formatBridgeWord(reading.bridge.word).toUpperCase();
  drawHighlightedProphecyCanvas(
    ctx,
    [
      { text: `“${cleanStartText(reading.startText)}`, color: '#f4ecd8', font: '42px "Playfair Display", Georgia, serif' },
      { text: bridgeUpper, color: '#d4af37', font: 'bold 42px "Cinzel", Georgia, serif' },
      { text: `${ensureEndPunctuation(reading.endText)}”`, color: '#f4ecd8', font: '42px "Playfair Display", Georgia, serif' }
    ],
    W / 2,
    boxY + 132,
    W - 260,
    56,
    6
  );

  // Créditos dentro da largura segura (W - 180)
  ctx.fillStyle = 'rgba(244, 236, 216, 0.72)';
  ctx.font = '22px "Space Mono", monospace';
  const creditsText = `Carta: ${reading.creatorName}  •  Início: ${reading.startAuthorName}  •  Destino: ${reading.endAuthorName}`;
  wrapCanvasText(ctx, creditsText, W / 2, boxY + boxH + 54, W - 180, 32, 2);

  // Rodapé na área segura de Stories (H - 250)
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 25px "Space Mono", monospace';
  ctx.fillText('🌙  KUKUKAYA  •  gabrielrleal.github.io  🌙', W / 2, H - 250);

  return canvas;
}

function triggerCanvasDownload(canvas, filename, targetName) {
  try {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(`Carta 9:16 de ${targetName} salva em PNG!`);
    return 'downloaded';
  } catch (err) {
    showToast('Não foi possível baixar a imagem neste navegador.');
    return 'error';
  }
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao gerar PNG'));
      }, 'image/png');
      return;
    }
    reject(new Error('Canvas.toBlob indisponível'));
  });
}

export async function shareOrDownloadStoryCard(reading, deps = {}) {
  const nav = deps.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const canvas = renderStoryCardCanvas(reading, deps.canvas || null);
  const safeName = String(reading?.targetName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const filename = `kukukaya-sorte-${safeName || 'bruxa'}.png`;

  if (nav && typeof nav.share === 'function' && typeof File === 'function') {
    try {
      const blob = await canvasToBlob(canvas);
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles = typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
      if (canShareFiles) {
        await nav.share({
          files: [file],
          title: `Kukukaya — A Sorte de ${reading.targetName}`,
          text: 'Minha profecia no Kukukaya — Jogue em gabrielrleal.github.io'
        });
        return 'shared';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }

  return triggerCanvasDownload(canvas, filename, reading.targetName);
}

export function downloadStoryCard(reading) {
  const canvas = renderStoryCardCanvas(reading);
  const safeName = String(reading?.targetName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const filename = `kukukaya-sorte-${safeName || 'bruxa'}.png`;
  return triggerCanvasDownload(canvas, filename, reading.targetName);
}
