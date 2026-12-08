import { RAP_VERSES } from './dialogue.js';

export const HIJACK_TYPES = Object.freeze([
  { id: 'rps', emoji: '🔮', title: 'Jo-Ken-Pô Elemental', minNonFightingHumans: 0 },
  { id: 'crabs', emoji: '🦀', title: 'Rinha de Caranguejos', minNonFightingHumans: 0 },
  { id: 'rap', emoji: '🎤', title: 'Batalha de Rima', minNonFightingHumans: 2 }
]);

export const RPS_OPTIONS = Object.freeze([
  { choiceId: 'fire', emoji: '🔥', title: 'Fogo', subtitle: 'Queima Planta' },
  { choiceId: 'water', emoji: '💧', title: 'Água', subtitle: 'Apaga Fogo' },
  { choiceId: 'plant', emoji: '🌿', title: 'Planta', subtitle: 'Absorve Água' }
]);

export const CRAB_BET_OPTIONS = Object.freeze([
  { choiceId: 'red', emoji: '🦀', title: 'Caranguejo Rubro', subtitle: 'Faca afiada na esquerda' },
  { choiceId: 'blue', emoji: '🦀', title: 'Caranguejo Azul', subtitle: 'Pinça braba na direita' }
]);

export function isHijackEligible(hijack, { nonFightingHumans = 0 } = {}) {
  if (!hijack) return false;
  return nonFightingHumans >= (hijack.minNonFightingHumans || 0);
}

/**
 * Retorna 'a' se A venceu, 'b' se B venceu, ou 'draw' em empate.
 */
export function resolveRps(choiceA, choiceB) {
  if (!choiceA || !choiceB || choiceA === choiceB) return 'draw';
  if (
    (choiceA === 'fire' && choiceB === 'plant') ||
    (choiceA === 'water' && choiceB === 'fire') ||
    (choiceA === 'plant' && choiceB === 'water')
  ) {
    return 'a';
  }
  return 'b';
}

export function createCrabSim(rng = Math.random) {
  return {
    radius: 0.42,
    elapsed: 0,
    winner: null,
    crabs: [
      { id: 'red', color: '#ef4444', x: -0.18, y: -0.04, vx: 0.12, vy: 0.08, strafeDir: 1, strafeTimer: 0.45 },
      { id: 'blue', color: '#3b82f6', x: 0.18, y: 0.04, vx: -0.12, vy: -0.08, strafeDir: -1, strafeTimer: 0.55 }
    ]
  };
}

export function stepCrabSim(crabSim, dt, rng = Math.random) {
  if (!crabSim || crabSim.winner) return crabSim;
  crabSim.elapsed += dt;
  const [c1, c2] = crabSim.crabs;

  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const nx = dx / d;
  const ny = dy / d;
  // Vetor perpendicular para caminhada lateral e investidas diagonais de caranguejo
  const px = -ny;
  const py = nx;

  for (let i = 0; i < 2; i += 1) {
    const c = crabSim.crabs[i];
    const dir = i === 0 ? 1 : -1;
    c.strafeTimer -= dt;
    if (c.strafeTimer <= 0) {
      c.strafeTimer = 0.35 + rng() * 0.45;
      c.strafeDir = rng() < 0.5 ? 1 : -1;
    }
    const diagForward = 0.46;
    const crabSide = 0.58 * c.strafeDir;
    c.vx += (nx * dir * diagForward + px * crabSide) * dt;
    c.vy += (ny * dir * diagForward + py * crabSide) * dt;
  }

  if (d < 0.15) {
    const shoveA = 0.28 + rng() * 0.36;
    const shoveB = 0.28 + rng() * 0.36;
    c1.vx -= nx * shoveA - px * 0.12 * c1.strafeDir;
    c1.vy -= ny * shoveA - py * 0.12 * c1.strafeDir;
    c2.vx += nx * shoveB + px * 0.12 * c2.strafeDir;
    c2.vy += ny * shoveB + py * 0.12 * c2.strafeDir;
  }

  for (const c of crabSim.crabs) {
    c.vx *= Math.pow(0.45, dt);
    c.vy *= Math.pow(0.45, dt);
    c.x += c.vx * dt;
    c.y += c.vy * dt;
  }

  const d1 = Math.hypot(c1.x, c1.y);
  const d2 = Math.hypot(c2.x, c2.y);
  if (d1 > crabSim.radius && d2 > crabSim.radius) {
    crabSim.winner = d1 <= d2 ? 'red' : 'blue';
  } else if (d1 > crabSim.radius) {
    crabSim.winner = 'blue';
  } else if (d2 > crabSim.radius) {
    crabSim.winner = 'red';
  } else if (crabSim.elapsed >= 3.2) {
    crabSim.winner = d1 <= d2 ? 'red' : 'blue';
  }
  return crabSim;
}

export function buildRapVerseOptions(rng = Math.random) {
  const pool = [...RAP_VERSES].sort(() => rng() - 0.5).slice(0, 3);
  return pool.map(v => ({
    choiceId: v.id,
    emoji: v.emoji,
    title: v.title,
    subtitle: v.text
  }));
}

export function getRapVerseText(verseId) {
  return RAP_VERSES.find(v => v.id === verseId)?.text || 'Meu galo rima no gogó!';
}

/**
 * Cenário próprio e ultra-leve da Rinha de Caranguejos (visão de cima, sem desenhar o octógono por baixo).
 */
export function drawCrabArenaScene(ctx, width, height, sim) {
  const hijack = sim?.hijack;
  const crabSim = hijack?.crabSim;
  if (!ctx || !crabSim) return;

  ctx.save();
  // Fundo oceano escuro leve
  ctx.fillStyle = '#0e334d';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.56;
  const rPx = Math.min(width, height) * 0.34;

  // Anel de espuma + tatame de areia visto de cima
  ctx.fillStyle = '#1e5b7a';
  ctx.beginPath();
  ctx.arc(cx, cy, rPx + 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e5c694';
  ctx.strokeStyle = '#6b4726';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Linha central discreta
  ctx.strokeStyle = 'rgba(107, 71, 38, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  // Faixa de título + plateia (galos e Juiz 🐥 assistindo de cima)
  ctx.fillStyle = 'rgba(9, 11, 20, 0.85)';
  ctx.fillRect(width * 0.24, 14, width * 0.52, 42);
  ctx.strokeStyle = '#f4c95d';
  ctx.lineWidth = 2;
  ctx.strokeRect(width * 0.24, 14, width * 0.52, 42);
  ctx.fillStyle = '#f4c95d';
  ctx.font = '700 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🦀 RINHA DE CARANGUEJOS COM FACA 🔪', width / 2, 35);

  ctx.font = '32px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText('🐓', width * 0.14, 48);
  ctx.fillText('🐥', width * 0.5, 86);
  ctx.fillText('🐓', width * 0.86, 48);

  // Caranguejos com faca andando de lado/diagonal
  for (const c of crabSim.crabs) {
    const px = cx + (c.x / crabSim.radius) * rPx;
    const py = cy + (c.y / crabSim.radius) * rPx;
    ctx.fillStyle = c.color;
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '28px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🦀', px, py + 2);
    ctx.font = '20px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🔪', px + (c.id === 'red' ? 24 : -24), py - 10);
  }

  ctx.restore();
}

export function drawMinigameOverlay(ctx, width, height, hijack) {
  if (!hijack) return;
  ctx.save();

  // Faixa discreta no topo indicando o Sequestro de Gênero
  ctx.fillStyle = 'rgba(20, 11, 7, 0.85)';
  ctx.fillRect(width * 0.25, 16, width * 0.5, 42);
  ctx.strokeStyle = '#f4c95d';
  ctx.lineWidth = 2;
  ctx.strokeRect(width * 0.25, 16, width * 0.5, 42);
  ctx.fillStyle = '#f4c95d';
  ctx.font = '700 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${hijack.emoji} ${hijack.title.toUpperCase()}`, width / 2, 37);

  if (hijack.id === 'rps' && hijack.phase === 'resolve') {
    const colorMap = { fire: '#ef4444', water: '#38bdf8', plant: '#22c55e' };
    const cA = colorMap[hijack.choiceA] || '#f4c95d';
    const cB = colorMap[hijack.choiceB] || '#f4c95d';
    const midX = hijack.winner === 'a' ? width * 0.62 : hijack.winner === 'b' ? width * 0.38 : width * 0.5;
    const cy = height * 0.54;

    ctx.lineWidth = 18;
    ctx.strokeStyle = cA;
    ctx.beginPath();
    ctx.moveTo(width * 0.26, cy);
    ctx.lineTo(midX, cy);
    ctx.stroke();

    ctx.strokeStyle = cB;
    ctx.beginPath();
    ctx.moveTo(width * 0.74, cy);
    ctx.lineTo(midX, cy);
    ctx.stroke();

    ctx.fillStyle = '#fff7d6';
    ctx.beginPath();
    ctx.arc(midX, cy, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (hijack.id === 'crabs' && hijack.crabSim) {
    const cx = width * 0.5;
    const cy = height * 0.56;
    const rPx = Math.min(width, height) * 0.24;

    ctx.fillStyle = '#d9b98b';
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (const c of hijack.crabSim.crabs) {
      const px = cx + (c.x / hijack.crabSim.radius) * rPx;
      const py = cy + (c.y / hijack.crabSim.radius) * rPx;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(px, py, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '24px system-ui, sans-serif';
      ctx.fillText('🦀', px, py + 2);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText('🔪', px + (c.id === 'red' ? 20 : -20), py - 10);
    }
  } else if (hijack.id === 'rap') {
    ctx.fillStyle = 'rgba(244, 201, 93, 0.14)';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.54, 150, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
