import { shouldConfirmExit } from './utils.js';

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
    document.getElementById('btn-choose-tv')?.focus();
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
    loadedTV.setPaused?.(true);
    document.getElementById('modal-exit-confirm')?.classList.remove('hidden');
    document.getElementById('btn-cancel-exit')?.focus();
    return true;
  }
  closeToCentral();
  return false;
}

function resumeFromExitModal() {
  document.getElementById('modal-exit-confirm')?.classList.add('hidden');
  loadedTV?.setPaused?.(false);
  document.getElementById('btn-back-central')?.focus();
}

function setupRemoteNavigation() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'XF86Back') {
      const tutModal = document.getElementById('modal-tutorial');
      if (tutModal && !tutModal.classList.contains('hidden')) {
        tutModal.classList.add('hidden');
        return;
      }
      const exitModal = document.getElementById('modal-exit-confirm');
      if (exitModal && !exitModal.classList.contains('hidden')) {
        resumeFromExitModal();
        return;
      }
      e.preventDefault();
      requestCloseToCentral();
      return;
    }

    if (document.activeElement?.tagName === 'INPUT') {
      return;
    }

    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      const focusables = Array.from(
        document.querySelectorAll('button:not(:disabled), input:not(:disabled)')
      ).filter(el => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const idx = focusables.indexOf(document.activeElement);
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = idx === -1 ? 0 : (idx + step + focusables.length) % focusables.length;
      focusables[nextIdx]?.focus();
    }
  });
}

window.addEventListener('DOMContentLoaded', () => {
  setupRemoteNavigation();

  const btnLandingBack = document.getElementById('btn-landing-back');
  if (window.parent && window.parent !== window) {
    btnLandingBack?.classList.remove('hidden');
  }
  btnLandingBack?.addEventListener('click', closeToCentral);
  document.getElementById('btn-back-central')?.addEventListener('click', requestCloseToCentral);

  document.getElementById('btn-cancel-exit')?.addEventListener('click', resumeFromExitModal);
  document.getElementById('btn-confirm-exit')?.addEventListener('click', closeToCentral);

  const openTutorial = () => {
    document.getElementById('modal-tutorial')?.classList.remove('hidden');
    document.getElementById('btn-close-tutorial')?.focus();
  };
  document.getElementById('btn-landing-tutorial')?.addEventListener('click', openTutorial);
  document.getElementById('btn-tv-tutorial')?.addEventListener('click', openTutorial);
  document.getElementById('btn-close-tutorial')?.addEventListener('click', () => {
    document.getElementById('modal-tutorial')?.classList.add('hidden');
  });

  document.getElementById('btn-choose-tv')?.addEventListener('click', async () => {
    const tv = await loadTV();
    tv.startHost();
  });

  document.getElementById('btn-choose-phone')?.addEventListener('click', async () => {
    const phone = await loadPhone();
    phone.open('');
  });

  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room');
  if (roomParam) {
    loadPhone().then(phone => phone.open(roomParam));
  } else {
    document.getElementById('btn-choose-tv')?.focus();
  }
});

window.addEventListener('beforeunload', () => {
  loadedTV?.cleanup?.();
  loadedPhone?.cleanupPeer?.();
});
