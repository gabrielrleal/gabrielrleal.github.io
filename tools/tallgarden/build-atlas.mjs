#!/usr/bin/env node
/**
 * Tallgarden — Empacotador e Conversor 1-Bit de Sprite Atlas (Zero dependências npm)
 *
 * Lê apenas o subconjunto necessário dos pacotes CC0 da Kenney em `tools/tallgarden/raw-assets/`
 * (1-Bit Pack + Isometric Miniature Dungeon), converte para paleta 1-bit estrita
 * (#000000, #FFFFFF e transparência) com traço limpo + contorno externo preto sólido de 2px,
 * e gera:
 *   - games/tallgarden/assets/atlas.png
 *   - games/tallgarden/assets/atlas.json
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirnameFromPath(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'tools/tallgarden/raw-assets');
const OUT_DIR = path.join(ROOT, 'games/tallgarden/assets');
const OUT_PNG = path.join(OUT_DIR, 'atlas.png');
const OUT_JSON = path.join(OUT_DIR, 'atlas.json');

function dirnameFromPath(p) {
  return path.dirname(p);
}

// ============================================================================
// PNG Decoder & Encoder Puro (apenas node:zlib)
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
  let interlace = 0;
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
      interlace = data[12];
      if (interlace !== 0) throw new Error('PNG entrelaçado não suportado');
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
      else throw new Error(`Filtro PNG desconhecido: ${filter}`);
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
        if (trns && trns.length >= 6) {
          if (r === trns[1] && g === trns[3] && b === trns[5]) a = 0;
        }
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

/**
 * Codifica imagem estritamente 1-bit + transparência como PNG indexado (PLTE 3 cores + tRNS),
 * gerando um arquivo ~4x menor que RGBA 32-bit!
 * Paleta:
 *   0 = Transparente (0, 0, 0, alpha 0)
 *   1 = Preto Puro   (#000000, alpha 255)
 *   2 = Branco Puro  (#FFFFFF, alpha 255)
 */
export function encodeIndexed1BitPng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 2; // bitDepth = 2 (suporta até 4 entradas de paleta)
  ihdr[9] = 3; // colorType = 3 (indexed palette)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const plte = Buffer.from([
    0, 0, 0,       // 0: transparente
    0, 0, 0,       // 1: #000000
    255, 255, 255  // 2: #FFFFFF
  ]);
  const trns = Buffer.from([0, 255, 255]);

  const stride = Math.ceil((width * 2) / 8);
  const raw = Buffer.alloc((stride + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filtro None (ótimo para blocos planos em deflate nível 9)
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4;
      const a = rgba[p + 3];
      let idx = 0;
      if (a >= 128) {
        idx = rgba[p] >= 128 ? 2 : 1;
      }
      const byteIdx = rowStart + 1 + (x >> 2);
      const shift = 6 - ((x & 3) * 2);
      raw[byteIdx] |= (idx & 3) << shift;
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
// Processamento 1-Bit Limpo + Contorno Sólido de Silhueta
// ============================================================================

/**
 * Matriz de estados:
 *   0 = transparente
 *   1 = preto (#000000)
 *   2 = branco (#FFFFFF)
 */
function gridToRgba(grid) {
  const h = grid.length;
  const w = grid[0].length;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = grid[y][x];
      const off = (y * w + x) * 4;
      if (v === 2) {
        rgba[off] = 255;
        rgba[off + 1] = 255;
        rgba[off + 2] = 255;
        rgba[off + 3] = 255;
      } else if (v === 1) {
        rgba[off] = 0;
        rgba[off + 1] = 0;
        rgba[off + 2] = 0;
        rgba[off + 3] = 255;
      }
    }
  }
  return { width: w, height: h, rgba };
}

/**
 * Preenche cavidades internas fechadas com preto (#000000) para evitar que linhas do piso
 * vazem por dentro de olhos/armaduras/detalhes dos sprites 1-bit, e aplica contorno externo
 * preto sólido de `outlinePx` pixels (1 ou 2px).
 */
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
    // Flood-fill a partir da borda externa para descobrir o verdadeiro exterior transparente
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
    const dirs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let head = 0;
    while (head < queue.length) {
      const [cx, cy] = queue[head++];
      for (const [dx, dy] of dirs4) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (exterior[ny][nx] || grid[ny][nx] !== 0) continue;
        exterior[ny][nx] = 1;
        queue.push([nx, ny]);
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] === 0 && !exterior[y][x]) {
          grid[y][x] = 1; // Cavidade interna vira preto sólido
        }
      }
    }
  }

  // Dilatação sólida de `outlinePx` em volta de todo pixel opaco
  const out = grid.map(row => Uint8Array.from(row));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (grid[y][x] !== 0) continue;
      let near = false;
      for (let dy = -outlinePx; dy <= outlinePx && !near; dy += 1) {
        for (let dx = -outlinePx; dx <= outlinePx && !near; dx += 1) {
          if (dx * dx + dy * dy > outlinePx * outlinePx + 1) continue;
          const ny = y + dy;
          const nx = x + dx;
          if (ny >= 0 && ny < h && nx >= 0 && nx < w && grid[ny][nx] !== 0) {
            near = true;
          }
        }
      }
      if (near) out[y][x] = 1;
    }
  }

  return out;
}

function extract1BitPackTile(sheet, col, row, opts = {}) {
  const outlinePx = opts.outlinePx ?? 2;
  const fillCavities = opts.fillCavities !== false;
  const ox = col * 16;
  const oy = row * 16;

  // Recorta bounding box ativo dentro de 16x16 (mantendo largura/altura consistentes)
  const raw = Array.from({ length: 16 }, () => new Uint8Array(16));
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const p = ((oy + y) * sheet.width + (ox + x)) * 4;
      const a = sheet.rgba[p + 3];
      if (a >= 128) {
        raw[y][x] = 2; // Branco puro no monochrome-transparent_packed.png
      }
    }
  }

  return applySilhouetteOutlineAndFillCavities(raw, outlinePx, fillCavities);
}

/**
 * Converte miniatura renderizada do Isometric Miniature Dungeon (256x512) em traço limpo 1-bit:
 * 1) Remove sombra projetada semitransparente (alpha < 185).
 * 2) Recorta bounding box opaca.
 * 3) Redimensiona por amostragem de área para caber em targetMaxW x targetMaxH.
 * 4) Aplica detecção de vincos/bordas + limiar normalizado (zero dithering ruidoso).
 * 5) Aplica contorno preto externo sólido de 2px.
 */
function convertIsoMiniatureTo1Bit(img, opts = {}) {
  const maxW = opts.maxW || 26;
  const maxH = opts.maxH || 28;
  const alphaCutoff = opts.alphaCutoff || 185;
  const creaseDelta = opts.creaseDelta ?? 20;
  const darkCutoff = opts.darkCutoff ?? 86;

  let minX = img.width;
  let minY = img.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const a = img.rgba[(y * img.width + x) * 4 + 3];
      if (a >= alphaCutoff) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return Array.from({ length: 16 }, () => new Uint8Array(16));
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min(maxW / cropW, maxH / cropH);
  const dstW = Math.max(8, Math.round(cropW * scale));
  const dstH = Math.max(8, Math.round(cropH * scale));

  const lum = Array.from({ length: dstH }, () => new Float32Array(dstW));
  const mask = Array.from({ length: dstH }, () => new Uint8Array(dstW));

  let minLum = 255;
  let maxLum = 0;

  for (let dy = 0; dy < dstH; dy += 1) {
    const sy0 = minY + Math.floor(dy / scale);
    const sy1 = Math.min(maxY, minY + Math.max(Math.floor((dy + 1) / scale) - 1, Math.floor(dy / scale)));
    for (let dx = 0; dx < dstW; dx += 1) {
      const sx0 = minX + Math.floor(dx / scale);
      const sx1 = Math.min(maxX, minX + Math.max(Math.floor((dx + 1) / scale) - 1, Math.floor(dx / scale)));

      let sumL = 0;
      let opaqueCount = 0;
      let totalCount = 0;

      for (let sy = sy0; sy <= sy1; sy += 1) {
        for (let sx = sx0; sx <= sx1; sx += 1) {
          totalCount += 1;
          const p = (sy * img.width + sx) * 4;
          if (img.rgba[p + 3] >= alphaCutoff) {
            opaqueCount += 1;
            sumL += 0.299 * img.rgba[p] + 0.587 * img.rgba[p + 1] + 0.114 * img.rgba[p + 2];
          }
        }
      }

      if (opaqueCount >= totalCount * 0.45 && opaqueCount > 0) {
        const avg = sumL / opaqueCount;
        mask[dy][dx] = 1;
        lum[dy][dx] = avg;
        if (avg < minLum) minLum = avg;
        if (avg > maxLum) maxLum = avg;
      }
    }
  }

  const span = Math.max(1, maxLum - minLum);
  const norm = Array.from({ length: dstH }, (_, y) =>
    Float32Array.from({ length: dstW }, (__, x) =>
      mask[y][x] ? ((lum[y][x] - minLum) / span) * 255 : 0
    )
  );

  const rawGrid = Array.from({ length: dstH }, () => new Uint8Array(dstW));
  for (let y = 0; y < dstH; y += 1) {
    for (let x = 0; x < dstW; x += 1) {
      if (!mask[y][x]) continue;

      // Calcula média local 3x3 dos vizinhos opacos para realçar vincos de tábuas/pedras
      let nSum = 0;
      let nCount = 0;
      let touchesOutside = false;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const ny = y + ky;
          const nx = x + kx;
          if (ny < 0 || ny >= dstH || nx < 0 || nx >= dstW || !mask[ny][nx]) {
            if (Math.abs(kx) + Math.abs(ky) === 1) touchesOutside = true;
            continue;
          }
          nSum += norm[ny][nx];
          nCount += 1;
        }
      }
      const localAvg = nCount > 0 ? nSum / nCount : norm[y][x];
      const v = norm[y][x];

      const isCrease = (localAvg - v) > creaseDelta;
      const isDarkPlane = v < darkCutoff;
      if (touchesOutside) {
        // Mantém borda interna da peça branca para destacar contra o contorno preto externo!
        rawGrid[y][x] = v < darkCutoff * 0.65 ? 1 : 2;
      } else {
        rawGrid[y][x] = (isCrease || isDarkPlane) ? 1 : 2;
      }
    }
  }

  return applySilhouetteOutlineAndFillCavities(rawGrid, 2, false);
}

function makeBobSecondFrame(frame0) {
  const h = frame0.length;
  const w = frame0[0].length;
  const frame1 = Array.from({ length: h }, () => new Uint8Array(w));
  for (let y = 1; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      frame1[y - 1][x] = frame0[y][x];
    }
  }
  return frame1;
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

// ============================================================================
// Catálogo de Mapeamento (chaves reais de games/tallgarden/js/data.js)
// ============================================================================

const CHAR_MAP = [
  // 4 Heróis
  { key: 'hero_guerreiro', col: 28, row: 0 },
  { key: 'hero_ladra', col: 24, row: 0 },
  { key: 'hero_mago', col: 24, row: 1 },
  { key: 'hero_clerigo', col: 30, row: 0 },
  // 6 Arquétipos de NPC
  { key: 'npc_estalajadeiro', col: 25, row: 0 },
  { key: 'npc_guarda', col: 29, row: 0 },
  { key: 'npc_viajante', col: 31, row: 1 },
  { key: 'npc_mercador', col: 29, row: 2 },
  { key: 'npc_fanatico', col: 24, row: 2 },
  { key: 'npc_estivador', col: 25, row: 2 }
];

const ISO_PROP_MAP = [
  { key: 'prop_balcao', file: 'tableShort_S.png', maxW: 28, maxH: 24 },
  { key: 'prop_mesa', file: 'tableRoundItemsChairs_S.png', maxW: 28, maxH: 26 },
  { key: 'prop_cadeira', file: 'chair_S.png', maxW: 18, maxH: 22 },
  { key: 'prop_barril', file: 'barrel_S.png', maxW: 18, maxH: 22 },
  { key: 'prop_tonel', file: 'barrelsStacked_S.png', maxW: 24, maxH: 26 },
  { key: 'prop_caixote', file: 'woodenCrate_S.png', maxW: 20, maxH: 22 },
  { key: 'prop_pilar', file: 'stoneColumn_S.png', maxW: 20, maxH: 32 },
  { key: 'prop_altar', file: 'chestClosed_S.png', maxW: 22, maxH: 22 },
  { key: 'prop_porta', file: 'stoneWallDoorClosed_S.png', maxW: 26, maxH: 32 },
  { key: 'prop_escada', file: 'stairsAged_S.png', maxW: 28, maxH: 28 },
  { key: 'prop_quebrado', file: 'tableChairsBroken_S.png', maxW: 26, maxH: 22 }
];

const PACK1BIT_PROP_AND_FX_MAP = [
  // Luzes animadas (2 frames) e barco
  { key: 'prop_lareira', tiles: [[14, 10], [15, 10]], outlinePx: 2, anchorYOffset: -3 },
  { key: 'prop_tocha', tiles: [[28, 11], [15, 10]], outlinePx: 2, anchorYOffset: -3 },
  { key: 'prop_poste', tiles: [[3, 15], [4, 15]], outlinePx: 2, anchorYOffset: -3 },
  { key: 'prop_barco', tiles: [[9, 19]], outlinePx: 2, anchorYOffset: -2 },
  // Efeitos e ícones
  { key: 'fx_fogo', tiles: [[14, 10], [15, 10]], outlinePx: 1, anchorYOffset: -2 },
  { key: 'fx_fumaca', tiles: [[27, 11]], outlinePx: 1, anchorYOffset: -2 },
  { key: 'fx_poca', tiles: [[31, 11]], outlinePx: 1, anchorYOffset: -2, fillCavities: false },
  { key: 'icon_alerta', tiles: [[36, 13]], outlinePx: 1, anchorYOffset: 0, isIcon: true },
  { key: 'icon_oculto', tiles: [[38, 13]], outlinePx: 1, anchorYOffset: 0, isIcon: true },
  { key: 'icon_fala', tiles: [[35, 15]], outlinePx: 1, anchorYOffset: 0, isIcon: true },
  { key: 'icon_tabu', tiles: [[40, 13]], outlinePx: 1, anchorYOffset: 0, isIcon: true }
];

// ============================================================================
// Empacotador Shelf Bin-Packer
// ============================================================================

function packSprites(entries, maxWidth = 256) {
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
    placements.push({
      ...entry,
      x: curX,
      y: curY,
      totalW: w,
      totalH: h
    });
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
    console.warn('[build-atlas] Pacotes brutos não encontrados em tools/tallgarden/raw-assets/.');
    console.warn('Baixe kenney_1-bit-pack.zip e kenney_isometric-miniature-dungeon.zip do kenney.nl,');
    console.warn('extraia em tools/tallgarden/raw-assets/ e rode: node tools/tallgarden/build-atlas.mjs');
    if (!fs.existsSync(OUT_JSON)) {
      const emptyManifest = { version: 1, image: './atlas.png', sprites: {} };
      fs.writeFileSync(OUT_JSON, `${JSON.stringify(emptyManifest, null, 2)}\n`, 'utf8');
    }
    return { built: false };
  }

  const sheet1Bit = decodePng(fs.readFileSync(sheet1BitPath));
  const entries = [];

  // 1. Heróis e NPCs (miniaturas em pé ancoradas na base do tile isométrico)
  for (const ch of CHAR_MAP) {
    const f0 = extract1BitPackTile(sheet1Bit, ch.col, ch.row, { outlinePx: 2, fillCavities: true });
    const f1 = makeBobSecondFrame(f0);
    const stacked = hstackFrames([f0, f1]);
    entries.push({
      key: ch.key,
      ...stacked,
      anchorX: Math.round(stacked.frameW / 2),
      anchorY: stacked.frameH - 2,
      source: 'kenney:1-bit-pack'
    });
  }

  // 2. Móveis e estruturas do Isometric Miniature Dungeon
  for (const prop of ISO_PROP_MAP) {
    const imgPath = path.join(isoDir, prop.file);
    const decoded = decodePng(fs.readFileSync(imgPath));
    const f0 = convertIsoMiniatureTo1Bit(decoded, prop);
    const stacked = hstackFrames([f0]);
    entries.push({
      key: prop.key,
      ...stacked,
      anchorX: Math.round(stacked.frameW / 2),
      anchorY: stacked.frameH - 4,
      source: 'kenney:isometric-miniature-dungeon'
    });
  }

  // 3. Luzes animadas, barco, efeitos e ícones do 1-Bit Pack
  for (const item of PACK1BIT_PROP_AND_FX_MAP) {
    const frames = item.tiles.map(([c, r]) =>
      extract1BitPackTile(sheet1Bit, c, r, {
        outlinePx: item.outlinePx ?? 2,
        fillCavities: item.fillCavities !== false
      })
    );
    const stacked = hstackFrames(frames);
    entries.push({
      key: item.key,
      ...stacked,
      anchorX: item.isIcon ? 0 : Math.round(stacked.frameW / 2),
      anchorY: item.isIcon ? 0 : stacked.frameH + (item.anchorYOffset || 0),
      source: 'kenney:1-bit-pack'
    });
  }

  // NOTA: Pisos (tile_floor_*) e paredes contínuas (tile_wall_*) permanecem propositalmente
  // no fallback procedural limpo (regra 80/20: ~88% preto #000000 com juntas finas #FFFFFF)
  // para evitar poluição visual sob os personagens!

  const { masterGrid, atlasW, atlasH, manifestSprites } = packSprites(entries, 256);
  const { rgba } = gridToRgba(masterGrid);
  const pngBuffer = encodeIndexed1BitPng(atlasW, atlasH, rgba);

  const manifest = {
    version: 1,
    image: './atlas.png',
    width: atlasW,
    height: atlasH,
    palette: ['#000000', '#FFFFFF', 'transparent'],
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
      `✔ Atlas 1-bit gerado: ${res.spriteCount} sprites (${res.atlasW}x${res.atlasH}px) — ` +
      `atlas.png: ${(res.pngBytes / 1024).toFixed(2)} KB | atlas.json: ${(res.jsonBytes / 1024).toFixed(2)} KB`
    );
  }
}
