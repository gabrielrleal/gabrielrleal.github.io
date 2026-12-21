// Tallgarden — SpriteAtlas 1-Bit Expansível (carrega ./assets/atlas.json + atlas.png com fallback procedural 80/20 limpo)

export const BAYER_4X4 = Object.freeze([
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
]);

/**
 * Normaliza e valida um manifesto de atlas (`atlas.json`) de forma pura (testável em Node).
 */
export function normalizeAtlasManifest(raw) {
  if (!raw || typeof raw !== 'object') {
    return { version: 1, image: './atlas.png', sprites: {} };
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
    version: Number(raw.version) || 1,
    image: typeof raw.image === 'string' && raw.image.trim() ? raw.image.trim() : './atlas.png',
    sprites
  };
}

/**
 * Resolve o retângulo de recorte de um frame específico no atlas (puro, testável em Node).
 */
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

/**
 * Desenha losango isométrico limpo seguindo a regra 80/20:
 * interior 100% #000000 com borda/juntas esparsas em #FFFFFF (<= 14% branco, zero chuvisco!).
 */
function drawCleanIsoDiamond(ctx, tileW, tileH, oy = 0, borderMode = 'sparse') {
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  for (let y = 0; y < tileH; y += 1) {
    const dy = y < halfH ? y + 0.5 : tileH - 1 - y + 0.5;
    const span = Math.max(1, Math.round((dy / halfH) * halfW));
    const xStart = Math.round(halfW - span);
    const xEnd = Math.round(halfW + span - 1);
    for (let x = xStart; x <= xEnd; x += 1) {
      const isEdge = x === xStart || x === xEnd || y === 0 || y === tileH - 1;
      if (isEdge) {
        if (borderMode === 'solid') {
          ctx.fillStyle = '#FFFFFF';
        } else {
          // Borda pontilhada sutil para juntas de piso (~88% do tile permanece #000000)
          ctx.fillStyle = ((x + y) % 2 === 0) ? '#FFFFFF' : '#000000';
        }
      } else {
        ctx.fillStyle = '#000000';
      }
      ctx.fillRect(x, oy + y, 1, 1);
    }
  }
}

export function createCleanFloorTile(biome, variant = 0, tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  drawCleanIsoDiamond(ctx, tileW, tileH, 0, 'sparse');

  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);
  ctx.fillStyle = '#FFFFFF';

  if (biome === 'interior') {
    // Junta limpa de tábua (2 pequenos traços internos)
    if (variant % 2 === 0) {
      ctx.fillRect(cx - 5, cy - 1, 4, 1);
      ctx.fillRect(cx + 2, cy + 1, 4, 1);
    } else {
      ctx.fillRect(cx - 3, cy, 6, 1);
    }
  } else if (biome === 'cais') {
    // Prancha de píer com 2 pregos discretos
    ctx.fillRect(cx - 6, cy, 2, 1);
    ctx.fillRect(cx + 5, cy, 2, 1);
    if (variant % 2 === 1) ctx.fillRect(cx - 1, cy - 2, 2, 1);
  } else {
    // Ruínas: pequena fissura limpa na laje preta
    if (variant % 2 === 0) {
      ctx.fillRect(cx - 2, cy - 1, 3, 1);
      ctx.fillRect(cx + 1, cy, 1, 2);
    }
  }
  return canvas;
}

export function createCleanWaterTile(frame = 0, tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  drawCleanIsoDiamond(ctx, tileW, tileH, 0, 'sparse');
  // Ondas limpas sobre água 100% preta
  ctx.fillStyle = '#FFFFFF';
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);
  const shift = frame % 2 === 0 ? -2 : 2;
  ctx.fillRect(cx - 6 + shift, cy - 2, 5, 1);
  ctx.fillRect(cx + 1 - shift, cy + 2, 5, 1);
  return canvas;
}

export function createCleanExitTile(tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  drawCleanIsoDiamond(ctx, tileW, tileH, 0, 'solid');
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';
  ctx.strokeRect(cx - 5.5, cy - 2.5, 11, 5);
  ctx.fillRect(cx - 2, cy - 1, 4, 2);
  return canvas;
}

export function createCleanWallTile(biome, tileW = 40, tileH = 20) {
  const wallH = Math.round(tileH * 1.1);
  const { canvas, ctx } = makeCanvas(tileW, tileH + wallH);
  const halfW = Math.floor(tileW / 2);
  const halfH = Math.floor(tileH / 2);

  // Corpo preto sólido para bloquear fundo
  for (let x = 0; x < tileW; x += 1) {
    const topY = x < halfW
      ? halfH + Math.floor((x / halfW) * halfH)
      : tileH - 1 - Math.floor(((x - halfW) / halfW) * halfH);
    ctx.fillStyle = '#000000';
    ctx.fillRect(x, topY, 1, wallH);
    // Arestas arquitetônicas limpas em branco
    if (x === 0 || x === halfW || x === tileW - 1) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, topY, 1, wallH);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, topY + wallH - 1, 1, 1);
      if (biome === 'ruinas' && x % 8 === 0) {
        ctx.fillRect(x, topY + Math.floor(wallH / 2), 3, 1);
      } else if (biome === 'interior' && x === Math.floor(tileW * 0.75)) {
        ctx.fillRect(x, topY + 2, 1, wallH - 4);
      }
    }
  }
  drawCleanIsoDiamond(ctx, tileW, tileH, 0, 'solid');
  return canvas;
}

function drawPixelMatrixWithOutline(ctx, matrix, ox, oy, scale = 1) {
  const h = matrix.length;
  const w = matrix[0].length;
  // 1) Contorno externo preto sólido de 2px
  ctx.fillStyle = '#000000';
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (matrix[y][x] === '.') continue;
      ctx.fillRect(ox + x * scale - 2, oy + y * scale - 2, scale + 4, scale + 4);
    }
  }
  // 2) Pixels brancos e detalhes internos pretos
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ch = matrix[y][x];
      if (ch === '#') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      } else if (ch === 'B') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      }
    }
  }
}

const CHAR_TEMPLATES = {
  hero_guerreiro: [
    '....####....',
    '...######...',
    '...#BBBB#...',
    '...######...',
    '..########..',
    '.##B####B##.',
    '.#B######B#.',
    '..########..',
    '...##BB##...',
    '...##..##...',
    '..###..###..'
  ],
  hero_ladra: [
    '...######...',
    '..########..',
    '..##BBBB##..',
    '..##B##B##..',
    '...######...',
    '..###BB###..',
    '.###B##B###.',
    '..########..',
    '...##BB##...',
    '...##..##...',
    '..##....##..'
  ],
  hero_mago: [
    '.....##.....',
    '....####....',
    '...######...',
    '.##########.',
    '...##BB##...',
    '...######...',
    '..###BB###..',
    '.###B##B###.',
    '..########..',
    '..##B##B##..',
    '..########..'
  ],
  hero_clerigo: [
    '....####....',
    '...######...',
    '...##BB##...',
    '...######...',
    '..###BB###..',
    '.###B##B###.',
    '.####BB####.',
    '..###BB###..',
    '..########..',
    '...##BB##...',
    '...##..##...'
  ],
  npc_estalajadeiro: [
    '....####....',
    '...######...',
    '...##BB##...',
    '...######...',
    '..###BB###..',
    '..########..',
    '..###BB###..',
    '..########..',
    '...######...',
    '...##..##...',
    '..###..###..'
  ],
  npc_guarda: [
    '....####..#.',
    '...######.#.',
    '..###BB####.',
    '...######.#.',
    '..########..',
    '.#B######B#.',
    '.#B##BB##B#.',
    '..########..',
    '...##BB##...',
    '...##..##...',
    '..###..###..'
  ],
  npc_viajante: [
    '..########..',
    '.##########.',
    '...##BB##...',
    '...######...',
    '..###BB###..',
    '..########..',
    '..##B##B##..',
    '..########..',
    '...##..##...',
    '...##..##...',
    '..###..###..'
  ],
  npc_mercador: [
    '...######...',
    '..########..',
    '...##BB##...',
    '..########..',
    '.##########.',
    '.###B##B###.',
    '..########..',
    '..########..',
    '...##..##...',
    '..###..###..',
    '............'
  ],
  npc_fanatico: [
    '....####....',
    '...######...',
    '..##BBBB##..',
    '..##B##B##..',
    '..########..',
    '..###BB###..',
    '.####BB####.',
    '..########..',
    '..##B##B##..',
    '...##..##...',
    '..###..###..'
  ],
  npc_estivador: [
    '...######...',
    '..########..',
    '...##BB##...',
    '..########..',
    '.###B##B###.',
    '.##########.',
    '..###BB###..',
    '..########..',
    '...##..##...',
    '..###..###..',
    '............'
  ]
};

function wrapSprite(canvas, anchorX, anchorY, source = 'procedural') {
  canvas._anchorX = anchorX;
  canvas._anchorY = anchorY;
  canvas._source = source;
  return canvas;
}

function createFallbackCharacter(key, frame = 0) {
  const { canvas, ctx } = makeCanvas(20, 22);
  const mat = CHAR_TEMPLATES[key] || CHAR_TEMPLATES.npc_viajante;
  const bob = frame % 2 === 1 ? -1 : 0;
  drawPixelMatrixWithOutline(ctx, mat, 4, 5 + bob, 1);
  return wrapSprite(canvas, 10, 20);
}

function createPortraitFromSprite(spriteCanvas) {
  const { canvas, ctx } = makeCanvas(24, 24);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 24, 24);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 23, 23);
  if (spriteCanvas) {
    const dx = Math.round((24 - spriteCanvas.width) / 2);
    const dy = Math.round((24 - spriteCanvas.height) / 2);
    ctx.drawImage(spriteCanvas, dx, dy);
  }
  return canvas;
}

function createFallbackProp(key, frame = 0) {
  const { canvas, ctx } = makeCanvas(24, 24);
  // Contorno externo preto sólido garantido em todo fallback
  ctx.fillStyle = '#000000';
  if (key === 'prop_barril' || key === 'prop_tonel') {
    ctx.fillRect(5, 6, 14, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(7, 8, 10, 12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(7, 11, 10, 1);
    ctx.fillRect(7, 16, 10, 1);
  } else if (key === 'prop_mesa' || key === 'prop_balcao') {
    const w = key === 'prop_balcao' ? 20 : 16;
    const ox = Math.floor((24 - w) / 2);
    ctx.fillRect(ox - 1, 8, w + 2, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(ox + 1, 10, w - 2, 5);
    ctx.fillRect(ox + 2, 16, 2, 4);
    ctx.fillRect(ox + w - 4, 16, 2, 4);
  } else if (key === 'prop_cadeira') {
    ctx.fillRect(7, 7, 10, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(9, 9, 6, 4);
    ctx.fillRect(9, 14, 6, 2);
    ctx.fillRect(9, 16, 1, 4);
    ctx.fillRect(14, 16, 1, 4);
  } else if (key === 'prop_caixote') {
    ctx.fillRect(4, 6, 16, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(6, 8, 12, 12);
    ctx.fillStyle = '#000000';
    for (let i = 0; i < 10; i += 1) {
      ctx.fillRect(7 + i, 9 + i, 1, 1);
      ctx.fillRect(16 - i, 9 + i, 1, 1);
    }
  } else if (key === 'prop_lareira' || key === 'prop_tocha' || key === 'prop_poste') {
    ctx.fillRect(5, 3, 14, 19);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(7, 5, 10, 15);
    ctx.fillStyle = '#000000';
    ctx.fillRect(9, 10, 6, 9);
    ctx.fillStyle = '#FFFFFF';
    const f = frame % 2;
    ctx.fillRect(11, 12 - f, 2, 6 + f);
    ctx.fillRect(10 + f, 14, 4, 4);
  } else if (key === 'prop_pilar' || key === 'prop_altar') {
    ctx.fillRect(5, 3, 14, 19);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(7, 5, 10, 15);
    ctx.fillStyle = '#000000';
    ctx.fillRect(10, 8, 1, 8);
    ctx.fillRect(13, 8, 1, 8);
  } else if (key === 'prop_porta' || key === 'prop_barco' || key === 'prop_escada') {
    ctx.fillRect(4, 2, 16, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(6, 4, 12, 16);
    ctx.fillStyle = '#000000';
    ctx.fillRect(8, 6, 8, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(13, 11, 2, 2);
  } else {
    ctx.fillRect(3, 13, 18, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(5, 15, 5, 2);
    ctx.fillRect(12, 14, 6, 2);
    ctx.fillRect(8, 18, 7, 2);
  }
  return wrapSprite(canvas, 12, 20);
}

function createFallbackFx(key, frame = 0) {
  const { canvas, ctx } = makeCanvas(14, 14);
  ctx.fillStyle = '#000000';
  if (key === 'fx_fogo') {
    ctx.fillRect(2, 1, 10, 12);
    ctx.fillStyle = '#FFFFFF';
    const shift = frame % 2;
    ctx.fillRect(6, 3 + shift, 2, 7 - shift);
    ctx.fillRect(4, 6, 6, 5);
    ctx.fillStyle = '#000000';
    ctx.fillRect(6, 8, 2, 2);
  } else if (key === 'fx_poca') {
    ctx.fillRect(1, 6, 12, 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(3, 8, 8, 2);
  } else {
    ctx.fillRect(2, 2, 10, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(4, 4, 6, 6);
  }
  return wrapSprite(canvas, 7, 12);
}

function createFallbackIcon(key) {
  const { canvas, ctx } = makeCanvas(11, 11);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 11, 11);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(1, 1, 9, 9);
  ctx.fillStyle = '#000000';
  if (key === 'icon_alerta') {
    ctx.fillRect(5, 2, 1, 4);
    ctx.fillRect(5, 8, 1, 1);
  } else if (key === 'icon_fala') {
    ctx.fillRect(3, 5, 1, 1);
    ctx.fillRect(5, 5, 1, 1);
    ctx.fillRect(7, 5, 1, 1);
  } else if (key === 'icon_oculto') {
    ctx.fillRect(4, 2, 3, 1);
    ctx.fillRect(6, 3, 1, 2);
    ctx.fillRect(5, 5, 1, 1);
    ctx.fillRect(5, 8, 1, 1);
  } else {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(3 + i, 3 + i, 1, 1);
      ctx.fillRect(7 - i, 3 + i, 1, 1);
    }
  }
  return wrapSprite(canvas, 0, 0);
}

/**
 * Halo de luz Bayer 4x4 CORRIGIDO para TV:
 * - Interior (0..70% do raio): recorte 100% sólido (ZERO chuvisco sobre chão e personagens!).
 * - Borda de transição (70%..100% do raio): gradiente Bayer 4x4 suave.
 */
function createCleanHaloSprite(radius) {
  const size = radius * 2;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#000000';
  const innerCleanRatio = 0.70;

  for (let y = 0; y < size; y += 1) {
    const dy = y - radius + 0.5;
    const row = BAYER_4X4[y & 3];
    for (let x = 0; x < size; x += 1) {
      const dx = x - radius + 0.5;
      const distNorm = Math.sqrt(dx * dx + dy * dy) / radius;
      if (distNorm >= 1) continue;
      if (distNorm <= innerCleanRatio) {
        // 100% limpo no interior do halo
        ctx.fillRect(x, y, 1, 1);
      } else {
        // Dithering Bayer 4x4 apenas no anel externo de transição
        const rimT = 1 - (distNorm - innerCleanRatio) / (1 - innerCleanRatio);
        const threshold = Math.floor(rimT * 16);
        if (row[x & 3] < threshold) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  return canvas;
}

export function createSpriteAtlas(options = {}) {
  const cache = new Map();
  const tileCache = new Map();
  let manifest = { version: 1, image: './atlas.png', sprites: {} };
  let atlasLoaded = false;

  // Popula fallbacks procedurais limpos imediatamente (boot instantâneo 0ms)
  const propKeys = [
    'prop_balcao', 'prop_lareira', 'prop_mesa', 'prop_cadeira', 'prop_barril', 'prop_porta',
    'prop_caixote', 'prop_tonel', 'prop_poste', 'prop_barco',
    'prop_pilar', 'prop_altar', 'prop_tocha', 'prop_escada', 'prop_quebrado'
  ];
  for (const key of propKeys) {
    cache.set(`${key}_0`, createFallbackProp(key, 0));
    cache.set(`${key}_1`, createFallbackProp(key, 1));
  }

  for (const key of Object.keys(CHAR_TEMPLATES)) {
    const f0 = createFallbackCharacter(key, 0);
    const f1 = createFallbackCharacter(key, 1);
    cache.set(`${key}_0`, f0);
    cache.set(`${key}_1`, f1);
    cache.set(`portrait_${key}`, createPortraitFromSprite(f0));
  }

  cache.set('fx_fogo_0', createFallbackFx('fx_fogo', 0));
  cache.set('fx_fogo_1', createFallbackFx('fx_fogo', 1));
  cache.set('fx_poca_0', createFallbackFx('fx_poca', 0));
  cache.set('fx_fumaca_0', createFallbackFx('fx_fumaca', 0));
  cache.set('icon_alerta_0', createFallbackIcon('icon_alerta'));
  cache.set('icon_fala_0', createFallbackIcon('icon_fala'));
  cache.set('icon_oculto_0', createFallbackIcon('icon_oculto'));
  cache.set('icon_tabu_0', createFallbackIcon('icon_tabu'));

  // Halos limpos no centro + Bayer apenas na transição
  cache.set('halo_large', createCleanHaloSprite(86));
  cache.set('halo_small', createCleanHaloSprite(56));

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
        cache.set(`portrait_${key}`, createPortraitFromSprite(cache.get(`${key}_0`)));
      }
    }
    atlasLoaded = true;
    if (typeof options.onReady === 'function') {
      options.onReady();
    }
  }

  // Carrega ./assets/atlas.json + ./assets/atlas.png de forma resiliente (zero CDN, zero erro 404 ruidoso)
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
        img.onerror = () => {
          // Mantém fallback procedural limpo silenciosamente
        };
        img.src = imgUrl;
      })
      .catch(() => {
        // Mantém fallback procedural limpo silenciosamente
      });
  }

  return {
    get(key, frame = 0, fallbackKey = null) {
      const f = frame % 2;
      if (manifest.sprites[key]) {
        return cache.get(`${key}_${f}`) || cache.get(`${key}_0`) || null;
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
      if (kind === 'wall') c = createCleanWallTile(biome, tileW, tileH);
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
