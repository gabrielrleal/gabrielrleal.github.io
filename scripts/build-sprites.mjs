#!/usr/bin/env node
/**
 * Build Sprites — Gera atlases PNG + metadata JSON para CanvasRenderer
 * 
 * Uso: npm run build:assets
 * 
 * Gera:
 * - games/masmorra-do-caos/assets/atlases/characters.png + .json (48 frames)
 * - games/masmorra-do-caos/assets/atlases/visitors.png + .json (40 frames)
 * - games/masmorra-do-caos/assets/atlases/effects.png + .json (partículas)
 */

import { writeFile, mkdir, readdir } from 'fs/promises';
import { createCanvas } from 'canvas';
import { fileURLToPath } from 'url';
import { dirname, join, relative } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..');
const GAME_DIR = join(PROJECT_ROOT, 'games/masmorra-do-caos');
const ASSETS_DIR = join(GAME_DIR, 'assets');
const ATLASES_DIR = join(ASSETS_DIR, 'atlases');
const SCENES_DIR = join(ASSETS_DIR, 'scenes');

// Importar dados do jogo
import { CHARACTER_STYLES } from '../games/masmorra-do-caos/js/world-data.js';
import { INTRUDERS } from '../games/masmorra-do-caos/js/world-data.js';
import { PLACES, WEATHERS } from '../games/masmorra-do-caos/js/world-data.js';

const INK = '#2B1D14';
const SW = 3.5;
const CHAR_SIZE = 128; // px por frame (quadrado)
const VISITOR_SIZE = 160;
const EFFECT_SIZE = 32;
const ATLAS_MAX = 2048;

// ============================================================
// FUNÇÕES DE DESENHO (reutilizadas do illustrations.js)
// ============================================================

function drawAccessory(ctx, accessory, color, cx, cy, scale = 1) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  
  switch (accessory) {
    case 'chapeu':
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = SW;
      ctx.beginPath();
      ctx.moveTo(-24, -34);
      ctx.quadraticCurveTo(0, -64, 24, -34);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -34, 30, 6, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#F6C945';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, -39);
      ctx.quadraticCurveTo(0, -35, 15, -39);
      ctx.stroke();
      break;
    case 'boina':
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = SW;
      ctx.beginPath();
      ctx.ellipse(3, -37, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F5C644';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(14, -44);
      ctx.quadraticCurveTo(26, -54, 30, -42);
      ctx.quadraticCurveTo(21, -39, 14, -44);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(3, -48, 3.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      break;
    case 'coroa':
      ctx.fillStyle = '#F5C644';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -35);
      ctx.lineTo(-19, -53);
      ctx.lineTo(-7, -44);
      ctx.lineTo(0, -57);
      ctx.lineTo(7, -44);
      ctx.lineTo(19, -53);
      ctx.lineTo(16, -35);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#D9534F';
      ctx.beginPath();
      ctx.arc(0, -41, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'elmo':
      ctx.fillStyle = '#B4C0CA';
      ctx.strokeStyle = INK;
      ctx.lineWidth = SW;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-23, -24);
      ctx.bezierCurveTo(-24, -52, 24, -52, 23, -24);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#D9534F';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, -48);
      ctx.quadraticCurveTo(2, -63, 16, -54);
      ctx.quadraticCurveTo(6, -48, -5, -48);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      break;
    case 'toca':
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-17, -34);
      ctx.bezierCurveTo(-25, -55, -9, -62, 0, -56);
      ctx.bezierCurveTo(9, -62, 25, -55, 17, -34);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-17, -38, 34, 8, 4);
      ctx.fill(); ctx.stroke();
      break;
    case 'capuz':
      ctx.strokeStyle = color;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-25, -14);
      ctx.bezierCurveTo(-28, -48, -14, -52, 0, -52);
      ctx.bezierCurveTo(14, -52, 28, -48, 25, -14);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-25, -14);
      ctx.bezierCurveTo(-28, -48, -14, -52, 0, -52);
      ctx.bezierCurveTo(14, -52, 28, -48, 25, -14);
      ctx.stroke();
      break;
    case 'lenço':
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, 4);
      ctx.quadraticCurveTo(0, 14, 18, 4);
      ctx.lineTo(13, 18);
      ctx.lineTo(2, 12);
      ctx.lineTo(-12, 19);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawChibiFace(ctx, vibe) {
  const cheeks = () => {
    ctx.fillStyle = '#F29B94';
    ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.ellipse(-14, -10, 4.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(14, -10, 4.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  };

  cheeks();
  
  ctx.strokeStyle = INK;
  
  if (vibe === 'caos') {
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-13, -24); ctx.quadraticCurveTo(-8, -28, -3, -23); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -23); ctx.quadraticCurveTo(8, -28, 13, -24); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-8, -16, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -16, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath(); ctx.arc(-9.2, -17.5, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6.8, -17.5, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, -5, 7, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (vibe === 'charme') {
    ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-13, -24); ctx.quadraticCurveTo(-8, -28, -4, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -24); ctx.quadraticCurveTo(8, -28, 13, -24); ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-12, -16); ctx.quadraticCurveTo(-8, -21, -4, -16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -16); ctx.quadraticCurveTo(8, -21, 12, -16); ctx.stroke();
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -6); ctx.quadraticCurveTo(0, 1, 7, -6); ctx.stroke();
  } else if (vibe === 'fuga') {
    ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -23); ctx.quadraticCurveTo(-8, -26, -4, -22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -22); ctx.quadraticCurveTo(8, -26, 12, -23); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-5, -16, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(11, -16, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5, -6); ctx.quadraticCurveTo(1, -8, 6, -5); ctx.stroke();
    // bolha de pensamento
    ctx.fillStyle = '#7EC8E3';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(19, -26);
    ctx.quadraticCurveTo(24, -18, 19, -14);
    ctx.quadraticCurveTo(14, -18, 19, -26);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (vibe === 'drama') {
    ctx.fillStyle = INK;
    ctx.font = '14px serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦', -14, -10);
    ctx.fillText('✦', 4, -10);
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -5); ctx.quadraticCurveTo(0, 2, 7, -5); ctx.stroke();
  } else {
    // neutro
    ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -24); ctx.quadraticCurveTo(-8, -27, -4, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -24); ctx.quadraticCurveTo(8, -27, 12, -24); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-8, -16, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -16, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath(); ctx.arc(-9, -17.4, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -17.4, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5.5, -6.5); ctx.quadraticCurveTo(0, -1.5, 5.5, -6.5); ctx.stroke();
  }
}

function drawFloatingHands(ctx, vibe) {
  const hand = (cx, cy) => {
    ctx.fillStyle = '#FFF4E4';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };
  
  if (vibe === 'caos') return hand(-28, -8) || hand(28, -8);
  if (vibe === 'charme') return hand(-24, 18) || hand(32, 4);
  if (vibe === 'drama') return hand(-32, 0) || hand(32, 0);
  if (vibe === 'fuga') return hand(-26, 20) || hand(22, -6);
  return hand(-24, 18) || hand(24, 18);
}

function drawBadge(ctx, badge) {
  if (badge === 'star') {
    ctx.fillStyle = '#E6A117';
    ctx.font = '16px serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', -28, -20);
  } else if (badge === 'chaos') {
    ctx.fillStyle = '#D9534F';
    ctx.font = '15px serif';
    ctx.textAlign = 'center';
    ctx.fillText('💥', -28, -20);
  } else if (badge === 'crown') {
    ctx.fillStyle = '#F5C644';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, -32);
    ctx.lineTo(-28, -42);
    ctx.lineTo(-23, -36);
    ctx.lineTo(-18, -42);
    ctx.lineTo(-16, -32);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (badge === 'cuffs') {
    ctx.strokeStyle = '#6C757D';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(-15, 21, 11, 8, 4); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(4, 21, 11, 8, 4); ctx.stroke();
  }
}

function drawCharacterFrame(ctx, style, vibe, active, hasSelfie = false) {
  const color = style.color;
  const accessory = style.accessory;
  const tilt = vibe === 'fuga' ? -8 : vibe === 'caos' ? 6 : 0;
  const shiftX = vibe === 'caos' ? 14 : vibe === 'fuga' ? -16 : 0;
  const lift = active ? -9 : 0;
  const finalScale = active ? 1.08 : 1;
  
  ctx.save();
  ctx.translate(CHAR_SIZE / 2 + shiftX, CHAR_SIZE / 2 + 20 + lift);
  ctx.scale(finalScale, finalScale);
  ctx.rotate(tilt * Math.PI / 180);
  
  // Sombra de contato
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.22;
  ctx.beginPath(); ctx.ellipse(0, 43, 25, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  
  // Pézinhos
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.ellipse(-10, 39, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10, 39, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  
  // Tronco feijão
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = SW;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 36);
  ctx.bezierCurveTo(-24, 10, -15, 0, 0, 0);
  ctx.bezierCurveTo(15, 0, 24, 10, 20, 36);
  ctx.bezierCurveTo(12, 39, -12, 39, -20, 36);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  
  // Cel-shading
  ctx.fillStyle = 'rgba(43,29,20,0.16)';
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.bezierCurveTo(18, 5, 22, 15, 18, 35);
  ctx.lineTo(10, 36);
  ctx.bezierCurveTo(13, 18, 12, 8, 6, 2);
  ctx.closePath();
  ctx.fill();
  
  // Mãos
  drawFloatingHands(ctx, vibe);
  
  // Cabeça
  if (hasSelfie) {
    // Selfie circular - placeholder
    ctx.fillStyle = '#FFF8EE';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.arc(0, -16, 27, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -16, 23, 0, Math.PI * 2); ctx.stroke();
  } else {
    // Cabeça chibi
    ctx.fillStyle = '#FFF4E4';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.arc(0, -16, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Sombra cel-shading
    ctx.fillStyle = 'rgba(43,29,20,0.09)';
    ctx.beginPath();
    ctx.moveTo(8, -38);
    ctx.arc(0, -16, 24, -Math.PI/2, Math.PI/2);
    ctx.arc(0, 6, 20, Math.PI/2, -Math.PI/2);
    ctx.closePath();
    ctx.fill();
    // Rosto
    drawChibiFace(ctx, vibe);
  }
  
  // Acessório
  drawAccessory(ctx, accessory, color, 0, 0, 1);
  
  // Badge
  // (não desenha badge nos frames base, só no runtime)
  
  ctx.restore();
}

function drawVisitorFrame(ctx, intruder, mood) {
  const color = intruder.color;
  const species = intruder.species;
  const isShocked = mood === 'shocked';
  const isHappy = mood === 'happy' || intruder.mood === 'happy';
  
  ctx.save();
  ctx.translate(VISITOR_SIZE / 2, VISITOR_SIZE / 2 + 20);
  
  // Sombra
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.22;
  ctx.beginPath(); ctx.ellipse(0, 45, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  
  if (species === 'goose') {
    // Ganso
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.ellipse(4, 18, 30, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#EFEAE0';
    ctx.beginPath(); ctx.moveTo(-2, 14); ctx.quadraticCurveTo(14, 4, 30, 17); ctx.quadraticCurveTo(14, 24, -2, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath(); ctx.moveTo(-14, 12); ctx.bezierCurveTo(-22, -12, -16, -32, -6, -36); ctx.bezierCurveTo(4, -39, 10, -27, 5, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Bico
    ctx.fillStyle = '#E67E22';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-15, -31); ctx.lineTo(-35, -23); ctx.lineTo(-15, -17); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Olhos
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-8, -27, 3.4, 0, Math.PI * 2); ctx.fill();
    // Sobrancelha
    if (intruder.mood === 'angry' && !isHappy) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -27); ctx.quadraticCurveTo(-8, -23, -3, -24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -27); ctx.quadraticCurveTo(8, -23, 3, -24); ctx.stroke();
    }
    // Boca
    if (isShocked) {
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(0, -8, 6.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (isHappy) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -10); ctx.quadraticCurveTo(0, -2, 8, -10); ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(0, -14, 8, -8); ctx.stroke();
    }
  } else if (species === 'cat') {
    // Gato de Coroa
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-23, 40);
    ctx.bezierCurveTo(-26, 8, -17, -2, 0, -2);
    ctx.bezierCurveTo(17, -2, 26, 8, 23, 40);
    ctx.bezierCurveTo(13, 43, -13, 43, -23, 40);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Orelhas
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-21, -20); ctx.lineTo(-17, -44); ctx.lineTo(-5, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(21, -20); ctx.lineTo(17, -44); ctx.lineTo(5, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Rosto
    ctx.fillStyle = '#FBE8CF';
    ctx.beginPath(); ctx.ellipse(0, 24, 12, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, -16, 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-8, -17, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -17, 3.4, 0, Math.PI * 2); ctx.fill();
    // Nariz
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(4, -10); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill();
    // Coroa
    drawAccessory(ctx, 'coroa', color, 0, -4);
  } else {
    // Humano genérico
    const isAngry = intruder.mood === 'angry' && !isHappy;
    
    // Corpo
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 39);
    ctx.bezierCurveTo(-28, 8, -19, -3, 0, -3);
    ctx.bezierCurveTo(19, -3, 28, 8, 24, 39);
    ctx.bezierCurveTo(14, 42, -14, 42, -24, 39);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    
    // Cel-shading
    ctx.fillStyle = 'rgba(43,29,20,0.18)';
    ctx.beginPath();
    ctx.moveTo(7, -1);
    ctx.bezierCurveTo(20, 2, 25, 14, 21, 38);
    ctx.lineTo(12, 39);
    ctx.bezierCurveTo(14, 18, 13, 5, 7, -1);
    ctx.closePath();
    ctx.fill();
    
    // Mãos
    ctx.fillStyle = '#F6E1C8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.arc(-28, 18, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(28, 18, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    
    // Cabeça
    ctx.fillStyle = '#F6E1C8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = SW;
    ctx.beginPath(); ctx.arc(0, -18, 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    
    // Sobrancelhas
    ctx.strokeStyle = INK;
    ctx.lineWidth = isAngry ? 3.2 : 2.6;
    ctx.lineCap = 'round';
    if (isAngry) {
      ctx.beginPath(); ctx.moveTo(-14, -27); ctx.quadraticCurveTo(-8, -23, -3, -24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -27); ctx.quadraticCurveTo(8, -23, 3, -24); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-13, -26); ctx.quadraticCurveTo(-8, -29, -3, -26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -26); ctx.quadraticCurveTo(8, -29, 13, -26); ctx.stroke();
    }
    
    // Olhos
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-8, -18, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -18, 3.4, 0, Math.PI * 2); ctx.fill();
    
    // Boca
    if (isShocked) {
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(0, -8, 6.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (isHappy) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -10); ctx.quadraticCurveTo(0, -2, 8, -10); ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(0, -14, 8, -8); ctx.stroke();
    }
    
    // Chapéu/Elmo/Boina
    if (intruder.hat) {
      drawAccessory(ctx, intruder.hat, color, 0, -4);
    }
  }
  
  ctx.restore();
}

function drawEffectFrame(ctx, effectType, frameIndex) {
  ctx.save();
  ctx.translate(EFFECT_SIZE / 2, EFFECT_SIZE / 2);
  
  ctx.fillStyle = '#E67E22';
  ctx.font = '24px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  if (effectType === 'chaos_boom') {
    ctx.fillText('✦', 0, 0);
  } else if (effectType === 'cheers') {
    ctx.fillStyle = '#E6A117';
    ctx.fillText('✦', 0, 0);
  } else if (effectType === 'spotlight') {
    ctx.fillStyle = 'rgba(255,247,214,0.5)';
    ctx.fillRect(-16, -16, 32, 32);
  } else if (effectType === 'sneak') {
    ctx.fillStyle = '#7EC8E3';
    ctx.fillText('💨', 0, 0);
  }
  
  ctx.restore();
}

// ============================================================
// BUILD FUNCTIONS
// ============================================================

async function buildCharactersAtlas() {
  console.log('🎨 Building characters atlas...');
  
  const styles = CHARACTER_STYLES;
  const vibes = ['idle', 'caos', 'charme', 'fuga', 'drama'];
  const states = ['idle', 'active'];
  
  // 6 styles × 5 vibes × 2 states = 60 frames (mas idle não tem active/idle separado)
  // Na prática: idle (1) + 4 vibes × 2 states = 9 frames per style = 54 frames
  // Vamos fazer: 6 styles × (1 idle + 4 vibes × 2) = 54 frames
  
  const framesPerStyle = 1 + 4 * 2; // idle + 4 vibes × (idle/active)
  const totalFrames = styles.length * framesPerStyle; // 54
  const cols = Math.ceil(Math.sqrt(totalFrames));
  const rows = Math.ceil(totalFrames / cols);
  const atlasW = Math.min(ATLAS_MAX, cols * CHAR_SIZE);
  const atlasH = Math.min(ATLAS_MAX, rows * CHAR_SIZE);
  
  const canvas = createCanvas(atlasW, atlasH);
  const ctx = canvas.getContext('2d');
  
  const meta = {
    frameWidth: CHAR_SIZE,
    frameHeight: CHAR_SIZE,
    frames: {}
  };
  
  let frameIndex = 0;
  
  for (const style of styles) {
    for (const vibe of vibes) {
      for (const state of states) {
        const isIdleVibe = vibe === 'idle';
        const isIdleState = state === 'idle';
        
        // Para idle vibe, só gera versão idle (não active)
        if (isIdleVibe && !isIdleState) continue;
        
        const col = frameIndex % cols;
        const row = Math.floor(frameIndex / cols);
        const x = col * CHAR_SIZE;
        const y = row * CHAR_SIZE;
        
        ctx.save();
        ctx.translate(x, y);
        drawCharacterFrame(ctx, style, vibe, !isIdleState, false);
        ctx.restore();
        
        const frameKey = `${style.id}-${vibe}-${state}`;
        meta.frames[frameKey] = { x, y, w: CHAR_SIZE, h: CHAR_SIZE, sx: 0, sy: 0, sw: CHAR_SIZE, sh: CHAR_SIZE };
        frameIndex++;
      }
    }
  }
  
  await mkdir(ATLASES_DIR, { recursive: true });
  await writeFile(join(ATLASES_DIR, 'characters.png'), canvas.toBuffer('image/png'));
  await writeFile(join(ATLASES_DIR, 'characters.json'), JSON.stringify(meta, null, 2));
  
  console.log(`  ✅ characters.png: ${atlasW}×${atlasH}, ${frameIndex} frames`);
  return meta;
}

async function buildVisitorsAtlas() {
  console.log('🎨 Building visitors atlas...');
  
  const moods = ['idle', 'angry', 'shocked', 'happy'];
  const totalFrames = INTRUDERS.length * moods.length; // 10 × 4 = 40
  const cols = Math.ceil(Math.sqrt(totalFrames));
  const rows = Math.ceil(totalFrames / cols);
  const atlasW = Math.min(ATLAS_MAX, cols * VISITOR_SIZE);
  const atlasH = Math.min(ATLAS_MAX, rows * VISITOR_SIZE);
  
  const canvas = createCanvas(atlasW, atlasH);
  const ctx = canvas.getContext('2d');
  
  const meta = {
    frameWidth: VISITOR_SIZE,
    frameHeight: VISITOR_SIZE,
    frames: {}
  };
  
  let frameIndex = 0;
  
  for (const intruder of INTRUDERS) {
    for (const mood of moods) {
      const col = frameIndex % cols;
      const row = Math.floor(frameIndex / cols);
      const x = col * VISITOR_SIZE;
      const y = row * VISITOR_SIZE;
      
      ctx.save();
      ctx.translate(x, y);
      drawVisitorFrame(ctx, intruder, mood);
      ctx.restore();
      
      const frameKey = `${intruder.id}-${mood}`;
      meta.frames[frameKey] = { x, y, w: VISITOR_SIZE, h: VISITOR_SIZE, sx: 0, sy: 0, sw: VISITOR_SIZE, sh: VISITOR_SIZE };
      frameIndex++;
    }
  }
  
  await writeFile(join(ATLASES_DIR, 'visitors.png'), canvas.toBuffer('image/png'));
  await writeFile(join(ATLASES_DIR, 'visitors.json'), JSON.stringify(meta, null, 2));
  
  console.log(`  ✅ visitors.png: ${atlasW}×${atlasH}, ${frameIndex} frames`);
  return meta;
}

async function buildEffectsAtlas() {
  console.log('🎨 Building effects atlas...');
  
  const effects = ['chaos_boom', 'cheers', 'spotlight', 'sneak'];
  const framesPerEffect = 4; // 4 frames de animação cada
  const totalFrames = effects.length * framesPerEffect; // 16
  const cols = Math.ceil(Math.sqrt(totalFrames));
  const rows = Math.ceil(totalFrames / cols);
  const atlasW = Math.min(ATLAS_MAX, cols * EFFECT_SIZE);
  const atlasH = Math.min(ATLAS_MAX, rows * EFFECT_SIZE);
  
  const canvas = createCanvas(atlasW, atlasH);
  const ctx = canvas.getContext('2d');
  
  const meta = {
    frameWidth: EFFECT_SIZE,
    frameHeight: EFFECT_SIZE,
    frames: {}
  };
  
  let frameIndex = 0;
  
  for (const effect of effects) {
    for (let i = 0; i < framesPerEffect; i++) {
      const col = frameIndex % cols;
      const row = Math.floor(frameIndex / cols);
      const x = col * EFFECT_SIZE;
      const y = row * EFFECT_SIZE;
      
      ctx.save();
      ctx.translate(x, y);
      drawEffectFrame(ctx, effect, i);
      ctx.restore();
      
      const frameKey = `${effect}-${i}`;
      meta.frames[frameKey] = { x, y, w: EFFECT_SIZE, h: EFFECT_SIZE, sx: 0, sy: 0, sw: EFFECT_SIZE, sh: EFFECT_SIZE };
      frameIndex++;
    }
  }
  
  await writeFile(join(ATLASES_DIR, 'effects.png'), canvas.toBuffer('image/png'));
  await writeFile(join(ATLASES_DIR, 'effects.json'), JSON.stringify(meta, null, 2));
  
  console.log(`  ✅ effects.png: ${atlasW}×${atlasH}, ${frameIndex} frames`);
  return meta;
}

async function verifyScenes() {
  console.log('🔍 Verifying scene backgrounds...');
  
  const expected = [];
  for (const place of PLACES) {
    for (const weather of WEATHERS) {
      expected.push(`${place.id}_${weather.id}.jpg`);
    }
  }
  
  const existing = await readdir(SCENES_DIR).catch(() => []);
  const existingJpgs = existing.filter(f => f.endsWith('.jpg'));
  
  console.log(`  Encontrados: ${existingJpgs.length}/${expected.length} backgrounds`);
  
  const missing = expected.filter(f => !existingJpgs.includes(f));
  if (missing.length > 0) {
    console.log(`  ⚠️  Faltando ${missing.length}:`);
    for (const m of missing.slice(0, 10)) console.log(`     - ${m}`);
    if (missing.length > 10) console.log(`     ... e mais ${missing.length - 10}`);
  }
  
  return { expected: expected.length, found: existingJpgs.length, missing: missing.length };
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  console.log('═'.repeat(50));
  console.log('🏗️  BUILD SPRITES — Era Uma Vez... o Caos');
  console.log('═'.repeat(50));
  
  const start = Date.now();
  
  await buildCharactersAtlas();
  await buildVisitorsAtlas();
  await buildEffectsAtlas();
  await verifyScenes();
  
  console.log('═'.repeat(50));
  console.log(`✅ Build concluído em ${((Date.now() - start) / 1000).toFixed(1)}s`);
  console.log(`📁 Atlases em: ${relative(PROJECT_ROOT, ATLASES_DIR)}`);
  console.log('═'.repeat(50));
}

main().catch(err => {
  console.error('❌ Erro no build:', err);
  process.exit(1);
});