// Tallgarden — Renderizador Canvas 2D 1-Bit Noir (480x270, escala ampliada, luz limpa, indicador ator->alvo e D20 seguro)
import { createSpriteAtlas } from './sprites.js';

export const CANVAS_W = 480;
export const CANVAS_H = 270;
export const TILE_W = 40;
export const TILE_H = 20;

/**
 * Escolhe dimensões dinâmicas do tile isométrico para maximizar o aproveitamento
 * do diorama dentro de 480x270 reduzindo margens pretas desperdiçadas.
 */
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

  // Estado de coreografia
  let eventQueue = [];
  let activeEvent = null;
  let eventElapsed = 0;
  let onQueueComplete = null;

  // Indicador tático ator -> alvo durante RESOLVING
  let focusLink = null; // { actorId, targetId, verb }

  // Efeitos temporários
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
    staticCtx.fillStyle = '#000000';
    staticCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const origin = getRoomOrigin(room);
    const { tileW, tileH } = origin;
    const halfW = Math.floor(tileW / 2);
    const wallLift = Math.round(tileH * 1.1);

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

  function drawArtDecoBox(targetCtx, x, y, w, h, inverted = false) {
    const bg = inverted ? '#FFFFFF' : '#000000';
    const fg = inverted ? '#000000' : '#FFFFFF';
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(x, y, w, h);
    targetCtx.strokeStyle = fg;
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    targetCtx.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
    targetCtx.fillStyle = fg;
    targetCtx.fillRect(x + 1, y + 1, 5, 5);
    targetCtx.fillRect(x + w - 6, y + 1, 5, 5);
    targetCtx.fillRect(x + 1, y + h - 6, 5, 5);
    targetCtx.fillRect(x + w - 6, y + h - 6, 5, 5);
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(x + 3, y + 3, 2, 2);
    targetCtx.fillRect(x + w - 5, y + 3, 2, 2);
    targetCtx.fillRect(x + 3, y + h - 5, 2, 2);
    targetCtx.fillRect(x + w - 5, y + h - 5, 2, 2);
  }

  function drawIsoHighlight(gx, gy, origin, style = 'actor') {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    const hw = origin.tileW / 2 - 2;
    const hh = origin.tileH / 2 - 1;
    const cy = sy + origin.tileH / 2;

    ctx.save();
    // Base preta para garantir contraste 1-bit sobre qualquer junta
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, cy - hh);
    ctx.lineTo(sx + hw, cy);
    ctx.lineTo(sx, cy + hh);
    ctx.lineTo(sx - hw, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = style === 'actor' ? 1.5 : 1;
    if (style === 'target') {
      ctx.setLineDash([3, 2]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    if (style === 'target') {
      // Mira nos 4 vértices do alvo
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx - 1, cy - hh - 2, 3, 3);
      ctx.fillRect(sx - 1, cy + hh - 1, 3, 3);
      ctx.fillRect(sx - hw - 1, cy - 1, 3, 3);
      ctx.fillRect(sx + hw - 1, cy - 1, 3, 3);
    }
    ctx.restore();
  }

  function drawActionLink(actorPos, targetPos, origin) {
    const a = tileToScreen(actorPos.x, actorPos.y, origin);
    const b = tileToScreen(targetPos.x, targetPos.y, origin);
    const ay = a.sy + Math.round(origin.tileH * 0.45);
    const by = b.sy + Math.round(origin.tileH * 0.45);

    ctx.save();
    // Casing preto sob a linha pontilhada branca
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.sx, ay);
    ctx.lineTo(b.sx, by);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ponta de seta 1-bit no alvo
    const angle = Math.atan2(by - ay, b.sx - a.sx);
    const headLen = 5;
    ctx.fillStyle = '#000000';
    ctx.fillRect(b.sx - 3, by - 3, 7, 7);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle - 0.55), by - headLen * Math.sin(angle - 0.55));
    ctx.moveTo(b.sx, by);
    ctx.lineTo(b.sx - headLen * Math.cos(angle + 0.55), by - headLen * Math.sin(angle + 0.55));
    ctx.stroke();
    ctx.restore();
  }

  function drawHeroTag(ent, sx, topY) {
    const rawName = String(ent.shortName || ent.name || 'HER').trim().toUpperCase();
    const label = rawName.slice(0, 3);
    const w = 22;
    const h = 10;
    const bx = Math.round(sx - w / 2);
    const by = Math.max(2, Math.round(topY - h - 2));

    ctx.fillStyle = '#000000';
    ctx.fillRect(bx, by, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, sx, by + 7.5);
  }

  function drawIntroVignette(now) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const lhX = 92;
    const lhY = 62;
    const sweep = isReducedMotion() ? 0 : Math.sin(now * 0.0018) * 18;
    ctx.fillStyle = '#FFFFFF';
    for (let x = lhX + 8; x < CANVAS_W - 20; x += 2) {
      const t = (x - lhX) / 340;
      const halfSpread = 6 + t * 42;
      const cy = lhY + 10 + sweep * t;
      for (let y = Math.floor(cy - halfSpread); y < Math.floor(cy + halfSpread); y += 2) {
        if ((x + y) % 4 === 0) ctx.fillRect(x, y, 1, 1);
      }
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(lhX - 10, lhY + 16, 20, 120);
    ctx.fillRect(lhX - 14, lhY + 12, 28, 5);
    ctx.fillRect(lhX - 8, lhY, 16, 12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(lhX - 5, lhY + 3, 10, 7);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(lhX - 2, lhY + 5, 4, 4);

    for (let y = 198; y < CANVAS_H; y += 6) {
      const shift = Math.floor((now * 0.02 + y) % 16);
      for (let x = 0; x < CANVAS_W; x += 24) {
        ctx.fillRect((x + shift) % CANVAS_W, y, 10, 1);
      }
    }

    const ep = stateRef?.episode;
    drawArtDecoBox(ctx, 148, 46, 304, 158, false);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`EPISÓDIO #${ep?.episodeNum || 1} • SEED #${stateRef?.seed || 7402}`, 300, 70);
    ctx.font = 'bold 16px monospace';
    ctx.fillText(ep?.title || 'TALLGARDEN', 300, 96);
    ctx.font = '10px monospace';
    ctx.fillText(`FACÇÃO: ${String(ep?.faction || '').toUpperCase()}`, 300, 120);
    ctx.fillText(`CONFLITO: ${String(ep?.conflict || '').toUpperCase()}`, 300, 136);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(208, 150, 184, 20);
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`TABU DA NOITE: [${String(ep?.taboo || 'FOGO').toUpperCase()}]`, 300, 164);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '9px monospace';
    ctx.fillText('PRESSIONE ENTER PARA INICIAR O ATO I', 300, 190);
  }

  function triggerImpactFx(now) {
    if (isReducedMotion()) return;
    flashUntil = now + 80;
    shakeUntil = now + 180;
  }

  function spawnExplosionParticles(origin, gx, gy) {
    const { sx, sy } = tileToScreen(gx, gy, origin);
    for (let i = 0; i < 18; i += 1) {
      const angle = (Math.PI * 2 * i) / 18;
      const speed = 0.6 + (i % 4) * 0.45;
      particles.push({
        x: sx,
        y: sy + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        life: 24
      });
    }
  }

  function startEvent(evt, now) {
    activeEvent = evt;
    eventElapsed = 0;
    const origin = getRoomOrigin(stateRef?.room);

    if (evt.type === 'ROLL_D20') {
      focusLink = {
        actorId: evt.actorId || null,
        targetId: evt.targetId || null,
        verb: evt.verb || ''
      };
      d20Overlay = {
        ...evt,
        startedAt: now
      };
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
      bannerUntil = now + 1100;
    } else if (evt.type === 'TABOO_ALERT') {
      bannerText = `TABU VIOLADO: [${String(evt.tag).toUpperCase()}]`;
      bannerUntil = now + 1400;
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
          life: 32
        });
      }
    }
  }

  function getEventDuration(evt) {
    if (!evt) return 0;
    const reduced = isReducedMotion();
    if (evt.type === 'ROLL_D20') return reduced ? 480 : 900;
    if (evt.type === 'MOVE') return reduced ? 160 : Math.min(520, (evt.path?.length || 2) * 115);
    if (evt.type === 'BUMP' || evt.type === 'PROJECTILE') return reduced ? 160 : 340;
    if (evt.type === 'EXPLOSION' || evt.type === 'TABOO_ALERT') return reduced ? 360 : 700;
    if (evt.type === 'BANNER') return 550;
    if (evt.type === 'NARRATION') return 360;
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
    // Área segura no canto superior esquerdo (padding = 12px >= 10px, fora do centro do diorama!)
    const bx = 12;
    const by = 12;
    const bw = 132;
    const bh = 64;
    const inverted = d20Overlay.outcome === 'CRIT_FAIL' || d20Overlay.outcome === 'CRIT_SUCCESS';
    drawArtDecoBox(ctx, bx, by, bw, bh, inverted);

    const fg = inverted ? '#000000' : '#FFFFFF';
    const cx = bx + Math.floor(bw / 2);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 8px monospace';
    const header = `${String(d20Overlay.actorName || '').toUpperCase().slice(0, 8)} → ${d20Overlay.verb}`;
    ctx.fillText(header, cx, by + 15);

    const spin = !isReducedMotion() && (now - d20Overlay.startedAt) < 260;
    const shownRoll = spin ? ((Math.floor(now / 40) % 20) + 1) : d20Overlay.roll;
    ctx.font = 'bold 18px monospace';
    const modStr = d20Overlay.mod >= 0 ? `+${d20Overlay.mod}` : `${d20Overlay.mod}`;
    ctx.fillText(`D20:${shownRoll}(${modStr})`, cx, by + 37);

    ctx.font = 'bold 8px monospace';
    const label = d20Overlay.outcome === 'CRIT_SUCCESS'
      ? 'CRÍTICO!'
      : d20Overlay.outcome === 'CRIT_FAIL'
        ? 'FALHA CRÍTICA!'
        : d20Overlay.outcome === 'SUCCESS'
          ? `SUCESSO • CD ${d20Overlay.dc}`
          : `FALHOU • CD ${d20Overlay.dc}`;
    ctx.fillText(label, cx, by + 53);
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

    // Camada 1: offscreen cache estático do piso e paredes
    ctx.drawImage(staticLayer, 0, 0);

    const origin = getRoomOrigin(room);
    const frame = Math.floor(now / 380) % 2;
    const halfTileW = Math.floor(origin.tileW / 2);

    // Água animada no cais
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

    // Destaques isométricos de ação no piso (ator -> alvo) ANTES das miniaturas
    if (focusLink) {
      const actorEnt = focusLink.actorId ? stateRef.entities?.[focusLink.actorId] : null;
      const targetEnt = focusLink.targetId ? stateRef.entities?.[focusLink.targetId] : null;
      const actorPos = getEntityLivePos(actorEnt);
      const targetPos = getEntityLivePos(targetEnt);
      if (actorPos && targetPos && actorEnt.id !== targetEnt.id) {
        drawActionLink(actorPos, targetPos, origin);
      }
      if (actorPos) drawIsoHighlight(actorPos.x, actorPos.y, origin, 'actor');
      if (targetPos && (!actorEnt || targetEnt.id !== actorEnt.id)) {
        drawIsoHighlight(targetPos.x, targetPos.y, origin, 'target');
      }
    }

    // Camada 2: entidades como miniaturas em pé centralizadas na base do tile, ordenadas por (x + y)
    const entities = Object.values(stateRef.entities || {})
      .filter(e => e && (e.hp > 0 || (e.kind === 'object' && e.tags?.includes('quebrado'))))
      .map(e => {
        const pos = getEntityLivePos(e);
        return { ent: e, x: pos.x, y: pos.y };
      })
      .sort((a, b) => (a.x + a.y) - (b.x + b.y));

    const heroLabelQueue = [];

    for (const item of entities) {
      const { ent, x, y } = item;
      const { sx, sy } = tileToScreen(x, y, origin);
      const footY = sy + Math.round(origin.tileH * 0.62);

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
          ctx.drawImage(fire, sx - ax, spriteTopY - 6);
        }
      }

      if (ent.kind === 'hero' && ent.hp > 0) {
        heroLabelQueue.push({ ent, sx, topY: spriteTopY });
      }

      // Ícones de status (acima dos NPCs / objetos)
      const iconX = ent.kind === 'hero' ? sx + 9 : sx + 5;
      const iconY = spriteTopY - 4;
      if (ent.tags?.includes('hostil')) {
        const icon = atlas.get('icon_alerta', 0);
        if (icon) ctx.drawImage(icon, iconX, iconY);
      } else if (ent.tags?.includes('oculto')) {
        const icon = atlas.get('icon_oculto', 0);
        if (icon) ctx.drawImage(icon, iconX, iconY);
      } else if (ent.tags?.includes('informante')) {
        const icon = atlas.get('icon_fala', 0);
        if (icon) ctx.drawImage(icon, iconX, iconY);
      }
    }

    // Projétil em arco 1-bit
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
        ctx.fillStyle = '#000000';
        ctx.fillRect(px - 4, py - 4, 8, 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    // Partículas 2x2
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;
      ctx.fillStyle = '#000000';
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Camada 3: Iluminação Noir Corrigida (exterior escuro sólido, centro dos halos 100% limpo, Bayer apenas na borda)
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = '#000000';
    lightCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    lightCtx.globalCompositeOperation = 'destination-out';
    const largeHalo = atlas.get('halo_large');
    const smallHalo = atlas.get('halo_small');

    // Luz ambiente central suave para garantir visibilidade da arquitetura da sala
    const centerTile = tileToScreen((room.width - 1) / 2, (room.height - 1) / 2, origin);
    if (largeHalo) {
      lightCtx.drawImage(
        largeHalo,
        Math.round(centerTile.sx - largeHalo.width * 0.85),
        Math.round(centerTile.sy - largeHalo.height * 0.7),
        Math.round(largeHalo.width * 1.7),
        Math.round(largeHalo.height * 1.4)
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

    // Etiquetas 1-bit dos heróis (desenhadas ACIMA da camada de sombra para leitura imediata)
    for (const h of heroLabelQueue) {
      drawHeroTag(h.ent, h.sx, h.topY);
    }

    // Textos flutuantes de dano/cura
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatingTexts[i];
      ft.y -= 0.35;
      ft.life -= 1;
      ctx.fillStyle = '#000000';
      ctx.fillRect(Math.round(ft.x - 13), Math.round(ft.y - 9), 26, 12);
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeRect(Math.round(ft.x - 13) + 0.5, Math.round(ft.y - 9) + 0.5, 25, 11);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    // Card do D20 Art Déco em área segura (padding >= 12px)
    drawD20Card(now);

    // Banner Noir com margem inferior segura (padding >= 12px)
    if (bannerText && now < bannerUntil) {
      drawArtDecoBox(ctx, 90, 226, 300, 32, true);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(bannerText.slice(0, 38), 240, 246);
    }

    if (now < flashUntil && !isReducedMotion()) {
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.globalCompositeOperation = 'source-over';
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
