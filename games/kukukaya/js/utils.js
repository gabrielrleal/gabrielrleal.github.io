import { REALMS } from './data.js';
import { SoundFX } from './sound.js';

const loadedScriptsByDoc = new WeakMap();

/**
 * Carrega um script clássico sob demanda uma única vez por documento,
 * deduplicando chamadas concorrentes e permitindo nova tentativa após erro.
 */
export function loadScriptOnce(src, doc = document) {
  let cache = loadedScriptsByDoc.get(doc);
  if (!cache) {
    cache = new Map();
    loadedScriptsByDoc.set(doc, cache);
  }
  if (cache.has(src)) return cache.get(src);

  const existing = doc.querySelector?.(`script[data-dynamic-src="${src}"]`);
  if (existing && existing.dataset?.loaded === 'true') {
    const resolved = Promise.resolve();
    cache.set(src, resolved);
    return resolved;
  }

  const promise = new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.dynamicSrc = src;
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    }, { once: true });
    script.addEventListener('error', () => {
      cache.delete(src);
      script.remove?.();
      reject(new Error(`Falha ao carregar script: ${src}`));
    }, { once: true });
    (doc.head || doc.documentElement || doc.body).appendChild(script);
  });

  cache.set(src, promise);
  return promise;
}

export function showToast(msg, duration = 3500) {
  const container = document.getElementById('toast-container');
  const div = document.createElement('div');
  div.className = 'toast-msg';
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 0.3s';
    setTimeout(() => div.remove(), 300);
  }, duration);
}

export function vibrateMobile(pattern = 90) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch (e) {}
  }
}

export async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try { await navigator.wakeLock.request('screen'); } catch (e) {}
  }
}

export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateRoomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  return code;
}

export function drawTwoRealmEmojis() {
  const shuffled = [...REALMS].sort(() => Math.random() - 0.5);
  return [randomItem(shuffled[0].emojis), randomItem(shuffled[1].emojis)];
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Detector de ambiente sem URL pública direta (Google Sites iframe / file://)
export function needsManualPublicUrl(loc) {
  const host = (loc && loc.hostname) || '';
  return (loc && loc.protocol === 'file:') || host.includes('googleusercontent.com') || host.includes('gstatic.com');
}

export function buildInviteUrl({ roomCode, location, savedUrl = '', referrer = '' }) {
  const q = `?sala=${encodeURIComponent(roomCode)}`;
  if (!needsManualPublicUrl(location)) {
    return `${location.origin}${location.pathname}${q}`;
  }
  const clean = u => u.split('?')[0].split('#')[0];
  if (savedUrl && savedUrl.trim()) return clean(savedUrl.trim()) + q;
  if (referrer && !referrer.includes('googleusercontent.com')) return clean(referrer) + q;
  return clean(location.href) + q;
}

export function isEmbeddedOrLocal() {
  return needsManualPublicUrl(window.location);
}

export function getPublicInviteUrl(roomCode) {
  let savedUrl = '';
  try {
    savedUrl = (localStorage.getItem('kukukaya_public_url') || '').trim();
  } catch (e) {}
  return buildInviteUrl({
    roomCode,
    location: window.location,
    savedUrl,
    referrer: document.referrer
  });
}

export function peerErrorMessage(type) {
  switch (type) {
    case 'peer-unavailable':
      return 'Sala não encontrada. Confira o código de 4 letras na TV.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
    case 'disconnected':
      return 'Sem conexão com o servidor. Verifique o Wi-Fi e tente de novo.';
    case 'browser-incompatible':
      return 'Este navegador não suporta o jogo. Use Chrome ou Safari atualizados.';
    default:
      return 'Não foi possível conectar à TV. Tente novamente.';
  }
}

/* =========================================================================
   4. MOTOR DE DIGITAÇÃO LETRA POR LETRA (INTERPRETAÇÃO DA BRUXA)
========================================================================= */
export const Typewriter = {
  timer: null,
  activeEl: null,
  activeText: '',

  stopAndFlush() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      if (this.activeEl) {
        this.activeEl.textContent = this.activeText;
      }
    }
    this.activeEl = null;
    this.activeText = '';
  },

  typeInto(el, text, speedMs = 28, onDone = null) {
    this.stopAndFlush();
    this.activeEl = el;
    this.activeText = text;
    el.textContent = '';

    const cursor = document.getElementById('interp-cursor');
    cursor.classList.remove('hidden');

    let i = 0;
    this.timer = setInterval(() => {
      if (i >= text.length) {
        clearInterval(this.timer);
        this.timer = null;
        this.activeEl = null;
        this.activeText = '';
        if (onDone) onDone();
        return;
      }
      const ch = text[i];
      el.textContent += ch;
      if (ch !== ' ' && i % 2 === 0) SoundFX.playTypeTick();
      i++;
    }, speedMs);
  }
};
