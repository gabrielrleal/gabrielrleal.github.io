import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { CLIMAX_CHAPTER, StoryState } from '../games/masmorra-do-caos/game-state.js';
import { GAME_CONFIG } from '../games/masmorra-do-caos/js/config.js';
import {
  buildConnectionDiagnostics,
  Phone,
  summarizeIceServers
} from '../games/masmorra-do-caos/js/phone-controller.js';
import {
  buildStateDelta,
  sanitizeName,
  validateClientMessage
} from '../games/masmorra-do-caos/js/protocol.js';
import {
  renderAvatarSvg,
  renderCastSvg,
  renderIntruderSvg,
  renderSceneSvg
} from '../games/masmorra-do-caos/js/illustrations.js';
import {
  getPlaceById,
  INTRUDERS,
  NIGHT_GOALS,
  PLACES
} from '../games/masmorra-do-caos/js/world-data.js';
import {
  createDirectorState,
  expandGrammar,
  generateDirectedScene,
  NARRATIVE_GRAMMAR,
  resolveDirectedOutcome
} from '../games/masmorra-do-caos/js/story-director.js';

function makeFixedRng(val = 0.25) {
  return () => val;
}

test('world-data: grafo de 9 lugares é íntegro, com 3 vizinhos por lugar e opções citando amigos com gênero neutro', () => {
  const placeIds = new Set(PLACES.map(p => p.id));
  assert.ok(NIGHT_GOALS.length >= 4);
  for (const place of PLACES) {
    assert.ok(place.neighbors.length >= 3, `${place.id} deveria ter 3 vizinhos`);
    for (const n of place.neighbors) {
      assert.ok(placeIds.has(n), `vizinho inválido ${n} em ${place.id}`);
      assert.notEqual(n, place.id);
    }
    const scene = generateDirectedScene({
      placeId: place.id,
      players: [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: 'Beto' }],
      rng: makeFixedRng(0.1)
    });
    assert.equal(scene.options.length, 4);
    const anaFuga = scene.optionsByPlayer.p1.find(o => o.vibe === 'fuga');
    assert.ok(anaFuga.label.includes('Beto'));
    assert.ok(!anaFuga.reactionLine.includes('toda dele'));
  }
});

test('StoryState: zero frases duplicadas no mesmo capítulo (combos), desfecho cruzado, badges e votação no celular', () => {
  const state = new StoryState(makeFixedRng(0.1));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.addPlayer({ id: 'p3', name: 'Lulu' });

  state.startStory();
  state.skipIntro();
  assert.equal(state.currentScene.place.id, 'taverna');

  state.openChoices();
  // Ana e Lulu escolhem caos (combo sem repetir frase!); Beto escolhe fuga (contraste!)
  state.submitChoice('p1', 'caos');
  state.submitChoice('p2', 'fuga');
  state.submitChoice('p3', 'caos');

  state.beginReveal();
  // Plot Twist (#1): Beto (minoria fuga) deve ser revelado POR ÚLTIMO!
  assert.equal(state.revealBeats[state.revealBeats.length - 1].playerId, 'p2');
  while (state.phase === 'scene_reveal') state.advanceReveal();

  assert.equal(state.phase, 'chapter_end');
  const ch1 = state.chapters[0];
  // Ana e Lulu têm frases distintas mesmo escolhendo a mesma vibe!
  const stripped = ch1.reactions.map(r => r.replace(/^(Ana|Beto|Lulu)\s+/, ''));
  assert.equal(new Set(stripped).size, stripped.length);

  // Desfecho cruza Ana e Beto
  assert.ok(state.narration.includes('Ana'));
  assert.ok(state.narration.includes('Beto'));
  assert.equal(state.players[0].badge, 'chaos');

  // Votação de destino pelo celular
  const dest = state.nextDestinations[0];
  assert.equal(state.submitNextVote('p1', dest.id).allVoted, false);
  assert.equal(state.submitNextVote('p2', dest.id).allVoted, false);
  assert.equal(state.submitNextVote('p3', dest.id).allVoted, true);
  state.resolveNextVote();
  assert.equal(state.chapterNumber, 2);
  assert.equal(state.currentScene.place.id, dest.id);
});

test('StoryState: consequência causal Banquete -> Masmorra, clímax no cap 4, título sem duplicata e veredito do objetivo', () => {
  const state = new StoryState(makeFixedRng(0.2));
  state.fillWithBots(2);
  state.startStory();
  state.startNextChapter('banquete');
  state.openChoices();
  state.submitChoice(state.players[0].id, 'caos');
  state.submitChoice(state.players[1].id, 'caos');
  state.beginReveal();
  while (state.phase === 'scene_reveal') state.advanceReveal();

  assert.equal(state.nextDestinations.length, 1);
  assert.equal(state.nextDestinations[0].id, 'masmorra');
  assert.equal(state.players[0].badge, 'cuffs');

  while (state.chapterNumber < CLIMAX_CHAPTER) {
    state.startNextChapter(state.nextDestinations[0]?.id);
    state.openChoices();
    state.beginReveal();
    while (state.phase === 'scene_reveal') state.advanceReveal();
  }
  assert.equal(state.getSnapshot().isClimaxMoment, true);

  state.finishStory();
  assert.equal(state.awards.length, state.players.length, 'todo jogador deve receber 1 prêmio exclusivo');
  assert.equal(new Set(state.awards.map(a => a.player)).size, state.players.length);
  assert.ok(state.goalVerdict.length > 10);
  const parts = state.storyTitle.replace('A Noite em que ', '').split(' e ');
  if (parts.length === 2) {
    assert.notEqual(parts[0], parts[1], 'título final não deve duplicar o mesmo trecho');
  }

  const share = state.buildShareableText();
  assert.ok(share.includes('Objetivo original:'));
  assert.ok(share.includes(state.goalVerdict));
});

test('protocol: valida join, choose, vote_next, react e vip_cmd e personaliza delta por jogador', () => {
  assert.equal(sanitizeName(' <b>Ana</b> '), 'bAna/b');
  assert.equal(validateClientMessage({ type: 'join', name: 'Ana', styleId: 'azul' }).ok, true);
  assert.equal(validateClientMessage({ type: 'choose', optionId: 'caos' }).ok, true);
  assert.equal(validateClientMessage({ type: 'vote_next', targetId: 'porto' }).ok, true);
  assert.equal(validateClientMessage({ type: 'react', emoji: '😂' }).ok, true);
  assert.equal(validateClientMessage({ type: 'react', emoji: '💀' }).ok, true);
  assert.equal(validateClientMessage({ type: 'react', emoji: '💣' }).ok, false);
  const fakeSelfie = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const joinWithSelfie = validateClientMessage({ type: 'join', name: 'Ana', styleId: 'azul', avatarPhoto: fakeSelfie });
  assert.equal(joinWithSelfie.ok, true);
  assert.equal(joinWithSelfie.payload.avatarPhoto, fakeSelfie);
  const joinBadPhoto = validateClientMessage({ type: 'join', name: 'Ana', avatarPhoto: 'javascript:alert(1)' });
  assert.equal(joinBadPhoto.payload.avatarPhoto, null);
  assert.equal(validateClientMessage({ type: 'vip_cmd', cmd: 'skip_intro' }).ok, true);
  assert.equal(validateClientMessage({ type: 'vip_cmd', cmd: 'hack' }).ok, false);

  const state = new StoryState(makeFixedRng(0.2));
  state.addPlayer({ id: 'p1', name: 'Ana' });
  state.addPlayer({ id: 'p2', name: 'Beto' });
  state.startStory();
  state.skipIntro();
  state.openChoices();

  const snap = state.getSnapshot();
  assert.ok(buildStateDelta(snap, 'p1').scene.options.some(o => o.label.includes('Beto')));
  assert.ok(buildStateDelta(snap, 'p2').scene.options.some(o => o.label.includes('Ana')));
});

test('illustrations: 6 jogadores + badges + todos os 9 cenários e 10 visitantes sem undefined/NaN', () => {
  const fakeSelfie = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const sixPlayers = [
    { id: 'p1', name: 'Ana', color: '#d9534f', accessory: 'lenço', avatarPhoto: fakeSelfie, badge: 'chaos', lastVibe: 'caos', lastBubble: 'VAI DAR BOM!' },
    { id: 'p2', name: 'Beto', color: '#3b7ddd', accessory: 'chapeu', badge: 'star', lastVibe: 'charme', lastBubble: 'Senta aí!' },
    { id: 'p3', name: 'Lulu', color: '#3c9d67', accessory: 'capuz', badge: 'crown', lastVibe: 'fuga', lastBubble: 'Foi Beto!' },
    { id: 'p4', name: 'Zeca', color: '#845ec2', accessory: 'boina', badge: 'cuffs', lastVibe: 'drama', lastBubble: 'OUÇAM-ME!' },
    { id: 'p5', name: 'Nina', color: '#e67e22', accessory: 'toca', badge: null, lastVibe: 'caos', lastBubble: '' },
    { id: 'p6', name: 'Tico', color: '#d4a017', accessory: 'coroa', badge: null, lastVibe: 'charme', lastBubble: '' }
  ];

  const avSvg = renderAvatarSvg(sixPlayers[0]);
  assert.ok(avSvg.includes('<svg') && avSvg.includes('selfie_') && !avSvg.includes('<line'));
  assert.ok(renderCastSvg(sixPlayers, 6).includes('Tico'));

  for (const intruder of INTRUDERS) {
    const npcSvg = renderIntruderSvg(intruder, 'chaos_boom');
    assert.ok(!npcSvg.includes('undefined') && !npcSvg.includes('NaN') && !npcSvg.includes('<line'), intruder.id);
  }
  for (const place of PLACES) {
    const scene = generateDirectedScene({ placeId: place.id, players: sixPlayers, rng: makeFixedRng(0.4) });
    const svg = renderSceneSvg({
      phase: 'scene_reveal',
      players: sixPlayers,
      scene,
      activeRevealPlayerId: 'p1',
      sceneEffect: 'chaos_boom'
    });
    assert.ok(svg.includes('<svg') && !svg.includes('undefined') && !svg.includes('NaN'), place.id);
  }
});

test('story-director: gramática Tracery + callback de rival 2 capítulos depois', () => {
  const out = expandGrammar(
    '#hook_inicio# #entrada_confronto#',
    NARRATIVE_GRAMMAR,
    { inPhrase: 'numa taverna', article: 'um ganso', motive: 'pedindo pão' },
    makeFixedRng(0.2)
  );
  assert.ok(!out.includes('#') && !out.includes('{'));

  const director = createDirectorState();
  const taverna = getPlaceById('taverna');
  const ganso = INTRUDERS.find(i => i.id === 'ganso');

  resolveDirectedOutcome({
    place: taverna,
    intruder: ganso,
    dominantVibe: 'caos',
    leadBeat: { name: 'Ana', actionPast: 'virou a mesa da taverna' },
    chapterNumber: 1,
    director,
    rng: makeFixedRng(0.1)
  });

  const scene3 = generateDirectedScene({
    placeId: 'praca',
    chapterNumber: 3,
    previousHook: 'fugindo',
    lastIntruderId: 'guarda',
    director,
    rng: makeFixedRng(0.1)
  });
  assert.equal(scene3.intruder.id, 'ganso');
  assert.equal(scene3.isCallback, true);
  assert.ok(scene3.setup.includes('Taverna') && scene3.setup.includes('Ana'));
});

test('story-director: Dado do Destino (d20) gera Falha Crítica (1-5), Sucesso (6-15) e Crítico Épico (16-20)', () => {
  const taverna = getPlaceById('taverna');
  const ganso = INTRUDERS.find(i => i.id === 'ganso');

  const failOut = resolveDirectedOutcome({
    place: taverna,
    intruder: ganso,
    dominantVibe: 'caos',
    leadBeat: { name: 'Ana', actionPast: 'virou a mesa' },
    chapterNumber: 1,
    director: createDirectorState(),
    rng: makeFixedRng(0.05) // d20 = 2 -> fail
  });
  assert.equal(failOut.rollTier, 'fail');
  assert.ok(failOut.roll <= 5);
  assert.ok(failOut.ending.includes('ERRADO') || failOut.ending.includes('FALHA'));

  const okOut = resolveDirectedOutcome({
    place: taverna,
    intruder: ganso,
    dominantVibe: 'charme',
    leadBeat: { name: 'Beto', actionPast: 'puxou papo' },
    chapterNumber: 1,
    director: createDirectorState(),
    rng: makeFixedRng(0.5) // d20 = 11 -> ok
  });
  assert.equal(okOut.rollTier, 'ok');

  const critOut = resolveDirectedOutcome({
    place: taverna,
    intruder: ganso,
    dominantVibe: 'drama',
    leadBeat: { name: 'Lulu', actionPast: 'fez discurso' },
    chapterNumber: 1,
    director: createDirectorState(),
    rng: makeFixedRng(0.95) // d20 = 20 -> crit
  });
  assert.equal(critOut.rollTier, 'crit');
  assert.ok(critOut.roll >= 16);
  assert.ok(critOut.ending.includes('CRÍTICO'));
});

test('config & phone-controller: STUN confiáveis, status dot, etapas de conexão, timeout 15s e diagnóstico', async () => {
  const html = fs.readFileSync(
    path.resolve('games/masmorra-do-caos/index.html'),
    'utf8'
  );
  assert.ok(html.includes('id="screen-phone"'));
  assert.ok(html.includes('id="phone-status-dot"'));
  assert.ok(html.includes('id="modal-phone-diag"'));

  assert.deepEqual(GAME_CONFIG.iceServers, [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    {
      urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
      username: 'peerjs',
      credential: 'peerjsp'
    }
  ]);
  assert.equal(summarizeIceServers(GAME_CONFIG.iceServers), 'STUN (4) + TURN (2)');

  const diag = buildConnectionDiagnostics({
    status: 'error',
    connectStage: '2/3 WebRTC ICE',
    peerId: 'peer-phone-1',
    roomCode: 'ab12',
    iceConnectionState: 'failed',
    lastError: 'Sala não encontrada.'
  });
  assert.equal(diag.status, 'error');
  assert.equal(diag.statusLabel, 'Erro de conexão');
  assert.equal(diag.stage, '2/3 WebRTC ICE');
  assert.equal(diag.peerId, 'peer-phone-1');
  assert.equal(diag.room, 'AB12');
  assert.equal(diag.iceState, 'failed');
  assert.equal(diag.ice, 'STUN (4) + TURN (2) (failed)');
  assert.equal(diag.lastError, 'Sala não encontrada.');

  // Simula DOM mínimo para validar atualização da bolinha, etapas e modal de diagnóstico
  const makeEl = (id, initialClasses = []) => {
    const classes = new Set(initialClasses);
    const attrs = new Map();
    return {
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      disabled: false,
      focused: false,
      classList: {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        contains: name => classes.has(name)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.get(k) ?? null,
      focus() {
        this.focused = true;
      }
    };
  };

  const els = {
    'phone-status-dot': makeEl('phone-status-dot', ['status-dot', 'is-disconnected']),
    'phone-room-input': Object.assign(makeEl('phone-room-input'), { value: 'wxyz' }),
    'phone-name-input': Object.assign(makeEl('phone-name-input'), { value: 'Ana' }),
    'phone-connect-status': makeEl('phone-connect-status'),
    'btn-phone-join': makeEl('btn-phone-join'),
    'phone-connect-panel': makeEl('phone-connect-panel', ['phone-panel']),
    'phone-play-panel': makeEl('phone-play-panel', ['phone-panel', 'hidden']),
    'modal-phone-diag': makeEl('modal-phone-diag', ['modal', 'hidden']),
    'phone-diag-badge': makeEl('phone-diag-badge', ['diag-badge']),
    'phone-diag-list': makeEl('phone-diag-list'),
    'phone-diag-error': makeEl('phone-diag-error', ['diag-error', 'hidden']),
    'btn-close-phone-diag': makeEl('btn-close-phone-diag')
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;
  globalThis.document = {
    getElementById: id => els[id] || null,
    createElement: () => {
      const scriptEl = {};
      queueMicrotask(() => scriptEl.onload?.());
      return scriptEl;
    },
    head: { appendChild: () => {} }
  };

  try {
    Phone.roomCode = '';
    Phone.conn = null;
    Phone.peer = null;
    Phone.setConnectionStatus('connecting', '', '1/3 Broker PeerJS');
    assert.equal(els['phone-status-dot'].classList.contains('is-connecting'), true);

    Phone.roomCode = 'ABCD';
    Phone.peer = { id: 'peer-123' };
    Phone.conn = { peerConnection: { iceConnectionState: 'connected' } };
    Phone.setConnectionStatus('connected', '', 'Conectado');
    assert.equal(els['phone-status-dot'].classList.contains('is-connected'), true);
    assert.equal(els['phone-status-dot'].classList.contains('is-connecting'), false);

    Phone.toggleDiagnostics();
    assert.equal(els['modal-phone-diag'].classList.contains('hidden'), false);
    assert.equal(els['phone-status-dot'].getAttribute('aria-expanded'), 'true');
    assert.ok(els['phone-diag-list'].innerHTML.includes('Conectado'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('Etapa'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('ABCD'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('Peer ID'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('peer-123'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('Estado ICE'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('connected'));
    assert.ok(els['phone-diag-list'].innerHTML.includes('STUN (4)'));
    assert.equal(els['phone-diag-error'].classList.contains('hidden'), true);

    Phone.setConnectionStatus('error', 'Tempo esgotado.');
    assert.equal(els['phone-status-dot'].classList.contains('is-error'), true);
    assert.equal(els['phone-diag-badge'].textContent, 'Erro de conexão');
    assert.equal(els['phone-diag-error'].classList.contains('hidden'), false);
    assert.ok(els['phone-diag-error'].innerHTML.includes('Tempo esgotado.'));

    Phone.closeDiagnostics();
    assert.equal(els['modal-phone-diag'].classList.contains('hidden'), true);
    assert.equal(els['phone-status-dot'].getAttribute('aria-expanded'), 'false');
    assert.equal(els['phone-status-dot'].focused, true);

    // Testa rastreamento de connectStage e timeout (15s) com etapa e iceConnectionState em lastError
    const peers = [];
    class FakePeer {
      constructor() {
        this.id = 'fake-peer-id';
        this.handlers = {};
        this.destroyed = false;
        peers.push(this);
      }
      on(ev, fn) {
        this.handlers[ev] = fn;
      }
      connect() {
        const conn = {
          open: false,
          handlers: {},
          peerConnection: {
            iceConnectionState: 'checking',
            addEventListener: () => {}
          },
          on(ev, fn) {
            this.handlers[ev] = fn;
          },
          send: () => {},
          close: () => {}
        };
        this.lastConn = conn;
        return conn;
      }
      destroy() {
        this.destroyed = true;
      }
    }

    const scheduled = [];
    globalThis.window = {
      Peer: FakePeer,
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
    };
    globalThis.setTimeout = (fn, ms) => {
      const handle = { fn, ms, cleared: false };
      scheduled.push(handle);
      return handle;
    };
    globalThis.clearTimeout = handle => {
      if (handle) handle.cleared = true;
    };

    Phone.playerId = null;
    await Phone.joinRoom();
    assert.equal(Phone.connectStage, '1/3 Broker PeerJS');
    const timeoutEntry = scheduled.find(t => t.ms === 15000 && !t.cleared);
    assert.ok(timeoutEntry, 'deve agendar timeout de 15000ms');

    peers[0].handlers.open();
    assert.equal(Phone.connectStage, '2/3 WebRTC ICE');

    // Dispara timeout na etapa 2/3 com iceConnectionState = 'checking'
    timeoutEntry.fn();
    assert.equal(Phone.connectionStatus, 'error');
    assert.ok(Phone.lastError.includes('2/3 WebRTC ICE'));
    assert.ok(Phone.lastError.includes('checking'));

    // Testa caminho completo até Conectado
    await Phone.joinRoom();
    peers[1].handlers.open();
    assert.equal(Phone.connectStage, '2/3 WebRTC ICE');
    peers[1].lastConn.open = true;
    peers[1].lastConn.handlers.open();
    assert.equal(Phone.connectStage, '3/3 Aguardando TV');
    peers[1].lastConn.handlers.data({ type: 'joined', playerId: 'p99' });
    assert.equal(Phone.connectStage, 'Conectado');
    assert.equal(Phone.connectionStatus, 'connected');
  } finally {
    Phone.cleanupPeer({ keepSession: false, preserveStatus: true });
    Phone.roomCode = '';
    Phone.conn = null;
    Phone.peer = null;
    Phone.playerId = null;
    Phone.setConnectionStatus('disconnected', '', 'Aguardando');
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
  }
});
