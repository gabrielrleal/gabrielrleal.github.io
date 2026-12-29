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
      phase: loadedTV.phase === 'chronicle' ? 'results' : loadedTV.phase,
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
      const diagModal = document.getElementById('modal-phone-diag');
      if (diagModal && !diagModal.classList.contains('hidden')) {
        loadedPhone?.closeDiagnostics?.();
        return;
      }
      e.preventDefault();
      requestCloseToCentral();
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

  document.getElementById('btn-choose-tv')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startHost();
  });

  document.getElementById('btn-choose-phone')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.openPhoneMode();
  });

  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room');
  if (roomParam) {
    loadPhone().then(Phone => Phone.openPhoneMode(roomParam));
  } else {
    document.getElementById('btn-choose-tv')?.focus();
  }

  document.getElementById('btn-back-central')?.addEventListener('click', requestCloseToCentral);
  document.getElementById('btn-cancel-exit')?.addEventListener('click', resumeFromExitModal);
  document.getElementById('btn-confirm-exit')?.addEventListener('click', closeToCentral);

  const tutModal = document.getElementById('modal-tutorial');
  const openTut = () => {
    tutModal?.classList.remove('hidden');
    document.getElementById('btn-close-tutorial')?.focus();
  };
  const closeTut = () => tutModal?.classList.add('hidden');
  document.getElementById('btn-landing-tutorial')?.addEventListener('click', openTut);
  document.getElementById('btn-tv-tutorial')?.addEventListener('click', openTut);
  document.getElementById('btn-close-tutorial')?.addEventListener('click', closeTut);
  tutModal?.addEventListener('click', e => {
    if (e.target === tutModal) closeTut();
  });

  // TV Actions
  document.getElementById('btn-tv-mute')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.toggleMute();
  });
  document.getElementById('btn-fill-bots')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.fillWithBots(4);
  });
  document.getElementById('btn-lobby-start')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startGame();
  });
  document.getElementById('btn-tv-next')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.advanceStep();
  });
  document.getElementById('book-chapter-actions')?.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const TV = await loadTV();
    if (btn.id === 'btn-finish-story') {
      TV.finishStory();
      return;
    }
    const nextPlace = btn.getAttribute('data-next-place');
    if (nextPlace) TV.nextChapter(nextPlace);
  });
  document.getElementById('btn-copy-story')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.copyChronicle();
  });
  document.getElementById('btn-download-png')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.downloadCard();
  });
  document.getElementById('btn-play-again')?.addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startHost();
  });

  document.getElementById('tv-lobby-players')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-remove-id]');
    if (!btn) return;
    const TV = await loadTV();
    TV.removePlayerFromLobby(btn.getAttribute('data-remove-id'));
  });

  // Phone Actions
  document.getElementById('btn-phone-join')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-phone-back')?.addEventListener('click', closeToCentral);
  document.getElementById('phone-status-dot')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.toggleDiagnostics();
  });
  document.getElementById('btn-close-phone-diag')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.closeDiagnostics();
  });
  document.getElementById('modal-phone-diag')?.addEventListener('click', async e => {
    if (e.target?.id !== 'modal-phone-diag') return;
    const Phone = await loadPhone();
    Phone.closeDiagnostics();
  });

  document.getElementById('phone-selfie-input')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const Phone = await loadPhone();
    await Phone.handleSelfieFile(file);
    e.target.value = '';
  });

  document.getElementById('btn-clear-selfie')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.clearSelfie();
  });

  document.getElementById('phone-styles')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-style]');
    if (!btn) return;
    const Phone = await loadPhone();
    Phone.selectedStyle = btn.getAttribute('data-style');
    Phone.renderStyles();
  });

  document.getElementById('phone-controls-body')?.addEventListener('click', async e => {
    const target = e.target.closest('button');
    if (!target) return;
    const Phone = await loadPhone();

    if (target.id === 'btn-phone-leave') {
      Phone.conn?.send({ type: 'leave' });
      Phone.cleanupPeer();
      Phone.showConnectForm();
      return;
    }
    if (target.id === 'btn-phone-copy') {
      Phone.copyStory();
      return;
    }
    const vip = target.getAttribute('data-vip-cmd');
    if (vip) return Phone.sendVipCmd(vip);

    const emoji = target.getAttribute('data-react');
    if (emoji) return Phone.sendReact(emoji);

    const voteNext = target.getAttribute('data-vote-next');
    if (voteNext) return Phone.sendNextVote(voteNext);

    const optId = target.getAttribute('data-option-id');
    if (optId) Phone.sendChoice(optId);
  });
});
