const loadedScripts = new Map();

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildInviteUrl(roomCode) {
  if (typeof window === 'undefined') return `?room=${encodeURIComponent(roomCode)}`;
  const { origin, pathname, protocol } = window.location;
  const base = protocol === 'file:' || !origin || origin === 'null'
    ? pathname
    : `${origin}${pathname}`;
  return `${base}?room=${encodeURIComponent(roomCode)}`;
}

export function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadedScripts.delete(src);
      reject(new Error(`Falha ao carregar ${src}`));
    };
    document.head.appendChild(script);
  });
  loadedScripts.set(src, promise);
  return promise;
}

export function showToast(message, durationMs = 2600) {
  const el = document.getElementById('toast-box');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.classList.add('hidden');
  }, durationMs);
}

export function shouldConfirmExit({ tvVisible, phase, playerCount }) {
  return Boolean(tvVisible && phase !== 'lobby' && playerCount > 0);
}

export function mapPeerError(err) {
  const type = err?.type || '';
  if (type === 'peer-unavailable') return 'Sala não encontrada na TV. Confira o código!';
  if (type === 'network' || type === 'disconnected') return 'Conexão instável. Tentando reconectar...';
  if (type === 'unavailable-id') return 'Código ocupado, gerando outro...';
  return 'Erro de conexão P2P. Tente novamente.';
}
