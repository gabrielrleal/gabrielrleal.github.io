export const PEER_ICE_SERVERS = [
 { urls: 'stun:stun.l.google.com:19302' },
 { urls: 'stun:stun1.l.google.com:19302' },
 {
  urls: 'turn:openrelay.metered.ca:80',
  username: 'openrelayproject',
  credential: 'openrelayproject'
 },
 {
  urls: 'turn:openrelay.metered.ca:443',
  username: 'openrelayproject',
  credential: 'openrelayproject'
 },
 {
  urls: 'turns:openrelay.metered.ca:443?transport=tcp',
  username: 'openrelayproject',
  credential: 'openrelayproject'
 }
];

const loadedScriptsByDoc = new WeakMap();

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

export function showToast(msg, duration = 3200) {
 if (typeof document === 'undefined') return;
 const container = document.getElementById('toast-container');
 if (!container) return;
 const div = document.createElement('div');
 div.className = 'toast-msg';
 div.textContent = msg;
 container.appendChild(div);
 setTimeout(() => {
  div.style.opacity = '0';
  div.style.transition = 'opacity 0.25s';
  setTimeout(() => div.remove(), 260);
 }, duration);
}

export function generateRoomCode() {
 const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
 let code = '';
 for (let i = 0; i < 4; i += 1) {
  code += letters[Math.floor(Math.random() * letters.length)];
 }
 return code;
}

export function needsManualPublicUrl(loc) {
 const host = (loc && loc.hostname) || '';
 return (loc && loc.protocol === 'file:') ||
  host.includes('googleusercontent.com') ||
  host.includes('gstatic.com');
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
  savedUrl = (localStorage.getItem('rinha_public_url') || '').trim();
 } catch (e) {}
 return buildInviteUrl({
  roomCode,
  location: window.location,
  savedUrl,
  referrer: document.referrer
 });
}

export function shouldConfirmExit({ tvVisible, phase, playerCount = 0 } = {}) {
 if (!tvVisible) return false;
 return phase !== 'lobby' || playerCount > 0;
}

export function formatTimer(seconds) {
 const s = Math.max(0, Math.ceil(seconds));
 const mins = Math.floor(s / 60);
 const rem = String(s % 60).padStart(2, '0');
 return `${mins}:${rem}`;
}
