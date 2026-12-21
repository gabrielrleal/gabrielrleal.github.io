const GAMES_URL = './games.json';

const launcher = document.getElementById('launcher');
const stage = document.getElementById('game-stage');
const frame = document.getElementById('game-frame');
const grid = document.getElementById('game-grid');

function isValidGame(game) {
  return game && typeof game.id === 'string' && /^[a-z0-9-]+$/i.test(game.id)
    && typeof game.title === 'string' && game.title.trim()
    && typeof game.description === 'string'
    && typeof game.icon === 'string'
    && typeof game.path === 'string' && /^\.\/[\w./-]+\.html$/i.test(game.path)
    && typeof game.enabled === 'boolean';
}

let lastOpenedGameId = null;

function openGame(game) {
  if (!isValidGame(game)) return;
  lastOpenedGameId = game.id;
  frame.src = game.path;
  launcher.classList.add('hidden');
  stage.classList.remove('hidden');
  frame.focus();
  history.replaceState({ game: game.id }, '', `#jogo=${encodeURIComponent(game.id)}`);
}

function closeGame() {
  clearTimeout(pendingCloseTimer);
  frame.src = 'about:blank';
  stage.classList.add('hidden');
  launcher.classList.remove('hidden');
  history.replaceState({}, '', location.pathname);
  const targetCard =
    (lastOpenedGameId && document.querySelector(`.game-card[data-game-id="${lastOpenedGameId}"]`)) ||
    document.querySelector('.game-card');
  targetCard?.focus();
}

function renderGames(games) {
  grid.replaceChildren();

  if (!Array.isArray(games)) {
    throw new TypeError('O catálogo de jogos é inválido');
  }

  const validGames = games.filter(isValidGame);
  const ids = new Set(validGames.map(game => game.id));
  if (ids.size !== validGames.length) {
    throw new TypeError('O catálogo contém IDs duplicados');
  }

  validGames.filter(game => game.enabled).forEach(game => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-card';
    card.dataset.gameId = game.id;

    const icon = document.createElement('span');
    icon.className = 'game-card__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = game.icon;

    const title = document.createElement('h2');
    title.textContent = game.title;

    const description = document.createElement('p');
    description.textContent = game.description;

    card.append(icon, title, description);
    card.addEventListener('click', () => openGame(game));
    grid.appendChild(card);
  });

  if (!validGames.some(game => game.enabled)) {
    const empty = document.createElement('p');
    empty.textContent = 'Nenhum jogo disponível no momento.';
    grid.appendChild(empty);
  }
}

async function init() {
  try {
    const response = await fetch(GAMES_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível carregar os jogos');

    const games = await response.json();
    renderGames(games);

    const selectedId = new URLSearchParams(location.hash.slice(1)).get('jogo');
    const selected = Array.isArray(games)
      ? games.find(game => isValidGame(game) && game.enabled && game.id === selectedId)
      : null;
    if (selected) {
      openGame(selected);
    } else {
      document.querySelector('.game-card')?.focus();
    }
  } catch (error) {
    grid.replaceChildren();
    const message = document.createElement('p');
    message.textContent = 'Não foi possível abrir a central de jogos.';
    grid.appendChild(message);
    console.error(error);
  }
}

const fullscreenBtn = document.getElementById('fullscreen-button');
const fullscreenSupported = Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);

function syncFullscreenButton() {
  if (!fullscreenBtn) return;
  const isFs = Boolean(document.fullscreenElement);
  const label = isFs ? 'Sair da tela cheia' : 'Tela cheia';
  fullscreenBtn.setAttribute('aria-label', label);
  fullscreenBtn.title = label;
  const textEl = fullscreenBtn.querySelector('.icon-button__label');
  if (textEl) textEl.textContent = isFs ? 'Sair' : 'Tela cheia';
}

if (fullscreenBtn) {
  if (!fullscreenSupported) {
    fullscreenBtn.classList.add('hidden');
  } else {
    syncFullscreenButton();
    document.addEventListener('fullscreenchange', syncFullscreenButton);
    fullscreenBtn.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen?.();
        } else {
          await document.documentElement.requestFullscreen();
        }
      } catch (error) {
        console.warn(error);
      }
    });
  }
}

const BACK_KEYS = new Set(['Escape', 'BrowserBack', 'XF86Back']);
let pendingCloseTimer = null;

function handleLauncherArrows(key) {
  const cards = Array.from(document.querySelectorAll('.game-card'))
    .filter(el => el.offsetParent !== null);
  const fsVisible = fullscreenBtn && fullscreenBtn.offsetParent !== null;
  const focusables = fsVisible ? [fullscreenBtn, ...cards] : cards;
  if (!focusables.length) return;

  const active = document.activeElement;
  if (focusables.indexOf(active) === -1) {
    (cards[0] || focusables[0]).focus();
    return;
  }

  // Navegação espacial 2D nas setas verticais (ArrowUp / ArrowDown)
  if ((key === 'ArrowDown' || key === 'ArrowUp') && cards.length > 1) {
    if (active === fullscreenBtn && key === 'ArrowDown') {
      cards[0].focus();
      return;
    }
    const cardIdx = cards.indexOf(active);
    if (cardIdx !== -1) {
      const activeRect = active.getBoundingClientRect();
      const activeCenterX = activeRect.left + activeRect.width / 2;
      const candidates = cards.filter(c => {
        if (c === active) return false;
        const r = c.getBoundingClientRect();
        return key === 'ArrowDown' ? r.top > activeRect.top + 20 : r.top < activeRect.top - 20;
      });
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          const dyA = Math.abs(ra.top - activeRect.top);
          const dyB = Math.abs(rb.top - activeRect.top);
          if (Math.abs(dyA - dyB) > 24) return dyA - dyB;
          return Math.abs(ra.left + ra.width / 2 - activeCenterX) - Math.abs(rb.left + rb.width / 2 - activeCenterX);
        });
        candidates[0].focus();
        return;
      }
      if (key === 'ArrowUp' && fsVisible) {
        fullscreenBtn.focus();
        return;
      }
    }
  }

  const currentIndex = focusables.indexOf(active);
  const delta = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
  const nextIndex = (currentIndex + delta + focusables.length) % focusables.length;
  focusables[nextIndex].focus();
}

window.addEventListener('keydown', event => {
  const stageOpen = !stage.classList.contains('hidden');
  if (stageOpen) {
    if (BACK_KEYS.has(event.key)) {
      event.preventDefault();
      clearTimeout(pendingCloseTimer);
      const targetOrigin = location.origin === 'null' ? '*' : location.origin;
      frame.contentWindow?.postMessage({ type: 'arcana:request-close' }, targetOrigin);
      pendingCloseTimer = setTimeout(closeGame, 150);
    }
    return;
  }

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    handleLauncherArrows(event.key);
  }
});
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow) return;
  if (event.origin !== location.origin && event.origin !== 'null') return;
  if (event.data?.type === 'arcana:close-deferred') {
    clearTimeout(pendingCloseTimer);
    return;
  }
  if (event.data?.type === 'kukukaya:close' || event.data?.type === 'arcana:close') {
    clearTimeout(pendingCloseTimer);
    closeGame();
  }
});

init();
