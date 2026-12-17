const OPENMOJI_CDN_BASE = 'https://cdn.jsdelivr.net/npm/openmoji@15.0.0/color/svg';
const SPRITE_SIZE = 128;

/**
 * Emojis que olham para a esquerda no OpenMoji e precisam de flip horizontal
 * para marcharem virados para a direita na arena.
 */
const LEFT_FACING_EMOJIS = new Set([
  '🦫', '🐶', '🐱', '🐴', '🐘', '🐳', '🐧', '🐢', '🦖', '🦄', '🦈', '🐉',
  '🚜', '🚗', '🚂', '🚌', '🚁', '✈️', '🐝', '🐦', '🦆', '🐔', '🦇', '🐸', '🦅'
]);

export function shouldFlipEmojiRight(emoji) {
  return LEFT_FACING_EMOJIS.has(String(emoji ?? '').trim());
}

/**
 * Converte um emoji Unicode em código hexadecimal OpenMoji (removendo FE0F).
 */
export function emojiToOpenMojiHex(emoji) {
  const str = String(emoji ?? '').trim();
  if (!str) return '';
  const codes = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (!cp || cp === 0xfe0f) continue;
    codes.push(cp.toString(16).toUpperCase());
  }
  return codes.join('-');
}

export function buildOpenMojiUrl(emoji) {
  const hex = emojiToOpenMojiHex(emoji);
  return hex ? `${OPENMOJI_CDN_BASE}/${hex}.svg` : '';
}

function createCanvas(size) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(size, size);
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }
  return null;
}

/**
 * "Assa" a imagem SVG carregada em um sprite 128x128 com borda branca/creme
 * estilo figurinha recortada (Paper-Cut), sem usar shadowBlur no loop de 60fps.
 */
function bakeStickerFromImage(img) {
  const canvas = createCanvas(SPRITE_SIZE);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pad = 16;
  const drawSize = SPRITE_SIZE - pad * 2;

  // Silhueta sólida creme para criar borda grossa de adesivo
  const silhouette = createCanvas(SPRITE_SIZE);
  const sCtx = silhouette?.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(img, pad, pad, drawSize, drawSize);
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = '#fffdf7';
    sCtx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

    const offsets = [
      [-5, 0], [5, 0], [0, -5], [0, 5],
      [-4, -4], [4, -4], [-4, 4], [4, 4]
    ];
    for (const [ox, oy] of offsets) {
      ctx.drawImage(silhouette, ox, oy);
    }
  }

  // Desenha o OpenMoji colorido por cima da borda de figurinha
  ctx.drawImage(img, pad, pad, drawSize, drawSize);
  return canvas;
}

export class SpriteBaker {
  constructor() {
    this.cache = new Map(); // emoji -> { status: 'loading'|'ready'|'failed', canvas }
  }

  getSprite(emoji) {
    if (!emoji) return null;
    const existing = this.cache.get(emoji);
    if (existing) {
      return existing.status === 'ready' ? existing.canvas : null;
    }

    if (typeof Image === 'undefined') {
      return null;
    }

    const url = buildOpenMojiUrl(emoji);
    if (!url) return null;

    const entry = { status: 'loading', canvas: null };
    this.cache.set(emoji, entry);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const baked = bakeStickerFromImage(img);
      if (baked) {
        entry.canvas = baked;
        entry.status = 'ready';
      } else {
        entry.status = 'failed';
      }
    };
    img.onerror = () => {
      entry.status = 'failed';
    };
    img.src = url;

    return null;
  }

  clear() {
    this.cache.clear();
  }
}
