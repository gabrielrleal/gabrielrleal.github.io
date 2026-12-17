/**
 * Exporta a Crônica da Noite como um card PNG editorial (1080x1350) pronto
 * para compartilhar no WhatsApp ou Instagram Stories.
 */
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let curY = y;
  let count = 0;

  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      count += 1;
      if (count >= maxLines) {
        ctx.fillText(`${line}...`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export function downloadChroniclePng(snapshot) {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Fundo papel editorial
  ctx.fillStyle = '#faf7f0';
  ctx.fillRect(0, 0, 1080, 1350);

  // Moldura interna
  ctx.strokeStyle = '#dcd3c1';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(48, 48, 984, 1254, 36);
  ctx.stroke();

  // Cabeçalho
  ctx.fillStyle = '#756c60';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ERA UMA VEZ... O CAOS · CRÔNICA DA NOITE', 540, 122);

  // Título da noite
  ctx.fillStyle = '#1f1c18';
  ctx.font = '400 52px Georgia, serif';
  let y = wrapText(ctx, snapshot.storyTitle || 'Nossa História', 540, 200, 860, 62, 3);

  // Objetivo original + Veredito + Rota
  if (snapshot.nightGoal) {
    ctx.fillStyle = '#c85a32';
    ctx.font = '600 25px system-ui, sans-serif';
    y = wrapText(ctx, `🎯 ${snapshot.nightGoal}`, 540, y + 14, 860, 32, 2);
  }
  if (snapshot.goalVerdict) {
    ctx.fillStyle = '#4f4840';
    ctx.font = 'italic 23px Georgia, serif';
    y = wrapText(ctx, snapshot.goalVerdict, 540, y + 6, 860, 30, 2);
  }

  const route = (snapshot.routeNames || []).join(' → ');
  if (route) {
    ctx.fillStyle = '#5f584e';
    ctx.font = '600 24px system-ui, sans-serif';
    y = wrapText(ctx, `🗺️ ${route}`, 540, y + 12, 860, 32, 2);
  }

  // Elenco ilustrado (bolinhas + nomes)
  const players = snapshot.players || [];
  if (players.length > 0) {
    y += 38;
    const span = Math.min(760, players.length * 140);
    const startX = 540 - span / 2 + span / (players.length * 2);
    const step = span / players.length;

    players.forEach((p, idx) => {
      const cx = startX + idx * step;
      ctx.fillStyle = p.color || '#3b7ddd';
      ctx.beginPath();
      ctx.arc(cx, y, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f1c18';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#fff5e6';
      ctx.beginPath();
      ctx.arc(cx, y - 4, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1f1c18';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(p.name, cx, y + 58);
    });
    y += 96;
  }

  // Linha divisória
  ctx.strokeStyle = '#e4ddd0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(100, y);
  ctx.lineTo(980, y);
  ctx.stroke();
  y += 46;

  // Capítulos (até 4 principais)
  ctx.textAlign = 'left';
  const chapters = (snapshot.chapters || []).slice(0, 4);
  for (const ch of chapters) {
    ctx.fillStyle = '#1f1c18';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(`Capítulo ${ch.number} — ${ch.title}`, 104, y);
    y += 34;

    ctx.fillStyle = '#4f4840';
    ctx.font = '400 23px system-ui, sans-serif';
    y = wrapText(ctx, ch.endingText, 104, y, 872, 31, 3);
    y += 22;
  }

  // Destaques no rodapé
  const awards = snapshot.awards || [];
  if (awards.length > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1f1c18';
    ctx.font = '700 24px system-ui, sans-serif';
    const summary = awards.map(a => `${a.title}: ${a.player}`).join('   ·   ');
    wrapText(ctx, summary, 540, 1215, 880, 32, 2);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b8378';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Jogado na Central Arcana', 540, 1278);

  const link = document.createElement('a');
  link.download = 'era-uma-vez-historia.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}
