// Tallgarden — Renderizador Canvas 2D Noir Tabletop Colorido (480x270, água rebaixada, farol panorâmico, etiquetas anti-sobreposição e callback ao vivo)
import { createSpriteAtlas } from './sprites.js';

export const CANVAS_W = 480;
export const CANVAS_H = 270;
export const TILE_W = 40;
export const TILE_H = 20;

const ROLE_COLORS = {
  guerreiro: '#3fa7d6',
  ladra: '#48c78e',
  mago: '#b86bff',
  clerigo: '#f7c948'
};

export function getRoomMetrics(room) {
  if (!room) return { tileW: TILE_W, tileH: TILE_H, originX: 240, originY: 48 };
  const span = (room.width || 9) + (room.height || 9);
  let tileW = 40;
  let tileH = 20;
  if (span <= 17) {
    tileW = 44;
    tileH = 22;
  } else if (span >= 20) {
    tileW = 36;
    tileH = 18;
  }
  const isoH = span * (tileH / 2);
  const wallHeadroom = Math.round(tileH * 0.65);
  const originX = Math.round(CANVAS_W / 2 + ((room.height - room.width) * (tileW / 4)));
  const originY = Math.max(26, Math.round((CANVAS_H - isoH) / 2 + wallHeadroom * 0.45));
  return { tileW, tileH, originX, originY };
}

export function getRoomOrigin(room) {
  const m = getRoomMetrics(room);
  return { x: m.originX, y: m.originY, tileW: m.tileW, tileH: m.tileH };
}

export function tileToScreen(x, y, origin) {
  const tw = origin?.tileW || TILE_W;
  const th = origin?.tileH || TILE_H;
  return {
    sx: Math.round(origin.x + (x - y) * (tw / 2)),
    sy: Math.round(origin.y + (x + y) * (th / 2))
  };
}

export function createTallgardenRenderer(canvas, opts = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let cachedRoomKey = '';
  let stateRef = null;
  let rafId = null;
  let lastFrameTime = 0;
  let animTick = 0;
  let forceNextDraw = true;

  const atlas = createSpriteAtlas({
    ...opts.atlasOptions,
    onReady: () => {
      cachedRoomKey = '';
      forceNextDraw = true;
      if (typeof opts.onAtlasReady === 'function') {
        opts.onAtlasReady();
      }
    }
  });

  const staticLayer = document.createElement('canvas');
  staticLayer.width = CANVAS_W;
  staticLayer.height = CANVAS_H;
  const staticCtx = staticLayer.getContext('2d');
  staticCtx.imageSmoothingEnabled = false;

  const lightLayer = document.createElement('canvas');
  lightLayer.width = CANVAS_W;
  lightLayer.height = CANVAS_H;
  const lightCtx = lightLayer.getContext('2d');
  lightCtx.imageSmoothingEnabled = false;

  let eventQueue = [];
  let activeEvent = null;
  let eventElapsed = 0;
  let onQueueComplete = null;
  let focusLink = null;

  let flashUntil = 0;
  let shakeUntil = 0;
  let bannerText = '';
  let bannerUntil = 0;
  let d20Overlay = null;
  let floatingTexts = [];
  let particles = [];
  const entityPosOverride = new Map();

  function isReducedMotion() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function renderStaticRoom(room) {
    if (!room) return;
    staticCtx.fillStyle = '#090b10';
    staticCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const origin = getRoomOrigin(room);
    const { tileW, tileH } = origin;
    const halfW = Math.floor(tileW / 2);
    const wallLift = Math.round(tileH * 1.15);

    for (let y = 0; y < room.height; y += 1) {
      for (let x = 0; x < room.width; x += 1) {
        const tile = room.tiles[y][x];
        const { sx, sy } = tileToScreen(x, y, origin);
        if (tile === 'wall') {
          const spr = atlas.getTile('wall', room.biome, 0, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy - wallLift);
        } else if (tile === 'water') {
          const spr = atlas.getTile('water', room.biome, 0, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        } else if (tile === 'exit') {
          const spr = atlas.getTile('exit', room.biome, 0, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        } else {
          const spr = atlas.getTile('floor', room.biome, (x + y) % 2, tileW, tileH);
          if (spr) staticCtx.drawImage(spr, sx - halfW, sy);
        }
      }
    }
    cachedRoomKey = `${room.biome}_${room.name}_${room.width}x${room.height}`;
  }

  function drawArtDecoBox(targetCtx, x, y, w, h, borderColor = '#f7c948', bgColor = '#0d111a') {
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(x, y, w, h);
    targetCtx.strokeStyle = borderColor;
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    targetCtx.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
    targetCtx.fillStyle = borderColor;
    targetCtx.fillRect(x + 1, y + 1, 5, 5);
    targetCtx.fillRect(x + w - 6, y + 1, 5, 5);
    targetCtx.fillRect(x + 1, y + h - 6, 5, 5);
    targetCtx.fillRect(x + w - 6, y + h - 6, 5, 5);
    targetCtx.fillStyle = bgColor;
    targetCtx.fillRect(x + 3, y + 3, 2, 2);
    targetCtx.fillRect(x + w - 5, y + 3, 2, 2);
    targetCtx.fillRect(x + 3, y + h - 5, 2, 2);
    targetCtx.fillRect(x + w - 5, y + h - 5, 2, 2);
  }

  function drawIsoHighlight(gx, gy, origin, color = '#f7c948', isTarget = false) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    const hw = origin.tileW / 2 - 2;
    const hh = origin.tileH / 2 - 1;
    const cy = sy + origin.tileH / 2;

    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, cy - hh);
    ctx.lineTo(sx + hw, cy);
    ctx.lineTo(sx, cy + hh);
    ctx.lineTo(sx - hw, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = isTarget ? 1.5 : 2;
    if (isTarget) ctx.setLineDash([3, 2]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isTarget) {
      ctx.fillStyle = color;
      ctx.fillRect(sx - 1, cy - hh - 2, 3, 3);
      ctx.fillRect(sx - 1, cy + hh - 1, 3, 3);
      ctx.fillRect(sx - hw - 1, cy - 1, 3, 3);
      ctx.fillRect(sx + hw - 1, cy - 1, 3, 3);
    }
    ctx.restore();
  }

  function drawActionLink(actorPos, targetPos, origin, color = '#f7c948') {
    const a = tileToScreen(actorPos.x, actorPos.y, origin);
    const b = tileToScreen(targetPos.x, targetPos.y, origin);
    const ay = a.sy + Math.round(origin.tileH * 0.45);
    const by = b.sy + Math.round(origin.tileH * 0.45);

    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();
    ctx.setLineDash([]);

    const angle = Math.atan2(by - ay, b.sx - a.sx);
    const headLen = 6;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle - 0.55), by - headLen * Math.sin(angle - 0.55));
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle + 0.55), by - headLen * Math.sin(angle + 0.55));
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Resolve sobreposição entre etiquetas próximas de heróis e NPCs para que nenhuma
   * etiqueta cubra outra mesmo quando vários bonecos estão agrupados no centro.
   */
  function drawDeconflictedLabels(items) {
    // Ordena de cima para baixo e desloca verticalmente quando há colisão
    const placed = [];
    for (const item of items) {
      let bx = Math.round(item.sx - item.w / 2);
      let by = Math.max(3, Math.round(item.topY - item.h - 2));
      for (let guard = 0; guard < 4; guard += 1) {
        const hit = placed.find(
          p => Math.abs(p.bx + p.w / 2 - (bx + item.w / 2)) < (p.w + item.w) * 0.52 &&
               Math.abs(p.by - by) < item.h + 1
        );
        if (!hit) break;
        by = Math.max(2, hit.by - item.h - 2);
      }
      placed.push({ bx, by, w: item.w, h: item.h });

      ctx.fillStyle = '#090b10';
      ctx.fillRect(bx, by, item.w, item.h);
      ctx.strokeStyle = item.borderColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, item.w - 1, item.h - 1);

      ctx.fillStyle = item.textColor;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(item.text, bx + item.w / 2, by + 7.5);
    }
  }

  function drawIntroVignette(now) {
    // Céu noturno Noir profundo
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Estrelas discretas no céu
    const stars = [[24, 22], [58, 14], [134, 20], [210, 16], [390, 24], [446, 18], [418, 42]];
    ctx.fillStyle = '#8e9db5';
    for (const [sx, sy] of stars) ctx.fillRect(sx, sy, 1, 1);

    const lhX = 76;
    const lhY = 48;

    // Facho dourado rotativo do farol (ANTES do cartão Art Déco para nunca vazar por cima do texto!)
    const sweep = isReducedMotion() ? 0 : Math.sin(now * 0.0016) * 16;
    for (let x = lhX + 8; x < CANVAS_W - 12; x += 2) {
      const t = (x - lhX) / 380;
      const halfSpread = 5 + t * 44;
      const cy = lhY + 8 + sweep * t;
      for (let y = Math.floor(cy - halfSpread); y < Math.floor(cy + halfSpread); y += 2) {
        if (y > 194) continue;
        if ((x + y) % 4 === 0) {
          ctx.fillStyle = t < 0.35 ? '#f7c948' : '#8e9db5';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Mar noturno azul profundo na base (y >= 198, abaixo do cartão Art Déco!)
    ctx.fillStyle = '#0b2239';
    ctx.fillRect(0, 198, CANVAS_W, CANVAS_H - 198);
    ctx.fillStyle = '#1b4965';
    ctx.fillRect(0, 198, CANVAS_W, 2);

    for (let y = 205; y < CANVAS_H - 4; y += 8) {
      const shift = isReducedMotion() ? 0 : Math.floor((now * 0.018 + y * 3) % 28);
      ctx.fillStyle = y < 224 ? '#3fa7d6' : '#1b4965';
      for (let x = 0; x < CANVAS_W; x += 28) {
        ctx.fillRect((x + shift) % CANVAS_W, y, 11, 1);
      }
    }

    // Promontório rochoso e telhados da vila de Tallgarden à esquerda
    ctx.fillStyle = '#181f2c';
    ctx.beginPath();
    ctx.moveTo(0, 204);
    ctx.lineTo(18, 174);
    ctx.lineTo(52, 166);
    ctx.lineTo(98, 168);
    ctx.lineTo(132, 192);
    ctx.lineTo(142, 204);
    ctx.closePath();
    ctx.fill();

    // Casario da vila com janelinhas âmbar acesas
    const houses = [[18, 156, 16, 16], [36, 152, 18, 18], [100, 158, 16, 16]];
    for (const [hx, hy, hw, hh] of houses) {
      ctx.fillStyle = '#222936';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.fillStyle = '#090b10';
      ctx.fillRect(hx - 1, hy - 3, hw + 2, 3);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(hx + 4, hy + 5, 2, 3);
      ctx.fillRect(hx + hw - 6, hy + 5, 2, 3);
    }

    // Torre cônica do Farol de Tallgarden (pedra, faixas carmim, varanda e cúpula)
    for (let y = 0; y < 112; y += 1) {
      const halfW = 6 + Math.floor((y / 112) * 6);
      const isRedBand = (y >= 24 && y < 42) || (y >= 64 && y < 82);
      ctx.fillStyle = isRedBand ? '#a8202c' : '#e6e1d6';
      ctx.fillRect(lhX - halfW, lhY + 18 + y, halfW * 2, 1);
      // Sombra lateral direita para volume 3D
      ctx.fillStyle = isRedBand ? '#6e141c' : '#8e9db5';
      ctx.fillRect(lhX + Math.floor(halfW * 0.35), lhY + 18 + y, Math.ceil(halfW * 0.65), 1);
    }
    // Galeria e lanterna do farol
    ctx.fillStyle = '#222936';
    ctx.fillRect(lhX - 10, lhY + 14, 20, 4);
    ctx.fillRect(lhX - 8, lhY - 2, 16, 4);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(lhX - 6, lhY + 2, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lhX - 3, lhY + 5, 6, 6);

    // Cartão Art Déco do episódio (y = 34..190, totalmente acima da linha do mar y = 198!)
    const ep = stateRef?.episode;
    drawArtDecoBox(ctx, 148, 34, 310, 154, '#f7c948', '#0d111a');
    ctx.fillStyle = '#8e9db5';
    ctx.textAlign = 'center';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(`EPISÓDIO #${ep?.episodeNum || 1} • SEED #${stateRef?.seed || 7402}`, 303, 56);

    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(ep?.title || 'TALLGARDEN', 303, 82);

    ctx.fillStyle = '#cf8e55';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`FACÇÃO: ${String(ep?.faction || '').toUpperCase()}`, 303, 105);
    ctx.fillStyle = '#8e9db5';
    ctx.fillText(`CONFLITO: ${String(ep?.conflict || '').toUpperCase()}`, 303, 121);

    // Faixa de Tabu carmim/ouro de alto impacto
    ctx.fillStyle = '#a8202c';
    ctx.fillRect(197, 134, 212, 22);
    ctx.strokeStyle = '#f7c948';
    ctx.strokeRect(197.5, 134.5, 211, 21);
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`[!] TABU DA NOITE: [${String(ep?.taboo || 'FOGO').toUpperCase()}]`, 303, 149);

    ctx.fillStyle = '#48c78e';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('PRESSIONE ENTER PARA INICIAR O ATO I', 303, 174);
  }

  function triggerImpactFx(now) {
    if (isReducedMotion()) return;
    flashUntil = now + 70;
    shakeUntil = now + 180;
  }

  function spawnExplosionParticles(origin, gx, gy) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    for (let i = 0; i < 20; i += 1) {
      const angle = (Math.PI * 2 * i) / 20;
      const speed = 0.65 + (i % 4) * 0.45;
      particles.push({
        x: sx,
        y: sy + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        color: i % 2 === 0 ? '#f7c948' : '#eb4d4b',
        life: 26
      });
    }
  }

  function startEvent(evt, now) {
    activeEvent = evt;
    eventElapsed = 0;
    const origin = getRoomOrigin(stateRef?.room);

    // Notifica a TV (narração ao vivo, log do turno e áudio procedural!)
    if (typeof opts.onEvent === 'function') {
      opts.onEvent(evt);
    }

    if (evt.type === 'ROLL_D20') {
      focusLink = {
        actorId: evt.actorId || null,
        targetId: evt.targetId || null,
        verb: evt.verb || ''
      };
      d20Overlay = { ...evt, startedAt: now };
      if (evt.outcome === 'CRIT_FAIL' || evt.outcome === 'CRIT_SUCCESS') {
        triggerImpactFx(now);
      }
    } else if (evt.type === 'BUMP') {
      focusLink = { actorId: evt.actorId, targetId: evt.targetId, verb: focusLink?.verb || '' };
    } else if (evt.type === 'PROJECTILE') {
      focusLink = { actorId: evt.fromId, targetId: evt.toId, verb: focusLink?.verb || '' };
    } else if (evt.type === 'MOVE') {
      if (!focusLink || focusLink.actorId !== evt.entityId) {
        focusLink = { actorId: evt.entityId, targetId: null, verb: '' };
      }
    } else if (evt.type === 'BANNER') {
      bannerText = evt.text;
      bannerUntil = now + 1300;
    } else if (evt.type === 'TABOO_ALERT') {
      bannerText = `[!] TABU VIOLADO: [${String(evt.tag).toUpperCase()}]`;
      bannerUntil = now + 1600;
      triggerImpactFx(now);
    } else if (evt.type === 'EXPLOSION') {
      triggerImpactFx(now);
      spawnExplosionParticles(origin, evt.x, evt.y);
    } else if (evt.type === 'DAMAGE' || evt.type === 'HEAL') {
      const ent = stateRef?.entities?.[evt.entityId];
      if (ent) {
        const { sx, sy } = tileToScreen(ent.x, ent.y, origin);
        floatingTexts.push({
          x: sx,
          y: sy - 14,
          text: evt.type === 'HEAL' ? `+${evt.amount}` : `-${evt.amount}`,
          color: evt.type === 'HEAL' ? '#48c78e' : '#eb4d4b',
          life: 36
        });
      }
    }
  }

  function getEventDuration(evt) {
    if (!evt) return 0;
    const reduced = isReducedMotion();
    if (evt.type === 'ROLL_D20') return reduced ? 550 : 950;
    if (evt.type === 'MOVE') return reduced ? 180 : Math.min(540, (evt.path?.length || 2) * 120);
    if (evt.type === 'BUMP' || evt.type === 'PROJECTILE') return reduced ? 180 : 360;
    if (evt.type === 'EXPLOSION' || evt.type === 'TABOO_ALERT') return reduced ? 450 : 800;
    if (evt.type === 'BANNER') return 650;
    // Tempo confortável para leitura humana na barra de narração da TV!
    if (evt.type === 'NARRATION') return reduced ? 520 : 820;
    return 180;
  }

  function advanceChoreography(dt, now) {
    if (!activeEvent && eventQueue.length > 0) {
      startEvent(eventQueue.shift(), now);
    }
    if (!activeEvent) return;

    eventElapsed += dt;
    const dur = getEventDuration(activeEvent);
    const t = dur > 0 ? Math.min(1, eventElapsed / dur) : 1;

    if (activeEvent.type === 'MOVE' && Array.isArray(activeEvent.path) && activeEvent.path.length > 1) {
      const segs = activeEvent.path.length - 1;
      const posFloat = t * segs;
      const idx = Math.min(segs - 1, Math.floor(posFloat));
      const frac = posFloat - idx;
      const a = activeEvent.path[idx];
      const b = activeEvent.path[idx + 1];
      entityPosOverride.set(activeEvent.entityId, {
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac
      });
    } else if (activeEvent.type === 'BUMP') {
      const actor = stateRef?.entities?.[activeEvent.actorId];
      const target = stateRef?.entities?.[activeEvent.targetId];
      if (actor && target) {
        const lunge = Math.sin(t * Math.PI) * 0.45;
        entityPosOverride.set(actor.id, {
          x: actor.x + (target.x - actor.x) * lunge,
          y: actor.y + (target.y - actor.y) * lunge
        });
      }
    }

    if (eventElapsed >= dur) {
      if (activeEvent.type === 'MOVE' || activeEvent.type === 'BUMP') {
        entityPosOverride.delete(activeEvent.entityId || activeEvent.actorId);
      }
      if (activeEvent.type === 'ROLL_D20') {
        d20Overlay = null;
      }
      activeEvent = null;
      if (eventQueue.length === 0) {
        focusLink = null;
        if (typeof onQueueComplete === 'function') {
          const cb = onQueueComplete;
          onQueueComplete = null;
          cb();
        }
      }
    }
  }

  function getEntityLivePos(ent) {
    if (!ent) return null;
    const ov = entityPosOverride.get(ent.id);
    return ov ? { x: ov.x, y: ov.y } : { x: ent.x, y: ent.y };
  }

  function drawD20Card(now) {
    if (!d20Overlay) return;
    const bx = 12;
    const by = 12;
    const bw = 136;
    const bh = 66;
    const borderCol = d20Overlay.outcome === 'CRIT_FAIL'
      ? '#eb4d4b'
      : d20Overlay.outcome === 'CRIT_SUCCESS'
        ? '#48c78e'
        : d20Overlay.outcome === 'SUCCESS'
          ? '#f7c948'
          : '#8e9db5';
    const bgCol = d20Overlay.outcome === 'CRIT_FAIL' ? '#240b10' : '#0d111a';
    drawArtDecoBox(ctx, bx, by, bw, bh, borderCol, bgCol);

    const cx = bx + Math.floor(bw / 2);
    ctx.fillStyle = '#cf8e55';
    ctx.textAlign = 'center';
    ctx.font = 'bold 8px monospace';
    const header = `${String(d20Overlay.actorName || '').toUpperCase().slice(0, 8)} → ${d20Overlay.verb}`;
    ctx.fillText(header, cx, by + 16);

    const spin = !isReducedMotion() && (now - d20Overlay.startedAt) < 260;
    const shownRoll = spin ? ((Math.floor(now / 40) % 20) + 1) : d20Overlay.roll;
    ctx.fillStyle = '#f2efe9';
    ctx.font = 'bold 18px monospace';
    const modStr = d20Overlay.mod >= 0 ? `+${d20Overlay.mod}` : `${d20Overlay.mod}`;
    ctx.fillText(`D20:${shownRoll}(${modStr})`, cx, by + 38);

    ctx.fillStyle = borderCol;
    ctx.font = 'bold 8px monospace';
    const label = d20Overlay.outcome === 'CRIT_SUCCESS'
      ? '★ CRÍTICO!'
      : d20Overlay.outcome === 'CRIT_FAIL'
        ? '✕ FALHA CRÍTICA!'
        : d20Overlay.outcome === 'SUCCESS'
          ? `✓ SUCESSO • CD ${d20Overlay.dc}`
          : `✕ FALHOU • CD ${d20Overlay.dc}`;
    ctx.fillText(label, cx, by + 54);
  }

  function renderRoomFrame(now) {
    const room = stateRef?.room;
    if (!room) return;

    const key = `${room.biome}_${room.name}_${room.width}x${room.height}`;
    if (key !== cachedRoomKey) {
      renderStaticRoom(room);
    }

    ctx.save();
    if (now < shakeUntil && !isReducedMotion()) {
      const dx = ((animTick % 2) === 0 ? 1 : -1) * 3;
      const dy = ((animTick % 3) === 0 ? 1 : -1) * 2;
      ctx.translate(dx, dy);
    }

    ctx.drawImage(staticLayer, 0, 0);

    const origin = getRoomOrigin(room);
    const frame = Math.floor(now / 380) % 2;
    const halfTileW = Math.floor(origin.tileW / 2);

    // Água animada no Cais
    if (room.biome === 'cais' && frame === 1) {
      const waterSpr = atlas.getTile('water', room.biome, 1, origin.tileW, origin.tileH);
      for (let y = 0; y < room.height; y += 1) {
        for (let x = 0; x < room.width; x += 1) {
          if (room.tiles[y][x] === 'water') {
            const { sx, sy } = tileToScreen(x, y, origin);
            ctx.drawImage(waterSpr, sx - halfTileW, sy);
          }
        }
      }
    }

    // Destaques isométricos de ação (ator -> alvo)
    if (focusLink) {
      const actorEnt = focusLink.actorId ? stateRef.entities?.[focusLink.actorId] : null;
      const targetEnt = focusLink.targetId ? stateRef.entities?.[focusLink.targetId] : null;
      const actorPos = getEntityLivePos(actorEnt);
      const targetPos = getEntityLivePos(targetEnt);
      const actorCol = ROLE_COLORS[actorEnt?.roleId] || '#f7c948';
      const targetCol = targetEnt?.tags?.includes('hostil') ? '#eb4d4b' : '#f7c948';

      if (actorPos && targetPos && actorEnt.id !== targetEnt.id) {
        drawActionLink(actorPos, targetPos, origin, actorCol);
      }
      if (actorPos) drawIsoHighlight(actorPos.x, actorPos.y, origin, actorCol, false);
      if (targetPos && (!actorEnt || targetEnt.id !== actorEnt.id)) {
        drawIsoHighlight(targetPos.x, targetPos.y, origin, targetCol, true);
      }
    }

    // Entidades ordenadas por profundidade (x + y)
    const entities = Object.values(stateRef.entities || {})
      .filter(e => e && (e.hp > 0 || (e.kind === 'object' && e.tags?.includes('quebrado'))))
      .map(e => {
        const pos = getEntityLivePos(e);
        return { ent: e, x: pos.x, y: pos.y };
      })
      .sort((a, b) => (a.x + a.y) - (b.x + b.y));

    const labelQueue = [];

    for (const item of entities) {
      const { ent, x, y } = item;
      const { sx, sy } = tileToScreen(x, y, origin);
      const footY = sy + Math.round(origin.tileH * 0.64);

      if (ent.tags?.includes('escorregadio')) {
        const poca = atlas.get('fx_poca', 0);
        if (poca) {
          const ax = poca._anchorX ?? Math.round(poca.width / 2);
          const ay = poca._anchorY ?? Math.round(poca.height / 2);
          ctx.drawImage(poca, sx - ax, footY - ay);
        }
      }

      let spr = null;
      if (ent.kind === 'object' && ent.tags?.includes('quebrado')) {
        spr =
          (atlas.hasAtlasSprite(`${ent.sprite}_quebrado`) && atlas.get(`${ent.sprite}_quebrado`, frame)) ||
          (ent.fallbackSprite && atlas.hasAtlasSprite(`${ent.fallbackSprite}_quebrado`) && atlas.get(`${ent.fallbackSprite}_quebrado`, frame)) ||
          atlas.get('prop_quebrado', frame);
      } else if (ent.tags?.includes('saida') && !ent.tags?.includes('trancada') && atlas.hasAtlasSprite(`${ent.sprite}_aberta`)) {
        spr = atlas.get(`${ent.sprite}_aberta`, frame);
      } else {
        spr = atlas.get(ent.sprite, frame, ent.fallbackSprite || null);
      }

      let spriteTopY = footY - 18;
      if (spr) {
        const anchorX = spr._anchorX ?? Math.round(spr.width / 2);
        const anchorY = spr._anchorY ?? (spr.height - 2);
        const ox = Math.round(sx - anchorX);
        const oy = Math.round(footY - anchorY);
        ctx.drawImage(spr, ox, oy);
        spriteTopY = oy;
      }

      if (ent.tags?.includes('fogo') && !ent.tags?.includes('luz')) {
        const fire = atlas.get('fx_fogo', frame);
        if (fire) {
          const ax = fire._anchorX ?? Math.round(fire.width / 2);
          ctx.drawImage(fire, sx - ax, spriteTopY - 5);
        }
      }

      // Etiquetas claras e sem sobreposição para Heróis E NPCs (para achar no mapa quem aparece no celular!)
      if (ent.kind === 'hero' && ent.hp > 0) {
        const col = ROLE_COLORS[ent.roleId] || '#f2efe9';
        const prefix = ent.tags?.includes('oculto') ? '?' : '';
        const txt = `${prefix}${String(ent.shortName || ent.name || 'HER').trim().toUpperCase().slice(0, 3)}`;
        labelQueue.push({
          sx,
          topY: spriteTopY,
          w: prefix ? 26 : 22,
          h: 10,
          text: txt,
          borderColor: col,
          textColor: '#f2efe9'
        });
      } else if (ent.kind === 'npc' && ent.hp > 0) {
        // Pega o nome próprio do NPC (ex: "Guarda Bram" -> "BRAM")
        const parts = String(ent.name || 'NPC').replace(/\(.*\)/g, '').trim().split(/\s+/);
        const shortNpc = (parts[parts.length - 1] || parts[0] || 'NPC').toUpperCase().slice(0, 4);
        const isHostile = ent.tags?.includes('hostil');
        const isInfo = ent.tags?.includes('informante') || ent.tags?.includes('refem');
        const prefix = isHostile ? '!' : isInfo ? '…' : '';
        labelQueue.push({
          sx,
          topY: spriteTopY,
          w: prefix ? 30 : 25,
          h: 10,
          text: `${prefix}${shortNpc}`,
          borderColor: isHostile ? '#eb4d4b' : isInfo ? '#f7c948' : '#525f76',
          textColor: isHostile ? '#ff9b9a' : isInfo ? '#f7c948' : '#c8d1e0'
        });
      }
    }

    // Projétil em arco colorido
    if (activeEvent?.type === 'PROJECTILE') {
      const from = stateRef.entities[activeEvent.fromId];
      const to = stateRef.entities[activeEvent.toId];
      if (from && to) {
        const dur = getEventDuration(activeEvent);
        const t = Math.min(1, eventElapsed / Math.max(1, dur));
        const a = tileToScreen(from.x, from.y, origin);
        const b = tileToScreen(to.x, to.y, origin);
        const px = Math.round(a.sx + (b.sx - a.sx) * t);
        const py = Math.round(a.sy + (b.sy - a.sy) * t - Math.sin(t * Math.PI) * 28);
        ctx.fillStyle = '#090b10';
        ctx.fillRect(px - 4, py - 4, 8, 8);
        ctx.fillStyle = activeEvent.tag === 'fogo' ? '#f08a24' : activeEvent.tag === 'liquido' ? '#3fa7d6' : '#f7c948';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 4, 4);
      ctx.fillStyle = p.color || '#f7c948';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Camada 3: Vinheta Noir Atmosférica Suave (sala iluminada e nítida, bordas escuras)
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = 'rgba(5, 7, 12, 0.72)';
    lightCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    lightCtx.globalCompositeOperation = 'destination-out';
    const largeHalo = atlas.get('halo_large');
    const smallHalo = atlas.get('halo_small');

    const centerTile = tileToScreen((room.width - 1) / 2, (room.height - 1) / 2, origin);
    if (largeHalo) {
      lightCtx.drawImage(
        largeHalo,
        Math.round(centerTile.sx - largeHalo.width * 1.15),
        Math.round(centerTile.sy - largeHalo.height * 0.85),
        Math.round(largeHalo.width * 2.3),
        Math.round(largeHalo.height * 1.7)
      );
    }

    for (const light of room.lights || []) {
      const { sx, sy } = tileToScreen(light.x, light.y, origin);
      const halo = light.size === 'small' ? smallHalo : largeHalo;
      if (halo) lightCtx.drawImage(halo, Math.round(sx - halo.width / 2), Math.round(sy - halo.height / 2));
    }
    for (const ent of Object.values(stateRef.entities || {})) {
      if (ent && ent.hp > 0 && (ent.tags?.includes('fogo') || ent.kind === 'hero' || ent.tags?.includes('saida'))) {
        const pos = getEntityLivePos(ent);
        const { sx, sy } = tileToScreen(pos.x, pos.y, origin);
        const halo = ent.tags?.includes('fogo') ? largeHalo : smallHalo;
        if (halo) lightCtx.drawImage(halo, Math.round(sx - halo.width / 2), Math.round(sy - halo.height / 2));
      }
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightLayer, 0, 0);

    // Etiquetas anti-sobreposição acima da vinheta de luz
    drawDeconflictedLabels(labelQueue);

    // Números flutuantes de dano/cura coloridos
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatingTexts[i];
      ft.y -= 0.35;
      ft.life -= 1;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(Math.round(ft.x - 13), Math.round(ft.y - 9), 26, 12);
      ctx.strokeStyle = ft.color || '#f2efe9';
      ctx.strokeRect(Math.round(ft.x - 13) + 0.5, Math.round(ft.y - 9) + 0.5, 25, 11);
      ctx.fillStyle = ft.color || '#f2efe9';
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    drawD20Card(now);

    if (bannerText && now < bannerUntil) {
      const isAlert = bannerText.includes('TABU') || bannerText.includes('COLAPSO');
      drawArtDecoBox(ctx, 84, 226, 312, 32, isAlert ? '#eb4d4b' : '#f7c948', isAlert ? '#240b10' : '#0d111a');
      ctx.fillStyle = '#f2efe9';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(bannerText.slice(0, 40), 240, 246);
    }

    if (now < flashUntil && !isReducedMotion()) {
      ctx.fillStyle = 'rgba(247, 201, 72, 0.22)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    ctx.restore();
  }

  function renderOnce(now = performance.now()) {
    if (!stateRef) return;
    if (stateRef.phase === 'INTRO') {
      drawIntroVignette(now);
      return;
    }
    renderRoomFrame(now);
  }

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const isActiveAnim =
      forceNextDraw ||
      stateRef?.phase === 'RESOLVING' ||
      stateRef?.phase === 'INTRO' ||
      activeEvent !== null ||
      eventQueue.length > 0 ||
      particles.length > 0 ||
      floatingTexts.length > 0;

    const minInterval = isActiveAnim ? 16 : 166;
    const dt = now - lastFrameTime;
    if (dt < minInterval) return;
    forceNextDraw = false;
    lastFrameTime = now;
    animTick += 1;

    if (!stateRef) return;

    if (stateRef.phase === 'INTRO') {
      drawIntroVignette(now);
      return;
    }

    advanceChoreography(dt, now);
    renderRoomFrame(now);
  }

  return {
    atlas,
    setState(state) {
      stateRef = state;
      forceNextDraw = true;
      if (state?.room) {
        const key = `${state.room.biome}_${state.room.name}_${state.room.width}x${state.room.height}`;
        if (key !== cachedRoomKey) renderStaticRoom(state.room);
      }
    },
    setDebugOverlay({ d20 = null, link = null, banner = '' } = {}) {
      d20Overlay = d20 ? { ...d20, startedAt: 0 } : null;
      focusLink = link || null;
      if (banner) {
        bannerText = banner;
        bannerUntil = performance.now() + 60000;
      }
      forceNextDraw = true;
    },
    renderOnce,
    playEvents(events, onDone) {
      eventQueue = Array.isArray(events) ? [...events] : [];
      activeEvent = null;
      eventElapsed = 0;
      focusLink = null;
      onQueueComplete = onDone || null;
      forceNextDraw = true;
      if (eventQueue.length === 0 && typeof onQueueComplete === 'function') {
        const cb = onQueueComplete;
        onQueueComplete = null;
        cb();
      }
    },
    start() {
      if (rafId !== null) return;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(loop);
    },
    stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      eventQueue = [];
      activeEvent = null;
      focusLink = null;
      onQueueComplete = null;
      entityPosOverride.clear();
      particles = [];
      floatingTexts = [];
    }
  };
}
