// Tallgarden — SpriteAtlas Noir Tabletop Colorido (pisos isométricos 2:1 silenciosos, paredes por material, água com estacas e halos quentes)

export const BAYER_4X4 = Object.freeze([
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
]);

export function normalizeAtlasManifest(raw) {
  if (!raw || typeof raw !== 'object') {
    return { version: 2, image: './atlas.png', sprites: {} };
  }
  const sprites = {};
  const rawSprites = raw.sprites && typeof raw.sprites === 'object' ? raw.sprites : {};
  for (const [key, entry] of Object.entries(rawSprites)) {
    if (!entry || typeof entry !== 'object') continue;
    const x = Number(entry.x);
    const y = Number(entry.y);
    const w = Number(entry.w);
    const h = Number(entry.h);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) continue;
    if (w <= 0 || h <= 0) continue;
    const frames = Math.max(1, Math.floor(Number(entry.frames) || 1));
    const anchorX = Number.isFinite(Number(entry.anchorX)) ? Number(entry.anchorX) : Math.round(w / 2);
    const anchorY = Number.isFinite(Number(entry.anchorY)) ? Number(entry.anchorY) : h - 2;
    sprites[key] = {
      x: Math.floor(x),
      y: Math.floor(y),
      w: Math.floor(w),
      h: Math.floor(h),
      frames,
      anchorX: Math.floor(anchorX),
      anchorY: Math.floor(anchorY),
      source: String(entry.source || 'atlas')
    };
  }
  return {
    version: Number(raw.version) || 2,
    image: typeof raw.image === 'string' && raw.image.trim() ? raw.image.trim() : './atlas.png',
    sprites
  };
}

export function resolveAtlasSpriteRect(manifest, key, frame = 0) {
  const def = manifest?.sprites?.[key];
  if (!def) return null;
  const f = Math.abs(Math.floor(Number(frame) || 0)) % def.frames;
  return {
    sx: def.x + f * def.w,
    sy: def.y,
    sw: def.w,
    sh: def.h,
    anchorX: def.anchorX,
    anchorY: def.anchorY
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function isInsideDiamond(x, y, tileW, tileH) {
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  const dx = Math.abs(x + 0.5 - halfW) / halfW;
  const dy = Math.abs(y + 0.5 - halfH) / halfH;
  return dx + dy <= 1.0;
}

function fillIsoDiamond(ctx, tileW, tileH, oy, fillColor, borderColor) {
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  for (let y = 0; y < tileH; y += 1) {
    const dy = y < halfH ? y + 0.5 : tileH - 1 - y + 0.5;
    const span = Math.max(1, Math.round((dy / halfH) * halfW));
    const xStart = Math.round(halfW - span);
    const xEnd = Math.round(halfW + span - 1);
    for (let x = xStart; x <= xEnd; x += 1) {
      const isEdge = x === xStart || x === xEnd || y === 0 || y === tileH - 1;
      ctx.fillStyle = isEdge ? borderColor : fillColor;
      ctx.fillRect(x, oy + y, 1, 1);
    }
  }
}

/**
 * Traça segmento estritamente alinhado ao ângulo isométrico 2:1 (2px em X para cada 1px em Y),
 * contido dentro do losango do piso para nunca vazar nas bordas.
 */
function drawIsoStreak2to1(ctx, tileW, tileH, oy, startX, startY, steps, dirX, dirY, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i += 1) {
    const px = Math.round(startX + i * 2 * dirX);
    const py = Math.round(startY + i * dirY);
    if (isInsideDiamond(px, py, tileW, tileH)) {
      ctx.fillRect(px, oy + py, 1, 1);
    }
    if (isInsideDiamond(px + dirX, py, tileW, tileH)) {
      ctx.fillRect(px + dirX, oy + py, 1, 1);
    }
  }
}

export function createCleanFloorTile(biome, variant = 0, tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  const v = Math.abs(Math.floor(variant)) % 4;
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);

  if (biome === 'interior') {
    // Assoalho de madeira quente/usada com tábuas em perspectiva 2:1 e grade silenciosa
    const fills = ['#241711', '#271913', '#221610', '#291b14'];
    fillIsoDiamond(ctx, tileW, tileH, 0, fills[v], '#2e1e16');

    // Juntas diagonais 2:1 das tábuas do salão
    drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 8, cy - 2, 7, 1, 1, '#190f0b');
    drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 2, cy - 5, 7, 1, 1, '#362319');
    if (v === 1 || v === 3) {
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 5 + v, cy + 1, 4, 1, -1, '#190f0b');
    } else if (v === 2) {
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 2, cy - 1, 5, 1, 1, '#3f291e');
    }
  } else if (biome === 'cais') {
    // Pranchas contínuas de madeira portuária alinhadas em 2:1 (sem riscos horizontais retos!)
    const fills = ['#221912', '#251b14', '#201711', '#271d15'];
    fillIsoDiamond(ctx, tileW, tileH, 0, fills[v], '#2d2118');

    // Frisos contínuos das pranchas do píer no eixo 2:1 (+x, -y -> direção longitudinal do deck)
    drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 10, cy + 1, 9, 1, -1, '#16100b');
    drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 6, cy + 4, 9, 1, -1, '#16100b');
    drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 9, cy + 2, 6, 1, -1, '#36281d');

    // Cravos discretos nas pontas das pranchas conforme a variação
    ctx.fillStyle = '#4e596b';
    if (v === 0 || v === 2) {
      if (isInsideDiamond(cx - 5, cy, tileW, tileH)) ctx.fillRect(cx - 5, cy, 1, 1);
      if (isInsideDiamond(cx + 4, cy - 1, tileW, tileH)) ctx.fillRect(cx + 4, cy - 1, 1, 1);
    } else if (v === 1) {
      if (isInsideDiamond(cx - 2, cy + 2, tileW, tileH)) ctx.fillRect(cx - 2, cy + 2, 1, 1);
    }
  } else {
    // Ruínas: lajes de pedra irregulares escuras com grade suave e rachaduras esparsas em 2:1
    const fills = ['#161b24', '#181e28', '#151a22', '#191f2a'];
    fillIsoDiamond(ctx, tileW, tileH, 0, fills[v], '#202736');

    if (v === 0) {
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 5, cy - 1, 4, 1, 1, '#10131a');
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 4, cy - 1, 3, 1, 1, '#262f40');
    } else if (v === 1) {
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 3, cy + 2, 4, 1, -1, '#10131a');
    } else if (v === 2) {
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx + 1, cy - 2, 3, 1, 1, '#252e3f');
    } else {
      // Musgo escuro sutil em fresta 2:1 apenas na variação 3
      drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 4, cy + 1, 3, 1, -1, '#183f31');
    }
  }
  return canvas;
}

/**
 * Tile de água do Cais: face lateral vertical escura (5px) com estacas simples de madeira
 * onde o píer encontra a água + ondas suavizadas e variadas por (x, y) e frame!
 */
export function createCleanWaterTile(variant = 0, tileW = 40, tileH = 20) {
  const drop = 5;
  const { canvas, ctx } = makeCanvas(tileW, tileH + drop);
  const halfW = Math.floor(tileW / 2);
  const halfH = Math.floor(tileH / 2);
  const animFrame = Math.abs(Math.floor(variant)) % 2;
  const spatialVar = Math.floor(Math.abs(variant) / 2) % 4;

  // Face lateral vertical escura (5px) sob a borda do píer + estacas verticais simples
  const leftStakeA = Math.floor(halfW * 0.36);
  const leftStakeB = Math.floor(halfW * 0.74);
  const rightStakeA = halfW + Math.floor(halfW * 0.28);
  const rightStakeB = halfW + Math.floor(halfW * 0.68);

  for (let x = 1; x < tileW - 1; x += 1) {
    const topEdgeY = x < halfW
      ? halfH - Math.floor((x / halfW) * halfH)
      : Math.floor(((x - halfW) / halfW) * halfH);
    const isStake =
      Math.abs(x - leftStakeA) <= 0 ||
      Math.abs(x - leftStakeB) <= 0 ||
      Math.abs(x - rightStakeA) <= 0 ||
      Math.abs(x - rightStakeB) <= 0;

    ctx.fillStyle = isStake
      ? '#472e1e'
      : x < halfW
        ? '#2a1b12'
        : '#1d120c';
    ctx.fillRect(x, topEdgeY, 1, drop + (isStake ? 2 : 1));
  }

  // Superfície da água noturna com borda calma
  const waterFill = animFrame === 0 ? '#0b2236' : '#0d263c';
  fillIsoDiamond(ctx, tileW, tileH, drop, waterFill, '#143957');

  // Ondas sutis em 2:1 variadas espacialmente por (x, y) (sem efeito código de barras!)
  const cx = halfW;
  const cy = halfH;
  const drift = animFrame === 0 ? 0 : 1;

  if (spatialVar === 0) {
    drawIsoStreak2to1(ctx, tileW, tileH, drop, cx - 7 + drift, cy + 1, 4, 1, -1, '#1f5a80');
    if (isInsideDiamond(cx - 3 + drift, cy, tileW, tileH)) {
      ctx.fillStyle = '#4fa3cc';
      ctx.fillRect(cx - 3 + drift, drop + cy, 2, 1);
    }
  } else if (spatialVar === 1) {
    drawIsoStreak2to1(ctx, tileW, tileH, drop, cx - 3 - drift, cy + 2, 3, 1, -1, '#1c5173');
    drawIsoStreak2to1(ctx, tileW, tileH, drop, cx + 1 + drift, cy - 1, 3, 1, -1, '#24668f');
  } else if (spatialVar === 2) {
    drawIsoStreak2to1(ctx, tileW, tileH, drop, cx - 5 - drift, cy - 1, 4, 1, -1, '#215f87');
    if (isInsideDiamond(cx + 2 - drift, cy + 1, tileW, tileH)) {
      ctx.fillStyle = '#4fa3cc';
      ctx.fillRect(cx + 2 - drift, drop + cy + 1, 2, 1);
    }
  } else {
    // Variação mais silenciosa com apenas um reflexo profundo
    drawIsoStreak2to1(ctx, tileW, tileH, drop, cx - 4 + drift, cy + 1, 3, 1, -1, '#194969');
  }

  return canvas;
}

export function createCleanExitTile(tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  fillIsoDiamond(ctx, tileW, tileH, 0, '#162923', '#3b9e72');
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);
  drawIsoStreak2to1(ctx, tileW, tileH, 0, cx - 4, cy + 1, 4, 1, -1, '#f7c948');
  return canvas;
}

export function createCleanWallTile(biome, variant = 0, tileW = 40, tileH = 20) {
  const v = Math.abs(Math.floor(variant)) % 4;
  // Cais usa mureta/pilastras baixas de madeira portuária; Interior e Ruínas usam alvenaria/madeira arquitetural
  const wallH = biome === 'cais'
    ? Math.max(10, Math.round(tileH * 0.56))
    : biome === 'ruinas' && v === 2
      ? Math.max(14, Math.round(tileH * 0.88))
      : Math.round(tileH * 1.06);

  const { canvas, ctx } = makeCanvas(tileW, tileH + wallH);
  canvas._wallLift = wallH;
  const halfW = Math.floor(tileW / 2);
  const halfH = Math.floor(tileH / 2);

  const styles = {
    interior: { left: '#241711', right: '#312017', top: '#3f291e', edge: '#543829', beam: '#160d09', rail: '#6b4734' },
    cais: { left: '#261a12', right: '#342419', top: '#473122', edge: '#5e412d', post: '#18100b', rope: '#b87d4b' },
    ruinas: { left: '#1a1f29', right: '#242b38', top: '#2e3747', edge: '#434f66', mortar: '#10131a', moss: '#183f31' }
  };
  const st = styles[biome] || styles.interior;

  for (let x = 0; x < tileW; x += 1) {
    const topY = x < halfW
      ? halfH + Math.floor((x / halfW) * halfH)
      : tileH - 1 - Math.floor(((x - halfW) / halfW) * halfH);

    ctx.fillStyle = x < halfW ? st.left : st.right;
    ctx.fillRect(x, topY, 1, wallH);

    if (x === 0 || x === halfW || x === tileW - 1) {
      ctx.fillStyle = st.edge;
      ctx.fillRect(x, topY, 1, wallH);
      continue;
    }

    // Rodapé escuro
    ctx.fillStyle = '#090b10';
    ctx.fillRect(x, topY + wallH - 1, 1, 1);

    if (biome === 'interior') {
      // Vigas verticais de madeira escura e lambri quente (sem cinza-azulado!)
      const isBeam = x === Math.floor(halfW * 0.48) || x === halfW + Math.floor(halfW * 0.52);
      if (isBeam) {
        ctx.fillStyle = st.beam;
        ctx.fillRect(x, topY + 1, 2, wallH - 2);
      } else {
        ctx.fillStyle = st.rail;
        ctx.fillRect(x, topY + Math.floor(wallH * 0.62), 1, 1);
      }

      // Variante 3: janela de taverna com luz âmbar suave entre as vigas
      if (v === 3 && x > halfW + 4 && x < tileW - 5) {
        const winTop = topY + 3;
        const winH = Math.max(5, Math.floor(wallH * 0.45));
        ctx.fillStyle = '#15293b';
        ctx.fillRect(x, winTop, 1, winH);
        if ((x - halfW) % 3 !== 0) {
          ctx.fillStyle = '#cf8e55';
          ctx.fillRect(x, winTop + 1, 1, winH - 2);
        }
      }
    } else if (biome === 'cais') {
      // Mureta baixa de madeira do cais com estacas robustas e cabo náutico trançado
      const isBollard = x === Math.floor(halfW * 0.5) || x === halfW + Math.floor(halfW * 0.5);
      if (isBollard) {
        ctx.fillStyle = st.post;
        ctx.fillRect(x, topY, 2, wallH - 1);
      } else {
        const sag = Math.round(Math.sin((x / tileW) * Math.PI * 2) * 1.2);
        ctx.fillStyle = st.rope;
        ctx.fillRect(x, topY + Math.max(2, Math.floor(wallH * 0.45) + sag), 1, 1);
      }
    } else {
      // Alvenaria de pedra gasta/rachada nas ruínas (juntas irregulares + rachaduras + musgo na base)
      const course1 = topY + Math.floor(wallH * 0.36);
      const course2 = topY + Math.floor(wallH * 0.7);
      ctx.fillStyle = st.mortar;
      ctx.fillRect(x, course1, 1, 1);
      ctx.fillRect(x, course2, 1, 1);
      if ((x + v * 3) % 8 === 0) {
        ctx.fillRect(x, topY + 1, 1, course1 - topY);
      }
      if ((x + 4 + v * 2) % 9 === 0) {
        ctx.fillRect(x, course1 + 1, 1, course2 - course1 - 1);
      }
      if (v === 1 && Math.abs(x - (halfW + 6)) <= 1) {
        // Rachadura vertical irregular
        ctx.fillRect(x, topY + 2, 1, Math.floor(wallH * 0.65));
      }
      if (v === 2 && (x % 5 === 0)) {
        ctx.fillStyle = st.moss;
        ctx.fillRect(x, topY + wallH - 3, 2, 2);
      }
    }
  }

  fillIsoDiamond(ctx, tileW, tileH, 0, st.top, st.edge);
  if (biome === 'ruinas' && v > 0) {
    // Topo de pedra lascada para quebrar rigidez geométrica
    ctx.fillStyle = st.mortar;
    drawIsoStreak2to1(ctx, tileW, tileH, 0, halfW - 4 + v, Math.floor(halfH * 0.8), 4, 1, 1, st.mortar);
  }
  return canvas;
}

function wrapSprite(canvas, anchorX, anchorY, source = 'procedural') {
  canvas._anchorX = anchorX;
  canvas._anchorY = anchorY;
  canvas._source = source;
  return canvas;
}

function createFallbackToken(color = '#3fa7d6', frame = 0) {
  const { canvas, ctx } = makeCanvas(20, 22);
  const bob = frame % 2 === 1 ? -1 : 0;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(4, 15, 12, 5);
  ctx.fillRect(5, 4 + bob, 10, 13);
  ctx.fillStyle = color;
  ctx.fillRect(5, 16, 10, 3);
  ctx.fillRect(6, 9 + bob, 8, 7);
  ctx.fillStyle = '#e6b89c';
  ctx.fillRect(7, 5 + bob, 6, 4);
  return wrapSprite(canvas, 10, 19);
}

function createPortraitFromSprite(spriteCanvas, accentColor = '#525f76') {
  const { canvas, ctx } = makeCanvas(24, 24);
  ctx.fillStyle = '#0d111a';
  ctx.fillRect(0, 0, 24, 24);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 23, 23);
  if (spriteCanvas) {
    const dx = Math.round((24 - spriteCanvas.width) / 2);
    const dy = Math.round((24 - spriteCanvas.height) / 2);
    ctx.drawImage(spriteCanvas, dx, dy);
  }
  return canvas;
}

function createFallbackProp(key) {
  const { canvas, ctx } = makeCanvas(22, 22);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(4, 5, 14, 14);
  ctx.fillStyle = key.includes('jarro') || key.includes('balde') || key.includes('pia')
    ? '#3fa7d6'
    : key.includes('calice') || key.includes('chave')
      ? '#f7c948'
      : '#995d36';
  ctx.fillRect(6, 7, 10, 10);
  return wrapSprite(canvas, 11, 18);
}

function createFallbackIcon(color, symbol) {
  const { canvas, ctx } = makeCanvas(13, 11);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 13, 11);
  ctx.fillStyle = color;
  ctx.fillRect(1, 1, 11, 9);
  ctx.fillStyle = symbol === '...' ? '#090b10' : '#f2efe9';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(symbol, 6.5, 8.5);
  return wrapSprite(canvas, 0, 0);
}

function createCleanHaloSprite(radius) {
  const size = radius * 2;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(radius, radius, radius * 0.38, radius, radius, radius);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.68, 'rgba(0,0,0,0.9)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function createWarmGlowSprite(radius) {
  const size = radius * 2;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(radius, radius, 2, radius, radius, radius);
  grad.addColorStop(0, 'rgba(247, 194, 82, 0.22)');
  grad.addColorStop(0.48, 'rgba(219, 128, 44, 0.09)');
  grad.addColorStop(1, 'rgba(219, 128, 44, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

const HERO_COLORS = {
  hero_guerreiro: '#3fa7d6',
  hero_ladra: '#48c78e',
  hero_mago: '#b86bff',
  hero_clerigo: '#f7c948'
};

export function createSpriteAtlas(options = {}) {
  const cache = new Map();
  const tileCache = new Map();
  let manifest = { version: 2, image: './atlas.png', sprites: {} };
  let atlasLoaded = false;

  const propKeys = [
    'prop_balcao', 'prop_lareira', 'prop_mesa', 'prop_cadeira', 'prop_barril', 'prop_porta', 'prop_porta_aberta',
    'prop_caixote', 'prop_tonel', 'prop_poste', 'prop_barco', 'prop_barco_aberta',
    'prop_pilar', 'prop_altar', 'prop_tocha', 'prop_escada', 'prop_escada_aberta', 'prop_quebrado',
    'prop_jarro', 'prop_balde', 'prop_pia', 'prop_frasco', 'prop_cofre', 'prop_corda', 'prop_redes',
    'prop_urna', 'prop_estatua', 'prop_calice', 'prop_chave', 'prop_diario'
  ];
  for (const key of propKeys) {
    cache.set(`${key}_0`, createFallbackProp(key));
    cache.set(`${key}_1`, createFallbackProp(key));
  }

  const charKeys = [
    'hero_guerreiro', 'hero_ladra', 'hero_mago', 'hero_clerigo',
    'npc_estalajadeiro', 'npc_guarda', 'npc_viajante', 'npc_mercador', 'npc_fanatico', 'npc_estivador', 'npc_lider'
  ];
  for (const key of charKeys) {
    const col = HERO_COLORS[key] || '#8e9db5';
    const f0 = createFallbackToken(col, 0);
    const f1 = createFallbackToken(col, 1);
    cache.set(`${key}_0`, f0);
    cache.set(`${key}_1`, f1);
    cache.set(`portrait_${key}`, createPortraitFromSprite(f0, col));
  }

  cache.set('fx_fogo_0', createFallbackProp('fogo'));
  cache.set('fx_fogo_1', createFallbackProp('fogo'));
  cache.set('fx_poca_0', createFallbackProp('jarro'));
  cache.set('fx_fumaca_0', createFallbackProp('fumaca'));
  cache.set('icon_alerta_0', createFallbackIcon('#eb4d4b', '!'));
  cache.set('icon_fala_0', createFallbackIcon('#f7c948', '...'));
  cache.set('icon_oculto_0', createFallbackIcon('#b86bff', '?'));
  cache.set('icon_tabu_0', createFallbackIcon('#eb4d4b', 'X'));

  cache.set('halo_large', createCleanHaloSprite(110));
  cache.set('halo_small', createCleanHaloSprite(68));
  cache.set('halo_warm', createWarmGlowSprite(76));

  function applyLoadedAtlas(normManifest, img) {
    manifest = normManifest;
    for (const key of Object.keys(normManifest.sprites)) {
      const def = normManifest.sprites[key];
      for (let f = 0; f < Math.max(2, def.frames); f += 1) {
        const rect = resolveAtlasSpriteRect(normManifest, key, f);
        if (!rect) continue;
        const { canvas, ctx } = makeCanvas(rect.sw, rect.sh);
        ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.sw, rect.sh);
        wrapSprite(canvas, rect.anchorX, rect.anchorY, def.source);
        cache.set(`${key}_${f}`, canvas);
      }
      if (key.startsWith('hero_') || key.startsWith('npc_')) {
        const accent = HERO_COLORS[key] || '#8e9db5';
        cache.set(`portrait_${key}`, createPortraitFromSprite(cache.get(`${key}_0`), accent));
      }
    }
    atlasLoaded = true;
    if (typeof options.onReady === 'function') {
      options.onReady();
    }
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function' && options.autoLoad !== false) {
    const manifestUrl = options.manifestUrl || new URL('../assets/atlas.json', import.meta.url).href;
    fetch(manifestUrl)
      .then(res => (res.ok ? res.json() : null))
      .then(raw => {
        if (!raw) return;
        const norm = normalizeAtlasManifest(raw);
        if (Object.keys(norm.sprites).length === 0) return;
        const imgUrl = new URL(norm.image, manifestUrl).href;
        const img = new Image();
        img.onload = () => applyLoadedAtlas(norm, img);
        img.onerror = () => {};
        img.src = imgUrl;
      })
      .catch(() => {});
  }

  return {
    get(key, frame = 0, fallbackKey = null) {
      const f = frame % 2;
      if (manifest.sprites[key]) {
        return cache.get(`${key}_${f}`) || cache.get(`${key}_0`) || null;
      }
      if (fallbackKey && manifest.sprites[fallbackKey]) {
        return cache.get(`${fallbackKey}_${f}`) || cache.get(`${fallbackKey}_0`) || null;
      }
      if (fallbackKey) {
        return cache.get(`${fallbackKey}_${f}`) || cache.get(`${fallbackKey}_0`) || null;
      }
      return cache.get(`${key}_${f}`) || cache.get(`${key}_0`) || cache.get(key) || null;
    },
    hasAtlasSprite(key) {
      return Boolean(manifest?.sprites?.[key]);
    },
    getTile(kind, biome, variant = 0, tileW = 40, tileH = 20) {
      const k = `${kind}_${biome}_${variant}_${tileW}x${tileH}`;
      if (tileCache.has(k)) return tileCache.get(k);
      let c = null;
      if (kind === 'wall') c = createCleanWallTile(biome, variant, tileW, tileH);
      else if (kind === 'water') c = createCleanWaterTile(variant, tileW, tileH);
      else if (kind === 'exit') c = createCleanExitTile(tileW, tileH);
      else c = createCleanFloorTile(biome, variant, tileW, tileH);
      tileCache.set(k, c);
      return c;
    },
    getPortraitDataUrl(key) {
      const c = cache.get(`portrait_${key}`);
      return c ? c.toDataURL('image/png') : '';
    },
    isAtlasLoaded() {
      return atlasLoaded;
    },
    getManifest() {
      return manifest;
    }
  };
}
