import { createTvHost } from './tv-host.js';
import { createPhoneController } from './phone-controller.js';

const screens = {
  landing: document.getElementById('screen-landing'),
  tv: document.getElementById('screen-tv'),
  phone: document.getElementById('screen-phone'),
};

let activeCleanup = null;

function showScreen(name) {
  Object.values(screens).forEach((el) => el?.classList.remove('active'));
  screens[name]?.classList.add('active');
}

function closeToCentral() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (window.parent && window.parent !== window) {
    const targetOrigin =
      window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : '*';
    window.parent.postMessage({ type: 'arcana:close' }, targetOrigin);
  } else {
    window.location.href = '../../index.html';
  }
}

function startTv() {
  if (activeCleanup) activeCleanup();
  showScreen('tv');
  const host = createTvHost({
    stageEl: document.getElementById('tv-stage'),
    roomCodeEl: document.getElementById('tv-room-code'),
  });
  activeCleanup = host.cleanup;
  host.start();
}

function startPhone(prefillRoom = '') {
  if (activeCleanup) activeCleanup();
  showScreen('phone');
  const controller = createPhoneController({
    stageEl: document.getElementById('phone-stage'),
    statusDotEl: document.getElementById('phone-status-dot'),
    diagModalEl: document.getElementById('modal-connection-diag'),
    onExit: () => showScreen('landing'),
  });
  activeCleanup = controller.cleanup;
  controller.start(prefillRoom);
}

document.getElementById('btn-create-tv')?.addEventListener('click', startTv);
document.getElementById('btn-join-phone')?.addEventListener('click', () => {
  const room = new URLSearchParams(window.location.search).get('room') || '';
  startPhone(room);
});
document.getElementById('btn-back-central-landing')?.addEventListener('click', closeToCentral);
document.getElementById('btn-back-central-tv')?.addEventListener('click', closeToCentral);

const modalTutorial = document.getElementById('modal-tutorial');
const openTutorial = () => modalTutorial?.classList.remove('hidden');
const closeTutorial = () => modalTutorial?.classList.add('hidden');
document.getElementById('btn-landing-tutorial')?.addEventListener('click', openTutorial);
document.getElementById('btn-tv-tutorial')?.addEventListener('click', openTutorial);
document.getElementById('btn-close-tutorial')?.addEventListener('click', closeTutorial);
modalTutorial?.addEventListener('click', (e) => {
  if (e.target === modalTutorial) closeTutorial();
});
document.getElementById('btn-phone-leave')?.addEventListener('click', () => {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  showScreen('landing');
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'XF86Back') {
    const modalDiag = document.getElementById('modal-connection-diag');
    if (modalDiag && !modalDiag.classList.contains('hidden')) {
      modalDiag.classList.add('hidden');
      return;
    }
    if (modalTutorial && !modalTutorial.classList.contains('hidden')) {
      modalTutorial.classList.add('hidden');
      return;
    }
    closeToCentral();
  }
});

// Auto-entrar no celular se vier ?room=XXXX na URL
const params = new URLSearchParams(window.location.search);
const roomParam = params.get('room');
if (roomParam) {
  startPhone(roomParam);
} else {
  document.getElementById('btn-create-tv')?.focus();
}
