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
    clashTimer: 0,
    clashX: 0,
    clashY: 0,
    winner: null,
    crabs: [
      { id: 'red', label: 'RUBRO', color: '#ef4444', x: -0.20, y: 0.02, vx: 0.06, vy: 0.03, strafeDir: 1, strafeTimer: 0.7 },
      { id: 'blue', label: 'AZUL', color: '#3b82f6', x: 0.20, y: -0.02, vx: -0.06, vy: -0.03, strafeDir: -1, strafeTimer: 0.8 }
    ]
  };
}

export function stepCrabSim(crabSim, dt, rng = Math.random) {
  if (!crabSim || crabSim.winner) return crabSim;
  crabSim.elapsed += dt;
  if (crabSim.clashTimer > 0) crabSim.clashTimer = Math.max(0, crabSim.clashTimer - dt);
  const [c1, c2] = crabSim.crabs;

  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const nx = dx / d;
  const ny = dy / d;
  const px = -ny;
  const py = nx;

  for (let i = 0; i < 2; i += 1) {
    const c = crabSim.crabs[i];
    const dir = i === 0 ? 1 : -1;
    c.strafeTimer -= dt;
    if (c.strafeTimer <= 0) {
      c.strafeTimer = 0.65 + rng() * 0.55;
      c.strafeDir = rng() < 0.5 ? 1 : -1;
    }
    c.vx += (nx * dir * 0.24 + px * 0.22 * c.strafeDir) * dt;
    c.vy += (ny * dir * 0.24 + py * 0.22 * c.strafeDir) * dt;
  }

  if (d < 0.16) {
    const shoveA = 0.14 + rng() * 0.18;
    const shoveB = 0.14 + rng() * 0.18;
    c1.vx -= nx * shoveA - px * 0.06 * c1.strafeDir;
    c1.vy -= ny * shoveA - py * 0.06 * c1.strafeDir;
    c2.vx += nx * shoveB + px * 0.06 * c2.strafeDir;
    c2.vy += ny * shoveB + py * 0.06 * c2.strafeDir;
    crabSim.clashTimer = 0.28;
    crabSim.clashX = (c1.x + c2.x) * 0.5;
    crabSim.clashY = (c1.y + c2.y) * 0.5;
  }

  for (const c of crabSim.crabs) {
    c.vx *= Math.pow(0.32, dt);
    c.vy *= Math.pow(0.32, dt);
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
  } else if (crabSim.elapsed >= 5.5) {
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

  // Caranguejos grandes com anel no chão (padrão visual dos galos) e faca voltada ao rival
  for (const c of crabSim.crabs) {
    const px = cx + (c.x / crabSim.radius) * rPx;
    const py = cy + (c.y / crabSim.radius) * rPx;
    const isRed = c.id === 'red';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.arc(px, py + 18, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = c.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py + 12, 32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '48px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🦀', px, py);

    ctx.save();
    ctx.translate(px + (isRed ? 32 : -32), py - 10);
    if (isRed) ctx.scale(-1, 1);
    ctx.font = '26px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🔪', 0, 0);
    ctx.restore();

    ctx.font = '700 13px Georgia, serif';
    ctx.fillStyle = '#140b07';
    ctx.fillText(c.label || (isRed ? 'RUBRO' : 'AZUL'), px, py + 40);
  }

  // Faísca de choque entre facas
  if (crabSim.clashTimer > 0) {
    const ix = cx + (crabSim.clashX / crabSim.radius) * rPx;
    const iy = cy + (crabSim.clashY / crabSim.radius) * rPx;
    ctx.font = '36px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('⚔️', ix, iy - 12);
  }

  if (crabSim.winner) {
    ctx.font = '800 28px Georgia, serif';
    ctx.fillStyle = '#fff7d6';
    ctx.strokeStyle = '#140b07';
    ctx.lineWidth = 5;
    const winMsg = crabSim.winner === 'red' ? '🦀 RUBRO EMPURROU PRA ÁGUA!' : '🦀 AZUL EMPURROU PRA ÁGUA!';
    ctx.strokeText(winMsg, cx, height - 34);
    ctx.fillText(winMsg, cx, height - 34);
  }

  ctx.restore();
}

const ELEMENT_VISUALS = Object.freeze({
  fire: { main: '🔥', trail: '🔥', burst: '💥', rps: '✊' },
  water: { main: '💧', trail: '🌊', burst: '💦', rps: '🖐️' },
  plant: { main: '🌿', trail: '🍃', burst: '✨', rps: '✌️' }
});

export function drawMinigameOverlay(ctx, width, height, hijack) {
  if (!hijack) return;
  ctx.save();

  ctx.fillStyle = 'rgba(20, 11, 7, 0.86)';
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
    const vA = ELEMENT_VISUALS[hijack.choiceA] || ELEMENT_VISUALS.fire;
    const vB = ELEMENT_VISUALS[hijack.choiceB] || ELEMENT_VISUALS.water;
    const cy = height * 0.52;
    const progress = Math.min(1, Math.max(0, (hijack.resolveElapsed || 0) / 2.2));

    // Grandes emojis de Pedra/Papel/Tesoura Elemental acima de cada galo
    ctx.font = '56px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(`${vA.rps}${vA.main}`, width * 0.22, cy - 96);
    ctx.fillText(`${vB.main}${vB.rps}`, width * 0.78, cy - 96);

    // Magia 100% feita de emojis voando de um galo ao outro
    const leftX = width * 0.26;
    const rightX = width * 0.74;
    const clashX = width * 0.5;
    if (progress > 0.22) {
      const wave = Math.min(1, (progress - 0.22) / 0.38);
      ctx.font = '34px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      for (let i = 0; i < 3; i += 1) {
        const t = Math.max(0, wave - i * 0.15);
        ctx.fillText(vA.trail, leftX + (clashX - leftX) * t, cy + Math.sin(i * 2.1) * 14);
        ctx.fillText(vB.trail, rightX - (rightX - clashX) * t, cy - Math.sin(i * 2.1) * 14);
      }
    }

    // Impacto vencedor com explosão de emojis no perdedor
    if (progress > 0.58) {
      const push = Math.min(1, (progress - 0.58) / 0.35);
      ctx.font = '52px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      if (hijack.winner === 'a') {
        const fx = clashX + (rightX - clashX) * push;
        ctx.fillText(push > 0.8 ? vA.burst : vA.main, fx, cy);
      } else if (hijack.winner === 'b') {
        const fx = clashX - (clashX - leftX) * push;
        ctx.fillText(push > 0.8 ? vB.burst : vB.main, fx, cy);
      } else {
        ctx.fillText('💥', clashX, cy);
      }
    }
  } else if (hijack.id === 'rap') {
    ctx.fillStyle = 'rgba(244, 201, 93, 0.14)';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.54, 150, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
