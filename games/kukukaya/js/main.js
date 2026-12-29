import { SoundFX } from './sound.js';
import {
  showToast,
  vibrateMobile,
  randomItem,
  getPublicInviteUrl,
  validateStartText,
  cleanEndText,
  shouldConfirmExit
} from './utils.js';

let tvPromise = null;
let phonePromise = null;
let dataPromise = null;
let loadedTV = null;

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
      .then(mod => mod.Phone)
      .catch(err => {
        phonePromise = null;
        throw err;
      });
  }
  return phonePromise;
}

function loadData() {
  if (!dataPromise) {
    dataPromise = import('./data.js').catch(err => {
      dataPromise = null;
      throw err;
    });
  }
  return dataPromise;
}

function closeToCentral() {
  document.getElementById('modal-exit-confirm')?.classList.add('hidden');
  if (window.parent && window.parent !== window) {
    const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.parent.postMessage({ type: 'kukukaya:close' }, targetOrigin);
  } else {
    document.getElementById('screen-tv').classList.add('hidden');
    document.getElementById('screen-phone').classList.add('hidden');
    document.getElementById('screen-landing').classList.remove('hidden');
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

  document.getElementById('btn-choose-tv').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startHost();
  });
  document.getElementById('btn-choose-phone').addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.openPhoneMode();
  });
  document.getElementById('btn-back-central').addEventListener('click', requestCloseToCentral);
  document.getElementById('btn-cancel-exit')?.addEventListener('click', () => {
    document.getElementById('modal-exit-confirm')?.classList.add('hidden');
    document.getElementById('btn-back-central')?.focus();
  });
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
  tutModal?.addEventListener('click', e => { if (e.target === tutModal) closeTut(); });
  document.getElementById('btn-fill-bots').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.fillWithBots();
  });
  document.getElementById('btn-start-ritual').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.startRound();
  });
  document.getElementById('btn-new-round').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.newRound();
  });
  document.getElementById('btn-reveal-next').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.advanceReveal();
  });
  document.getElementById('btn-reveal-auto').addEventListener('click', async () => {
    const TV = await loadTV();
    TV.toggleAutoReveal();
  });
  document.getElementById('btn-toggle-sound').addEventListener('click', event => {
    SoundFX.enabled = !SoundFX.enabled;
    event.currentTarget.innerHTML = `<span id="sound-icon">${SoundFX.enabled ? '🥁' : '🔕'}</span> Som: ${SoundFX.enabled ? 'ON' : 'OFF'}`;
  });
  document.getElementById('btn-copy-link').addEventListener('click', async () => {
    const TV = await loadTV();
    const inviteUrl = getPublicInviteUrl(TV.roomCode);
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(inviteUrl);
        showToast('Link da sala copiado!');
        return;
      } catch (e) {}
    }
    const tmp = document.createElement('textarea');
    tmp.value = inviteUrl;
    document.body.appendChild(tmp);
    tmp.select();
    try { document.execCommand('copy'); showToast('Link da sala copiado!'); }
    catch (err) { showToast('Código da sala: ' + TV.roomCode); }
    tmp.remove();
  });

  const modalUrl = document.getElementById('modal-url-config');
  const inputCustomUrl = document.getElementById('input-custom-url');
  document.getElementById('btn-config-url').addEventListener('click', () => {
    try { inputCustomUrl.value = localStorage.getItem('kukukaya_public_url') || ''; } catch (e) {}
    modalUrl.classList.remove('hidden');
    setTimeout(() => inputCustomUrl.focus(), 100);
  });
  document.getElementById('btn-cancel-url').addEventListener('click', () => modalUrl.classList.add('hidden'));
  document.getElementById('btn-save-url').addEventListener('click', async () => {
    const val = inputCustomUrl.value.trim();
    try {
      if (val) localStorage.setItem('kukukaya_public_url', val);
      else localStorage.removeItem('kukukaya_public_url');
    } catch (e) {}
    modalUrl.classList.add('hidden');
    const TV = await loadTV();
    TV.renderQRCode();
    showToast('QR Code atualizado com o link do seu site!');
  });

  document.getElementById('btn-join-room').addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-phone-back').addEventListener('click', () => {
    document.getElementById('phone-conn-diag')?.classList.add('hidden');
    document.getElementById('phone-status-dot')?.setAttribute('aria-expanded', 'false');
    document.getElementById('screen-phone').classList.add('hidden');
    document.getElementById('screen-landing').classList.remove('hidden');
  });
  document.getElementById('phone-status-dot')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.toggleConnectionDiagnostics();
  });
  document.getElementById('btn-close-phone-diag')?.addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.closeConnectionDiagnostics();
    document.getElementById('phone-status-dot')?.focus();
  });
  document.getElementById('phone-conn-diag')?.addEventListener('click', async event => {
    if (event.target !== event.currentTarget) return;
    const Phone = await loadPhone();
    Phone.closeConnectionDiagnostics();
  });
  document.getElementById('btn-phone-leave').addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.leaveRoom();
  });
  document.getElementById('btn-phone-reconnect').addEventListener('click', async () => {
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    const Phone = await loadPhone();
    Phone.joinRoom();
  });
  document.getElementById('btn-confirm-vote').addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.confirmVote();
  });
  document.getElementById('btn-phone-start-ritual').addEventListener('click', async () => {
    const Phone = await loadPhone();
    Phone.send({ type: 'host_start_from_phone' });
  });
  document.getElementById('btn-roll-question').addEventListener('click', async () => {
    vibrateMobile(40);
    const { SECRET_QUESTIONS } = await loadData();
    document.getElementById('input-secret-question').value = randomItem(SECRET_QUESTIONS);
  });
  document.querySelectorAll('.reaction-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const Phone = await loadPhone();
      Phone.sendReaction(btn.dataset.reaction);
    });
  });
  document.getElementById('btn-phone-reveal-pause')?.addEventListener('click', async () => {
    vibrateMobile(30);
    const Phone = await loadPhone();
    Phone.send({ type: 'host_reveal_control', action: 'toggle_pause' });
  });
  document.getElementById('btn-phone-reveal-next')?.addEventListener('click', async () => {
    vibrateMobile(30);
    const Phone = await loadPhone();
    Phone.send({ type: 'host_reveal_control', action: 'next' });
  });
  document.getElementById('btn-phone-new-round')?.addEventListener('click', async () => {
    vibrateMobile(40);
    const Phone = await loadPhone();
    Phone.send({ type: 'host_new_round_from_phone' });
  });
  document.getElementById('btn-submit-step1').addEventListener('click', async () => {
    const cardName = document.getElementById('input-card-name').value.trim();
    const question = document.getElementById('input-secret-question').value.trim();
    if (!cardName) return showToast('Dê um nome para sua carta de tarô!');
    if (!question) return showToast('Escreva ou sorteie sua pergunta secreta!');
    vibrateMobile(60);
    const Phone = await loadPhone();
    Phone.send({ type: 'submit_step1', cardName, question });
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-wait-title').textContent = 'Presságio Enviado!';
    document.getElementById('phone-wait-sub').textContent = 'Aguardando os outros jogadores do círculo...';
    Phone.showView('phone-view-wait');
  });
  document.getElementById('input-end-text').addEventListener('input', async () => {
    const Phone = await loadPhone();
    Phone.updateStep3LivePreview();
  });

  document.getElementById('btn-submit-step2').addEventListener('click', async () => {
    const rawStart = document.getElementById('input-start-text').value;
    const Phone = await loadPhone();
    const res = validateStartText(rawStart, Phone.selectedStep2Starter?.prefix || '');
    if (!res.ok) return showToast(res.error);
    vibrateMobile(60);
    Phone.send({ type: 'submit_step2', startText: res.value });
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-wait-title').textContent = 'Início Enviado!';
    document.getElementById('phone-wait-sub').textContent = 'A Bruxa está puxando a próxima carta...';
    Phone.showView('phone-view-wait');
  });
  document.getElementById('btn-submit-step3').addEventListener('click', async () => {
    const rawEnd = document.getElementById('input-end-text').value;
    const Phone = await loadPhone();
    const endText = cleanEndText(rawEnd, Phone.currentStep3Bridge?.word || '');
    if (!endText) return showToast('Escreva o final da profecia!');
    vibrateMobile(60);
    Phone.send({ type: 'submit_step3', endText, sealId: Phone.selectedSealId || null });
    document.getElementById('btn-phone-reconnect').classList.add('hidden');
    document.getElementById('phone-reaction-bar')?.classList.add('hidden');
    document.getElementById('phone-leader-reveal-controls')?.classList.add('hidden');
    document.getElementById('phone-wait-title').textContent = 'Destino Selado!';
    document.getElementById('phone-wait-sub').textContent = 'Prepare-se e olhe para a TV!';
    Phone.showView('phone-view-wait');
  });

  const phoneEl = document.getElementById('screen-phone');
  const syncVirtualKeyboard = () => {
    const vv = window.visualViewport;
    if (!vv || !phoneEl) return;
    const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    phoneEl.style.setProperty('--vk-inset', `${inset}px`);
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncVirtualKeyboard);
    window.visualViewport.addEventListener('scroll', syncVirtualKeyboard);
  }

  phoneEl?.addEventListener('focusin', event => {
    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      setTimeout(() => {
        syncVirtualKeyboard();
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 250);
    }
  });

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

  window.addEventListener('keydown', event => {
    const modalExit = document.getElementById('modal-exit-confirm');
    const exitModalOpen = modalExit && !modalExit.classList.contains('hidden');
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const activeTag = document.activeElement?.tagName;
      const phoneScreen = document.getElementById('screen-phone');
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (phoneScreen && !phoneScreen.classList.contains('hidden'))) {
        return;
      }
      const tvScreen = document.getElementById('screen-tv');
      const root = exitModalOpen
        ? modalExit
        : (!modalUrl.classList.contains('hidden')
          ? modalUrl
          : (tvScreen && !tvScreen.classList.contains('hidden') ? tvScreen : document.getElementById('screen-landing')));
      const focusables = Array.from(root.querySelectorAll('button:not([disabled]), input, textarea'))
        .filter(el => el.offsetParent !== null);
      if (!focusables.length) return;
      event.preventDefault();
      const currentIndex = focusables.indexOf(document.activeElement);
      if (currentIndex === -1) {
        focusables[0].focus();
        return;
      }
      const delta = (event.key === 'ArrowRight' || event.key === 'ArrowDown') ? 1 : -1;
      focusables[(currentIndex + delta + focusables.length) % focusables.length].focus();
      return;
    }

    if (event.key !== 'Escape' && event.key !== 'BrowserBack' && event.key !== 'XF86Back') return;
    const phoneDiag = document.getElementById('phone-conn-diag');
    if (phoneDiag && !phoneDiag.classList.contains('hidden')) {
      phoneDiag.classList.add('hidden');
      document.getElementById('phone-status-dot')?.setAttribute('aria-expanded', 'false');
      document.getElementById('phone-status-dot')?.focus();
      return;
    }
    if (exitModalOpen) {
      modalExit.classList.add('hidden');
      document.getElementById('btn-back-central')?.focus();
      return;
    }
    if (!modalUrl.classList.contains('hidden')) {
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
      return;
    }
    if (event.data?.type === 'kukukaya:close') {
      document.getElementById('modal-exit-confirm')?.classList.add('hidden');
      document.getElementById('screen-tv').classList.add('hidden');
      document.getElementById('screen-phone').classList.add('hidden');
      document.getElementById('screen-landing').classList.remove('hidden');
    }
  });
});
