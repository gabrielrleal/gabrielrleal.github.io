// Tallgarden — Bootstrap, modal Como Jogar, som mudo, roteamento ?sala= e integração arcana:close
import { isSoundMuted, playUiTick, toggleSoundMute } from './sound.js';

let tvPromise = null;
let phonePromise = null;
let loadedTV = null;
let loadedPhone = null;
let lastFocusBeforeModal = null;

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

function isHelpModalOpen() {
  const modal = document.getElementById('modal-how-to-play');
  return Boolean(modal && !modal.classList.contains('hidden'));
}

function openHelpModal() {
  const modal = document.getElementById('modal-how-to-play');
  if (!modal) return;
  lastFocusBeforeModal = document.activeElement;
  modal.classList.remove('hidden');
  playUiTick();
  document.getElementById('btn-close-help')?.focus();
}

function closeHelpModal() {
  const modal = document.getElementById('modal-how-to-play');
  if (!modal) return;
  modal.classList.add('hidden');
  playUiTick();
  if (lastFocusBeforeModal && typeof lastFocusBeforeModal.focus === 'function') {
    lastFocusBeforeModal.focus();
  } else {
    document.getElementById('btn-create-room')?.focus();
  }
}

function syncMuteButton() {
  const btn = document.getElementById('btn-tv-mute');
  if (!btn) return;
  const muted = isSoundMuted();
  btn.textContent = muted ? '[SOM: OFF]' : '[SOM: ON]';
  btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
}

function closeToCentral() {
  loadedTV?.cleanup?.();
  loadedPhone?.cleanupPeer?.();

  if (window.parent && window.parent !== window) {
    const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.parent.postMessage({ type: 'arcana:close' }, targetOrigin);
    return;
  }

  document.getElementById('screen-tv')?.classList.add('hidden');
  document.getElementById('screen-phone')?.classList.add('hidden');
  document.getElementById('screen-landing')?.classList.remove('hidden');
  document.getElementById('btn-create-room')?.focus();
}

function notifyParentCloseDeferred() {
  if (window.parent && window.parent !== window) {
    const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.parent.postMessage({ type: 'arcana:close-deferred' }, targetOrigin);
  }
}

function setupRemoteNavigation() {
  window.addEventListener('message', e => {
    if (e.data?.type === 'arcana:request-close') {
      if (isHelpModalOpen()) {
        closeHelpModal();
        notifyParentCloseDeferred();
        return;
      }
      closeToCentral();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'XF86Back') {
      e.preventDefault();
      e.stopPropagation();
      if (isHelpModalOpen()) {
        closeHelpModal();
        notifyParentCloseDeferred();
        return;
      }
      closeToCentral();
      return;
    }

    if (e.key === 'Enter') {
      if (isHelpModalOpen()) return;
      const active = document.activeElement;
      if (!active || active === document.body) {
        const tvStageVisible = !document.getElementById('tv-stage')?.classList.contains('hidden');
        if (tvStageVisible && loadedTV) {
          e.preventDefault();
          loadedTV.handleStageActionButton();
        }
      }
      return;
    }

    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      const scopeRoot = isHelpModalOpen()
        ? document.getElementById('modal-how-to-play')
        : document;
      const focusables = Array.from(
        scopeRoot.querySelectorAll('button:not(:disabled), input:not(:disabled)')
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
  syncMuteButton();

  document.getElementById('btn-landing-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-tv-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-epilogue-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-phone-home')?.addEventListener('click', closeToCentral);

  document.getElementById('btn-landing-help')?.addEventListener('click', openHelpModal);
  document.getElementById('btn-tv-help')?.addEventListener('click', openHelpModal);
  document.getElementById('btn-close-help')?.addEventListener('click', closeHelpModal);
  document.getElementById('modal-how-to-play')?.addEventListener('click', e => {
    if (e.target.id === 'modal-how-to-play') closeHelpModal();
  });

  document.getElementById('btn-tv-mute')?.addEventListener('click', () => {
    const muted = toggleSoundMute();
    syncMuteButton();
    if (!muted) playUiTick();
  });

  document.getElementById('btn-create-room')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startHost();
  });

  document.getElementById('btn-open-phone')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.openPhoneMode();
  });

  // TV Lobby & Stage controls
  document.getElementById('btn-reroll-seed')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.rerollSeed();
  });
  document.getElementById('btn-add-bots')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.addBots();
  });
  document.getElementById('btn-start-episode')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startEpisode();
  });
  document.getElementById('btn-tv-action')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.handleStageActionButton();
  });
  document.getElementById('btn-continue-season')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.continueSeason();
  });
  document.getElementById('btn-new-episode')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.newEpisodeFromScratch();
  });

  // Phone controls
  document.getElementById('phone-role-grid')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-role]');
    if (!btn) return;
    const Phone = await loadPhone();
    Phone.selectRole(btn.getAttribute('data-role'));
  });
  document.getElementById('phone-target-filters')?.addEventListener('click', async e => {
    const chip = e.target.closest('[data-target-filter]');
    if (!chip) return;
    const Phone = await loadPhone();
    Phone.setTargetFilter(chip.getAttribute('data-target-filter'));
  });
  document.getElementById('btn-phone-join')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-phone-reconnect')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-phone-leave')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.leaveRoom();
  });
  document.getElementById('btn-phone-epilogue-leave')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.leaveRoom();
  });
  document.getElementById('btn-toggle-secret')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.toggleSecret();
  });
  document.getElementById('phone-targets-list')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-target-id]');
    if (!btn) return;
    const Phone = await loadPhone();
    Phone.selectTarget(btn.getAttribute('data-target-id'));
  });
  document.getElementById('phone-verbs-grid')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-verb]');
    if (!btn) return;
    const Phone = await loadPhone();
    Phone.selectVerb(btn.getAttribute('data-verb'));
  });
  document.getElementById('btn-phone-confirm')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.handleConfirmClick();
  });

  // Roteamento direto para celular via ?sala=XXXX
  const params = new URLSearchParams(window.location.search);
  const sala = params.get('sala') || params.get('room');
  if (sala) {
    loadPhone().then(Phone => Phone.openPhoneMode(sala));
  } else {
    document.getElementById('btn-create-room')?.focus();
  }
});
