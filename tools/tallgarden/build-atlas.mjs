#!/usr/bin/env node
/**
 * Tallgarden — Empacotador de Sprite Atlas Noir Tabletop Colorido (Zero dependências npm)
 *
 * Combina os pacotes CC0 da Kenney em `tools/tallgarden/raw-assets/`
 * (1-Bit Pack colorido + Isometric Miniature Dungeon) com miniaturas isométricas
 * artesanais na mesma paleta Noir Tabletop de 21 cores indexadas (PLTE + tRNS),
 * garantindo 100% de cobertura semântica (52/52 chaves) com contorno #090b10 de 2px.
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

// ============================================================================
// Paleta Noir Tabletop Unificada (21 entradas: 0 = transparente, 1..20 = cores)
// ============================================================================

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
  [140, 232, 255, 255], // 15: #8ce8ff (Ciano Brilhante / Água Benta)
  [30, 111, 80, 255],   // 16: #1e6f50 (Esmeralda Sombra)
  [72, 199, 142, 255],  // 17: #48c78e (Esmeralda Cura / Saída Aberta)
  [106, 44, 112, 255],  // 18: #6a2c70 (Ameixa Arcana)
  [184, 107, 255, 255], // 19: #b86bff (Violeta Mago / Segredo)
  [230, 184, 156, 255]  // 20: #e6b89c (Pergaminho / Pele)
]);

function nearestPaletteIndex(r, g, b) {
  let bestIdx = 2;
  let bestDist = Infinity;
  // Evita cair acidentalmente em 1 (contorno puro) exceto para pixels muito escuros
  if (r < 24 && g < 26 && b < 32) return 1;
  for (let i = 2; i < NOIR_PALETTE.length; i += 1) {
    const [pr, pg, pb] = NOIR_PALETTE[i];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

// ============================================================================
// PNG Decoder & Encoder Indexado 8-bit Puro (apenas node:zlib)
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
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let plte = null;
  let trns = null;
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
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) throw new Error(`PNG colorType não suportado: ${colorType}`);

  const bitsPerPixel = channels * bitDepth;
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const inflated = zlib.inflateSync(Buffer.concat(idats));

  const rgba = new Uint8Array(width * height * 4);
  const prevLine = new Uint8Array(stride);
  let offset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[offset];
    offset += 1;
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
      const mask = (1 << bitDepth) - 1;
      return (line[byteIdx] >> shift) & mask;
    };

    for (let x = 0; x < width; x += 1) {
      const dst = (y * width + x) * 4;
      if (colorType === 6) {
        rgba[dst] = readSample(x, 0);
        rgba[dst + 1] = readSample(x, 1);
        rgba[dst + 2] = readSample(x, 2);
        rgba[dst + 3] = readSample(x, 3);
      } else if (colorType === 2) {
        const r = readSample(x, 0);
        const g = readSample(x, 1);
        const b = readSample(x, 2);
        let a = 255;
        if (trns && trns.length >= 6 && r === trns[1] && g === trns[3] && b === trns[5]) a = 0;
        rgba[dst] = r;
        rgba[dst + 1] = g;
        rgba[dst + 2] = b;
        rgba[dst + 3] = a;
      } else if (colorType === 3) {
        const idx = readSample(x, 0);
        const pOff = idx * 3;
        rgba[dst] = plte ? plte[pOff] : 0;
        rgba[dst + 1] = plte ? plte[pOff + 1] : 0;
        rgba[dst + 2] = plte ? plte[pOff + 2] : 0;
        rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else if (colorType === 0) {
        const maxVal = (1 << bitDepth) - 1;
        const v = Math.round((readSample(x, 0) / maxVal) * 255);
        rgba[dst] = v;
        rgba[dst + 1] = v;
        rgba[dst + 2] = v;
        rgba[dst + 3] = 255;
      } else if (colorType === 4) {
        const v = readSample(x, 0);
        rgba[dst] = v;
        rgba[dst + 1] = v;
        rgba[dst + 2] = v;
        rgba[dst + 3] = readSample(x, 1);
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
  ihdr[8] = 8; // 8-bit palette index
  ihdr[9] = 3; // colorType = 3 (indexed)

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
// Contorno Sólido #090b10 + Preenchimento de Cavidades + Base de Miniatura
// ============================================================================

export function applySilhouetteOutlineAndFillCavities(srcGrid, outlinePx = 2, fillCavities = true) {
  const sh = srcGrid.length;
  const sw = srcGrid[0].length;
  const pad = outlinePx;
  const h = sh + pad * 2;
  const w = sw + pad * 2;

  const grid = Array.from({ length: h }, () => new Uint8Array(w));
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      grid[y + pad][x + pad] = srcGrid[y][x];
    }
  }

  if (fillCavities) {
    const exterior = Array.from({ length: h }, () => new Uint8Array(w));
    const queue = [];
    for (let x = 0; x < w; x += 1) {
      queue.push([x, 0], [x, h - 1]);
      exterior[0][x] = 1;
      exterior[h - 1][x] = 1;
    }
    for (let y = 1; y < h - 1; y += 1) {
      queue.push([0, y], [w - 1, y]);
      exterior[y][0] = 1;
      exterior[y][w - 1] = 1;
    }
    let head = 0;
    while (head < queue.length) {
      const [cx, cy] = queue[head++];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !exterior[ny][nx] && grid[ny][nx] === 0) {
          exterior[ny][nx] = 1;
          queue.push([nx, ny]);
        }
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] === 0 && !exterior[y][x]) {
          grid[y][x] = 1; // Cavidade interna (olhos/viseira) em #090b10
        }
      }
    }
  }

  const out = grid.map(row => Uint8Array.from(row));
  if (outlinePx > 0) {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] !== 0) continue;
        let near = false;
        for (let dy = -outlinePx; dy <= outlinePx && !near; dy += 1) {
          for (let dx = -outlinePx; dx <= outlinePx && !near; dx += 1) {
            if (dx * dx + dy * dy > outlinePx * outlinePx + 1) continue;
            const ny = y + dy;
            const nx = x + dx;
            if (ny >= 0 && ny < h && nx >= 0 && nx < w && grid[ny][nx] !== 0) near = true;
          }
        }
        if (near) out[y][x] = 1;
      }
    }
  }
  return out;
}

/**
 * Extrai personagem 16x16 do 1-Bit Pack e monta uma MINIATURA DE TABULEIRO EM PÉ
 * (22x26) com paleta própria (cabeça/corpo/detalhe) e pedestal isométrico colorido!
 */
function buildTabletopCharacterMiniature(monoSheet, col, row, theme) {
  const ox = col * 16;
  const oy = row * 16;
  // Canvas bruto 18x21 antes do contorno de 2px -> final 22x25
  const raw = Array.from({ length: 21 }, () => new Uint8Array(18));

  // 1) Base/pedestal isométrico sob os pés (y = 16..19, centro x = 8.5)
  for (let y = 16; y <= 19; y += 1) {
    const ry = (y - 17.5) / 2.0;
    for (let x = 2; x <= 15; x += 1) {
      const rx = (x - 8.5) / 6.5;
      if (rx * rx + ry * ry <= 1.0) {
        raw[y][x] = y >= 18 ? theme.baseDark : theme.baseLight;
      }
    }
  }

  // 2) Corpo da miniatura (colorido por zona: cabeça/chapéu vs manto/armadura vs arma)
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const p = ((oy + y) * monoSheet.width + (ox + x)) * 4;
      if (monoSheet.rgba[p + 3] >= 128) {
        let colorIdx = theme.primary;
        if (y <= 6 && x >= 4 && x <= 11) {
          colorIdx = y <= 3 ? theme.headTop : theme.skin;
        } else if (x >= 12 || x <= 3) {
          colorIdx = theme.accent;
        } else if (y >= 11) {
          colorIdx = theme.secondary;
        }
        raw[y + 1][x + 1] = colorIdx;
      }
    }
  }

  const f0 = applySilhouetteOutlineAndFillCavities(raw, 2, true);
  // Frame 1: leve respiro na figura mantendo o pedestal firme no chão!
  const raw1 = Array.from({ length: 21 }, () => new Uint8Array(18));
  for (let y = 16; y <= 19; y += 1) {
    for (let x = 0; x < 18; x += 1) raw1[y][x] = raw[y][x];
  }
  for (let y = 1; y < 17; y += 1) {
    for (let x = 0; x < 18; x += 1) {
      if (raw[y][x] !== 0) raw1[y - 1][x] = raw[y][x];
    }
  }
  const f1 = applySilhouetteOutlineAndFillCavities(raw1, 2, true);
  return [f0, f1];
}

/**
 * Converte miniatura 3D do Isometric Miniature Dungeon preservando cores reais
 * quantizadas na paleta Noir Tabletop + vincos escuros nítidos + contorno #090b10 de 2px.
 */
function convertIsoMiniatureColored(img, opts = {}) {
  const maxW = opts.maxW || 28;
  const maxH = opts.maxH || 28;
  const alphaCutoff = opts.alphaCutoff || 180;
  const tintFn = opts.tintFn || null;

  let minX = img.width, minY = img.height, maxX = -1, maxY = -1;
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      if (img.rgba[(y * img.width + x) * 4 + 3] >= alphaCutoff) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return Array.from({ length: 16 }, () => new Uint8Array(16));

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min(maxW / cropW, maxH / cropH);
  const dstW = Math.max(10, Math.round(cropW * scale));
  const dstH = Math.max(10, Math.round(cropH * scale));

  const rawGrid = Array.from({ length: dstH }, () => new Uint8Array(dstW));

  for (let dy = 0; dy < dstH; dy += 1) {
    const sy0 = minY + Math.floor(dy / scale);
    const sy1 = Math.min(maxY, minY + Math.max(Math.floor((dy + 1) / scale) - 1, Math.floor(dy / scale)));
    for (let dx = 0; dx < dstW; dx += 1) {
      const sx0 = minX + Math.floor(dx / scale);
      const sx1 = Math.min(maxX, minX + Math.max(Math.floor((dx + 1) / scale) - 1, Math.floor(dx / scale)));

      let rSum = 0, gSum = 0, bSum = 0, count = 0, total = 0;
      for (let sy = sy0; sy <= sy1; sy += 1) {
        for (let sx = sx0; sx <= sx1; sx += 1) {
          total += 1;
          const p = (sy * img.width + sx) * 4;
          if (img.rgba[p + 3] >= alphaCutoff) {
            count += 1;
            rSum += img.rgba[p];
            gSum += img.rgba[p + 1];
            bSum += img.rgba[p + 2];
          }
        }
      }
      if (count >= total * 0.42 && count > 0) {
        // Boost de brilho/contraste sutil para leitura em TV
        let r = Math.min(255, Math.round((rSum / count) * 1.22));
        let g = Math.min(255, Math.round((gSum / count) * 1.22));
        let b = Math.min(255, Math.round((bSum / count) * 1.22));
        let palIdx = nearestPaletteIndex(r, g, b);
        if (tintFn) palIdx = tintFn(palIdx, dx, dy, dstW, dstH);
        rawGrid[dy][dx] = palIdx;
      }
    }
  }

  return applySilhouetteOutlineAndFillCavities(rawGrid, 2, false);
}

// ============================================================================
// Desenho Pixel-Art Isométrico Coerente para Peças Semânticas Específicas
// ============================================================================

const CHAR_MAP_COLOR = {
  '.': 0,
  'K': 1,  // Ink
  's': 2,  // Slate dark
  'S': 3,  // Stone mid
  'L': 4,  // Stone light
  'W': 5,  // Ivory
  'w': 6,  // Dark oak
  'o': 7,  // Tavern oak
  'O': 8,  // Light wood / rope
  'r': 9,  // Crimson dark
  'R': 10, // Bright red
  'A': 11, // Amber orange
  'G': 12, // Gold
  'b': 13, // Deep blue
  'B': 14, // Water azure
  'C': 15, // Ice cyan
  'e': 16, // Deep emerald
  'E': 17, // Bright emerald
  'p': 18, // Plum
  'V': 19, // Bright violet
  'P': 20  // Parchment
};

function artFromAscii(rows, outlinePx = 2, fillCav = false) {
  const h = rows.length;
  const w = rows[0].length;
  const grid = Array.from({ length: h }, (_, y) => {
    const arr = new Uint8Array(w);
    for (let x = 0; x < w; x += 1) {
      arr[x] = CHAR_MAP_COLOR[rows[y][x]] || 0;
    }
    return arr;
  });
  return applySilhouetteOutlineAndFillCavities(grid, outlinePx, fillCav);
}

function buildCustomCharacterFromAscii(rows16, baseLightIdx, baseDarkIdx) {
  const raw = Array.from({ length: 21 }, () => new Uint8Array(18));
  for (let y = 16; y <= 19; y += 1) {
    const ry = (y - 17.5) / 2.0;
    for (let x = 2; x <= 15; x += 1) {
      const rx = (x - 8.5) / 6.5;
      if (rx * rx + ry * ry <= 1.0) {
        raw[y][x] = y >= 18 ? baseDarkIdx : baseLightIdx;
      }
    }
  }
  for (let y = 0; y < 16; y += 1) {
    const line = rows16[y] || '';
    for (let x = 0; x < 16; x += 1) {
      const idx = CHAR_MAP_COLOR[line[x]] || 0;
      if (idx !== 0) raw[y + 1][x + 1] = idx;
    }
  }
  const f0 = applySilhouetteOutlineAndFillCavities(raw, 2, false);
  const raw1 = Array.from({ length: 21 }, () => new Uint8Array(18));
  for (let y = 16; y <= 19; y += 1) {
    for (let x = 0; x < 18; x += 1) raw1[y][x] = raw[y][x];
  }
  for (let y = 1; y < 17; y += 1) {
    for (let x = 0; x < 18; x += 1) {
      if (raw[y][x] !== 0) raw1[y - 1][x] = raw[y][x];
    }
  }
  const f1 = applySilhouetteOutlineAndFillCavities(raw1, 2, false);
  return [f0, f1];
}

function makeHeroGuerreiroFrames() {
  // Cavaleiro com penacho azul-celeste, espada erguida à direita e escudo heráldico à esquerda
  return buildCustomCharacterFromAscii([
    '......CCC.......',
    '.....CBBBC....W.',
    '.....LLLLL....W.',
    '....LLKKKLL...W.',
    '....LLPPPLL...L.',
    '.....LLLLL....L.',
    '..GGGGBBBBGGGGL.',
    '.GBBBWBBBBLLLGG.',
    '.GBWWBBBBBBLLo..',
    '.GBBWBBBBBB..o..',
    '..GGGBBBBB......',
    '....BBBBBBB.....',
    '....LLL.LLL.....',
    '....LLL.LLL.....',
    '....sss.sss.....',
    '................'
  ], 14, 13);
}

function makeNpcGuardaFrames() {
  // Vigia da Guarda com elmo chapeado de ferro escuro, tabardo carmim e alabarda longa à esquerda
  return buildCustomCharacterFromAscii([
    '..W.............',
    '.WL...SSSS......',
    '.RRR.SLLLLS.....',
    '..S.SSSSSSSS....',
    '..S..SKPPKS.....',
    '..S..SPPPPS.....',
    '..S..rrrrrr.....',
    '..ooRrrrrrrR....',
    '..S.rrGGGGrr....',
    '..S.rrrrrrrr....',
    '..S..rrrrrr.....',
    '..S..ssssss.....',
    '..S..ss..ss.....',
    '..S..ss..ss.....',
    '.....ww..ww.....',
    '................'
  ], 4, 2);
}

function makeNpcMercadorFrames() {
  // Mercador humano com boina larga de veludo/ouro, casaco de lã e bolsa de moedas (zero chifres!)
  return buildCustomCharacterFromAscii([
    '.....pppppp.....',
    '...pppppppppp...',
    '...ppGGGGGGpp...',
    '.....PPPPPP.....',
    '....PKPPPPKP....',
    '.....PPPPPP.....',
    '....ooGGGGoo....',
    '...oooGWWGooo...',
    '...ooooGGooooGG.',
    '...oooooooooGGGG',
    '....ooooooooGGG.',
    '....wwwwwwww....',
    '.....ww..ww.....',
    '.....ww..ww.....',
    '.....oo..oo.....',
    '................'
  ], 12, 7);
}

function makeBoatSprite(unlocked = false) {
  // Barco isométrico de madeira com bancos internos, remo e lanterna de proa
  const lamp = unlocked ? 'C' : 'R';
  const trim = unlocked ? 'E' : 'O';
  return [artFromAscii([
    '......................' + lamp + lamp + '......',
    '.....................' + lamp + 'WW' + lamp + '.....',
    '..................OOOO' + trim + trim + 'OO....',
    '...............OOOOOOwwwwOO...',
    '............OOOOwwwOOOwwwwOO..',
    '.........OOOOwwwOOOwwOOOwwwOO.',
    '......OOOOwwwOOOwwWWWWwwOOwwOO',
    '....OOOwwwOOOwwwwWWooWWWWwwwwO',
    '..OOOwwwOOwwwwOOwwwwwwwwOOwwwO',
    '.OOwwwwOOOOwwwOOwwwwwwwwOOOOO.',
    '.OOooooooooooooooooooooooooO..',
    '..OOOooooooooWWWWooooooooOO...',
    '....OOOOwwwwwwwwwwwwwwOOOO....',
    '.......OOOOOOOOOOOOOOOO.......',
    '.........bbbbBBBBbbbb.........'
  ], 2, false)];
}

function makeLamppostSprite() {
  // Poste de lamparina alto isométrico (14x30 + contorno = 18x34, 2 frames)
  const makeFrame = (core, halo) => artFromAscii([
    '.....SSSS.....',
    '....SLLLLS....',
    '...S' + halo + core + core + core + core + halo + 'S...',
    '...S' + halo + core + 'WW' + core + halo + 'S...',
    '...S' + halo + core + core + core + core + halo + 'S...',
    '....SSSSSS....',
    '......SS......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '......SL......',
    '.....SLLS.....',
    '....SSLLSS....',
    '...SSSLLSSS...',
    '..SSSSSSSSSS..'
  ], 2, false);
  return [makeFrame('G', 'A'), makeFrame('W', 'G')];
}

function makeFireplaceSprite() {
  // Lareira de tijolo escuro e viga de carvalho (quente e integrada ao interior da estalagem, sem bloco cinza-azulado!)
  const makeFrame = (f1, f2) => artFromAscii([
    '.......wwwwwwww.......',
    '......wooooooooow.....',
    '......wrrrrrrrrrw.....',
    '.....wwrrooooorrww....',
    '...wwwwrrrrrrrrrwwww..',
    '..wOOOOOOOOOOOOOOOOOw.',
    '..wooooooooooooooooow.',
    '..worrKKKKKKKKKKKrrow.',
    '..worrKK' + f1 + 'KKKK' + f2 + 'KKKrrow.',
    '..worrK' + f1 + 'G' + f1 + 'KK' + f2 + 'G' + f2 + 'KKrrow.',
    '..worr' + f1 + 'GGG' + f2 + f1 + 'GGG' + f2 + 'Krrow.',
    '..worrKAGGWGGWGGAKrow.',
    '..worrKwwwwOOwwwwKrow.',
    '..wwwwwoooooooooowwww.',
    '.wooooowwwwwwwwwwoooow',
    '..wwwwwwwwwwwwwwwwwww.'
  ], 2, false);
  return [makeFrame('R', 'A'), makeFrame('A', 'R')];
}

function makeWallTorchSprite() {
  // Tocha montada em suporte de pedra/ferro (12x22 + contorno = 16x26, 2 frames)
  const makeFrame = (top, mid) => artFromAscii([
    '.....' + top + '......',
    '....' + top + mid + top + '.....',
    '...' + mid + 'GGG' + mid + '....',
    '...' + mid + 'GWG' + mid + '....',
    '....AGA.....',
    '....ooo.....',
    '....SSo.....',
    '...SLLo.....',
    '...SLSS.....',
    '...SL.......',
    '..SSLS......',
    '..SLLS......',
    '...SS.......'
  ], 2, false);
  return [makeFrame('R', 'A'), makeFrame('A', 'G')];
}

function makeWaterJugSprite() {
  // Jarro de Água em cerâmica azul/marfim ([LIQUIDO] inconfundível!)
  return [artFromAscii([
    '....WWWW....',
    '...WCCCCW...',
    '....BBBB....',
    '....BWWBWW..',
    '...BBBBBB.W.',
    '..BBBBCCCW..',
    '.BBBBCCBBW..',
    '.BBBBBBBB...',
    '.bbbbBBBB...',
    '..bbbbbb....',
    '...WWWW.....'
  ], 2, false)];
}

function makeWaterBucketSprite() {
  // Balde de Maré cheio de água azul/ciano brilhante ([LIQUIDO] no Cais)
  return [artFromAscii([
    '...SSSSSS...',
    '..S......S..',
    '.OOOOOOOOOO.',
    '.OCCCCCCCCO.',
    '.OBBBBBBBBO.',
    '.oooooooooo.',
    '.oSSSSSSSSo.',
    '..oooooooo..',
    '..wwwwwwww..',
    '..oSSSSSSo..',
    '...wwwwww...'
  ], 2, false)];
}

function makeHolyBasinSprite() {
  // Pia de Água Benta em pedra esculpida com água ciano luminosa ([LIQUIDO] nas Ruínas)
  return [artFromAscii([
    '...LLLLLLLLLL...',
    '.LLCCCCCCCCCCLL.',
    '.LCWWCCCCCCWWCL.',
    '.LLBBBBBBBBBBLL.',
    '..SSSSSSSSSSSS..',
    '....SSSSSSSS....',
    '.....SLLLLS.....',
    '.....SLLLLS.....',
    '.....SLLLLS.....',
    '....SSLLLLSS....',
    '...SSSLLLLSSS...',
    '..SSSSSSSSSSSS..'
  ], 2, false)];
}

function makeHealingFlaskSprite() {
  // Frasco do Informante: garrafa de boticário inclinada em caixa de madeira com cruz clara (nunca parece boneco!)
  return [artFromAscii([
    '.......OOO....',
    '......OoooO...',
    '......LLLL....',
    '....LLEEEELL..',
    '...LEEWWEEL...',
    '..LEEWWWWEEEL.',
    '..LEEEWWEEEEL.',
    '.wwwwwwwwwwww.',
    '.woooooooooow.',
    '..wwwwwwwwww..'
  ], 2, false)];
}

function makeChaliceSprite() {
  // Cálice Selado (Ouro + rubi sobre almofada)
  return [artFromAscii([
    '..GGGGGGGG..',
    '..GWWGGGGGG.',
    '..GGRRRRGGG.',
    '...GGGGGGG..',
    '....GGGGG...',
    '.....GGG....',
    '.....GGG....',
    '....GGGGG...',
    '..GGGGGGGGG.',
    '.rrrrrrrrrrr',
    '.rGGGGGGGGGr'
  ], 2, false)];
}

function makeLighthouseKeySprite() {
  // Chave do Farol (Grande chave dourada Art Déco)
  return [artFromAscii([
    '....GGGGGG....',
    '...GWWGGGGW...',
    '...GG....GG...',
    '...GG....GG...',
    '....GGGGGG....',
    '......GG......',
    '......GG......',
    '......GGGG....',
    '......GG......',
    '......GGGGG...',
    '......GG......',
    '.....GGGG.....'
  ], 2, false)];
}

function makeCipherDiarySprite() {
  // Diário Cifrado (Grimório violeta arcano com fecho de ouro)
  return [artFromAscii([
    '...VVVVVVVVV..',
    '..VpppppppppG.',
    '.VppGGGGGGppG.',
    '.VppGWWWWGppG.',
    '.VppGGGGGGppG.',
    '.VppppppppppW.',
    '.VpppppppppWW.',
    '..VVVVVVVVVWW.',
    '...WWWWWWWWW..'
  ], 2, false)];
}

function makeRopeAndLanternSprite() {
  // Corda enrolada + lanterna acesa de cais
  return [artFromAscii([
    '.........SS....',
    '........SGGS...',
    '........SGWS...',
    '..OOOOOO.SS....',
    '.OOooooOO......',
    '.OoOOOOoO.OOOO.',
    '.OoOwwOoOOooooO',
    '.OOooooOOoOOOOo',
    '..OOOOOO.OOOOOO'
  ], 2, false)];
}

function makeFishingNetsSprite() {
  // Pilha de redes de cânhamo marítimo trançado com boias de cortiça carmim/marfim (sem mancha verde!)
  return [artFromAscii([
    '....RR......RR....',
    '..RWWOOOOOOOOWWR..',
    '.OOoKKoOOoKKoOOoO.',
    '.OoKKoOOOOoKKoOOo.',
    'OOoOOoKKoOOoKKoOOO',
    'owwwwwwwwwwwwwwwwo',
    '.ooOOoKKoOOoKKooo.',
    '..wwwwwwwwwwwwww..'
  ], 2, false)];
}

function makeStoneAltarSprite() {
  // Altar Selado 3D isométrico esculpido em pedra com chanfros escuros, pano cerimonial carmim e friso dourado
  return [artFromAscii([
    '.......LLLLLLLL.......',
    '.....LLSSSSSSSSLL.....',
    '...LLSSGGGGGGGGSSLL...',
    '..LSSGrrrrrrrrrrGSSL..',
    '..LSGrrrrGGGGrrrrGSL..',
    '..SSLLrrrrrrrrrrLLSS..',
    '..SSSSLLLLLLLLLLSSSS..',
    '..SSssKKKKKKKKKKssSS..',
    '...SSssrrrrGGssssSS...',
    '...SSssrrrrGGssssSS...',
    '...SSssrrrrGGssssSS...',
    '..LLLssrrrrGGssssSSL..',
    '.LSSSSsKKKKKKKKssSSSL.',
    '.SSSSSSSSSSSSSSSSSSSS.',
    '..ssssssssssssssssss..'
  ], 2, false)];
}

function makeOilUrnSprite() {
  // Urna de Óleo de terracota/âmbar ([ALCOOL] nas Ruínas — distinta de barril e de água!)
  return [artFromAscii([
    '....GGGGGG....',
    '.....AAAA.....',
    '..OO.AAAA.OO..',
    '.O..AAAAAA..O.',
    '.O.AAAGGAAA.O.',
    '..AAARRRRAAA..',
    '..AAAAAAAAAA..',
    '...oooooooo...',
    '....oooooo....',
    '....GGGGGG....'
  ], 2, false)];
}

function makeStatueSprite() {
  // Estátua Corroída de pedra em plinto isométrico
  return [artFromAscii([
    '.....LLLL.....',
    '....LLSSLL....',
    '....LSLSLS....',
    '...SLLLLLLS...',
    '..SLLLSSLLLS..',
    '..SLSLLLLSLS..',
    '...SSLLLLSS...',
    '....SLLLLS....',
    '....SLLLLS....',
    '...SSSSSSSS...',
    '..SLLLLLLLLS..',
    '.SSSSSSSSSSSS.'
  ], 2, false)];
}

function makeStatusIcons() {
  return {
    icon_alerta: [artFromAscii([
      '.RRRRRRRRR.',
      'RRRRWWWRRRR',
      'RRRRWWWRRRR',
      'RRRRWWWRRRR',
      'RRRRWWWRRRR',
      'RRRRRRRRRRR',
      'RRRRWWWRRRR',
      '.RRRRRRRRR.',
      '....RRR....'
    ], 1, false)],
    icon_oculto: [artFromAscii([
      '.VVVVVVVVV.',
      'VVVWWWWVVVV',
      'VVWW..WWVVV',
      'VVVV..WWVVV',
      'VVVV.WWVVVV',
      'VVVVVVVVVVV',
      'VVVV.WWVVVV',
      '.VVVVVVVVV.',
      '....VVV....'
    ], 1, false)],
    // Balão de conversa "..." dourado (ZERO coração!)
    icon_fala: [artFromAscii([
      '.GGGGGGGGGG.',
      'GGGGGGGGGGGG',
      'GGKKGKKGKKGG',
      'GGKKGKKGKKGG',
      'GGGGGGGGGGGG',
      '.GGGGGGGGGG.',
      '...GGG......'
    ], 1, false)],
    icon_tabu: [artFromAscii([
      '..RRRRRRR..',
      '.RWWWRWWWR.',
      'RR.WWRWW.RR',
      'RR..WWW..RR',
      'RR.WWRWW.RR',
      '.RWWWRWWWR.',
      '..RRRRRRR..'
    ], 1, false)],
    fx_fogo: [
      artFromAscii([
        '....R....',
        '...RAR...',
        '..RAGAR..',
        '.RAGGWAR.',
        '.RAGWGAR.',
        '..AGGGA..'
      ], 1, false),
      artFromAscii([
        '.....R...',
        '...RAAR..',
        '..RAGGAR.',
        '.RAGWWAR.',
        '.RAGGWAR.',
        '..AGGGA..'
      ], 1, false)
    ],
    fx_poca: [artFromAscii([
      '...CCCCCCCC...',
      '.CCBBBBBBBBCC.',
      'CBBWWBBBBBBBBc',
      '.CCBBBBBBBBCC.',
      '...bbbbbbbb...'
    ], 1, false)],
    fx_fumaca: [artFromAscii([
      '...LLLL...',
      '.LLWWWWLL.',
      'LWWLLLLSSL',
      '.LSSSSSSL.',
      '...SSSS...'
    ], 1, false)]
  };
}

function hstackFrames(frames) {
  const h = frames[0].length;
  const w = frames[0][0].length;
  const totalW = w * frames.length;
  const out = Array.from({ length: h }, () => new Uint8Array(totalW));
  frames.forEach((f, idx) => {
    const ox = idx * w;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        out[y][ox + x] = f[y][x];
      }
    }
  });
  return { grid: out, frameW: w, frameH: h, frames: frames.length };
}

function packSprites(entries, maxWidth = 320) {
  const pad = 2;
  let curX = pad;
  let curY = pad;
  let rowH = 0;
  let usedW = 0;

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
      source: item.source
    };
  }

  return { masterGrid, atlasW, atlasH, manifestSprites };
}

export function buildAtlas() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sheet1BitPath = path.join(RAW_DIR, '1-bit-pack/Tilesheet/monochrome-transparent_packed.png');
  const isoDir = path.join(RAW_DIR, 'isometric-miniature-dungeon/Isometric');

  if (!fs.existsSync(sheet1BitPath) || !fs.existsSync(isoDir)) {
    console.warn('[build-atlas] Pacotes brutos ausentes em tools/tallgarden/raw-assets/. Mantendo atlas atual.');
    return { built: false };
  }

  const monoSheet = decodePng(fs.readFileSync(sheet1BitPath));
  const entries = [];

  // 1. 11 Personagens (4 Heróis + 6 NPCs + Líder Ato III) com pedestal isométrico colorido
  const charSpecs = [
    { key: 'hero_guerreiro', col: 28, row: 0, theme: { headTop: 4, skin: 20, primary: 14, secondary: 4, accent: 5, baseLight: 14, baseDark: 13 } },
    { key: 'hero_ladra', col: 24, row: 0, theme: { headTop: 16, skin: 20, primary: 17, secondary: 16, accent: 5, baseLight: 17, baseDark: 16 } },
    { key: 'hero_mago', col: 24, row: 1, theme: { headTop: 19, skin: 20, primary: 19, secondary: 18, accent: 12, baseLight: 19, baseDark: 18 } },
    { key: 'hero_clerigo', col: 30, row: 0, theme: { headTop: 12, skin: 20, primary: 5, secondary: 12, accent: 12, baseLight: 12, baseDark: 8 } },
    { key: 'npc_estalajadeiro', col: 25, row: 0, theme: { headTop: 20, skin: 20, primary: 8, secondary: 7, accent: 5, baseLight: 8, baseDark: 6 } },
    { key: 'npc_guarda', col: 29, row: 0, theme: { headTop: 4, skin: 20, primary: 3, secondary: 2, accent: 10, baseLight: 4, baseDark: 2 } },
    { key: 'npc_viajante', col: 31, row: 1, theme: { headTop: 7, skin: 20, primary: 8, secondary: 6, accent: 12, baseLight: 7, baseDark: 6 } },
    { key: 'npc_mercador', col: 29, row: 2, theme: { headTop: 18, skin: 20, primary: 12, secondary: 7, accent: 12, baseLight: 12, baseDark: 7 } },
    { key: 'npc_fanatico', col: 24, row: 2, theme: { headTop: 9, skin: 20, primary: 10, secondary: 9, accent: 11, baseLight: 10, baseDark: 9 } },
    { key: 'npc_estivador', col: 25, row: 2, theme: { headTop: 8, skin: 20, primary: 13, secondary: 6, accent: 8, baseLight: 13, baseDark: 2 } },
    { key: 'npc_lider', col: 26, row: 2, theme: { headTop: 12, skin: 20, primary: 10, secondary: 18, accent: 12, baseLight: 10, baseDark: 9 } }
  ];

  const customCharBuilders = {
    hero_guerreiro: makeHeroGuerreiroFrames,
    npc_guarda: makeNpcGuardaFrames,
    npc_mercador: makeNpcMercadorFrames
  };

  for (const ch of charSpecs) {
    const frames = customCharBuilders[ch.key]
      ? customCharBuilders[ch.key]()
      : buildTabletopCharacterMiniature(monoSheet, ch.col, ch.row, ch.theme);
    const stacked = hstackFrames(frames);
    entries.push({
      key: ch.key,
      ...stacked,
      anchorX: Math.round(stacked.frameW / 2),
      anchorY: stacked.frameH - 3,
      source: 'kenney:1-bit-pack+tabletop-color'
    });
  }

  // 2. Móveis e estruturas 3D do Isometric Miniature Dungeon na paleta Noir Tabletop
  const isoSpecs = [
    { key: 'prop_balcao', file: 'tableShort_S.png', maxW: 30, maxH: 24 },
    { key: 'prop_mesa', file: 'tableRoundItemsChairs_S.png', maxW: 30, maxH: 28 },
    { key: 'prop_cadeira', file: 'chair_S.png', maxW: 18, maxH: 22 },
    {
      key: 'prop_barril',
      file: 'barrel_S.png',
      maxW: 20,
      maxH: 24,
      // Cinta vermelha/âmbar de [ALCOOL] para diferenciar de água!
      tintFn: (idx, x, y, w, h) => (y === Math.floor(h * 0.45) || y === Math.floor(h * 0.72) ? 10 : idx)
    },
    {
      key: 'prop_tonel',
      file: 'barrelsStacked_S.png',
      maxW: 26,
      maxH: 26,
      tintFn: (idx, x, y, w, h) => (y % 6 === 3 && idx >= 6 && idx <= 8 ? 11 : idx)
    },
    { key: 'prop_caixote', file: 'woodenCrate_S.png', maxW: 22, maxH: 24 },
    { key: 'prop_pilar', file: 'stoneColumn_S.png', maxW: 18, maxH: 32 },
    {
      key: 'prop_cofre',
      file: 'chestClosed_S.png',
      maxW: 22,
      maxH: 22,
      tintFn: (idx, x, y, w, h) => (idx >= 6 && idx <= 8 ? (y < h * 0.45 ? 4 : 3) : idx)
    },
    {
      key: 'prop_porta',
      file: 'stoneWallDoorClosed_S.png',
      maxW: 26,
      maxH: 32,
      // Tranca carmim visível
      tintFn: (idx, x, y, w, h) => (Math.abs(x - w * 0.5) <= 2 && Math.abs(y - h * 0.58) <= 2 ? 10 : idx)
    },
    {
      key: 'prop_porta_aberta',
      file: 'stoneWallDoorOpen_S.png',
      maxW: 26,
      maxH: 32,
      tintFn: (idx, x, y, w, h) => (idx <= 2 && Math.abs(x - w * 0.5) <= 3 && y > h * 0.35 ? 17 : idx)
    },
    { key: 'prop_escada', file: 'stairsAged_S.png', maxW: 28, maxH: 26 },
    {
      key: 'prop_escada_aberta',
      file: 'stairs_S.png',
      maxW: 28,
      maxH: 26,
      tintFn: (idx, x, y, w, h) => (y < 6 && Math.abs(x - w * 0.5) <= 4 ? 17 : idx)
    },
    { key: 'prop_quebrado', file: 'tableChairsBroken_S.png', maxW: 28, maxH: 22 },
    { key: 'prop_caixote_quebrado', file: 'woodenPile_S.png', maxW: 26, maxH: 20 },
    {
      key: 'prop_barril_quebrado',
      file: 'planksBroken_S.png',
      maxW: 26,
      maxH: 20,
      tintFn: (idx, x, y) => ((x + y) % 5 === 0 ? 11 : idx)
    },
    {
      key: 'prop_tonel_quebrado',
      file: 'woodenPile_S.png',
      maxW: 26,
      maxH: 20,
      tintFn: (idx, x, y) => ((x + y) % 4 === 0 ? 11 : idx)
    },
    { key: 'prop_estatua_quebrado', file: 'stoneWallBroken_S.png', maxW: 26, maxH: 22 }
  ];

  for (const prop of isoSpecs) {
    const decoded = decodePng(fs.readFileSync(path.join(isoDir, prop.file)));
    const f0 = convertIsoMiniatureColored(decoded, prop);
    const stacked = hstackFrames([f0]);
    entries.push({
      key: prop.key,
      ...stacked,
      anchorX: Math.round(stacked.frameW / 2),
      anchorY: stacked.frameH - 4,
      source: 'kenney:isometric-miniature-dungeon'
    });
  }

  // 3. Peças Isométricas Semânticas Dedicadas (100% de cobertura sem sprite emprestado!)
  const customIsoPieces = [
    { key: 'prop_barco', frames: makeBoatSprite(false) },
    { key: 'prop_barco_aberta', frames: makeBoatSprite(true) },
    { key: 'prop_altar', frames: makeStoneAltarSprite() },
    { key: 'prop_poste', frames: makeLamppostSprite() },
    { key: 'prop_lareira', frames: makeFireplaceSprite() },
    { key: 'prop_tocha', frames: makeWallTorchSprite() },
    { key: 'prop_jarro', frames: makeWaterJugSprite() },
    { key: 'prop_balde', frames: makeWaterBucketSprite() },
    { key: 'prop_pia', frames: makeHolyBasinSprite() },
    { key: 'prop_frasco', frames: makeHealingFlaskSprite() },
    { key: 'prop_calice', frames: makeChaliceSprite() },
    { key: 'prop_chave', frames: makeLighthouseKeySprite() },
    { key: 'prop_diario', frames: makeCipherDiarySprite() },
    { key: 'prop_corda', frames: makeRopeAndLanternSprite() },
    { key: 'prop_redes', frames: makeFishingNetsSprite() },
    { key: 'prop_urna', frames: makeOilUrnSprite() },
    { key: 'prop_estatua', frames: makeStatueSprite() }
  ];

  for (const piece of customIsoPieces) {
    const stacked = hstackFrames(piece.frames);
    entries.push({
      key: piece.key,
      ...stacked,
      anchorX: Math.round(stacked.frameW / 2),
      anchorY: stacked.frameH - 3,
      source: 'tallgarden:noir-isometric'
    });
  }

  // 4. Efeitos e ícones semânticos coloridos
  const iconsAndFx = makeStatusIcons();
  for (const [key, frames] of Object.entries(iconsAndFx)) {
    const isIcon = key.startsWith('icon_');
    const stacked = hstackFrames(frames);
    entries.push({
      key,
      ...stacked,
      anchorX: isIcon ? 0 : Math.round(stacked.frameW / 2),
      anchorY: isIcon ? 0 : stacked.frameH - 2,
      source: 'tallgarden:noir-icons'
    });
  }

  const { masterGrid, atlasW, atlasH, manifestSprites } = packSprites(entries, 320);
  const pngBuffer = encodeNoirIndexedPng(masterGrid);

  const manifest = {
    version: 2,
    image: './atlas.png',
    width: atlasW,
    height: atlasH,
    style: 'noir-tabletop-color-21',
    sprites: manifestSprites
  };

  fs.writeFileSync(OUT_PNG, pngBuffer);
  fs.writeFileSync(OUT_JSON, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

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
      `✔ Atlas Noir Tabletop gerado: ${res.spriteCount} sprites (${res.atlasW}x${res.atlasH}px) — ` +
      `atlas.png: ${(res.pngBytes / 1024).toFixed(2)} KB | atlas.json: ${(res.jsonBytes / 1024).toFixed(2)} KB`
    );
  }
}
