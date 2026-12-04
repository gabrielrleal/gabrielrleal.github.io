import { ROOSTER_NAMES } from './data.js';
import { showToast, shouldConfirmExit } from './utils.js';

let tvPromise = null;
let phonePromise = null;
let loadedTV = null;
let loadedPhone = null;

function loadTV() {
  if (!tvPromise) {
    tvPromise = import('./tv-host.js')
      .then(mod => {
        loadedTV = mod.TV;
        return mod.TV;
      })
      .catch(err => {
        tvPromise = null;
        throw err;
      });
  }
  return tvPromise;
}

function loadPhone() {
  if (!phonePromise) {
    phonePromise = import('./phone-controller.js')
      .then(mod => {
        loadedPhone = mod.Phone;
        return mod.Phone;
      })
      .catch(err => {
        phonePromise = null;
        throw err;
      });
  }
  return phonePromise;
}

function closeToCentral() {
  document.getElementById('modal-exit-confirm')?.classList.add('hidden');
  loadedTV?.cleanup?.();
  loadedPhone?.cleanupPeer?.();

  if (window.parent && window.parent !== window) {
    const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.parent.postMessage({ type: 'arcana:close' }, targetOrigin);
  } else {
    document.getElementById('screen-tv')?.classList.add('hidden');
    document.getElementById('screen-phone')?.classList.add('hidden');
    document.getElementById('screen-landing')?.classList.remove('hidden');
  }
}

function requestCloseToCentral() {
  const tvScreen = document.getElementById('screen-tv');
  const tvVisible = Boolean(tvScreen && !tvScreen.classList.contains('hidden'));
  if (
    tvVisible &&
    loadedTV &&
    shouldConfirmExit({
      tvVisible,
      phase: loadedTV.phase,
      playerCount: loadedTV.players?.length || 0
    })
  ) {
    const modalExit = document.getElementById('modal-exit-confirm');
    modalExit?.classList.remove('hidden');
    document.getElementById('btn-cancel-exit')?.focus();
    return true;
  }
  closeToCentral();
  return false;
}

window.addEventListener('DOMContentLoaded', () => {
  const btnLandingBack = document.getElementById('btn-landing-back');
  if (window.parent && window.parent !== window) {
    btnLandingBack?.classList.remove('hidden');
  }
  btnLandingBack?.addEventListener('click', closeToCentral);

  document.getElementById('btn-choose-tv')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startHost();
  });

  document.getElementById('btn-choose-phone')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.openPhoneMode();
  });

  document.getElementById('btn-back-central')?.addEventListener('click', requestCloseToCentral);
  document.getElementById('btn-cancel-exit')?.addEventListener('click', () => {
    document.getElementById('modal-exit-confirm')?.classList.add('hidden');
    document.getElementById('btn-back-central')?.focus();
  });
  document.getElementById('btn-confirm-exit')?.addEventListener('click', closeToCentral);

  // Ações da TV
  document.getElementById('btn-fill-bots')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.fillWithBots();
  });
  document.getElementById('btn-open-workshop')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.openWorkshop();
  });
  document.getElementById('btn-start-tournament')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startTournament();
  });
  document.getElementById('btn-start-match')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startNextMatch();
  });
  document.getElementById('btn-rematch-workshop')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.openWorkshop();
  });
  document.getElementById('btn-back-lobby')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.backToLobby();
  });

  // Modal URL pública
  const modalUrl = document.getElementById('modal-url-config');
  const inputCustomUrl = document.getElementById('input-custom-url');
  document.getElementById('btn-config-url')?.addEventListener('click', () => {
    try { inputCustomUrl.value = localStorage.getItem('rinha_public_url') || ''; } catch (e) {}
    modalUrl?.classList.remove('hidden');
    setTimeout(() => inputCustomUrl?.focus(), 60);
  });
  document.getElementById('btn-cancel-url')?.addEventListener('click', () => {
    modalUrl?.classList.add('hidden');
  });
  document.getElementById('btn-save-url')?.addEventListener('click', async () => {
    const val = inputCustomUrl?.value.trim() || '';
    try {
      if (val) localStorage.setItem('rinha_public_url', val);
      else localStorage.removeItem('rinha_public_url');
    } catch (e) {}
    modalUrl?.classList.add('hidden');
    const TV = await loadTV();
    TV.renderQRCode();
    showToast('QR Code atualizado!');
  });

  // Ações do Celular
  document.getElementById('btn-phone-back')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.leaveRoom();
  });
  document.getElementById('btn-join-random-name')?.addEventListener('click', () => {
    const input = document.getElementById('input-player-name');
    if (input) {
      input.value = ROOSTER_NAMES[Math.floor(Math.random() * ROOSTER_NAMES.length)];
    }
  });
  document.getElementById('btn-join-room')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-random-rooster')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.randomizeRooster();
  });
  document.getElementById('tab-powers')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.setTab('powers');
  });
  document.getElementById('tab-fun')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.setTab('fun');
  });
  document.getElementById('btn-st-smaller')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.adjustSelected({ scaleDelta: -0.15 });
  });
  document.getElementById('btn-st-bigger')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.adjustSelected({ scaleDelta: 0.15 });
  });
  document.getElementById('btn-st-rot-l')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.adjustSelected({ rotDelta: -18 });
  });
  document.getElementById('btn-st-rot-r')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.adjustSelected({ rotDelta: 18 });
  });
  document.getElementById('btn-st-delete')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.adjustSelected({ remove: true });
  });
  document.getElementById('btn-rooster-ready')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.submitRooster();
  });
  document.getElementById('btn-edit-again')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.showView('phone-workshop');
    Phone.renderWorkshop();
  });

  // Abrir modo celular direto se ?sala=XXXX vier pelo QR Code
  const params = new URLSearchParams(window.location.search);
  let roomParam = params.get('sala') || params.get('room');
  if (!roomParam && window.location.hash) {
    const match = window.location.hash.match(/sala=([A-Za-z0-9]{4})/i);
    if (match) roomParam = match[1];
  }
  if (roomParam) {
    loadPhone().then(Phone => Phone.openPhoneMode(roomParam));
  } else {
    document.getElementById('btn-choose-tv')?.focus();
  }

  // Navegação por controle remoto (TV) e tecla Voltar
  window.addEventListener('keydown', event => {
    const modalExit = document.getElementById('modal-exit-confirm');
    const exitModalOpen = modalExit && !modalExit.classList.contains('hidden');

    if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const activeTag = document.activeElement?.tagName;
      const phoneScreen = document.getElementById('screen-phone');
      if (
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        (phoneScreen && !phoneScreen.classList.contains('hidden'))
      ) {
        return;
      }

      const tvScreen = document.getElementById('screen-tv');
      const root = exitModalOpen
        ? modalExit
        : (modalUrl && !modalUrl.classList.contains('hidden')
          ? modalUrl
          : (tvScreen && !tvScreen.classList.contains('hidden')
            ? tvScreen
            : document.getElementById('screen-landing')));

      const focusables = Array.from(root.querySelectorAll('button:not([disabled]), input'))
        .filter(el => el.offsetParent !== null);
      if (!focusables.length) return;

      event.preventDefault();
      const currentIndex = focusables.indexOf(document.activeElement);
      if (currentIndex === -1) {
        focusables[0].focus();
        return;
      }
      const delta = (event.key === 'ArrowRight' || event.key === 'ArrowDown') ? 1 : -1;
      const isVertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      const nextIndex = isVertical
        ? Math.max(0, Math.min(focusables.length - 1, currentIndex + delta))
        : (currentIndex + delta + focusables.length) % focusables.length;
      focusables[nextIndex].focus();
      return;
    }

    if (event.key !== 'Escape' && event.key !== 'BrowserBack' && event.key !== 'XF86Back') return;
    if (exitModalOpen) {
      modalExit.classList.add('hidden');
      document.getElementById('btn-back-central')?.focus();
      return;
    }
    if (modalUrl && !modalUrl.classList.contains('hidden')) {
      modalUrl.classList.add('hidden');
      return;
    }
    requestCloseToCentral();
  });

  window.addEventListener('message', event => {
    if (event.source !== window.parent) return;
    if (event.origin !== window.location.origin && event.origin !== 'null') return;
    if (event.data?.type === 'arcana:request-close') {
      const deferred = requestCloseToCentral();
      if (deferred) {
        const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
        window.parent.postMessage({ type: 'arcana:close-deferred' }, targetOrigin);
      }
    }
  });
});
