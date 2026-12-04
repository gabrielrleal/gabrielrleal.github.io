import { WITCH_CARDS, DESTINY_SEALS } from './data.js';
import {
  showToast,
  cleanStartText,
  formatBridgeWord,
  ensureEndPunctuation,
  splitHighlightedCardName
} from './utils.js';
import { resolveBrandConfig, getBrandFooterText } from './brand.js';
import { trackEvent, TELEMETRY_EVENTS } from './telemetry.js';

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

  const needsSpaceBefore = (prev, next) =>
    Boolean(prev) && prev.word !== '“' && !/^[,.;:!?…)]/.test(next.word);

  for (const token of tokens) {
    const tokenW = measureToken(token);
    const spaceW = needsSpaceBefore(current[current.length - 1], token) ? measureSpace(token.font) : 0;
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
      if (needsSpaceBefore(line.tokens[idx - 1], token)) cursorX += measureSpace(token.font);
      ctx.font = token.font;
      ctx.fillStyle = token.color;
      ctx.fillText(token.word, cursorX, y);
      cursorX += measureToken(token);
    });
  });
  ctx.textAlign = prevAlign;
  return startY + lines.length * lineHeight;
}

function drawStoryCornerOrnaments(ctx, W, H) {
  ctx.save();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 3;
  const pad = 82;
  const len = 28;
  const corners = [
    [pad, pad, 1, 1],
    [W - pad, pad, -1, 1],
    [pad, H - pad, 1, -1],
    [W - pad, H - pad, -1, -1]
  ];
  corners.forEach(([x, y, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * len, y);
    ctx.stroke();
  });
  ctx.restore();
}

export function renderStoryCardCanvas(reading, canvasEl = null, options = {}) {
  const canvas = canvasEl || document.getElementById('story-canvas');
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1920;
  const brand = resolveBrandConfig(options?.brand);

  // 1. Fundo Azul-Noite
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#080a12');
  bgGrad.addColorStop(0.5, '#111528');
  bgGrad.addColorStop(1, '#070910');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Moldura Dupla Xilogravura + Cantoneiras
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 6;
  ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, W - 128, H - 128);
  drawStoryCornerOrnaments(ctx, W, H);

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
  ctx.fillText(brand.gameName, W / 2, 250);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'italic 28px "Playfair Display", Georgia, serif';
  ctx.fillText(brand.tagline, W / 2, 294);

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

  ctx.font = '74px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText((reading.emojis || []).join(' '), x1 + cW / 2, cardY + 210);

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

  // Medalhão da Bruxa com Emoji
  ctx.beginPath();
  ctx.arc(x2 + cW / 2, cardY + 186, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#3c080a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const witchIcon =
    reading.bridge?.icon ||
    WITCH_CARDS.find(c => c.id === reading.bridge?.id)?.icon ||
    '🔮';
  ctx.font = '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(witchIcon, x2 + cW / 2, cardY + 214);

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
  ctx.beginPath();
  ctx.arc(x3 + cW / 2, cardY + 186, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#faf4e6';
  ctx.fill();
  ctx.strokeStyle = 'rgba(22,18,16,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(sealObj.icon || '🌙', x3 + cW / 2, cardY + 214);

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
  const baseFont = '42px "Playfair Display", Georgia, serif';
  const goldFont = 'bold 42px "Cinzel", Georgia, serif';
  const startSegments = splitHighlightedCardName(cleanStartText(reading.startText), reading.cardName)
    .filter(seg => seg.text.trim().length > 0)
    .map(seg => ({
      text: seg.text,
      color: seg.isCardName ? '#d4af37' : '#f4ecd8',
      font: seg.isCardName ? goldFont : baseFont
    }));

  drawHighlightedProphecyCanvas(
    ctx,
    [
      { text: '“', color: '#f4ecd8', font: baseFont },
      ...startSegments,
      { text: bridgeUpper, color: '#d4af37', font: goldFont },
      { text: `${ensureEndPunctuation(reading.endText)}”`, color: '#f4ecd8', font: baseFont }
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

  // Rodapé de aquisição na área segura de Stories (<= H - 220)
  ctx.save();
  ctx.fillStyle = 'rgba(212, 175, 55, 0.1)';
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.fillRect(W / 2 - 360, H - 312, 720, 88);
  ctx.strokeRect(W / 2 - 360, H - 312, 720, 88);
  ctx.fillStyle = 'rgba(244, 236, 216, 0.85)';
  ctx.font = '20px "Space Mono", monospace';
  ctx.fillText(brand.storyCta.toUpperCase(), W / 2, H - 278);
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 25px "Space Mono", monospace';
  ctx.fillText(getBrandFooterText(brand), W / 2, H - 242);
  ctx.restore();

  return canvas;
}

function triggerCanvasDownload(canvas, filename, targetName, isWinner = false) {
  try {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(`Carta 9:16 de ${targetName} salva em PNG!`);
    trackEvent(TELEMETRY_EVENTS.STORY_EXPORTED, {
      method: 'download',
      isWinner: Boolean(isWinner)
    });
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
  const brand = resolveBrandConfig(deps.brand);
  const canvas = renderStoryCardCanvas(reading, deps.canvas || null, { brand });
  const safeName = String(reading?.targetName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const filename = `kukukaya-sorte-${safeName || 'bruxa'}.png`;
  const isWinner = Boolean(reading?.isWinner);

  if (nav && typeof nav.share === 'function' && typeof File === 'function') {
    try {
      const blob = await canvasToBlob(canvas);
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles = typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
      if (canShareFiles) {
        await nav.share({
          files: [file],
          title: `Kukukaya — A Sorte de ${reading.targetName}`,
          text: `Minha profecia no ${brand.gameName} — Jogue em ${brand.shortUrl}`
        });
        trackEvent(TELEMETRY_EVENTS.STORY_EXPORTED, {
          method: 'share',
          isWinner
        });
        return 'shared';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }

  return triggerCanvasDownload(canvas, filename, reading.targetName, isWinner);
}

export function downloadStoryCard(reading) {
  const canvas = renderStoryCardCanvas(reading);
  const safeName = String(reading?.targetName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const filename = `kukukaya-sorte-${safeName || 'bruxa'}.png`;
  return triggerCanvasDownload(canvas, filename, reading.targetName, Boolean(reading?.isWinner));
}
