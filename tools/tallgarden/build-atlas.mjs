#!/usr/bin/env node
/**
 * Tallgarden v2 — Empacotador do Atlas Piloto Top-Down Oblíquo 3/4 (16x16 px, Zero dependências npm)
 *
 * Extrai ~70 sprites CC0 curados do Kenney 1-Bit Pack (16x16 nativos em tools/tallgarden/raw-assets/)
 * e soma ~34 sprites/overlays/carimbos 16x16 autorais de Realismo Mágico na paleta Noir Tabletop (21 cores),
 * preparando as 2 camadas leves:
 *   1. Cenário: Superfície (mesa/balcão/prateleira/altar) + 1 Carimbo (stamp_*)
 *   2. Habitantes/Identidades: Silhueta Base + 1 Adorno/Aura (adorn_* / aura_*) + Tint de Material Poético
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'tools/tallgarden/raw-assets');
const OUT_DIR = path.join(ROOT, 'games/tallgarden/assets');
const OUT_PNG = path.join(OUT_DIR, 'atlas.png');
const OUT_JSON = path.join(OUT_DIR, 'atlas.json');

export const NOIR_PALETTE = Object.freeze([
  [0, 0, 0, 0],         // 0: Transparente
  [9, 11, 16, 255],     // 1: #090b10 (Contorno Noir Ink)
  [34, 41, 54, 255],    // 2: #222936 (Sombra Ardósia)
  [82, 95, 118, 255],   // 3: #525f76 (Pedra Média)
  [142, 157, 181, 255], // 4: #8e9db5 (Pedra Clara / Aço)
  [242, 239, 233, 255], // 5: #f2efe9 (Marfim / Brilho)
  [89, 52, 30, 255],    // 6: #59341e (Carvalho Escuro)
  [153, 93, 54, 255],   // 7: #995d36 (Madeira Taverna)
  [207, 142, 85, 255],  // 8: #cf8e55 (Madeira Clara / Corda)
  [168, 32, 44, 255],   // 9: #a8202c (Carmim Escuro)
  [235, 77, 75, 255],   // 10: #eb4d4b (Vermelho Alerta / Chama)
  [240, 138, 36, 255],  // 11: #f08a24 (Âmbar / Fogo / Álcool)
  [247, 201, 72, 255],  // 12: #f7c948 (Ouro Relíquia / Luz)
  [27, 73, 101, 255],   // 13: #1b4965 (Azul Marítimo Profundo)
  [63, 167, 214, 255],  // 14: #3fa7d6 (Azul Água / Líquido)
  [140, 232, 255, 255], // 15: #8ce8ff (Ciano Brilhante / Vidro)
  [30, 111, 80, 255],   // 16: #1e6f50 (Esmeralda Sombra)
  [72, 199, 142, 255],  // 17: #48c78e (Esmeralda Cura / Saída Aberta)
  [106, 44, 112, 255],  // 18: #6a2c70 (Ameixa Arcana)
  [184, 107, 255, 255], // 19: #b86bff (Violeta Segredo / Memória)
  [230, 184, 156, 255]  // 20: #e6b89c (Pergaminho / Pele)
]);

const CHAR_MAP = {
  '.': 0,
  K: 1, s: 2, S: 3, L: 4, W: 5,
  w: 6, o: 7, O: 8,
  r: 9, R: 10, A: 11, G: 12,
  b: 13, B: 14, C: 15,
  e: 16, E: 17,
  p: 18, V: 19, P: 20
};

// ============================================================================
// PNG Decoder & Indexed Encoder (apenas node:zlib)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i += 1) {
    if (buffer[i] !== sig[i]) throw new Error('Assinatura PNG inválida');
  }

  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  let plte = null, trns = null;
  const idats = [];

  while (pos < buffer.length) {
    const len = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
  }

  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`PNG colorType não suportado: ${colorType}`);

  const bitsPerPixel = channels * bitDepth;
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const inflated = zlib.inflateSync(Buffer.concat(idats));

  const rgba = new Uint8Array(width * height * 4);
  const prevLine = new Uint8Array(stride);
  let offset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[offset++];
    const line = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) {
      const raw = inflated[offset + i];
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prevLine[i];
      const c = i >= bpp ? prevLine[i - bpp] : 0;
      if (filter === 0) line[i] = raw;
      else if (filter === 1) line[i] = (raw + a) & 0xff;
      else if (filter === 2) line[i] = (raw + b) & 0xff;
      else if (filter === 3) line[i] = (raw + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) line[i] = (raw + paethPredictor(a, b, c)) & 0xff;
    }
    offset += stride;
    prevLine.set(line);

    const readSample = (x, ch = 0) => {
      if (bitDepth === 8) return line[x * channels + ch];
      const bitIndex = (x * channels + ch) * bitDepth;
      const byteIdx = bitIndex >> 3;
      const shift = 8 - bitDepth - (bitIndex & 7);
      return (line[byteIdx] >> shift) & ((1 << bitDepth) - 1);
    };

    for (let x = 0; x < width; x += 1) {
      const dst = (y * width + x) * 4;
      if (colorType === 6) {
        rgba[dst] = readSample(x, 0);
        rgba[dst + 1] = readSample(x, 1);
        rgba[dst + 2] = readSample(x, 2);
        rgba[dst + 3] = readSample(x, 3);
      } else if (colorType === 3) {
        const idx = readSample(x, 0);
        const pOff = idx * 3;
        rgba[dst] = plte ? plte[pOff] : 0;
        rgba[dst + 1] = plte ? plte[pOff + 1] : 0;
        rgba[dst + 2] = plte ? plte[pOff + 2] : 0;
        rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else {
        const v = readSample(x, 0);
        rgba[dst] = v;
        rgba[dst + 1] = v;
        rgba[dst + 2] = v;
        rgba[dst + 3] = colorType === 4 ? readSample(x, 1) : 255;
      }
    }
  }
  return { width, height, rgba };
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

export function encodeNoirIndexedPng(grid) {
  const height = grid.length;
  const width = grid[0].length;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 3;

  const plte = Buffer.alloc(NOIR_PALETTE.length * 3);
  const trns = Buffer.alloc(NOIR_PALETTE.length);
  for (let i = 0; i < NOIR_PALETTE.length; i += 1) {
    plte[i * 3] = NOIR_PALETTE[i][0];
    plte[i * 3 + 1] = NOIR_PALETTE[i][1];
    plte[i * 3 + 2] = NOIR_PALETTE[i][2];
    trns[i] = NOIR_PALETTE[i][3];
  }

  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * (width + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < width; x += 1) {
      raw[rowOff + 1 + x] = grid[y][x] & 0xff;
    }
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('PLTE', plte),
    makeChunk('tRNS', trns),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

// ============================================================================
// Utilitários de Contorno 1px #090b10 em Grid 16x16 Top-Down 3/4
// ============================================================================

export function applySilhouetteOutlineAndFillCavities(srcGrid, outlinePx = 1, fillCavities = false) {
  const h = srcGrid.length;
  const w = srcGrid[0].length;
  const grid = srcGrid.map(r => Uint8Array.from(r));

  if (fillCavities) {
    const ext = Array.from({ length: h }, () => new Uint8Array(w));
    const q = [];
    for (let x = 0; x < w; x += 1) {
      if (grid[0][x] === 0) { ext[0][x] = 1; q.push([x, 0]); }
      if (grid[h - 1][x] === 0) { ext[h - 1][x] = 1; q.push([x, h - 1]); }
    }
    for (let y = 1; y < h - 1; y += 1) {
      if (grid[y][0] === 0) { ext[y][0] = 1; q.push([0, y]); }
      if (grid[y][w - 1] === 0) { ext[y][w - 1] = 1; q.push([w - 1, y]); }
    }
    let head = 0;
    while (head < q.length) {
      const [cx, cy] = q[head++];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !ext[ny][nx] && grid[ny][nx] === 0) {
          ext[ny][nx] = 1;
          q.push([nx, ny]);
        }
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] === 0 && !ext[y][x]) grid[y][x] = 1;
      }
    }
  }

  if (outlinePx <= 0) return grid;
  const out = grid.map(r => Uint8Array.from(r));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (grid[y][x] !== 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && grid[ny][nx] > 1) {
          out[y][x] = 1;
          break;
        }
      }
    }
  }
  return out;
}

function extract1BitTile16(sheet, col, row, colorFn, opts = {}) {
  const ox = col * 16;
  const oy = row * 16;
  const raw = Array.from({ length: 16 }, () => new Uint8Array(16));

  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const p = ((oy + y) * sheet.width + (ox + x)) * 4;
      if (sheet.rgba[p + 3] >= 128) {
        raw[y][x] = colorFn(x, y);
      }
    }
  }
  return applySilhouetteOutlineAndFillCavities(
    raw,
    opts.outline ?? 1,
    opts.fillCavities ?? false
  );
}

function extractChar2Frames(sheet, col, row, theme) {
  const paint = (x, y) => {
    if (y <= 6 && x >= 4 && x <= 11) {
      return y <= 2 ? theme.headTop : theme.skin;
    }
    if (x <= 3 || x >= 12) return theme.accent;
    if (y >= 11) return theme.secondary;
    return theme.primary;
  };
  const base0 = extract1BitTile16(sheet, col, row, paint, { outline: 1, fillCavities: true });
  // Frame 1: respiro de 1px nos ombros mantendo os pés firmes na linha 14..15
  const raw1 = Array.from({ length: 16 }, () => new Uint8Array(16));
  for (let y = 1; y < 14; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (base0[y][x] > 1) raw1[y - 1][x] = base0[y][x];
    }
  }
  for (let y = 13; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (base0[y][x] > 1) raw1[y][x] = base0[y][x];
    }
  }
  const base1 = applySilhouetteOutlineAndFillCavities(raw1, 1, true);
  return [base0, base1];
}

function art16(rows, outline = 1, fillCav = false) {
  const h = rows.length;
  const w = rows[0].length;
  const grid = Array.from({ length: h }, (_, y) => {
    const arr = new Uint8Array(w);
    for (let x = 0; x < w; x += 1) {
      arr[x] = CHAR_MAP[rows[y][x]] || 0;
    }
    return arr;
  });
  return applySilhouetteOutlineAndFillCavities(grid, outline, fillCav);
}

function hstackFrames(frames) {
  const h = frames[0].length;
  const w = frames[0][0].length;
  const out = Array.from({ length: h }, () => new Uint8Array(w * frames.length));
  frames.forEach((f, idx) => {
    const ox = idx * w;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) out[y][ox + x] = f[y][x];
    }
  });
  return { grid: out, frameW: w, frameH: h, frames: frames.length };
}

function packSprites(entries, maxWidth = 288) {
  const pad = 1;
  let curX = pad, curY = pad, rowH = 0, usedW = 0;
  const placements = [];

  for (const entry of entries) {
    const h = entry.grid.length;
    const w = entry.grid[0].length;
    if (curX + w + pad > maxWidth) {
      curX = pad;
      curY += rowH + pad;
      rowH = 0;
    }
    placements.push({ ...entry, x: curX, y: curY, totalW: w, totalH: h });
    curX += w + pad;
    if (curX > usedW) usedW = curX;
    if (h > rowH) rowH = h;
  }

  const atlasW = Math.max(32, usedW);
  const atlasH = Math.max(32, curY + rowH + pad);
  const masterGrid = Array.from({ length: atlasH }, () => new Uint8Array(atlasW));
  const manifestSprites = {};

  for (const item of placements) {
    for (let y = 0; y < item.totalH; y += 1) {
      for (let x = 0; x < item.totalW; x += 1) {
        masterGrid[item.y + y][item.x + x] = item.grid[y][x];
      }
    }
    manifestSprites[item.key] = {
      x: item.x,
      y: item.y,
      w: item.frameW,
      h: item.frameH,
      frames: item.frames,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      layerRole: item.layerRole || 'base',
      source: item.source
    };
  }
  return { masterGrid, atlasW, atlasH, manifestSprites };
}

// ============================================================================
// Construção do Atlas Piloto Top-Down 3/4 (~102 Sprites 16x16)
// ============================================================================

export function buildAtlas() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sheetPath = path.join(RAW_DIR, '1-bit-pack/Tilesheet/monochrome-transparent_packed.png');
  if (!fs.existsSync(sheetPath)) {
    console.warn('[build-atlas] Pacote 1-bit-pack ausente em tools/tallgarden/raw-assets/. Mantendo atlas atual.');
    return { built: false };
  }

  const sheet = decodePng(fs.readFileSync(sheetPath));
  const entries = [];
  const push16 = (key, frames, layerRole = 'base', source = 'kenney:1-bit-pack-topdown', ax = 8, ay = 14) => {
    const stacked = hstackFrames(frames);
    entries.push({
      key,
      ...stacked,
      anchorX: ax,
      anchorY: ay,
      layerRole,
      source
    });
  };

  // --------------------------------------------------------------------------
  // 1. ELENCO E IDENTIDADES SURREAIS (24 silhuetas 16x16 com 2 frames)
  // --------------------------------------------------------------------------
  const charDefs = [
    // 4 arquétipos compatíveis + novas identidades do Draft
    { key: 'hero_guerreiro', col: 28, row: 0, theme: { headTop: 15, skin: 20, primary: 14, secondary: 4, accent: 12 } },
    { key: 'hero_ladra', col: 26, row: 3, theme: { headTop: 16, skin: 20, primary: 17, secondary: 16, accent: 5 } },
    { key: 'hero_mago', col: 24, row: 1, theme: { headTop: 19, skin: 20, primary: 19, secondary: 18, accent: 12 } },
    { key: 'hero_clerigo', col: 30, row: 1, theme: { headTop: 12, skin: 20, primary: 5, secondary: 12, accent: 12 } },

    { key: 'npc_estalajadeiro', col: 25, row: 3, theme: { headTop: 7, skin: 20, primary: 8, secondary: 6, accent: 5 } },
    { key: 'npc_guarda', col: 29, row: 0, theme: { headTop: 3, skin: 20, primary: 9, secondary: 2, accent: 4 } },
    { key: 'npc_viajante', col: 31, row: 1, theme: { headTop: 7, skin: 20, primary: 8, secondary: 6, accent: 12 } },
    { key: 'npc_mercador', col: 28, row: 3, theme: { headTop: 18, skin: 20, primary: 12, secondary: 7, accent: 8 } },
    { key: 'npc_fanatico', col: 24, row: 2, theme: { headTop: 9, skin: 20, primary: 10, secondary: 9, accent: 11 } },
    { key: 'npc_estivador', col: 27, row: 4, theme: { headTop: 8, skin: 20, primary: 13, secondary: 6, accent: 8 } },
    { key: 'npc_lider', col: 29, row: 3, theme: { headTop: 12, skin: 20, primary: 9, secondary: 18, accent: 12 } },

    // Elenco de Realismo Mágico (gatos da alfândega, fantasmas em aviso prévio, autômatos, fiscais, fungos!)
    { key: 'char_fiscal', col: 30, row: 3, theme: { headTop: 2, skin: 20, primary: 3, secondary: 2, accent: 12 } },
    { key: 'char_arquivista', col: 25, row: 4, theme: { headTop: 4, skin: 20, primary: 18, secondary: 2, accent: 20 } },
    { key: 'char_relojoeiro', col: 31, row: 3, theme: { headTop: 12, skin: 20, primary: 7, secondary: 6, accent: 15 } },
    { key: 'char_botanico', col: 26, row: 4, theme: { headTop: 17, skin: 20, primary: 16, secondary: 6, accent: 12 } },
    { key: 'char_marinheiro', col: 28, row: 4, theme: { headTop: 5, skin: 20, primary: 14, secondary: 13, accent: 8 } },
    { key: 'char_contrabandista', col: 29, row: 4, theme: { headTop: 6, skin: 20, primary: 7, secondary: 2, accent: 11 } },
    { key: 'npc_gato_fiscal', col: 30, row: 7, theme: { headTop: 11, skin: 8, primary: 8, secondary: 7, accent: 12 } },
    { key: 'char_gato', col: 31, row: 7, theme: { headTop: 4, skin: 5, primary: 4, secondary: 3, accent: 12 } },
    { key: 'npc_fantasma_aviso', col: 27, row: 8, theme: { headTop: 15, skin: 5, primary: 15, secondary: 14, accent: 5 } },
    { key: 'char_fantasma', col: 26, row: 9, theme: { headTop: 15, skin: 5, primary: 5, secondary: 14, accent: 19 } },
    { key: 'npc_fungo_pedagio', col: 20, row: 5, theme: { headTop: 10, skin: 5, primary: 20, secondary: 7, accent: 12 } },
    { key: 'npc_automato', col: 30, row: 6, theme: { headTop: 12, skin: 15, primary: 8, secondary: 7, accent: 15 } },
    { key: 'npc_corvo', col: 26, row: 7, theme: { headTop: 2, skin: 12, primary: 2, secondary: 3, accent: 12 } }
  ];

  for (const ch of charDefs) {
    push16(ch.key, extractChar2Frames(sheet, ch.col, ch.row, ch.theme), 'character');
  }

  // --------------------------------------------------------------------------
  // 2. CAMADA 2A — ADORNOS & AURAS DE PERSONAGEM (12 overlays 16x16)
  // --------------------------------------------------------------------------
  const adornments = {
    // Cabeça de Lampião acesa (substitui/cobre o topo da cabeça y=0..6!)
    adorn_lampiao: art16([
      '......SSSS......',
      '.....SGGGGS.....',
      '.....SGWWGS.....',
      '.....SGGGGS.....',
      '......SSSS......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    // Crachá oficial da Alfândega no peito
    adorn_cracha: art16([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........GGG....',
      '.........GWG....',
      '.........GGG....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    // Cartola burocrática alta
    adorn_cartola: art16([
      '.....ssssss.....',
      '.....ssssss.....',
      '.....ssGGss.....',
      '....ssssssss....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    // Guarda-chuva aberto sobre a cabeça (para chuva que só cai dentro de casa!)
    adorn_guardachuva: art16([
      '....BBBBBBBB....',
      '..BBBBCCCCBBBB..',
      '.BBBBBBBBBBBBBB.',
      '.......oo.......',
      '...........o....',
      '...........o....',
      '...........o....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    adorn_coroa_sal: art16([
      '....W..WW..W....',
      '....WW.WW.WW....',
      '....CCCCCCCC....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    adorn_pasta: art16([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '............oo..',
      '...........oooo.',
      '...........oGGo.',
      '...........oooo.',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    adorn_chaveiro: art16([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..GG............',
      '..G.G...........',
      '...G............',
      '...GG...........',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    adorn_aureola_aviso: art16([
      '....CCCCCCCC....',
      '...C........C...',
      '....CCCCCCCC....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 0),
    aura_nevoa: art16([
      '................',
      '..C..........C..',
      '................',
      '.............L..',
      '.L..............',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..L..........C..',
      '................',
      '....C......L....',
      '................',
      '................'
    ], 0),
    aura_esporos: art16([
      '....G......E....',
      '................',
      '.E............G.',
      '................',
      '................',
      '.............E..',
      '..G.............',
      '................',
      '................',
      '................',
      '.............G..',
      '.E..............',
      '................',
      '....G......E....',
      '................',
      '................'
    ], 0),
    aura_forasteiro: art16([
      '.V............V.',
      'V..............V',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      'V..............V',
      '.V............V.'
    ], 0),
    aura_fogo: art16([
      '.......R........',
      ' ..A.......R... '.slice(1, 17),
      '................',
      '.R............A.',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.A............R.',
      '................',
      '...R........A...',
      '................',
      '................'
    ], 0)
  };

  for (const [k, grid] of Object.entries(adornments)) {
    push16(k, [grid], 'overlay', 'tallgarden:adornments-16', 8, 14);
  }

  // --------------------------------------------------------------------------
  // 3. MOBÍLIA, PORTAS DE PENUMBRA, SAÍDAS E ESTRUTURAS TOP-DOWN 3/4 (16x16)
  // --------------------------------------------------------------------------
  const woodColor = (x, y) => (y < 5 ? 8 : y < 11 ? 7 : 6);
  const stoneColor = (x, y) => (y < 5 ? 4 : y < 11 ? 3 : 2);

  // Portas e Saídas
  push16('prop_porta', [extract1BitTile16(sheet, 3, 3, (x, y) => (x >= 10 && y >= 7 && y <= 9 ? 12 : woodColor(x, y)))]);
  push16('prop_porta_aberta', [extract1BitTile16(sheet, 4, 3, (x, y) => (x >= 5 && x <= 10 && y >= 4 ? 17 : woodColor(x, y)))]);
  push16('prop_porta_penumbra', [extract1BitTile16(sheet, 3, 3, (x, y) => (x >= 5 && x <= 10 && y >= 6 && y <= 10 ? 19 : x >= 10 && y >= 7 && y <= 9 ? 12 : woodColor(x, y)))]);
  push16('prop_escada', [extract1BitTile16(sheet, 2, 6, stoneColor)]);
  push16('prop_escada_aberta', [extract1BitTile16(sheet, 3, 6, (x, y) => (y <= 4 ? 17 : stoneColor(x, y)))]);

  push16('prop_barco', [art16([
    '................',
    '...........RR...',
    '....OOOOOOOOOO..',
    '..OOwwwwwwwwwwOO',
    '.OOwwOOwwwwOOwwO',
    '.OwwwwwwwwwwwwOO',
    '..OOoooooooooOO.',
    '....OOOOOOOOO...',
    '.....bbBBBBbb...',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16', 8, 9);

  push16('prop_barco_aberta', [art16([
    '................',
    '...........CC...',
    '....OOOOOOOOOO..',
    '..OOwwwwwwwwwwOO',
    '.OOwwEEwwwwEEwwO',
    '.OwwwwwwwwwwwwOO',
    '..OOoooooooooOO.',
    '....OOOOOOOOO...',
    '.....bbBBBBbb...',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16', 8, 9);

  // Superfícies (aceitam Carimbos da Camada 2B!)
  push16('prop_balcao', [art16([
    '................',
    '.OOOOOOOOOOOOOO.',
    '.OooooooooooooO.',
    '.OwwwwwwwwwwwwO.',
    '.oooooooooooooo.',
    '.owwwwoooowwwwo.',
    '.owwwwoooowwwwo.',
    '.owwwwoooowwwwo.',
    '.wwwwwwwwwwwwww.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'surface', 'tallgarden:topdown-16');

  push16('prop_mesa', [art16([
    '................',
    '................',
    '..OOOOOOOOOOOO..',
    '.OOooooooooooOO.',
    '.OooooooooooooO.',
    '.OooooooooooooO.',
    '.OOwwwwwwwwwwOO.',
    '..oww......wwo..',
    '..oww......wwo..',
    '..ww........ww..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'surface', 'tallgarden:topdown-16');

  push16('prop_escrivaninha', [extract1BitTile16(sheet, 2, 7, (x, y) => (y <= 5 ? 8 : y <= 10 ? 7 : 6))], 'surface');
  push16('prop_prateleira', [extract1BitTile16(sheet, 4, 6, (x, y) => (y % 4 === 2 ? 12 : woodColor(x, y)))], 'surface');
  push16('prop_bancada', [extract1BitTile16(sheet, 5, 7, stoneColor)], 'surface');

  push16('prop_altar', [art16([
    '................',
    '...LLLLLLLLLL...',
    '..LSSGGGGGGSSL..',
    '..LSGrrrrrrGSL..',
    '..LSGrGGGGrGSL..',
    '..LSSrrrrrrSSL..',
    '..SSSSSSSSSSSS..',
    '...SSssrrssSS...',
    '...SSssrrssSS...',
    '..LLLssrrssLLL..',
    '.SSSSSSSSSSSSSS.',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'surface', 'tallgarden:topdown-16');

  // Móveis, Recipientes, Luzes e Flora Surreal
  push16('prop_cadeira', [extract1BitTile16(sheet, 10, 9, woodColor)]);
  push16('prop_cofre', [extract1BitTile16(sheet, 8, 6, (x, y) => (y >= 6 && y <= 8 && x >= 6 && x <= 9 ? 12 : stoneColor(x, y)))]);
  push16('prop_pilar', [extract1BitTile16(sheet, 22, 6, stoneColor)]);
  push16('prop_estatua', [extract1BitTile16(sheet, 20, 6, stoneColor)]);
  push16('prop_caldeirao', [extract1BitTile16(sheet, 4, 14, (x, y) => (y <= 5 ? 17 : 2))]);
  push16('prop_jaula', [extract1BitTile16(sheet, 5, 3, stoneColor)]);
  push16('prop_relogio_piso', [extract1BitTile16(sheet, 7, 9, (x, y) => (y >= 3 && y <= 6 && x >= 6 && x <= 9 ? 12 : woodColor(x, y)))]);
  push16('prop_fungo_gigante', [extract1BitTile16(sheet, 21, 5, (x, y) => (y <= 7 ? 19 : 20))]);
  push16('prop_arvore_sal', [extract1BitTile16(sheet, 3, 2, (x, y) => (y <= 9 ? 15 : 4))]);

  push16('prop_barril', [art16([
    '................',
    '....OOOOOOOO....',
    '...OOooooooOO...',
    '..OOooooooooOO..',
    '..RRRRRRRRRRRR..',
    '..oooooooooooo..',
    '..oooooooooooo..',
    '..RRRRRRRRRRRR..',
    '...wwwwwwwwww...',
    '....wwwwwwww....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  push16('prop_tonel', [art16([
    '................',
    '..OOOOO..OOOOO..',
    '.OOoooOOOOoooOO.',
    '.AAAAAooooAAAAA.',
    '.oooooAAAAooooo.',
    '..wwwwOOOOwwww..',
    '....OOooooOO....',
    '....AAAAAAAA....',
    '.....wwwwww.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  push16('prop_caixote', [art16([
    '................',
    '..OOOOOOOOOOOO..',
    '..OooooooooooO..',
    '..OoOOooooOOoO..',
    '..OoooOOOOoooO..',
    '..OoooOOOOoooO..',
    '..OoOOooooOOoO..',
    '..OwwwwwwwwwwO..',
    '..wwwwwwwwwwww..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  const fireplaceFrame = (c1, c2) => art16([
    '..wwwwwwwwwwww..',
    '.woooooooooooow.',
    '.wrrrrrrrrrrrrw.',
    '.wrrKKKKKKKKrrw.',
    '.wrrK' + c1 + 'GKKG' + c2 + 'Krrw.',
    '.wrrK' + c1 + 'GGGG' + c2 + 'Krrw.',
    '.wrrKAGGWGAKrrw.',
    '.wrrKwwOOwwKrrw.',
    '.wwwwwwwwwwwwww.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  push16('prop_lareira', [fireplaceFrame('R', 'A'), fireplaceFrame('A', 'R')], 'base', 'tallgarden:topdown-16');

  const postFrame = (c1, c2) => art16([
    '.....SSSSSS.....',
    '....S' + c2 + c1 + 'WW' + c1 + c2 + 'S....',
    '....S' + c2 + c1 + c1 + c1 + c1 + c2 + 'S....',
    '.....SSSSSS.....',
    '.......SL.......',
    '.......SL.......',
    '.......SL.......',
    '.......SL.......',
    '.......SL.......',
    '......SLLS......',
    '.....SSSSSS.....',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  push16('prop_poste', [postFrame('G', 'A'), postFrame('W', 'G')], 'base', 'tallgarden:topdown-16');

  const torchFrame = (c1, c2) => art16([
    '.......' + c1 + '........',
    '......' + c1 + c2 + c1 + '.......',
    '.....' + c2 + 'GWG' + c2 + '......',
    '......AGA.......',
    '......ooo.......',
    '......SSo.......',
    '.....SLLS.......',
    '......SS........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  push16('prop_tocha', [torchFrame('R', 'A'), torchFrame('A', 'G')], 'base', 'tallgarden:topdown-16');

  // Líquidos, Relíquias, Redes e Variações Quebradas (16x16)
  push16('prop_jarro', [extract1BitTile16(sheet, 41, 11, (x, y) => (y <= 4 ? 5 : 14))]);
  push16('prop_balde', [extract1BitTile16(sheet, 46, 3, (x, y) => (y <= 6 ? 15 : 7))]);
  push16('prop_pia', [extract1BitTile16(sheet, 6, 6, (x, y) => (y >= 5 && y <= 9 ? 15 : 4))]);
  push16('prop_frasco', [extract1BitTile16(sheet, 42, 11, (x, y) => (y <= 4 ? 8 : 17))]);
  push16('prop_calice', [extract1BitTile16(sheet, 39, 16, () => 12)]);
  push16('prop_chave', [extract1BitTile16(sheet, 38, 11, () => 12)]);
  push16('prop_diario', [extract1BitTile16(sheet, 45, 5, (x, y) => (x >= 11 ? 5 : 19))]);
  push16('prop_urna', [extract1BitTile16(sheet, 44, 4, (x, y) => (y === 8 ? 10 : 11))]);

  push16('prop_corda', [art16([
    '................',
    '.........SS.....',
    '........SGGS....',
    '...OOOO..SS.....',
    '..OOooOO.OOOO...',
    '..OoOOoOOooooO..',
    '...OOOO..OOOO...',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  push16('prop_redes', [art16([
    '................',
    '................',
    '...RR......RR...',
    '..ROOOOOOOOOOR..',
    '.OOoKKoOOoKKoOO.',
    '.OoKKoOOOOoKKoO.',
    '..wwwwwwwwwwww..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  const brokenWood = art16([
    '................',
    '................',
    '....OO....oo....',
    '..OOwwO..oOOo...',
    '...wwww..ww.....',
    '..oo..OOOO..ww..',
    '....wwwwwwww....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  push16('prop_quebrado', [brokenWood], 'base', 'tallgarden:topdown-16');
  push16('prop_caixote_quebrado', [brokenWood], 'base', 'tallgarden:topdown-16');
  push16('prop_barril_quebrado', [brokenWood], 'base', 'tallgarden:topdown-16');
  push16('prop_tonel_quebrado', [brokenWood], 'base', 'tallgarden:topdown-16');
  push16('prop_estatua_quebrado', [art16([
    '................',
    '................',
    '....LL....SS....',
    '..LLSS....SLL...',
    '...ssss..ss.....',
    '....SSSSSSSS....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'base', 'tallgarden:topdown-16');

  // --------------------------------------------------------------------------
  // 4. CAMADA 2B — CARIMBOS DE OBJETO SOBRE SUPERFÍCIES (10 stamps 16x16)
  // --------------------------------------------------------------------------
  const stamps = {
    stamp_cartas: art16([
      '................',
      '................',
      '.....WW..WW.....',
      '.....WR..WW.....',
      '.....WW..BW.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_vela: art16([
      '.......G........',
      '.......W........',
      '.......W........',
      '......GGG.......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_garrafa: art16([
      '......C.........',
      '.....CCC........',
      '.....BBB........',
      '.....BBB........',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_relogio: art16([
      '.....GGGG.......',
      '....GWWWWG......',
      '....GWKKWG......',
      '.....GGGG.......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_processo: art16([
      '................',
      '....PPPPPP......',
      '....PkkkkP..R...',
      '....PPPPPP.RRR..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ].map(r => r.replace(/k/g, 's')), 1),
    stamp_carimbo: art16([
      '........oo......',
      '........oo......',
      '.......RRRR.....',
      '.......RRRR.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_livro: art16([
      '................',
      '....VVVVVV......',
      '....VpGGpW......',
      '....VVVVWW......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_chave: art16([
      '................',
      '....GG..........',
      '....GGGGGG......',
      '........G.G.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_calice: art16([
      '.....GGGG.......',
      '.....GRRG.......',
      '......GG........',
      '.....GGGG.......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1),
    stamp_balanca: art16([
      '......GG........',
      '....GGGGGG......',
      '...G..GG..G.....',
      '..GGG.GG.GGG....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], 1)
  };

  for (const [k, grid] of Object.entries(stamps)) {
    push16(k, [grid], 'stamp', 'tallgarden:stamps-16', 8, 14);
  }

  // --------------------------------------------------------------------------
  // 5. ÍCONES E EFEITOS DE SUPERFÍCIE / PULSO
  // --------------------------------------------------------------------------
  push16('icon_alerta', [art16([
    '.RRRRRRR........',
    'RRRWWWRRR.......',
    'RRRWWWRRR.......',
    'RRRWWWRRR.......',
    'RRRRRRRRR.......',
    'RRRWWWRRR.......',
    '.RRRRRRR........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'icon', 'tallgarden:icons-16', 0, 0);

  push16('icon_oculto', [art16([
    '.VVVVVVV........',
    'VVWWWWWVV.......',
    'VVVV.WWVV.......',
    'VVV.WWVVV.......',
    'VVVVVVVVV.......',
    'VVV.WWVVV.......',
    '.VVVVVVV........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'icon', 'tallgarden:icons-16', 0, 0);

  push16('icon_fala', [art16([
    '.GGGGGGGG.......',
    'GGGGGGGGGG......',
    'GGKKGKKGGG......',
    'GGGGGGGGGG......',
    '.GGGGGGGG.......',
    '..GGG...........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'icon', 'tallgarden:icons-16', 0, 0);

  push16('icon_tabu', [art16([
    '.RRRRRRR........',
    'RWWWRWWWR.......',
    'RR.WWW.RR.......',
    'RWWWRWWWR.......',
    '.RRRRRRR........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'icon', 'tallgarden:icons-16', 0, 0);

  const fire0 = art16([
    '................',
    '.......R........',
    '......RAR.......',
    '.....RAGAR......',
    '....RAGGWAR.....',
    '.....AGGGA......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  const fire1 = art16([
    '................',
    '........R.......',
    '......RAAR......',
    '.....RAGGAR.....',
    '....RAGWWAR.....',
    '.....AGGGA......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1);
  push16('fx_fogo', [fire0, fire1], 'fx', 'tallgarden:fx-16', 8, 6);

  push16('fx_poca', [art16([
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....CCCCCCCC....',
    '..CCBBBBBBBBCC..',
    '..CBBWWBBBBBBC..',
    '...CCBBBBBBCC...',
    '.....bbbbbb.....',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'fx', 'tallgarden:fx-16', 8, 10);

  push16('fx_fumaca', [art16([
    '................',
    '.....LLLL.......',
    '...LLWWWWLL.....',
    '...LWWLLSSL.....',
    '....LSSSSL......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ], 1)], 'fx', 'tallgarden:fx-16', 8, 6);

  const { masterGrid, atlasW, atlasH, manifestSprites } = packSprites(entries, 288);
  const pngBuffer = encodeNoirIndexedPng(masterGrid);

  const manifest = {
    version: 3,
    projection: 'topdown-oblique-16x16',
    tileSize: 16,
    image: './atlas.png',
    width: atlasW,
    height: atlasH,
    style: 'noir-magical-realism-21',
    sprites: manifestSprites
  };

  fs.writeFileSync(OUT_PNG, pngBuffer);
  fs.writeFileSync(OUT_JSON, `${JSON.stringify(manifest)}\n`, 'utf8');

  return {
    built: true,
    spriteCount: Object.keys(manifestSprites).length,
    atlasW,
    atlasH,
    pngBytes: pngBuffer.length,
    jsonBytes: Buffer.byteLength(JSON.stringify(manifest))
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = buildAtlas();
  if (res.built) {
    console.log(
      `✔ Atlas Piloto Top-Down 16x16 gerado: ${res.spriteCount} sprites (${res.atlasW}x${res.atlasH}px) — ` +
      `atlas.png: ${(res.pngBytes / 1024).toFixed(2)} KB | atlas.json: ${(res.jsonBytes / 1024).toFixed(2)} KB`
    );
  }
}
