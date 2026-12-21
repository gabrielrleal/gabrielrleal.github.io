// Tallgarden — Bootstrap, roteamento ?sala=, controle remoto e integração arcana:close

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

function setupRemoteNavigation() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'XF86Back') {
      e.preventDefault();
      closeToCentral();
      return;
    }

    if (e.key === 'Enter') {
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

  document.getElementById('btn-landing-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-tv-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-epilogue-central')?.addEventListener('click', closeToCentral);
  document.getElementById('btn-phone-home')?.addEventListener('click', closeToCentral);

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
