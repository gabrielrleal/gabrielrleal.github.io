import { RAP_RHYME_PAIRS } from './dialogue.js';
export const HIJACK_TYPES = Object.freeze([
  { id: 'rps', emoji: '🔮', title: 'Jo-Ken-Pô Elemental', minNonFightingHumans: 0 },
  { id: 'crabs', emoji: '🦀', title: 'Rinha de Caranguejos', minNonFightingHumans: 0 },
  { id: 'rap', emoji: '🎤', title: 'Batalha de Rima', minNonFightingHumans: 2 }
]);
export const RPS_OPTIONS = Object.freeze([
  { choiceId: 'fire', emoji: '🔥', title: 'Fogo', subtitle: 'Derrete Metal • Queima Madeira' },
  { choiceId: 'water', emoji: '💧', title: 'Água', subtitle: 'Apaga Fogo • Enferruja Metal' },
  { choiceId: 'earth', emoji: '🪨', title: 'Terra', subtitle: 'Represa Água • Abafa Fogo' },
  { choiceId: 'wood', emoji: '🌳', title: 'Madeira', subtitle: 'Rompe Terra • Absorve Água' },
  { choiceId: 'metal', emoji: '⚔️', title: 'Metal', subtitle: 'Corta Madeira • Escava Terra' }
]);
const RPS_WINS = {
  fire: ['metal', 'wood'],
  water: ['fire', 'metal'],
  earth: ['water', 'fire'],
  wood: ['earth', 'water'],
  metal: ['wood', 'earth']
};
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
  if (RPS_WINS[choiceA]?.includes(choiceB)) return 'a';
  if (RPS_WINS[choiceB]?.includes(choiceA)) return 'b';
  return 'draw';
}
export function createCrabSim(rng = Math.random) {
  return {
    radius: 0.42, elapsed: 0, clashTimer: 0, clashCooldown: 0.25, clashText: '⚔️', clashX: 0, clashY: 0,
    splashTimer: 0, splashX: 0, splashY: 0, finishing: null, revolting: false,
    revoltAt: rng() < 0.18 ? 2.3 + rng() * 0.7 : null, winner: null,
    crabs: [
      { id: 'red', label: 'RUBRO', color: '#ef4444', hp: 100, maxHp: 100, hitFlash: 0, knockTimer: 0, lastHit: '', x: -0.20, y: 0.02, vx: 0.08, vy: 0.03, strafeDir: 1, strafeTimer: 0.45, pauseTimer: 0, faceAngle: Math.PI / 2 },
      { id: 'blue', label: 'AZUL', color: '#3b82f6', hp: 100, maxHp: 100, hitFlash: 0, knockTimer: 0, lastHit: '', x: 0.20, y: -0.02, vx: -0.08, vy: -0.03, strafeDir: -1, strafeTimer: 0.5, pauseTimer: 0, faceAngle: -Math.PI / 2 }
    ]
  };
}
function triggerCrabSplash(crabSim, winnerId, loser) {
  crabSim.winner = winnerId;
  crabSim.finishing = null;
  crabSim.splashTimer = 1.2;
  crabSim.splashX = loser.x;
  crabSim.splashY = loser.y;
}
export function stepCrabSim(crabSim, dt, rng = Math.random) {
  if (!crabSim) return crabSim;
  if (crabSim.splashTimer > 0) crabSim.splashTimer = Math.max(0, crabSim.splashTimer - dt);
  const [c1, c2] = crabSim.crabs;
  if (crabSim.winner) {
    for (const c of crabSim.crabs) {
      c.vx *= Math.pow(0.12, dt); c.vy *= Math.pow(0.12, dt);
      c.x += c.vx * dt; c.y += c.vy * dt;
    }
    return crabSim;
  }
  crabSim.elapsed += dt;
  if (crabSim.clashTimer > 0) crabSim.clashTimer = Math.max(0, crabSim.clashTimer - dt);
  if (crabSim.clashCooldown > 0) crabSim.clashCooldown = Math.max(0, crabSim.clashCooldown - dt);
  for (const c of crabSim.crabs) {
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
    if (c.knockTimer > 0) c.knockTimer = Math.max(0, c.knockTimer - dt);
  }
  const dx = c2.x - c1.x, dy = c2.y - c1.y, d = Math.hypot(dx, dy) || 0.001;
  const nx = dx / d, ny = dy / d, px = -ny, py = nx;
  if (crabSim.revoltAt && crabSim.elapsed >= crabSim.revoltAt && !crabSim.revolting && !crabSim.finishing) {
    crabSim.revolting = true;
  }
  if (crabSim.revolting) {
    const revT = crabSim.elapsed - crabSim.revoltAt;
    for (let i = 0; i < 2; i += 1) {
      const c = crabSim.crabs[i];
      c.faceAngle = Math.PI;
      if (revT < 1.4) {
        c.vx *= Math.pow(0.05, dt); c.vy *= Math.pow(0.05, dt);
      } else {
        c.vx += (i === 0 ? -0.9 : 0.9) * dt; c.vy += 1.75 * dt;
        c.vx *= Math.pow(0.65, dt); c.vy *= Math.pow(0.65, dt);
      }
      c.x += c.vx * dt; c.y += c.vy * dt;
    }
    if ((revT >= 1.4 && Math.hypot(c1.x, c1.y) > crabSim.radius + 0.25 && Math.hypot(c2.x, c2.y) > crabSim.radius + 0.25) || revT >= 2.5) {
      crabSim.winner = 'revolt';
    }
    return crabSim;
  }
  if (crabSim.finishing) {
    const winC = crabSim.finishing.winnerId === 'red' ? c1 : c2, loseC = crabSim.finishing.winnerId === 'red' ? c2 : c1;
    const sign = crabSim.finishing.winnerId === 'red' ? 1 : -1;
    winC.faceAngle = Math.atan2(dy * sign, dx * sign) + Math.PI / 2;
    loseC.faceAngle = Math.atan2(-dy * sign, -dx * sign) + Math.PI / 2;
    const ld = Math.hypot(loseC.x, loseC.y) || 0.001, ox = ld > 0.06 ? loseC.x / ld : nx * sign, oy = ld > 0.06 ? loseC.y / ld : ny * sign;
    loseC.vx += (ox * 1.15 + px * 0.28 * loseC.strafeDir) * dt; loseC.vy += (oy * 1.15 + py * 0.28 * loseC.strafeDir) * dt;
    winC.vx += nx * sign * 0.4 * dt; winC.vy += ny * sign * 0.4 * dt;
    for (const c of crabSim.crabs) { c.vx *= Math.pow(0.55, dt); c.vy *= Math.pow(0.55, dt); c.x += c.vx * dt; c.y += c.vy * dt; }
    if (Math.hypot(loseC.x, loseC.y) > crabSim.radius + 0.03) triggerCrabSplash(crabSim, crabSim.finishing.winnerId, loseC);
    else if (crabSim.elapsed >= 6.85) { loseC.x = ox * (crabSim.radius + 0.05); loseC.y = oy * (crabSim.radius + 0.05); triggerCrabSplash(crabSim, crabSim.finishing.winnerId, loseC); }
    return crabSim;
  }
  for (let i = 0; i < 2; i += 1) {
    const c = crabSim.crabs[i], dir = i === 0 ? 1 : -1;
    c.faceAngle = Math.atan2(dy * dir, dx * dir) + Math.PI / 2;
    if (c.pauseTimer > 0) { c.pauseTimer -= dt; c.vx *= Math.pow(0.14, dt); c.vy *= Math.pow(0.14, dt); continue; }
    c.strafeTimer -= dt;
    if (c.strafeTimer <= 0) {
      c.pauseTimer = 0.04 + rng() * 0.06;
      c.strafeTimer = 0.34 + rng() * 0.28;
      c.strafeDir = rng() < 0.35 ? -c.strafeDir : c.strafeDir;
    }
    const approach = d > 0.19 ? 0.38 : 0.24;
    c.vx += (nx * dir * approach + px * 0.62 * c.strafeDir) * dt;
    c.vy += (ny * dir * approach + py * 0.62 * c.strafeDir) * dt;
    const cd = Math.hypot(c.x, c.y);
    if (cd > 0.05) {
      const pull = (c.knockTimer <= 0 && cd > crabSim.radius * 0.72) ? 0.75 : 0.22;
      c.vx -= (c.x / cd) * pull * dt; c.vy -= (c.y / cd) * pull * dt;
    }
  }
  if (d < 0.175 && crabSim.clashCooldown <= 0) {
    crabSim.clashCooldown = 0.32;
    const redWinsEx = rng() < (0.5 + (c1.hp / c1.maxHp - c2.hp / c2.maxHp) * 0.12);
    const crit = rng() < 0.22;
    const dmg = crit ? 18 + Math.round(rng() * 4) : 11 + Math.round(rng() * 5);
    const loser = redWinsEx ? c2 : c1, winner = redWinsEx ? c1 : c2, pushSign = redWinsEx ? 1 : -1;
    loser.hp = Math.max(0, loser.hp - dmg);
    loser.hitFlash = 0.24; loser.knockTimer = 0.4;
    loser.lastHit = crit ? `-${dmg} CRÍTICO!` : `-${dmg}`;
    const knock = 0.14 + (1 - loser.hp / loser.maxHp) * 0.12;
    loser.vx += nx * pushSign * knock + px * 0.16 * loser.strafeDir;
    loser.vy += ny * pushSign * knock + py * 0.16 * loser.strafeDir;
    winner.vx -= nx * pushSign * 0.11 - px * 0.12 * winner.strafeDir;
    winner.vy -= ny * pushSign * 0.11 - py * 0.12 * winner.strafeDir;
    crabSim.clashTimer = 0.28; crabSim.clashText = crit ? '💥' : '⚔️';
    crabSim.clashX = (c1.x + c2.x) * 0.5; crabSim.clashY = (c1.y + c2.y) * 0.5;
  }
  for (const c of crabSim.crabs) {
    c.vx *= Math.pow(0.28, dt); c.vy *= Math.pow(0.28, dt);
    c.x += c.vx * dt; c.y += c.vy * dt;
  }
  const d1 = Math.hypot(c1.x, c1.y), d2 = Math.hypot(c2.x, c2.y);
  if (c1.hp <= 35 && c1.knockTimer > 0 && d1 > crabSim.radius + 0.02) triggerCrabSplash(crabSim, 'blue', c1);
  else if (c2.hp <= 35 && c2.knockTimer > 0 && d2 > crabSim.radius + 0.02) triggerCrabSplash(crabSim, 'red', c2);
  else if (c1.hp <= 0) crabSim.finishing = { winnerId: 'blue' };
  else if (c2.hp <= 0) crabSim.finishing = { winnerId: 'red' };
  else if (crabSim.elapsed >= 5.9) {
    const redWins = c1.hp === c2.hp ? d1 <= d2 : c1.hp > c2.hp;
    crabSim.finishing = { winnerId: redWins ? 'red' : 'blue' };
  }
  return crabSim;
}
export function pickRapRhymePairs(count = 2, rng = Math.random) {
  return [...RAP_RHYME_PAIRS].sort(() => rng() - 0.5).slice(0, count);
}
export function buildBotRapText(pair) {
  const p = pair || RAP_RHYME_PAIRS[0];
  return `${p.b1} ${p.end1}\n${p.b2} ${p.end2}`;
}
const EMOJI_F = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const CRAB_SPRITE_CACHE = new Map();
export function getTintedCrabSprite(team) {
  if (CRAB_SPRITE_CACHE.has(team)) return CRAB_SPRITE_CACHE.get(team);
  if (typeof document === 'undefined') return null;
  const size = 128, out = document.createElement('canvas');
  out.width = size; out.height = size;
  const og = out.getContext?.('2d');
  if (!og) return null;
  og.font = `96px ${EMOJI_F}`; og.textAlign = 'center'; og.textBaseline = 'middle';
  og.fillText('🦀', size / 2, size / 2 + 2);
  if (typeof og.getImageData === 'function' && typeof og.putImageData === 'function') {
    const img = og.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r - b > 22) {
        if (team === 'blue') { d[i] = Math.round(b * 0.65); d[i + 1] = Math.round(g * 0.85); d[i + 2] = Math.min(255, Math.round(r * 1.08)); }
        else { d[i] = Math.min(255, Math.round(r * 1.08)); d[i + 1] = Math.round(g * 0.65); d[i + 2] = Math.round(b * 0.65); }
      }
    }
    og.putImageData(img, 0, 0);
  }
  CRAB_SPRITE_CACHE.set(team, out);
  return out;
}
export function drawCrabArenaScene(ctx, width, height, sim) {
  const crabSim = sim?.hijack?.crabSim;
  if (!ctx || !crabSim) return;
  ctx.save();
  ctx.fillStyle = '#0e334d';
  ctx.fillRect(0, 0, width, height);
  const cx = width * 0.5, cy = height * 0.55, rPx = Math.min(width, height) * 0.43, crabScale = rPx / 215;
  ctx.fillStyle = '#1e5b7a'; ctx.beginPath(); ctx.arc(cx, cy, rPx + 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e5c694'; ctx.strokeStyle = '#6b4726'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(180,45,35,.35)'; ctx.setLineDash?.([8, 7]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rPx * 0.84, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash?.([]);
  ctx.strokeStyle = 'rgba(107,71,38,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rPx * 0.38, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(9,11,20,.85)'; ctx.fillRect(width * 0.25, 14, width * 0.5, 42);
  ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 2; ctx.strokeRect(width * 0.25, 14, width * 0.5, 42);
  ctx.fillStyle = '#f4c95d'; ctx.font = '700 20px Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🦀 RINHA DE CARANGUEJOS 🔪', width / 2, 35);
  ctx.font = `32px ${EMOJI_F}`;
  ctx.fillText('🐓', width * 0.16, 48); ctx.fillText('🐥', width * 0.5, 86); ctx.fillText('🐓', width * 0.84, 48);
  for (let i = 0; i < crabSim.crabs.length; i += 1) {
    const c = crabSim.crabs[i], px = cx + (c.x / crabSim.radius) * rPx, py = cy + (c.y / crabSim.radius) * rPx, isRed = c.id === 'red';
    const isSunkLoser = Boolean(crabSim.winner && crabSim.winner !== 'revolt' && c.id !== crabSim.winner);
    const sinkP = isSunkLoser ? Math.min(1, 1 - (crabSim.splashTimer || 0) / 1.2) : 0;
    if (isSunkLoser && sinkP >= 0.82) continue;
    const shimmy = Math.hypot(c.vx || 0, c.vy || 0) > 0.03 ? Math.sin(crabSim.elapsed * 28 + i * 2.1) * 0.13 : 0;
    const angle = (c.faceAngle ?? (isRed ? Math.PI / 2 : -Math.PI / 2)) + shimmy + sinkP * 1.8;
    const sc = crabScale * (isSunkLoser ? Math.max(0.18, 1 - sinkP * 0.95) : 1);
    if (!isSunkLoser) {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(px, py + 10 * crabScale, 26 * crabScale, 0, Math.PI * 2); ctx.fill();
    }
    const sprite = getTintedCrabSprite(isRed ? 'red' : 'blue');
    ctx.save();
    if (isSunkLoser) ctx.globalAlpha = Math.max(0, 1 - sinkP * 1.2);
    ctx.translate(px, py + sinkP * 12); ctx.rotate(angle); ctx.scale(sc, sc);
    if (sprite) ctx.drawImage(sprite, -30, -30, 60, 60);
    else { ctx.font = `48px ${EMOJI_F}`; ctx.fillText('🦀', 0, 0); }
    if (isRed) { ctx.translate(-5, -26); ctx.rotate(-2.147); ctx.font = `38px ${EMOJI_F}`; }
    else { ctx.translate(5, -23); ctx.rotate(-0.768); ctx.scale(1, -1); ctx.font = `42px ${EMOJI_F}`; }
    ctx.fillText('🔪', 9, 9); ctx.restore();
    if (!isSunkLoser) {
      ctx.font = `700 ${Math.round(13 * crabScale)}px Georgia,serif`; ctx.fillStyle = isRed ? '#991b1b' : '#1d4ed8';
      ctx.fillText(c.label || (isRed ? 'RUBRO' : 'AZUL'), px, py + 42 * crabScale);
    }
    if (crabSim.revolting || crabSim.winner === 'revolt') {
      const txt = isRed ? 'CHEGA DE BRIGAR! ✊' : 'GREVE GERAL! 🦀';
      ctx.font = `800 ${Math.round(13 * crabScale)}px sans-serif`;
      const bw = Math.max(120, txt.length * 8.5);
      ctx.fillStyle = 'rgba(15,23,42,.9)'; ctx.fillRect(px - bw / 2, py - 54 * crabScale, bw, 24);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.5; ctx.strokeRect(px - bw / 2, py - 54 * crabScale, bw, 24);
      ctx.fillStyle = '#fef08a'; ctx.fillText(txt, px, py - 42 * crabScale);
    }
    if (c.hitFlash > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, c.hitFlash * 3)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, 32 * crabScale, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (crabSim.splashTimer > 0) {
    const sx = cx + (crabSim.splashX / crabSim.radius) * rPx, sy = cy + (crabSim.splashY / crabSim.radius) * rPx, p = 1 - crabSim.splashTimer / 1.2;
    ctx.save();
    ctx.strokeStyle = `rgba(186,230,253,${Math.max(0, 1 - p)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, sy, (18 + p * 54) * crabScale, 0, Math.PI * 2); ctx.stroke();
    const drops = ['💧', '💦', '🫧', '💧', '💦', '💧', '🫧', '💦'];
    ctx.globalAlpha = Math.max(0, 1 - p * 0.9);
    for (let k = 0; k < drops.length; k += 1) {
      const a = (k / drops.length) * Math.PI * 2 + 0.3, dist = (14 + p * 58) * crabScale;
      ctx.font = `${Math.round((k % 2 ? 22 : 16) * crabScale)}px ${EMOJI_F}`;
      ctx.fillText(drops[k], sx + Math.cos(a) * dist, sy + Math.sin(a) * dist - Math.sin(p * Math.PI) * 28 * crabScale);
    }
    ctx.restore();
  }
  if (crabSim.clashTimer > 0) {
    ctx.font = `36px ${EMOJI_F}`;
    ctx.fillText(crabSim.clashText || '⚔️', cx + (crabSim.clashX / crabSim.radius) * rPx, cy + (crabSim.clashY / crabSim.radius) * rPx - 12);
  }
  if (crabSim.revolting || crabSim.winner) {
    const isRev = crabSim.revolting || crabSim.winner === 'revolt';
    const winMsg = isRev
      ? '🦀✊ REVOLTA! CANSARAM DO JUIZ E INVADIRAM A LUTA!'
      : (crabSim.winner === 'red' ? '🦀 RUBRO EMPURROU PRA ÁGUA!' : '🦀 AZUL EMPURROU PRA ÁGUA!');
    if (isRev) {
      ctx.fillStyle = 'rgba(127,29,29,.92)'; ctx.fillRect(width * 0.12, height - 62, width * 0.76, 46);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; ctx.strokeRect(width * 0.12, height - 62, width * 0.76, 46);
    }
    ctx.font = `800 ${isRev ? 24 : 28}px Georgia,serif`; ctx.fillStyle = '#fff7d6'; ctx.strokeStyle = '#140b07'; ctx.lineWidth = 5;
    ctx.strokeText(winMsg, cx, height - 38); ctx.fillText(winMsg, cx, height - 38);
  }
  ctx.restore();
}
const ELEMENT_VISUALS = Object.freeze({
  fire: { main: '🔥', trail: '🔥', burst: '💥', color: '#ef4444', glow: '#fb923c' },
  water: { main: '💧', trail: '🌊', burst: '💦', color: '#38bdf8', glow: '#bae6fd' },
  earth: { main: '🪨', trail: '🪨', burst: '💥', color: '#d97706', glow: '#fcd34d' },
  wood: { main: '🌳', trail: '🍃', burst: '✨', color: '#22c55e', glow: '#86efac' },
  metal: { main: '⚔️', trail: '⚙️', burst: '⚡', color: '#94a3b8', glow: '#e2e8f0' }
});
export function drawMinigameOverlay(ctx, width, height, hijack) {
  if (!hijack) return;
  ctx.save();
  ctx.fillStyle = 'rgba(20,11,7,.86)'; ctx.fillRect(width * 0.25, 16, width * 0.5, 42);
  ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 2; ctx.strokeRect(width * 0.25, 16, width * 0.5, 42);
  ctx.fillStyle = '#f4c95d'; ctx.font = '700 22px Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const timerLabel = hijack.phase === 'choice' || hijack.phase === 'vote' ? ` • ⏱️ ${Math.max(1, Math.ceil(hijack.timer || 0))}s` : '';
  ctx.fillText(`${hijack.emoji} ${hijack.title.toUpperCase()}${timerLabel}`, width / 2, 37);
  if (hijack.id === 'rps' && hijack.phase === 'resolve') {
    const vA = ELEMENT_VISUALS[hijack.choiceA] || ELEMENT_VISUALS.fire, vB = ELEMENT_VISUALS[hijack.choiceB] || ELEMENT_VISUALS.water;
    const cy = height * 0.52, p = Math.min(1, Math.max(0, (hijack.resolveElapsed || 0) / 2.6));
    const leftX = width * 0.25, rightX = width * 0.75;
    // 1. Círculos arcanos de conjuração (estilo duelo de magias The Sims)
    const drawRune = (rx, v) => {
      ctx.save(); ctx.translate(rx, cy); ctx.rotate(p * 6);
      ctx.strokeStyle = v.color; ctx.lineWidth = 3; ctx.setLineDash?.([10, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 36 + Math.sin(p * 18) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash?.([]); ctx.restore();
      ctx.font = `44px ${EMOJI_F}`; ctx.fillText(v.main, rx, cy - 82);
    };
    drawRune(leftX, vA); drawRune(rightX, vB);
    // 2. Feixes de magia colidindo no meio (cabo de guerra) e dominando o perdedor
    if (p > 0.18) {
      const clashT = Math.min(1, (p - 0.18) / 0.48);
      const pushT = p > 0.66 ? Math.min(1, (p - 0.66) / 0.24) : 0;
      let meetX = width * 0.5 + Math.sin(p * 42) * 14 * (1 - pushT);
      if (hijack.winner === 'a') meetX += (rightX - width * 0.5) * (clashT * 0.28 + pushT * 0.72);
      else if (hijack.winner === 'b') meetX -= (width * 0.5 - leftX) * (clashT * 0.28 + pushT * 0.72);
      const drawBeam = (x1, x2, v, w) => {
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = v.color; ctx.globalAlpha = 0.5; ctx.lineWidth = w * 2.1;
        ctx.beginPath(); ctx.moveTo(x1, cy); ctx.lineTo(x2, cy); ctx.stroke();
        ctx.strokeStyle = v.glow; ctx.globalAlpha = 0.95; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(x1, cy); ctx.lineTo(x2, cy); ctx.stroke();
        ctx.restore();
      };
      const tipA = leftX + (meetX - leftX) * Math.min(1, clashT * 2.2);
      const tipB = rightX - (rightX - meetX) * Math.min(1, clashT * 2.2);
      drawBeam(leftX, tipA, vA, hijack.winner === 'a' ? 12 : 8);
      drawBeam(rightX, tipB, vB, hijack.winner === 'b' ? 12 : 8);
      if (clashT > 0.4) {
        const orbR = 20 + Math.sin(p * 35) * 6 + pushT * 18;
        ctx.fillStyle = '#fffbeb'; ctx.beginPath(); ctx.arc(meetX, cy, orbR, 0, Math.PI * 2); ctx.fill();
        ctx.font = `32px ${EMOJI_F}`;
        ctx.fillText(vA.trail, (leftX + meetX) * 0.5, cy - 18);
        ctx.fillText(vB.trail, (rightX + meetX) * 0.5, cy + 18);
        if (pushT > 0.45) {
          ctx.font = `54px ${EMOJI_F}`;
          ctx.fillText(hijack.winner === 'a' ? vA.burst : hijack.winner === 'b' ? vB.burst : '💥', meetX, cy);
        } else {
          ctx.font = `36px ${EMOJI_F}`; ctx.fillText('⚡', meetX, cy);
        }
      }
    }
  } else if (hijack.id === 'rap') {
    ctx.fillStyle = 'rgba(244,201,93,.14)'; ctx.beginPath(); ctx.arc(width * 0.5, height * 0.54, 150, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
