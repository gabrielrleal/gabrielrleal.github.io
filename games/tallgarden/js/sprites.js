// Tallgarden — SpriteAtlas Noir Tabletop Colorido (carrega ./assets/atlas.json + atlas.png com pisos/paredes/água por bioma)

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

export function createCleanFloorTile(biome, variant = 0, tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);

  if (biome === 'interior') {
    const fill = variant % 2 === 0 ? '#211712' : '#281c15';
    fillIsoDiamond(ctx, tileW, tileH, 0, fill, '#3c2a1f');
    ctx.fillStyle = '#4e3728';
    if (variant % 2 === 0) {
      ctx.fillRect(cx - 6, cy - 1, 5, 1);
      ctx.fillRect(cx + 2, cy + 1, 5, 1);
    } else {
      ctx.fillRect(cx - 4, cy, 8, 1);
    }
  } else if (biome === 'cais') {
    // Deck de madeira do píer (marrom madeira quente, totalmente distinto da água azul!)
    const fill = variant % 2 === 0 ? '#241b14' : '#2c2118';
    fillIsoDiamond(ctx, tileW, tileH, 0, fill, '#473627');
    ctx.fillStyle = '#5c4532';
    ctx.fillRect(cx - 7, cy - 1, 5, 1);
    ctx.fillRect(cx + 2, cy + 1, 5, 1);
    ctx.fillStyle = '#8e9db5';
    ctx.fillRect(cx - 8, cy, 1, 1);
    ctx.fillRect(cx + 7, cy, 1, 1);
  } else {
    // Ruínas: lajes de ardósia escura com musgo sutil
    const fill = variant % 2 === 0 ? '#171c26' : '#1d2330';
    fillIsoDiamond(ctx, tileW, tileH, 0, fill, '#323c4e');
    ctx.fillStyle = variant % 2 === 0 ? '#3f4b61' : '#1e6f50';
    ctx.fillRect(cx - 3, cy - 1, 3, 1);
    ctx.fillRect(cx + 1, cy, 2, 1);
  }
  return canvas;
}

/**
 * Tile de água do Cais: rebaixado 4px abaixo do nível do píer, com borda de madeira
 * do cais nas faces superiores e ondas azul-marinho / ciano animadas — impossível confundir com piso!
 */
export function createCleanWaterTile(frame = 0, tileW = 40, tileH = 20) {
  const drop = 4;
  const { canvas, ctx } = makeCanvas(tileW, tileH + drop);
  const halfW = Math.floor(tileW / 2);
  const halfH = Math.floor(tileH / 2);

  // Degrau vertical de madeira/pedra do cais acima da linha d'água
  for (let x = 1; x < tileW - 1; x += 1) {
    const topEdgeY = x < halfW
      ? halfH - Math.floor((x / halfW) * halfH)
      : Math.floor(((x - halfW) / halfW) * halfH);
    ctx.fillStyle = x < halfW ? '#4a2c1a' : '#362013';
    ctx.fillRect(x, topEdgeY, 1, drop + 1);
  }

  // Superfície da água azul profunda rebaixada em `drop` pixels
  const waterFill = frame % 2 === 0 ? '#0d2b45' : '#113554';
  fillIsoDiamond(ctx, tileW, tileH, drop, waterFill, '#1d5c87');

  // Espuma e ondas ciano animadas
  const cx = halfW;
  const cy = drop + halfH;
  const shift = frame % 2 === 0 ? -2 : 2;
  ctx.fillStyle = '#3fa7d6';
  ctx.fillRect(cx - 8 + shift, cy - 2, 7, 1);
  ctx.fillRect(cx + 1 - shift, cy + 2, 7, 1);
  ctx.fillStyle = '#8ce8ff';
  ctx.fillRect(cx - 5 + shift, cy - 2, 3, 1);
  ctx.fillRect(cx + 3 - shift, cy + 2, 3, 1);
  ctx.fillRect(cx - 1, cy, 3, 1);
  return canvas;
}

export function createCleanExitTile(tileW = 40, tileH = 20) {
  const { canvas, ctx } = makeCanvas(tileW, tileH);
  fillIsoDiamond(ctx, tileW, tileH, 0, '#142e28', '#48c78e');
  const cx = Math.floor(tileW / 2);
  const cy = Math.floor(tileH / 2);
  ctx.strokeStyle = '#f7c948';
  ctx.strokeRect(cx - 5.5, cy - 2.5, 11, 5);
  ctx.fillStyle = '#48c78e';
  ctx.fillRect(cx - 2, cy - 1, 4, 2);
  return canvas;
}

export function createCleanWallTile(biome, tileW = 40, tileH = 20) {
  const wallH = Math.round(tileH * 1.15);
  const { canvas, ctx } = makeCanvas(tileW, tileH + wallH);
  const halfW = Math.floor(tileW / 2);
  const halfH = Math.floor(tileH / 2);

  const styles = {
    interior: { left: '#2a1d17', right: '#3b281e', top: '#4d3527', edge: '#6e4c37', trim: '#8c6043' },
    cais: { left: '#1c2430', right: '#283344', top: '#354359', edge: '#52637d', trim: '#785032' },
    ruinas: { left: '#1b202b', right: '#272f3f', top: '#333d52', edge: '#586682', trim: '#11151d' }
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
    } else {
      ctx.fillStyle = '#090b10';
      ctx.fillRect(x, topY + wallH - 1, 1, 1);
      if (biome === 'interior') {
        // Vigas de madeira e rodapé de taverna
        if (x === Math.floor(tileW * 0.25) || x === Math.floor(tileW * 0.75)) {
          ctx.fillStyle = st.trim;
          ctx.fillRect(x, topY + 1, 1, wallH - 2);
        }
        ctx.fillStyle = st.edge;
        ctx.fillRect(x, topY + Math.floor(wallH * 0.62), 1, 1);
      } else if (biome === 'cais') {
        // Estacas portuárias
        if (x % 7 === 0) {
          ctx.fillStyle = st.trim;
          ctx.fillRect(x, topY + 2, 2, wallH - 3);
        }
      } else {
        // Fiadas de blocos de pedra nas ruínas
        ctx.fillStyle = st.trim;
        ctx.fillRect(x, topY + Math.floor(wallH * 0.48), 1, 1);
        if ((x + 3) % 9 === 0) {
          ctx.fillRect(x, topY + 2, 1, Math.floor(wallH * 0.46));
        }
      }
    }
  }

  fillIsoDiamond(ctx, tileW, tileH, 0, st.top, st.edge);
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
  const grad = ctx.createRadialGradient(radius, radius, radius * 0.45, radius, radius, radius);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.72, 'rgba(0,0,0,0.92)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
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

  cache.set('halo_large', createCleanHaloSprite(96));
  cache.set('halo_small', createCleanHaloSprite(62));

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
