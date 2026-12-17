import { CIRCLE_X, CIRCLE_Y, GROUND_Y, STAGE_HEIGHT, STAGE_WIDTH } from './data.js';
import { shouldFlipEmojiRight } from './sprite-baker.js';
import { hasTrait } from './trait-engine.js';

const ELEMENT_LABELS = {
  burning: '🔥 Fogo',
  cold: '❄️ Gelo',
  electric: '⚡ Raio',
  wet: '💧 Água',
  heavy: '🪨 Pesado'
};

const ELEMENT_ICONS = {
  burning: '🔥',
  cold: '❄️',
  electric: '⚡',
  wet: '💧',
  heavy: '🪨'
};

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export class ArenaRenderer {
  constructor(canvas, spriteBaker) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.spriteBaker = spriteBaker;
    this.bgCanvas = this._bakeNotebookArena();
  }

  _bakeNotebookArena() {
    if (typeof document === 'undefined') return null;
    const bg = document.createElement('canvas');
    bg.width = STAGE_WIDTH;
    bg.height = STAGE_HEIGHT;
    const ctx = bg.getContext('2d');

    // Folha de caderno creme
    ctx.fillStyle = '#fcf8ec';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // Pautas azuis suaves
    ctx.strokeStyle = 'rgba(116, 169, 216, 0.24)';
    ctx.lineWidth = 1.5;
    for (let y = 56; y < GROUND_Y; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_WIDTH, y);
      ctx.stroke();
    }

    // Linha de margem vermelha
    ctx.strokeStyle = 'rgba(224, 90, 71, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(86, GROUND_Y);
    ctx.stroke();

    // Furos do caderno
    ctx.fillStyle = '#e7dfcc';
    ctx.strokeStyle = '#c9bfa8';
    ctx.lineWidth = 2;
    for (let y = 76; y < GROUND_Y; y += 118) {
      ctx.beginPath();
      ctx.arc(36, y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Chão da arena
    ctx.fillStyle = '#d8caa8';
    ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
    ctx.fillStyle = '#79c267';
    ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 16);
    ctx.strokeStyle = '#242129';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(STAGE_WIDTH, GROUND_Y);
    ctx.stroke();

    return bg;
  }

  render(world, state, timeSec) {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    // Micro screen shake em impactos críticos, explosões e esmagões do chefão
    if (world.shakeTime > 0) {
      const mag = Math.min(7, world.shakeIntensity || 3);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    if (this.bgCanvas) ctx.drawImage(this.bgCanvas, 0, 0);
    else {
      ctx.fillStyle = '#fcf8ec';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    }

    // 1. Círculo Mágico dos Magos (esquerda)
    this._drawMagicCircle(ctx, world.circleFlash, timeSec);

    // 2. Magos (jogadores) dentro do círculo
    this._drawWizards(ctx, state.players, timeSec);

    // 3. Barra de HP do Grupo perto do círculo
    this._drawGroupHpBar(ctx, state.groupHp, state.maxGroupHp);

    // 4. Invocações (adesivos com física)
    for (const body of world.summonBodies.values()) {
      this._drawSummon(ctx, body, timeSec);
    }

    // 5. Inimigos
    for (const body of world.enemyBodies.values()) {
      this._drawEnemy(ctx, body, timeSec);
    }

    // 6. Barra de Vida do Chefão (se ativo)
    const boss = world.getActiveBoss();
    if (boss) {
      this._drawBossBar(ctx, boss);
    }

    // 7. Partículas leves (sem shadowBlur)
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 8. Números de dano flutuantes
    for (const ft of world.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.font = ft.isCrit ? '900 24px sans-serif' : '800 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fffdf7';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 9. Banner de COMBO cooperativo / Escudo do Chefão
    if (world.comboBanner) {
      this._drawComboBanner(ctx, world.comboBanner);
    }

    ctx.restore();
  }

  _drawComboBanner(ctx, banner) {
    const alpha = Math.min(1, banner.life * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 22px sans-serif';
    const tw = Math.min(760, Math.max(260, ctx.measureText(banner.text).width + 44));
    const x = (STAGE_WIDTH - tw) / 2;
    const y = 78;
    drawRoundedRect(ctx, x, y, tw, 44, 14);
    ctx.fillStyle = '#242129';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = banner.color || '#ffd166';
    ctx.stroke();
    ctx.fillStyle = banner.color || '#ffd166';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.text, STAGE_WIDTH / 2, y + 22);
    ctx.restore();
  }

  _drawMagicCircle(ctx, flash, timeSec) {
    const cx = CIRCLE_X;
    const cy = CIRCLE_Y + 48;
    const isHurt = flash > 0;

    // Aura de chão do círculo mágico (elipse achatada)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.34);

    ctx.fillStyle = isHurt ? 'rgba(224, 90, 71, 0.28)' : 'rgba(155, 81, 224, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(timeSec * 0.6);
    ctx.strokeStyle = isHurt ? '#e05a47' : '#7b2cbf';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();

    // Estrela/runa geométrica girando
    ctx.strokeStyle = isHurt ? '#ff8fa3' : '#c77dff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i;
      const b = a + (Math.PI * 2) / 3;
      ctx.moveTo(Math.cos(a) * 84, Math.sin(a) * 84);
      ctx.lineTo(Math.cos(b) * 84, Math.sin(b) * 84);
    }
    ctx.stroke();
    ctx.restore();

    // Barreira mágica vertical sutil
    ctx.strokeStyle = isHurt ? 'rgba(224, 90, 71, 0.7)' : 'rgba(155, 81, 224, 0.28)';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(CIRCLE_X + 95, 210);
    ctx.lineTo(CIRCLE_X + 95, GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawWizards(ctx, players, timeSec) {
    const list = players.slice(0, 4);
    const positions = [
      { x: CIRCLE_X - 42, y: GROUND_Y - 34 },
      { x: CIRCLE_X + 26, y: GROUND_Y - 30 },
      { x: CIRCLE_X - 10, y: GROUND_Y - 78 },
      { x: CIRCLE_X + 52, y: GROUND_Y - 72 }
    ];

    list.forEach((player, idx) => {
      const pos = positions[idx] || positions[0];
      const bob = Math.sin(timeSec * 3.2 + idx * 1.4) * 3;
      const x = pos.x;
      const y = pos.y + bob;
      const fill = player.color?.fill || '#e05a47';
      const stroke = player.color?.stroke || '#242129';

      // Sombra de contato
      ctx.fillStyle = 'rgba(36, 33, 41, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, pos.y + 28, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(x, y);

      // Manto do mago
      drawRoundedRect(ctx, -18, -14, 36, 40, 12);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      // Chapéu pontudo de mago
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(-24, -14);
      ctx.lineTo(24, -14);
      ctx.lineTo(2, -44);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#242129';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Faixa dourada no chapéu
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-13, -20, 26, 5);

      // Olhos brilhantes
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(-4, -2, 4, 0, Math.PI * 2);
      ctx.arc(8, -2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#242129';
      ctx.beginPath();
      ctx.arc(-3, -2, 2, 0, Math.PI * 2);
      ctx.arc(9, -2, 2, 0, Math.PI * 2);
      ctx.fill();

      // Nome acima do chapéu
      const label = player.name.slice(0, 10);
      ctx.font = 'bold 12px sans-serif';
      const tw = Math.max(44, ctx.measureText(label).width + 12);
      ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
      drawRoundedRect(ctx, -tw / 2, -66, tw, 18, 6);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();
      ctx.fillStyle = '#242129';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -57);

      ctx.restore();
    });
  }

  _drawGroupHpBar(ctx, hp, maxHp) {
    const x = 66;
    const y = 662;
    const w = 190;
    const h = 24;
    const pct = Math.max(0, Math.min(1, hp / (maxHp || 100)));

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#242129';
    ctx.stroke();

    if (pct > 0) {
      drawRoundedRect(ctx, x + 3, y + 3, (w - 6) * pct, h - 6, 7);
      ctx.fillStyle = pct > 0.45 ? '#27ae60' : pct > 0.2 ? '#f2994a' : '#e05a47';
      ctx.fill();
    }

    ctx.fillStyle = '#242129';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`❤️ Grupo ${hp}/${maxHp}`, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  _drawBossBar(ctx, boss) {
    const meta = boss.plugin;
    const w = 520;
    const h = 30;
    const x = (STAGE_WIDTH - w) / 2;
    const y = 18;
    const pct = Math.max(0, Math.min(1, meta.hp / (meta.maxHp || 1)));

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#242129';
    ctx.stroke();

    if (pct > 0) {
      drawRoundedRect(ctx, x + 3, y + 3, (w - 6) * pct, h - 6, 9);
      ctx.fillStyle = '#5b3a82';
      ctx.fill();
    }

    ctx.fillStyle = pct > 0.45 ? '#fffdf7' : '#242129';
    ctx.font = '900 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`👑 ${meta.name} — ${meta.hp}/${meta.maxHp} HP`, x + w / 2, y + h / 2 + 1);

    // Escudo elemental persistente abaixo da barra do Chefão
    const parts = [];
    if (meta.resistance && ELEMENT_LABELS[meta.resistance]) {
      parts.push(`🛡️ Imune: ${ELEMENT_LABELS[meta.resistance]}`);
    }
    if (meta.weakness && ELEMENT_LABELS[meta.weakness]) {
      parts.push(`🎯 Fraco: ${ELEMENT_LABELS[meta.weakness]}`);
    }
    if (parts.length > 0) {
      const shieldText = parts.join('  ·  ');
      ctx.font = '800 13px sans-serif';
      const sw = Math.max(240, ctx.measureText(shieldText).width + 26);
      const sx = (STAGE_WIDTH - sw) / 2;
      const sy = y + h + 6;
      drawRoundedRect(ctx, sx, sy, sw, 24, 8);
      ctx.fillStyle = '#fffdf7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#242129';
      ctx.stroke();
      ctx.fillStyle = '#242129';
      ctx.fillText(shieldText, STAGE_WIDTH / 2, sy + 12);
    }
    ctx.restore();
  }

  _drawEnemy(ctx, body, timeSec) {
    const meta = body.plugin;
    const { x, y } = body.position;
    const r = meta.r;
    const squish = 1 + Math.sin(timeSec * 7 + (meta.seed || 0) * 6) * 0.06;

    // Sombra de contato simples
    ctx.fillStyle = 'rgba(36, 33, 41, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x, GROUND_Y - 2, r * 0.85, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squish, 2 - squish);

    const fillColor =
      meta.hitFlash > 0
        ? '#ffffff'
        : meta.slowTimer > 0
          ? '#7ec8e3'
          : meta.color || '#58c472';

    ctx.fillStyle = fillColor;
    ctx.strokeStyle = '#242129';
    ctx.lineWidth = meta.isBoss ? 5 : 3.5;

    if (meta.isBoss) {
      // Golem de Mancha desenhado a nanquim (silhueta orgânica + gotas orbitais)
      ctx.beginPath();
      const lobes = 10;
      for (let i = 0; i <= lobes * 4; i += 1) {
        const a = (i / (lobes * 4)) * Math.PI * 2;
        const wobble = Math.sin(a * lobes + timeSec * 4) * 5 + Math.cos(a * 3 - timeSec * 2) * 4;
        const rad = r + wobble;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gotas de tinta orbitando o Golem
      ctx.fillStyle = '#242129';
      for (let d = 0; d < 3; d += 1) {
        const a = timeSec * 1.8 + d * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r + 14), Math.sin(a) * (r + 10), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Coroa no Chefão
    if (meta.isBoss) {
      ctx.font = '34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', 0, -r - 12);
    }

    // Rosto expressivo olhando para a esquerda
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.12, r * 0.18, 0, Math.PI * 2);
    ctx.arc(r * 0.06, -r * 0.12, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#242129';
    ctx.beginPath();
    ctx.arc(-r * 0.38, -r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.arc(r * 0.02, -r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // Sobrancelha brava
    ctx.strokeStyle = '#242129';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.34);
    ctx.lineTo(-r * 0.2, -r * 0.24);
    ctx.moveTo(r * 0.22, -r * 0.34);
    ctx.lineTo(-r * 0.08, -r * 0.24);
    ctx.stroke();

    ctx.restore();

    // Barra de vida sobre inimigos comuns
    if (!meta.isBoss) {
      const bw = Math.max(44, r * 1.7);
      const bx = x - bw / 2;
      const by = y - r - 16;
      const pct = Math.max(0, Math.min(1, meta.hp / (meta.maxHp || 1)));
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#242129';
      ctx.lineWidth = 2;
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = '#e05a47';
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * pct, 6);
      ctx.strokeRect(bx, by, bw, 8);

      if (meta.resistance && ELEMENT_ICONS[meta.resistance]) {
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🛡️${ELEMENT_ICONS[meta.resistance]}`, x, by - 6);
      }
    }

    // Indicadores de status (fogo / gelo / molhado)
    if (meta.burnTimer > 0) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔥', x + r * 0.65, y - r * 0.65);
    }
    if (meta.slowTimer > 0) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❄️', x - r * 0.65, y - r * 0.65);
    } else if (meta.wetTimer > 0) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💧', x - r * 0.65, y - r * 0.65);
    }
  }

  _drawSummon(ctx, body, timeSec) {
    const meta = body.plugin;
    const drawW = meta.shape === 'circle' ? meta.r * 2 : meta.w;
    const drawH = meta.shape === 'circle' ? meta.r * 2 : meta.h;

    // Sombra de contato simples
    ctx.fillStyle = 'rgba(36, 33, 41, 0.14)';
    ctx.beginPath();
    ctx.ellipse(body.position.x, Math.min(GROUND_Y - 2, body.position.y + drawH / 2 + 4), drawW * 0.36, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);

    // Animação de squash & stretch ao cair do portal
    if (meta.spawnPop > 0) {
      const t = meta.spawnPop / 0.22;
      const sx = 1 + Math.sin(t * Math.PI) * 0.28;
      const sy = 1 - Math.sin(t * Math.PI) * 0.22;
      ctx.scale(sx, sy);
    }

    // Asinhas batendo para `fly`
    if (hasTrait(body, 'fly')) {
      const flap = Math.sin(timeSec * 15 + (meta.seed || 0) * 6) * 0.45;
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#242129';
      ctx.lineWidth = 2.5;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * (drawW * 0.46), -6);
        ctx.rotate(dir * flap);
        ctx.beginPath();
        ctx.ellipse(dir * 12, 0, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Adesivo OpenMoji assado (com flip automático para emojis virados à esquerda!)
    const flipX = shouldFlipEmojiRight(meta.emoji) ? -1 : 1;
    const sprite = this.spriteBaker?.getSprite(meta.emoji);
    const spriteSize = Math.max(drawW, drawH) * 1.15;
    ctx.save();
    ctx.scale(flipX, 1);
    if (sprite) {
      ctx.drawImage(sprite, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
    } else {
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#242129';
      ctx.lineWidth = 3;
      if (meta.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, meta.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        drawRoundedRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH, 10);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = `${Math.round(Math.min(drawW, drawH) * 0.72)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.emoji || '📦', 0, 2);
    }
    ctx.restore();

    // Etiqueta da Caixa Misteriosa 📦 ou contagem da bomba
    if (meta.isFallback) {
      ctx.fillStyle = '#242129';
      drawRoundedRect(ctx, -54, -drawH / 2 - 22, 108, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(meta.label || '').slice(0, 16), 0, -drawH / 2 - 12);
    } else if (hasTrait(body, 'explosive') && meta.fuseTimer > 0) {
      ctx.fillStyle = '#e05a47';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${meta.fuseTimer.toFixed(1)}s`, 0, -drawH / 2 - 10);
    }

    ctx.restore();
  }
}
