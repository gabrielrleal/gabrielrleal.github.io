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

function normalizeToken(token) {
  return String(token || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[.,;:!?…\-–—"“”'‘’()]+|[.,;:!?…\-–—"“”'‘’()]+$/g, '');
}

function stripLeadingTokens(text, prefixText) {
  let cleaned = String(text || '');
  const prefixTokens = formatBridgeWord(prefixText)
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);

  if (prefixTokens.length > 0 && cleaned) {
    const rawTokens = cleaned.split(/\s+/);
    if (rawTokens.length >= prefixTokens.length) {
      const matchesAll = prefixTokens.every((pt, idx) => normalizeToken(rawTokens[idx]) === pt);
      if (matchesAll) {
        cleaned = rawTokens
          .slice(prefixTokens.length)
          .join(' ')
          .replace(/^[\s.…,:;\-–—]+/, '')
          .trim();
      }
    }
  }
  return cleaned;
}

function lowercaseLeadingWord(text) {
  if (!text) return '';
  const firstToken = text.split(/\s+/)[0] || '';
  if (
    text.length >= 2 &&
    /^[A-ZÀ-Ý][a-zà-ý]/.test(text) &&
    !/^[A-ZÀ-Ý][a-zà-ý]*[A-ZÀ-Ý-]/.test(firstToken)
  ) {
    return text.charAt(0).toLowerCase() + text.slice(1);
  }
  return text;
}

export function formatBridgeWord(word) {
  return String(word || '').trim().replace(/[.…]+$/, '').trim();
}

export function formatBotStart(template, cardName) {
  const safeCard = String(cardName || '').trim() || 'Essa carta';
  return String(template || '').replace(/\{carta\}/g, safeCard);
}

export function buildRoundDeck(playerCount, witchCards, destinySeals, drawEmojisFn = drawTwoRealmEmojis) {
  const n = Math.max(3, Math.min(8, Number(playerCount) || 3));
  const shuffledBridges = [...witchCards].sort(() => Math.random() - 0.5);
  const shuffledSeals = [...destinySeals].sort(() => Math.random() - 0.5);
  return Array.from({ length: n }, (_, i) => ({
    idx: i,
    emojis: drawEmojisFn(),
    creatorIdx: i,
    cardName: '',
    startAuthorIdx: (i + 1) % n,
    startText: '',
    bridge: shuffledBridges[i % shuffledBridges.length],
    endAuthorIdx: (i + 2) % n,
    endText: '',
    sealId: shuffledSeals[i % shuffledSeals.length].id,
    targetIdx: n === 3 ? i : (i + 3) % n,
    votes: 0
  }));
}

export function getQuestionsForPack(packId, packs = []) {
  const found = packs.find(p => p.id === packId);
  if (found && Array.isArray(found.questions) && found.questions.length) {
    return found.questions;
  }
  return packs[0]?.questions || [];
}

export function assignScoreboardTitles(players = [], cards = []) {
  const topScore = Math.max(0, ...players.map(p => Number(p.score) || 0));
  const sortedCards = [...cards].sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const topCard = sortedCards[0] || null;
  const fallbackPool = [
    '🧿 Vidente de Boteco',
    '🕯️ Aprendiz do Tarô',
    '⚡ Oráculo Surpresa',
    '🐍 Conselheiro Oculto',
    '🔥 Chama do Grupo',
    '🎭 Alma do Ritual',
    '🌙 Guardião Astral',
    '🃏 Místico Audacioso'
  ];

  return players.map((p, idx) => {
    if ((Number(p.score) || 0) === topScore && topScore > 0) {
      return '👑 Oráculo Supremo';
    }
    if (topCard && topCard.endAuthorIdx === idx) {
      return '✍️ Mão do Destino';
    }
    if (topCard && topCard.startAuthorIdx === idx) {
      return '🃏 Profeta do Caos';
    }
    if (topCard && topCard.creatorIdx === idx) {
      return '🔮 Forjador da Carta';
    }
    return fallbackPool[idx % fallbackPool.length];
  });
}

export function buildStep2Starters(cardName) {
  const name = String(cardName || '').trim() || 'Essa carta';
  return [
    { id: 'anuncia', label: '...anuncia', prefix: `${name} anuncia `, placeholder: 'uma virada inesperada no teu mês' },
    { id: 'traz', label: '...traz', prefix: `${name} traz `, placeholder: 'um sinal suspeito na hora do boleto' },
    { id: 'voce_vai', label: 'Você vai...', prefix: 'Você vai ', placeholder: `encontrar ${name} no meio da rua` },
    { id: 'livre', label: '✍️ Livre', prefix: '', placeholder: `${name} está te vigiando agora` }
  ];
}

export function cleanStartText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:…]+$/, '')
    .trim();
}

export function composeStartText(bodyText, selectedPrefix = '') {
  const prefix = String(selectedPrefix || '').replace(/\s+/g, ' ').trim();
  const bodyNormalized = String(bodyText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s.…,:;\-–—]+/, '')
    .trim();

  if (!prefix) {
    return cleanStartText(bodyNormalized);
  }

  let body = stripLeadingTokens(bodyNormalized, prefix);
  body = lowercaseLeadingWord(cleanStartText(body));
  if (!body) return '';

  return cleanStartText(`${prefix} ${body}`);
}

export function validateStartText(bodyText, selectedPrefix = '') {
  const prefix = String(selectedPrefix || '').replace(/\s+/g, ' ').trim();
  const normalized = String(bodyText || '').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return {
      ok: false,
      error: prefix ? 'Complete a frase com a sua ideia!' : 'Escreva o começo da profecia!'
    };
  }
  if (normalized.endsWith('?')) {
    return { ok: false, error: 'Escreva uma previsão, não uma pergunta!' };
  }

  const composed = composeStartText(normalized, prefix);
  if (!composed) {
    return { ok: false, error: 'Complete a frase com a sua ideia!' };
  }

  if (!prefix && composed.split(/\s+/).filter(Boolean).length < 2) {
    return { ok: false, error: 'Escreva pelo menos uma frase curta!' };
  }

  return { ok: true, value: composed };
}

export function cleanEndText(text, bridgeWord = '') {
  let cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s.…,:;\-–—]+/, '')
    .trim();

  if (!cleaned) return '';

  cleaned = stripLeadingTokens(cleaned, bridgeWord);
  if (!cleaned) return '';

  return lowercaseLeadingWord(cleaned);
}

export function ensureEndPunctuation(text) {
  const trimmed = String(text || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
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
    document.getElementById('interp-cursor')?.classList.add('hidden');
  },

  typeInto(el, text, speedMs = 28, onDone = null) {
    this.stopAndFlush();
    this.activeEl = el;
    this.activeText = text;
    el.textContent = '';

    const cursor = document.getElementById('interp-cursor');
    cursor?.classList.remove('hidden');

    let i = 0;
    this.timer = setInterval(() => {
      if (i >= text.length) {
        clearInterval(this.timer);
        this.timer = null;
        this.activeEl = null;
        this.activeText = '';
        cursor?.classList.add('hidden');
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
