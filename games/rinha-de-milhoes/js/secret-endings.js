import { ROOSTER_COLORS } from './data.js';

export const SECRET_ENDINGS = Object.freeze([
  { id: 'love', emoji: '❤️', title: 'FINAL DO AMOR!' },
  { id: 'strike', emoji: '🪧', title: 'GREVE DOS GALOS!' },
  { id: 'abduction', emoji: '🛸', title: 'ABDUÇÃO NO TERREIRO!' },
  { id: 'referee_coup', emoji: '🟥', title: 'GOLPE DO JUIZ!' }
]);

export function createBabyChickFighter(fighterA, fighterB, suffix = '1') {
  const stA = fighterA?.rooster?.stickers?.[0] || null;
  const stB = fighterB?.rooster?.stickers?.[0] || null;
  const inherited = [];
  if (stA) inherited.push({ ...stA, id: 'baby-st-1', x: -0.22, y: -0.32, scale: 0.9 });
  if (stB) inherited.push({ ...stB, id: 'baby-st-2', x: 0.24, y: 0.08, scale: 0.9 });
  if (!inherited.some(s => s.kind === 'power')) {
    inherited.push({ id: 'baby-st-p', emoji: '🥊', kind: 'power', x: 0.32, y: 0.12, scale: 0.9, rotation: 0, flipX: true });
  }

  const id = `pintinho-filho-${suffix}`;
  const name = 'Pintinho Filho';
  return {
    id,
    name,
    isBot: true,
    isSpecial: 'baby_chick',
    coParentIds: [fighterA?.id, fighterB?.id].filter(Boolean),
    ready: true,
    connected: true,
    cards: [],
    rooster: {
      id,
      name,
      species: 'baby_chick',
      colorId: ROOSTER_COLORS[0].id,
      stickers: inherited
    }
  };
}

export function createRefereeFighter(suffix = '1') {
  const id = `juiz-pintinho-${suffix}`;
  const name = 'Juiz Pintinho';
  return {
    id,
    name,
    isBot: true,
    isSpecial: 'referee',
    ready: true,
    connected: true,
    cards: [],
    rooster: {
      id,
      name,
      species: 'referee',
      colorId: 'gold',
      stickers: [
        { id: 'ref-st-1', emoji: '👑', kind: 'fun', x: 0, y: -0.55, scale: 1.0, rotation: 0, flipX: false },
        { id: 'ref-st-2', emoji: '🥊', kind: 'power', x: 0.34, y: 0.12, scale: 1.0, rotation: 0, flipX: true }
      ]
    }
  };
}

export function drawSecretEndingOverlay(ctx, width, height, ending) {
  if (!ending) return;
  ctx.save();
  const cx = width * 0.5;
  const cy = height * 0.54;

  if (ending.id === 'love') {
    // Halo dourado suave no centro livre para destacar o ovo / Pintinho Filho
    ctx.fillStyle = 'rgba(244, 201, 93, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '38px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('❤️', cx - 64, cy - 72);
    ctx.fillText('❤️', cx + 64, cy - 84);
    ctx.font = '68px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(ending.elapsed > 1.0 ? '🐣' : '🥚', cx, cy + 16);
  } else if (ending.id === 'abduction') {
    const beamX = ending.targetSide === 'left' ? width * 0.32 : width * 0.68;
    ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
    ctx.beginPath();
    ctx.moveTo(beamX - 28, 40);
    ctx.lineTo(beamX + 28, 40);
    ctx.lineTo(beamX + 110, height * 0.78);
    ctx.lineTo(beamX - 110, height * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.font = '52px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🛸', beamX, 64);
  } else if (ending.id === 'strike') {
    ctx.font = '40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🪧', cx - 120, cy - 60);
    ctx.fillText('🪧', cx + 120, cy - 60);
  } else if (ending.id === 'referee_coup') {
    ctx.font = '42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🟥 🟥', cx, cy - 90);
  }

  ctx.restore();
}

/**
 * Gera 2 a 3 prêmios automáticos de zoeira com base nas estatísticas reais do torneio.
 */
export function computeTournamentAwards(stats = {}, players = [], audience = []) {
  const awards = [];
  const nameById = id => {
    const p = players.find(x => x.id === id) || audience.find(x => x.id === id);
    return p ? p.name : null;
  };

  // 1. Rei do Escorregão
  const slipEntries = Object.entries(stats.slipsByPlayer || {}).sort((a, b) => b[1] - a[1]);
  if (slipEntries.length && slipEntries[0][1] > 0) {
    const nm = nameById(slipEntries[0][0]) || 'Galo Sabonete';
    awards.push({ emoji: '🍌', title: 'Rei do Escorregão', winner: nm, detail: `${slipEntries[0][1]} tombo(s) na banana` });
  }

  // 2. Pé Frio Oficial (quem mais errou apostas)
  const missEntries = Object.entries(stats.wrongBetsByPlayer || {}).sort((a, b) => b[1] - a[1]);
  if (missEntries.length && missEntries[0][1] > 0) {
    const nm = nameById(missEntries[0][0]) || 'Torcedor Azarado';
    awards.push({ emoji: '🥶', title: 'Pé Frio Oficial', winner: nm, detail: `${missEntries[0][1]} aposta(s) zicada(s)` });
  }

  // 3. Vitória no Sufoco (menor HP vencedor)
  if (stats.closestWin && stats.closestWin.hp > 0 && stats.closestWin.hp <= 45) {
    awards.push({
      emoji: '😅',
      title: 'Vitória no Sufoco',
      winner: stats.closestWin.name,
      detail: `Sobreviveu com ${stats.closestWin.hp} de vida`
    });
  }

  // 4. Inimigo do Apito (mais atropelamentos do Juiz)
  const refEntries = Object.entries(stats.refHitsByPlayer || {}).sort((a, b) => b[1] - a[1]);
  if (awards.length < 3 && refEntries.length && refEntries[0][1] > 0) {
    const nm = nameById(refEntries[0][0]) || 'Galo Sem Freio';
    awards.push({ emoji: '🟥', title: 'Inimigo do Apito', winner: nm, detail: 'Atropelou o Juiz Pintinho' });
  }

  // Fallback divertido para sempre ter pelo menos 2 prêmios
  if (awards.length < 2 && stats.mostWallSplats && stats.mostWallSplats.count > 0) {
    awards.push({
      emoji: '💥',
      title: 'Chiclete na Cerca',
      winner: stats.mostWallSplats.name,
      detail: `${stats.mostWallSplats.count} achatada(s) na madeira`
    });
  }

  if (awards.length < 2 && players.length > 0) {
    const first = players[0];
    awards.push({
      emoji: '🐓',
      title: 'Espírito da Rinha',
      winner: first.name,
      detail: 'Deu show no terreiro'
    });
  }

  return awards.slice(0, 3);
}
