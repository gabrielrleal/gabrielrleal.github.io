// Tallgarden — SpriteAtlas Top-Down Oblíquo 3/4 (16x16 + Compositor 2 Camadas + Tint Poético + Mini-Atlas Hook)
import { POETIC_MATERIALS, TILE_SIZE } from './data.js';

export const BAYER_4X4 = Object.freeze([
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
]);

export function parseHexRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const n = parseInt(clean, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function normalizeAtlasManifest(raw) {
  if (!raw || typeof raw !== 'object') {
    return { version: 3, image: './atlas.png', sprites: {} };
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
    version: Number(raw.version) || 3,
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

function wrapSprite(canvas, anchorX, anchorY, source = 'procedural') {
  canvas._anchorX = anchorX;
  canvas._anchorY = anchorY;
  canvas._source = source;
  return canvas;
}

/**
 * Aplica pele poética em runtime preservando o contorno escuro (#090b10) para legibilidade máxima na TV.
 */
export function tintCanvasByMaterial(sourceCanvas, materialId = 'padrao') {
  const mat = POETIC_MATERIALS[materialId];
  if (!sourceCanvas || !mat || !mat.ramp || mat.tintAlpha <= 0) return sourceCanvas;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const [sR, sG, sB] = parseHexRgb(mat.ramp[0]);
  const [mR, mG, mB] = parseHexRgb(mat.ramp[1]);
  const [hR, hG, hB] = parseHexRgb(mat.ramp[2]);
  const alphaMix = mat.tintAlpha;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 20) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // Preserva contorno escuro quase preto para não perder contraste na TV
    if (r <= 26 && g <= 26 && b <= 28) continue;

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    let tR;
    let tG;
    let tB;
    if (lum < 0.5) {
      const k = lum * 2;
      tR = sR + (mR - sR) * k;
      tG = sG + (mG - sG) * k;
      tB = sB + (mB - sB) * k;
    } else {
      const k = (lum - 0.5) * 2;
      tR = mR + (hR - mR) * k;
      tG = mG + (hG - mG) * k;
      tB = mB + (hB - mB) * k;
    }

    data[i] = Math.round(r * (1 - alphaMix) + tR * alphaMix);
    data[i + 1] = Math.round(g * (1 - alphaMix) + tG * alphaMix);
    data[i + 2] = Math.round(b * (1 - alphaMix) + tB * alphaMix);
  }

  ctx.putImageData(imgData, 0, 0);
  return wrapSprite(canvas, sourceCanvas._anchorX ?? Math.round(w / 2), sourceCanvas._anchorY ?? (h - 2), sourceCanvas._source);
}

/**
 * Piso Top-Down Oblíquo 3/4 16x16 silencioso (regra 80/20 com 4 variações determinísticas).
 */
export function createTopDownFloorTile(biome, variant = 0, tileSize = TILE_SIZE) {
  const { canvas, ctx } = makeCanvas(tileSize, tileSize);
  const v = Math.abs(Math.floor(variant)) % 4;

  if (biome === 'interior') {
    const fills = ['#231610', '#261812', '#21150f', '#281a13'];
    ctx.fillStyle = fills[v];
    ctx.fillRect(0, 0, tileSize, tileSize);

    // Tábuas horizontais sutis de carvalho
    ctx.fillStyle = '#180f0a';
    ctx.fillRect(0, 5, tileSize, 1);
    ctx.fillRect(0, 11, tileSize, 1);
    const seamX = [4, 11, 7, 13][v];
    ctx.fillRect(seamX, 0, 1, 5);
    ctx.fillRect((seamX + 7) % tileSize, 6, 1, 5);
    ctx.fillRect((seamX + 3) % tileSize, 12, 1, 4);

    // Brilho quente discreto na madeira
    ctx.fillStyle = '#322017';
    ctx.fillRect((seamX + 2) % (tileSize - 3), 2, 3, 1);
    if (v === 1 || v === 3) ctx.fillRect((seamX + 1) % (tileSize - 3), 8, 3, 1);
  } else if (biome === 'cais') {
    const fills = ['#221811', '#251b13', '#1f1610', '#271d14'];
    ctx.fillStyle = fills[v];
    ctx.fillRect(0, 0, tileSize, tileSize);

    // Pranchas verticais/horizontais do deck portuário
    ctx.fillStyle = '#150f0a';
    ctx.fillRect(0, 4, tileSize, 1);
    ctx.fillRect(0, 9, tileSize, 1);
    ctx.fillRect(0, 14, tileSize, 1);
    const joint = [3, 9, 12, 6][v];
    ctx.fillRect(joint, 0, 1, 4);
    ctx.fillRect((joint + 6) % tileSize, 5, 1, 4);
    ctx.fillRect((joint + 2) % tileSize, 10, 1, 4);

    // Cravos metálicos discretos
    ctx.fillStyle = '#475264';
    ctx.fillRect((joint + 1) % tileSize, 2, 1, 1);
    if (v % 2 === 0) ctx.fillRect((joint + 7) % tileSize, 12, 1, 1);
  } else {
    // Ruínas: lajes de pedra escura silenciosas com rachaduras esparsas
    const fills = ['#161b24', '#181e28', '#141922', '#1a202b'];
    ctx.fillStyle = fills[v];
    ctx.fillRect(0, 0, tileSize, tileSize);

    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, tileSize, 1);
    ctx.fillRect(0, 0, 1, tileSize);
    if (v === 0) {
      ctx.fillRect(4, 6, 4, 1);
      ctx.fillRect(7, 7, 2, 1);
    } else if (v === 1) {
      ctx.fillRect(9, 4, 1, 4);
      ctx.fillRect(10, 8, 2, 1);
    } else if (v === 2) {
      ctx.fillStyle = '#232c3d';
      ctx.fillRect(3, 10, 4, 1);
    } else {
      ctx.fillStyle = '#183f31';
      ctx.fillRect(2, 12, 3, 2);
      ctx.fillRect(11, 3, 2, 1);
    }
  }
  return canvas;
}

/**
 * Parede Top-Down Oblíquo 3/4 16x16: coroamento superior (7px) + face frontal vertical (9px).
 */
export function createTopDownWallTile(biome, variant = 0, tileSize = TILE_SIZE) {
  const { canvas, ctx } = makeCanvas(tileSize, tileSize);
  const v = Math.abs(Math.floor(variant)) % 4;
  const topH = 7;

  const pal = {
    interior: { top: '#3c281d', edge: '#583b2a', face: '#2b1b13', dark: '#170e09', accent: '#6d4935' },
    cais: { top: '#432e20', edge: '#5e422e', face: '#2e1f15', dark: '#19100b', accent: '#b87d4b' },
    ruinas: { top: '#2b3445', edge: '#445169', face: '#1e2431', dark: '#10131a', accent: '#1a4536' }
  }[biome] || { top: '#3c281d', edge: '#583b2a', face: '#2b1b13', dark: '#170e09', accent: '#6d4935' };

  // Coroamento superior
  ctx.fillStyle = pal.top;
  ctx.fillRect(0, 0, tileSize, topH);
  ctx.fillStyle = pal.edge;
  ctx.fillRect(0, 0, tileSize, 1);
  ctx.fillRect(0, topH - 1, tileSize, 1);

  // Face frontal vertical 3/4
  ctx.fillStyle = pal.face;
  ctx.fillRect(0, topH, tileSize, tileSize - topH);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, tileSize - 1, tileSize, 1);

  if (biome === 'interior') {
    // Vigas verticais e lambri quente
    ctx.fillStyle = pal.dark;
    ctx.fillRect(2, topH, 2, tileSize - topH - 1);
    ctx.fillRect(12, topH, 2, tileSize - topH - 1);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(0, topH + 4, tileSize, 1);
    if (v === 3) {
      // Janela de taverna com vidro âmbar
      ctx.fillStyle = '#090b10';
      ctx.fillRect(5, topH + 1, 6, 6);
      ctx.fillStyle = '#cf8e55';
      ctx.fillRect(6, topH + 2, 4, 4);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(7, topH + 3, 2, 2);
    }
  } else if (biome === 'cais') {
    // Parede de galpão portuário com tábuas verticais e corda
    ctx.fillStyle = pal.dark;
    ctx.fillRect(4, topH, 1, tileSize - topH - 1);
    ctx.fillRect(10, topH, 1, tileSize - topH - 1);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(1, topH + 3, tileSize - 2, 1);
  } else {
    // Alvenaria de pedra gasta com blocos e musgo
    ctx.fillStyle = pal.dark;
    ctx.fillRect(0, topH + 4, tileSize, 1);
    ctx.fillRect(5 + v, topH, 1, 4);
    ctx.fillRect((11 + v) % tileSize, topH + 4, 1, tileSize - topH - 5);
    if (v === 2) {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(2, tileSize - 3, 4, 2);
    }
  }
  return canvas;
}

/**
 * Água Top-Down 16x16: quando `hasNorthPier` (variant >= 8), desenha face lateral escura + estacas do píer!
 */
export function createTopDownWaterTile(variant = 0, tileSize = TILE_SIZE) {
  const { canvas, ctx } = makeCanvas(tileSize, tileSize);
  const hasNorthPier = variant >= 8;
  const baseVar = variant % 8;
  const animFrame = baseVar & 1;
  const spatialVar = (baseVar >> 1) & 3;

  ctx.fillStyle = animFrame === 0 ? '#0a2033' : '#0c243a';
  ctx.fillRect(0, 0, tileSize, tileSize);

  let waterStartY = 0;
  if (hasNorthPier) {
    // Face lateral vertical escura do trapiche de madeira + 2 estacas mergulhando na água
    ctx.fillStyle = '#241710';
    ctx.fillRect(0, 0, tileSize, 4);
    ctx.fillStyle = '#140c08';
    ctx.fillRect(0, 3, tileSize, 1);
    ctx.fillStyle = '#472e1e';
    ctx.fillRect(3, 0, 2, 6);
    ctx.fillRect(11, 0, 2, 6);
    ctx.fillStyle = '#143957';
    ctx.fillRect(0, 4, tileSize, 1);
    waterStartY = 6;
  }

  // Marolinhas sutis variadas espacialmente por (x, y)
  const drift = animFrame === 0 ? 0 : 1;
  const wy = Math.max(waterStartY + 1, [4, 7, 10, 6][spatialVar]);
  const wx = [2, 6, 4, 8][spatialVar];
  ctx.fillStyle = '#1b5073';
  ctx.fillRect((wx + drift) % (tileSize - 4), wy, 4, 1);
  if (spatialVar === 0 || spatialVar === 2) {
    ctx.fillStyle = '#4fa3cc';
    ctx.fillRect((wx + 1 + drift) % (tileSize - 2), wy, 2, 1);
  }
  if (wy + 5 < tileSize - 1) {
    ctx.fillStyle = '#153e5c';
    ctx.fillRect((wx + 5 - drift + tileSize) % (tileSize - 3), wy + 4, 3, 1);
  }
  return canvas;
}

export function createTopDownExitTile(tileSize = TILE_SIZE) {
  const { canvas, ctx } = makeCanvas(tileSize, tileSize);
  ctx.fillStyle = '#152a22';
  ctx.fillRect(0, 0, tileSize, tileSize);
  ctx.strokeStyle = '#3b9e72';
  ctx.lineWidth = 1;
  ctx.strokeRect(1.5, 1.5, tileSize - 3, tileSize - 3);
  ctx.fillStyle = '#f7c948';
  ctx.fillRect(6, 7, 4, 2);
  return canvas;
}

function createFallbackToken(color = '#3fa7d6', frame = 0) {
  const { canvas, ctx } = makeCanvas(16, 16);
  const bob = frame % 2 === 1 ? -1 : 0;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(3, 2 + bob, 10, 12);
  ctx.fillStyle = color;
  ctx.fillRect(4, 7 + bob, 8, 6);
  ctx.fillStyle = '#e6b89c';
  ctx.fillRect(5, 3 + bob, 6, 4);
  return wrapSprite(canvas, 8, 14);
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
  const { canvas, ctx } = makeCanvas(16, 16);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(2, 3, 12, 11);
  ctx.fillStyle = key.includes('jarro') || key.includes('balde') || key.includes('pia')
    ? '#3fa7d6'
    : key.includes('calice') || key.includes('chave')
      ? '#f7c948'
      : key.includes('penumbra')
        ? '#b86bff'
        : '#995d36';
  ctx.fillRect(3, 4, 10, 9);
  return wrapSprite(canvas, 8, 14);
}

function createFallbackIcon(color, symbol) {
  const { canvas, ctx } = makeCanvas(12, 12);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 12, 12);
  ctx.fillStyle = color;
  ctx.fillRect(1, 1, 10, 10);
  ctx.fillStyle = symbol === '...' ? '#090b10' : '#f2efe9';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(symbol, 6, 9);
  return wrapSprite(canvas, 6, 10);
}

function createCleanHaloSprite(radius) {
  const size = radius * 2;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(radius, radius, radius * 0.35, radius, radius, radius);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.68, 'rgba(0,0,0,0.88)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function createWarmGlowSprite(radius) {
  const size = radius * 2;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(radius, radius, 2, radius, radius, radius);
  grad.addColorStop(0, 'rgba(247, 194, 82, 0.24)');
  grad.addColorStop(0.5, 'rgba(219, 128, 44, 0.09)');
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
  const composedCache = new Map();
  let manifest = { version: 3, image: './atlas.png', sprites: {} };
  let atlasLoaded = false;

  const propKeys = [
    'prop_balcao', 'prop_lareira', 'prop_mesa', 'prop_cadeira', 'prop_barril', 'prop_porta', 'prop_porta_aberta',
    'prop_porta_penumbra', 'prop_caixote', 'prop_tonel', 'prop_poste', 'prop_barco', 'prop_barco_aberta',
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

  cache.set('halo_large', createCleanHaloSprite(76));
  cache.set('halo_small', createCleanHaloSprite(46));
  cache.set('halo_warm', createWarmGlowSprite(48));

  function mergeLoadedAtlas(normManifest, img, isBase = false) {
    if (isBase) {
      manifest = normManifest;
      composedCache.clear();
    } else {
      manifest = {
        ...manifest,
        sprites: { ...manifest.sprites, ...normManifest.sprites }
      };
      composedCache.clear();
    }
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
    if (isBase) atlasLoaded = true;
    if (typeof options.onReady === 'function') options.onReady();
  }

  function loadManifestFromUrl(manifestUrl, isBase = false) {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return Promise.resolve(false);
    return fetch(manifestUrl)
      .then(res => (res.ok ? res.json() : null))
      .then(raw => {
        if (!raw) return false;
        const norm = normalizeAtlasManifest(raw);
        if (Object.keys(norm.sprites).length === 0) return false;
        const imgUrl = new URL(norm.image, manifestUrl).href;
        return new Promise(resolve => {
          const img = new Image();
          img.onload = () => {
            mergeLoadedAtlas(norm, img, isBase);
            resolve(true);
          };
          img.onerror = () => resolve(false);
          img.src = imgUrl;
        });
      })
      .catch(() => false);
  }

  if (options.autoLoad !== false) {
    const manifestUrl = options.manifestUrl || new URL('../assets/atlas.json', import.meta.url).href;
    loadManifestFromUrl(manifestUrl, true);
  }

  function getBase(key, frame = 0, fallbackKey = null) {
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
  }

  return {
    get: getBase,
    /**
     * Composição 2 Camadas (Base + Carimbo/Adorno) com Recoloração por Material Poético em cache O(1).
     */
    getComposed({ baseKey, frame = 0, fallbackKey = null, material = 'padrao', overlayKey = null, overlayYOffset = 0 } = {}) {
      const f = frame % 2;
      const matId = POETIC_MATERIALS[material] ? material : 'padrao';
      const ovKey = overlayKey && manifest.sprites[overlayKey] ? overlayKey : '';
      if (matId === 'padrao' && !ovKey) {
        return getBase(baseKey, f, fallbackKey);
      }
      const cacheKey = `${baseKey}|${f}|${fallbackKey || ''}|${matId}|${ovKey}|${overlayYOffset}`;
      if (composedCache.has(cacheKey)) return composedCache.get(cacheKey);

      const base = getBase(baseKey, f, fallbackKey);
      if (!base) return null;
      const tinted = matId !== 'padrao' ? tintCanvasByMaterial(base, matId) : base;

      if (!ovKey) {
        composedCache.set(cacheKey, tinted);
        return tinted;
      }

      const ov = getBase(ovKey, f);
      const { canvas, ctx } = makeCanvas(tinted.width, tinted.height);
      ctx.drawImage(tinted, 0, 0);
      if (ov) ctx.drawImage(ov, 0, overlayYOffset);
      const result = wrapSprite(canvas, tinted._anchorX ?? 8, tinted._anchorY ?? 14, tinted._source);
      composedCache.set(cacheKey, result);
      return result;
    },
    hasAtlasSprite(key) {
      return Boolean(manifest?.sprites?.[key]);
    },
    getTile(kind, biome, variant = 0, tileSize = TILE_SIZE) {
      const k = `${kind}_${biome}_${variant}_${tileSize}`;
      if (tileCache.has(k)) return tileCache.get(k);
      let c = null;
      if (kind === 'wall') c = createTopDownWallTile(biome, variant, tileSize);
      else if (kind === 'water') c = createTopDownWaterTile(variant, tileSize);
      else if (kind === 'exit') c = createTopDownExitTile(tileSize);
      else c = createTopDownFloorTile(biome, variant, tileSize);
      tileCache.set(k, c);
      return c;
    },
    loadMiniAtlas(manifestUrl) {
      return loadManifestFromUrl(manifestUrl, false);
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
