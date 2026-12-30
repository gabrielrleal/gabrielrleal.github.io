'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { performance: nodePerf } = require('node:perf_hooks');

const RinhaState = require('../games/rinha-de-milhoes/game-state.js');

const ROOT = path.resolve(__dirname, '..');

function createCountingContext(counters) {
  const inc = name => {
    counters[name] = (counters[name] || 0) + 1;
    counters.total += 1;
  };
  return {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    setLineDash() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() { inc('lineTo'); },
    arc() { inc('arc'); },
    fill() { inc('fill'); },
    stroke() { inc('stroke'); },
    fillRect() { inc('fillRect'); },
    strokeRect() { inc('strokeRect'); },
    fillText() { inc('fillText'); },
    strokeText() { inc('strokeText'); },
    clearRect() { inc('clearRect'); },
    drawImage() { inc('drawImage'); },
    createRadialGradient() {
      inc('createRadialGradient');
      return { addColorStop() {} };
    }
  };
}

function createFakeClassList(initial = '') {
  const set = new Set(String(initial).split(/\s+/).filter(Boolean));
  return {
    add(...tokens) {
      for (const t of tokens) if (t) set.add(t);
    },
    remove(...tokens) {
      for (const t of tokens) set.delete(t);
    },
    toggle(token, force) {
      if (force === undefined) {
        if (set.has(token)) {
          set.delete(token);
          return false;
        }
        set.add(token);
        return true;
      }
      if (force) set.add(token);
      else set.delete(token);
      return Boolean(force);
    },
    contains(token) {
      return set.has(token);
    }
  };
}

function createFakeElement(tag = 'div', id = '', domCounters = null, canvasCounters = null) {
  let _text = '';
  const children = [];
  const listeners = new Map();
  const classList = createFakeClassList();
  const attributes = new Map();

  let _widthStyle = '';
  const cssVars = new Map();
  const style = {
    get width() {
      return _widthStyle;
    },
    set width(v) {
      _widthStyle = String(v);
      if (domCounters) domCounters.styleWrites += 1;
    },
    setProperty(name, value) {
      cssVars.set(String(name), String(value));
      if (domCounters) domCounters.styleWrites += 1;
    },
    getPropertyValue(name) {
      return cssVars.get(String(name)) || '';
    }
  };

  const ctx = tag === 'canvas' ? createCountingContext(canvasCounters || { total: 0 }) : null;

  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    width: 1280,
    height: 720,
    value: '',
    disabled: false,
    title: '',
    dataset: {},
    style,
    classList,
    children,
    get textContent() {
      return _text;
    },
    set textContent(v) {
      _text = String(v ?? '');
      if (domCounters) domCounters.textWrites += 1;
    },
    setAttribute(k, v) {
      attributes.set(k, String(v));
    },
    getAttribute(k) {
      return attributes.has(k) ? attributes.get(k) : null;
    },
    append(...nodes) {
      children.push(...nodes);
    },
    appendChild(node) {
      children.push(node);
      return node;
    },
    replaceChildren(...nodes) {
      children.length = 0;
      children.push(...nodes);
    },
    querySelectorAll() {
      return children;
    },
    querySelector() {
      return null;
    },
    getContext() {
      return ctx;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 240, height: 210 };
    },
    focus() {
      if (domCounters) domCounters.focusedId = id;
    },
    remove() {},
    setPointerCapture() {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of listeners.get(evt.type) || []) fn(evt);
    }
  };
  return el;
}

function setupRinhaDom({ domCounters, canvasCounters } = {}) {
  const html = fs.readFileSync(
    path.join(ROOT, 'games/rinha-de-milhoes/index.html'),
    'utf8'
  );
  const elements = new Map();
  const idRegex = /<(canvas|[a-z0-9]+)\b[^>]*\bid="([^"]+)"/gi;
  let match;
  while ((match = idRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const id = match[2];
    elements.set(id, createFakeElement(tag, id, domCounters, canvasCounters));
  }

  const fakeDoc = {
    head: createFakeElement('head', 'head'),
    body: createFakeElement('body', 'body'),
    documentElement: createFakeElement('html', 'html'),
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement(tag) {
      const el = createFakeElement(tag, '', null, canvasCounters);
      if (tag === 'script') {
        setImmediate(() => {
          el.dispatchEvent({ type: 'load' });
        });
      }
      return el;
    },
    querySelector() {
      return null;
    }
  };

  let rafSeq = 0;
  const rafQueue = new Map();
  const peerRegistry = new Map();
  const activeTimers = new Set();
  const activeIntervals = new Set();
  const realSetTimeout = global.setTimeout;
  const realClearTimeout = global.clearTimeout;
  const realSetInterval = global.setInterval;
  const realClearInterval = global.clearInterval;
  global.setTimeout = (fn, ms, ...args) => {
    const id = realSetTimeout(() => {
      activeTimers.delete(id);
      fn(...args);
    }, ms);
    activeTimers.add(id);
    return id;
  };
  global.clearTimeout = id => {
    activeTimers.delete(id);
    return realClearTimeout(id);
  };
  global.setInterval = (fn, ms, ...args) => {
    const id = realSetInterval(fn, ms, ...args);
    activeIntervals.add(id);
    return id;
  };
  global.clearInterval = id => {
    activeIntervals.delete(id);
    return realClearInterval(id);
  };

  class FakeConn {
    constructor(peerId, targetPeer) {
      this.peer = peerId;
      this.targetPeer = targetPeer;
      this.open = true;
      this.handlers = new Map();
      this.sent = [];
      this.remoteConn = null;
    }
    on(event, fn) {
      if (!this.handlers.has(event)) this.handlers.set(event, []);
      this.handlers.get(event).push(fn);
    }
    emit(event, payload) {
      for (const fn of this.handlers.get(event) || []) fn(payload);
    }
    send(data) {
      this.sent.push(data);
      if (this.remoteConn && this.remoteConn.open) {
        this.remoteConn.emit('data', data);
      }
    }
    close() {
      this.open = false;
      this.emit('close');
    }
  }

  class FakePeer {
    constructor(id) {
      this.id = id || 'client-' + Math.random().toString(36).slice(2, 7);
      this.handlers = new Map();
      peerRegistry.set(this.id, this);
      setImmediate(() => this.emit('open', this.id));
    }
    on(event, fn) {
      if (!this.handlers.has(event)) this.handlers.set(event, []);
      this.handlers.get(event).push(fn);
    }
    emit(event, payload) {
      for (const fn of this.handlers.get(event) || []) fn(payload);
    }
    connect(targetId) {
      const target = peerRegistry.get(targetId);
      const clientConn = new FakeConn(this.id, target);
      if (target) {
        const hostConn = new FakeConn(this.id, this);
        clientConn.remoteConn = hostConn;
        hostConn.remoteConn = clientConn;
        target.emit('connection', hostConn);
        setImmediate(() => clientConn.emit('open'));
      }
      return clientConn;
    }
    destroy() {
      peerRegistry.delete(this.id);
    }
  }

  const fakeWin = {
    location: {
      protocol: 'https:',
      hostname: 'arcana.example',
      origin: 'https://arcana.example',
      pathname: '/games/rinha-de-milhoes/index.html',
      href: 'https://arcana.example/games/rinha-de-milhoes/index.html'
    },
    RinhaState,
    Peer: FakePeer,
    QRCode: function FakeQRCode(el, opts) {
      el.dataset.qrText = opts.text;
    }
  };

  global.document = fakeDoc;
  global.window = fakeWin;
  global.requestAnimationFrame = fn => {
    rafSeq += 1;
    rafQueue.set(rafSeq, fn);
    return rafSeq;
  };
  global.cancelAnimationFrame = id => {
    rafQueue.delete(id);
  };

  return {
    elements,
    fakeDoc,
    fakeWin,
    FakeConn,
    FakePeer,
    peerRegistry,
    rafQueue,
    teardown() {
      for (const id of activeTimers) realClearTimeout(id);
      for (const id of activeIntervals) realClearInterval(id);
      activeTimers.clear();
      activeIntervals.clear();
      global.setTimeout = realSetTimeout;
      global.clearTimeout = realClearTimeout;
      global.setInterval = realSetInterval;
      global.clearInterval = realClearInterval;
      delete global.document;
      delete global.window;
      delete global.requestAnimationFrame;
      delete global.cancelAnimationFrame;
    }
  };
}

async function importEsm(relPath) {
  const full = path.resolve(ROOT, relPath);
  return import(pathToFileURL(full).href);
}

test('Funcional: torneio completo de 8 jogadores (TV + 4 celulares + 4 bots) e edição mobile', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { stepFightSim } = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');
  const { clearRenderCaches, drawArena } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    // 1. TV abre a sala
    TV.startHost();
    assert.equal(TV.phase, 'lobby');
    assert.equal(TV.roomCode.length, 4);
    assert.equal(env.elements.get('tv-room-code').textContent, TV.roomCode);
    assert.equal(env.elements.get('btn-lobby-start').disabled, true);
    assert.equal(env.elements.get('btn-fill-bots').disabled, false);

    // 2. Simula 4 jogadores humanos conectando via PeerJS
    const humanNames = ['Faísca', 'Zé Peninha', 'Galo Sniper', 'Pena Brava'];
    const phoneConns = humanNames.map((name, idx) => {
      const c = new env.FakeConn(`phone-${idx + 1}`, TV.peer);
      c.remoteConn = { open: true, emit() {} };
      const received = [];
      c.send = payload => received.push(payload);
      c.received = received;
      TV.handleClientMessage(c, { type: 'join', name });
      return c;
    });

    assert.equal(TV.players.length, 4);
    assert.equal(env.elements.get('tv-player-count').textContent, '4');
    assert.equal(env.elements.get('btn-lobby-start').disabled, false);
    phoneConns.forEach((c, idx) => {
      assert.equal(c.received[0].type, 'state_sync');
      assert.equal(c.received[0].phase, 'lobby');
      assert.equal(c.received[0].isLeader, idx === 0);
    });

    // Reconexão por mesmo nome não duplica jogador
    TV.players[0].connected = false;
    const reconnectConn = new env.FakeConn('phone-1-reconnected', TV.peer);
    reconnectConn.received = [];
    reconnectConn.send = payload => reconnectConn.received.push(payload);
    TV.handleClientMessage(reconnectConn, { type: 'join', name: 'faísca' });
    assert.equal(TV.players.length, 4);
    phoneConns[0] = reconnectConn;

    // 3. Completa as 4 vagas restantes com Bots (total 8 galos)
    TV.fillWithBots();
    assert.equal(TV.players.length, 8);
    assert.equal(env.elements.get('btn-fill-bots').disabled, true);

    // 9o jogador deve ser recusado com join_error
    const ninthConn = new env.FakeConn('phone-9', TV.peer);
    const ninthMsgs = [];
    ninthConn.send = payload => ninthMsgs.push(payload);
    TV.handleClientMessage(ninthConn, { type: 'join', name: 'Intruso' });
    assert.equal(TV.players.length, 8);
    assert.equal(ninthMsgs[0].type, 'join_error');

    // 4. Abre Oficina dos Galos na TV e testa fluxo do Phone Controller
    TV.openWorkshop();
    assert.equal(TV.phase, 'workshop');

    Phone.openPhoneMode(TV.roomCode);
    Phone.playerId = TV.players[0].id;
    Phone.rooster = { id: Phone.playerId, name: 'Faísca', colorId: 'crimson', stickers: [] };
    Phone.setTab('powers');
    Phone.togglePowerOrAdd('🔫');
    Phone.togglePowerOrAdd('🔪');
    Phone.togglePowerOrAdd('🔪'); // remove ao tocar de novo no equipado
    assert.equal(Phone.rooster.stickers.length, 1);
    Phone.togglePowerOrAdd('🔪');
    Phone.addSticker('💣', 'power'); // bloqueado no limite de 2 poderes
    Phone.setTab('fun');
    Phone.addSticker('👑', 'fun');
    Phone.addSticker('👜', 'fun');
    Phone.adjustSelected({ scaleDelta: 0.2, rotDelta: -210, flip: true });
    assert.equal(Phone.rooster.stickers.length, 4);
    assert.equal(Phone.rooster.stickers[3].flipX, true);
    assert.ok(Phone.rooster.stickers[3].rotation >= -180 && Phone.rooster.stickers[3].rotation <= 180);

    // Submete galo personalizado para os 4 jogadores humanos
    const powerPairs = [
      ['🔪', '🔫'],
      ['💣', '🍌'],
      ['🥊', '🌶️'],
      ['🛡️', '🍗']
    ];
    phoneConns.forEach((conn, idx) => {
      TV.handleClientMessage(conn, {
        type: 'submit_rooster',
        rooster: {
          name: humanNames[idx],
          colorId: ['gold', 'crimson', 'indigo', 'purple'][idx],
          stickers: [
            { id: 'p1', emoji: powerPairs[idx][0], x: 0.35, y: 0.1, scale: 1.1, rotation: -10 },
            { id: 'p2', emoji: powerPairs[idx][1], x: -0.3, y: 0.1, scale: 1.0, rotation: 10 },
            { id: 'f1', emoji: '👜', x: 0.05, y: 0.2, scale: 1.0, rotation: 0 }
          ]
        }
      });
    });

    assert.equal(TV.players.every(p => p.ready), true);

    // 5. Líder inicia chaveamento de 8 galos (4 Quartas + 2 Semis + 1 Final = 7 lutas)
    TV.handleClientMessage(phoneConns[0], { type: 'host_start_tournament' });
    assert.equal(TV.phase, 'bracket');
    assert.equal(TV.bracket.size, 8);
    assert.equal(TV.bracket.totalRounds, 3);
    assert.equal(TV.buildBracketFighterRow(null, 'a', { winnerId: 'a' }).children[0].textContent, 'Folga (W.O.)');

    // Líder pausa e retoma Modo Show Automático
    TV.handleClientMessage(phoneConns[0], { type: 'host_bracket_control', action: 'toggle_pause' });
    assert.equal(TV.autoShow, false);
    TV.handleClientMessage(phoneConns[0], { type: 'host_bracket_control', action: 'toggle_pause' });
    assert.equal(TV.autoShow, true);

    let matchesPlayed = 0;
    while (TV.phase !== 'champion') {
      assert.equal(TV.phase, 'bracket');
      TV.startNextMatch();
      assert.equal(TV.phase, 'fight');
      assert.ok(TV.sim);

      // Pause/resume via modal de saída não avança luta enquanto pausado
      TV.setPaused(true);
      assert.equal(TV.paused, true);
      TV.setPaused(false);
      assert.equal(TV.paused, false);

      // Avança simulação frame a frame (60fps) até nocaute ou tempo
      let guard = 0;
      while (!TV.sim.finished && guard < 3200) {
        stepFightSim(TV.sim, 1 / 60);
        guard += 1;
      }
      assert.equal(TV.sim.finished, true);
      const arenaCanvas = env.elements.get('arena-canvas');
      drawArena(arenaCanvas.getContext('2d'), 1280, 720, TV.sim);
      TV.showKoBanner();
      assert.equal(
        env.elements.get('fight-ko-banner').classList.contains('hidden'),
        false
      );
      matchesPlayed += 1;

      // Verifica renderização no celular espectador durante a luta
      Phone.renderSpectator(phoneConns[0].received.at(-1));
      assert.equal(
        env.elements.get('btn-edit-again').classList.contains('hidden'),
        true
      );

      TV.stopFightLoop();
      TV.onFightFinished();
    }

    assert.equal(matchesPlayed, 7);
    assert.equal(TV.phase, 'champion');
    const championName = env.elements.get('champion-name').textContent;
    assert.ok(championName.length > 0);

    // Celular recebe estado final de campeão
    const lastSync = phoneConns[0].received.at(-1);
    assert.equal(lastSync.phase, 'champion');
    assert.ok(lastSync.champion && lastSync.champion.name === championName);
    Phone.renderSpectator(lastSync);

    // 6. Revanche e limpeza completa
    TV.openWorkshop();
    assert.equal(TV.phase, 'workshop');
    TV.backToLobby();
    assert.equal(TV.phase, 'lobby');
    TV.cleanup();
    assert.equal(TV.peer, null);
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Fluxo do Lobby (#46): sem auto-start surpresa ao ficar pronto, mas Show Automático ativo no Chaveamento', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.startHost();
    assert.equal(TV.phase, 'lobby');

    const conns = ['Faísca', 'Tropeiro'].map((name, idx) => {
      const c = new env.FakeConn(`phone-lobby-${idx + 1}`, TV.peer);
      c.remoteConn = { open: true, emit() {} };
      c.received = [];
      c.send = payload => c.received.push(payload);
      TV.handleClientMessage(c, { type: 'join', name });
      return c;
    });

    // Ambos confirmam "Pronto" no celular
    conns.forEach((c, idx) => {
      TV.handleClientMessage(c, {
        type: 'submit_rooster',
        rooster: { name: idx === 0 ? 'Faísca' : 'Tropeiro', colorId: idx === 0 ? 'gold' : 'crimson', stickers: [] }
      });
    });

    assert.equal(TV.players.every(p => p.ready), true);
    assert.equal(TV.phase, 'lobby');
    assert.equal(TV.lobbyAutoTimer, undefined);
    assert.match(env.elements.get('tv-lobby-hint').textContent, /Iniciar Torneio/i);

    // Continua no Lobby aguardando comando explícito do líder ou da TV
    await new Promise(r => setTimeout(r, 80));
    assert.equal(TV.phase, 'lobby');

    // Líder inicia explicitamente com 1 comando e entra no Chaveamento com Show Automático ativo
    TV.handleClientMessage(conns[0], { type: 'host_start_tournament' });
    assert.equal(TV.phase, 'bracket');
    assert.equal(TV.autoShow, true);
    assert.notEqual(TV.autoShowTimer, null);

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Desempenho (TV fraca): CPU 60fps, cache de canvas, dirty-checking de HUD e payload P2P', async () => {
  const domCounters = { textWrites: 0, styleWrites: 0 };
  const canvasCounters = { total: 0 };
  const env = setupRinhaDom({ domCounters, canvasCounters });

  const { createBotPlayer } = await importEsm('games/rinha-de-milhoes/js/data.js');
  const { createFightSim, stepFightSim } = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');
  const { buildStateSyncPayload } = await importEsm('games/rinha-de-milhoes/js/protocol.js');
  const { drawArena, clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');

  clearRenderCaches();
  try {
    // 1. Simulação pura de 10 lutas completas a 60fps
    let totalFrames = 0;
    let maxFeathers = 0;
    let maxPopups = 0;
    let maxHazards = 0;

    const t0 = nodePerf.now();
    for (let m = 0; m < 10; m += 1) {
      const a = createBotPlayer(m * 2 + 1);
      const b = createBotPlayer(m * 2 + 2);
      const sim = createFightSim(a, b);
      while (!sim.finished && totalFrames < 30000) {
        stepFightSim(sim, 1 / 60);
        totalFrames += 1;
        if (sim.feathers.length > maxFeathers) maxFeathers = sim.feathers.length;
        if (sim.popups.length > maxPopups) maxPopups = sim.popups.length;
        if (sim.hazards.length > maxHazards) maxHazards = sim.hazards.length;
      }
    }
    const simElapsedMs = nodePerf.now() - t0;
    const avgSimMsPerFrame = simElapsedMs / totalFrames;

    assert.ok(totalFrames > 5000);
    assert.ok(avgSimMsPerFrame < 0.5, `Simulação lenta: ${avgSimMsPerFrame.toFixed(4)} ms/frame`);
    assert.ok(maxFeathers <= 24, `Penas excederam limite: ${maxFeathers}`);
    assert.ok(maxPopups <= 10, `Popups excederam limite: ${maxPopups}`);
    assert.ok(maxHazards <= 4, `Hazards excederam limite: ${maxHazards}`);

    // 2. Medição de draw calls por frame no Canvas 2D (cold vs cached backdrop)
    const arenaCanvas = env.elements.get('arena-canvas');
    const ctx = arenaCanvas.getContext('2d');
    let seed = 42;
    const detRng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const sim = createFightSim(
      createBotPlayer(1, new Set(), detRng),
      createBotPlayer(2, new Set(), detRng),
      detRng
    );

    // Garante cenário típico com efeitos sem depender de aleatoriedade
    for (let i = 0; i < 120; i += 1) stepFightSim(sim, 1 / 60);

    Object.keys(canvasCounters).forEach(k => { canvasCounters[k] = 0; });
    drawArena(ctx, 1280, 720, sim);
    const coldFrameCalls = canvasCounters.total;

    Object.keys(canvasCounters).forEach(k => { canvasCounters[k] = 0; });
    drawArena(ctx, 1280, 720, sim);
    const warmFrameCalls = canvasCounters.total;
    const warmGradients = canvasCounters.createRadialGradient || 0;

    assert.equal(warmGradients, 0, 'Gradiente radial não deve ser recriado todo frame');
    assert.ok(warmFrameCalls < coldFrameCalls * 0.55, `Cache não reduziu draw calls: ${warmFrameCalls}/${coldFrameCalls}`);
    assert.ok(warmFrameCalls < 85, `Muitas chamadas de desenho por frame: ${warmFrameCalls}`);

    // 3. Medição de mutações DOM da HUD em 180 frames (3s @ 60fps)
    TV.startHost();
    TV.fillWithBots();
    TV.startTournament();
    TV.startNextMatch();
    TV.stopFightLoop();

    domCounters.textWrites = 0;
    domCounters.styleWrites = 0;
    for (let i = 0; i < 180; i += 1) {
      stepFightSim(TV.sim, 1 / 60);
      TV.updateFightHud();
    }
    const totalDomWrites = domCounters.textWrites + domCounters.styleWrites;
    // Sem dirty-checking seriam 180 * 6 = 1080 escritas no DOM
    assert.ok(totalDomWrites < 120, `Muitas mutações no DOM da HUD: ${totalDomWrites}`);

    // 4. Tamanho do payload P2P (8 galos)
    const syncPayload = buildStateSyncPayload({
      phase: 'bracket',
      player: TV.players[0],
      currentMatch: TV.activeMatch,
      players: TV.players
    });
    const syncBytes = Buffer.byteLength(JSON.stringify(syncPayload), 'utf8');
    assert.ok(syncBytes < 2048, `Payload state_sync grande demais: ${syncBytes} bytes`);

    console.log(
      `[Telemetria TV Fraca] sim=${avgSimMsPerFrame.toFixed(4)}ms/frame (${totalFrames} frames), ` +
      `canvasCalls(cold=${coldFrameCalls}, warm=${warmFrameCalls}), ` +
      `hudWrites180f=${totalDomWrites}/1080, p2pSync=${syncBytes}B`
    );

    TV.cleanup();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Performance (#55): PeerJS é carregado sob demanda em TV.initPeer e Phone.connectToHost sem pesar no boot', async () => {
  const html = fs.readFileSync(
    path.join(ROOT, 'games/rinha-de-milhoes/index.html'),
    'utf8'
  );
  assert.equal(
    /peerjs\.min\.js/i.test(html),
    false,
    'index.html não deve carregar peerjs.min.js no boot inicial'
  );

  const env = setupRinhaDom();
  const loadedScripts = [];
  const origAppend = env.fakeDoc.head.appendChild.bind(env.fakeDoc.head);
  env.fakeDoc.head.appendChild = node => {
    if (node.tagName === 'SCRIPT' && node.src) {
      loadedScripts.push(node.src);
      if (node.src.includes('peerjs.min.js')) {
        env.fakeWin.Peer = env.FakePeer;
      }
    }
    return origAppend(node);
  };
  // Simula boot sem window.Peer pré-carregado
  delete env.fakeWin.Peer;

  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.startHost();
    await new Promise(r => setTimeout(r, 20));
    assert.ok(loadedScripts.some(s => s.includes('peerjs.min.js')), 'TV.initPeer deve injetar peerjs.min.js');
    assert.ok(TV.peer, 'TV.peer deve ser instanciado após lazy-load');
    const roomCode = TV.roomCode;
    TV.cleanup();

    // Testa também Phone.connectToHost em documento limpo sem window.Peer pré-carregado
    env.teardown();
    const envPhone = setupRinhaDom();
    const phoneScripts = [];
    const origPhoneAppend = envPhone.fakeDoc.head.appendChild.bind(envPhone.fakeDoc.head);
    envPhone.fakeDoc.head.appendChild = node => {
      if (node.tagName === 'SCRIPT' && node.src) {
        phoneScripts.push(node.src);
        if (node.src.includes('peerjs.min.js')) {
          envPhone.fakeWin.Peer = envPhone.FakePeer;
        }
      }
      return origPhoneAppend(node);
    };
    delete envPhone.fakeWin.Peer;

    try {
      await Phone.connectToHost(roomCode, 'Faísca');
      assert.ok(phoneScripts.some(s => s.includes('peerjs.min.js')), 'Phone.connectToHost deve injetar peerjs.min.js');
      assert.ok(Phone.peer, 'Phone.peer deve ser instanciado após lazy-load');
      Phone.cleanupPeer();
    } finally {
      envPhone.teardown();
    }
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Polimento pós-playtest #1 (#45): foco do lobby, cores da HUD de HP e separação de emojis', async () => {
  const domCounters = { textWrites: 0, styleWrites: 0, focusedId: '' };
  const env = setupRinhaDom({ domCounters });
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    env.elements.get('modal-exit-confirm').classList.add('hidden');

    // 1. Lobby vazio (< 2 galos) foca em Completar com Bots
    TV.startHost();
    await new Promise(r => setTimeout(r, 60));
    assert.equal(domCounters.focusedId, 'btn-fill-bots');

    // 2. Com >= 2 galos, voltar ao Lobby foca em Iniciar Torneio
    TV.fillWithBots();
    TV.startTournament();
    TV.backToLobby();
    await new Promise(r => setTimeout(r, 60));
    assert.equal(domCounters.focusedId, 'btn-lobby-start');

    // 3. Emojis e textos ficam separados em <span> dedicados (Lobby, Oficina e Bracket)
    const lobbyPlayers = env.elements.get('tv-lobby-players');
    const firstChipMeta = lobbyPlayers.children[0].children[2];
    const firstStatus = firstChipMeta.children[1];
    assert.equal(firstStatus.children.length, 2);
    assert.equal(firstStatus.children[0].textContent, '✅');
    assert.equal(firstStatus.children[1].textContent, 'Pronto');

    TV.openWorkshop();
    const workshopCard = env.elements.get('tv-workshop-list').children[0];
    const workshopStatus = workshopCard.children[2];
    assert.equal(workshopStatus.children.length, 2);
    assert.equal(workshopStatus.children[0].textContent, '✅');
    assert.equal(workshopStatus.children[1].textContent, 'Pronto!');

    TV.startTournament();
    const autoBtn = env.elements.get('btn-bracket-auto');
    assert.equal(autoBtn.children.length, 2);
    assert.equal(autoBtn.children[0].textContent, '⏸️');
    assert.equal(autoBtn.children[1].textContent, 'Pausar Show');

    // 4. Barras de HP sincronizadas com a cor de cada galo + fallback para mesma cor
    const leftBar = env.elements.get('hud-left-bar');
    const rightBar = env.elements.get('hud-right-bar');

    TV.applyFightHudColors(
      { rooster: { colorId: 'crimson' } },
      { rooster: { colorId: 'purple' } }
    );
    assert.equal(leftBar.style.getPropertyValue('--hp-bar-color'), '#e04f54');
    assert.equal(rightBar.style.getPropertyValue('--hp-bar-color'), '#ba77d9');

    // Mesma cor (ambos crimson -> direita usa azul anil de contraste)
    TV.applyFightHudColors(
      { rooster: { colorId: 'crimson' } },
      { rooster: { colorId: 'crimson' } }
    );
    assert.equal(leftBar.style.getPropertyValue('--hp-bar-color'), '#e04f54');
    assert.equal(rightBar.style.getPropertyValue('--hp-bar-color'), '#6ca0ff');

    // Mesma cor (ambos gold -> direita usa vermelho de contraste)
    TV.applyFightHudColors(
      { rooster: { colorId: 'gold' } },
      { rooster: { colorId: 'gold' } }
    );
    assert.equal(leftBar.style.getPropertyValue('--hp-bar-color'), '#f4c95d');
    assert.equal(rightBar.style.getPropertyValue('--hp-bar-color'), '#e04f54');

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Editor mobile autoexplicativo (#50): rótulos de poderes, pré-seleção, zoeira equipada, sortear nome e badge oculto', async () => {
  const env = setupRinhaDom();
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    // 1. Ao abrir #phone-join antes de conectar, #phone-room-pill fica oculto
    Phone.openPhoneMode('ABCD');
    assert.equal(env.elements.get('phone-room-pill').classList.contains('hidden'), true);

    // 2. Ao abrir o editor com stickers, pré-seleciona o 1º sticker e habilita os 6 controles
    Phone.selectedStickerId = null;
    Phone.rooster = {
      id: 'p1',
      name: 'Faísca',
      colorId: 'gold',
      stickers: [
        { id: 's1', emoji: '🔪', kind: 'power', x: 0.3, y: 0.1, scale: 1, rotation: 0, flipX: false },
        { id: 's2', emoji: '🔫', kind: 'power', x: -0.3, y: 0.1, scale: 1, rotation: 0, flipX: false },
        { id: 's3', emoji: '👑', kind: 'fun', x: 0, y: -0.4, scale: 1, rotation: 0, flipX: false }
      ]
    };
    Phone.setTab('powers');
    Phone.renderWorkshop();

    assert.equal(Phone.selectedStickerId, 's1');
    ['btn-st-smaller', 'btn-st-bigger', 'btn-st-rot-l', 'btn-st-rot-r', 'btn-st-flip', 'btn-st-delete'].forEach(id => {
      assert.equal(env.elements.get(id).disabled, false, `${id} deve estar ativo`);
    });

    // 3. Cada botão de poder exibe emoji + rótulo curto
    const grid = env.elements.get('phone-emoji-grid');
    assert.equal(grid.children.length, 8);
    assert.equal(grid.children[0].children.length, 2);
    assert.equal(grid.children[0].children[0].textContent, '🔪');
    assert.equal(grid.children[0].children[1].textContent, 'Faca');

    // Tocar num 3º poder em 2/2 ainda explica o poder em #phone-power-desc
    Phone.togglePowerOrAdd('💣');
    assert.match(env.elements.get('phone-power-desc').textContent, /Bomba/);
    assert.equal(Phone.rooster.stickers.length, 3);

    // 4. Aba Zoeira destaca emojis já equipados com .is-equipped
    Phone.setTab('fun');
    const crownBtn = grid.children.find(b => b.textContent === '👑');
    const guitarBtn = grid.children.find(b => b.textContent === '🎸');
    assert.ok(crownBtn.className.includes('is-equipped'));
    assert.equal(guitarBtn.className.includes('is-equipped'), false);

    // 5. Sortear nome no editor preserva todos os stickers posicionados
    const stickersBefore = JSON.stringify(Phone.rooster.stickers);
    Phone.randomizeName();
    assert.notEqual(Phone.rooster.name, 'Faísca');
    assert.equal(JSON.stringify(Phone.rooster.stickers), stickersBefore);
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('HUD de combate e Cartaz de Cordel (#49): retratos, poderes, trilha de dano e resumo do campeão', async () => {
  const domCounters = { textWrites: 0, styleWrites: 0 };
  const env = setupRinhaDom({ domCounters });
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.startHost();
    TV.fillWithBots();
    TV.startTournament();
    TV.startNextMatch();
    TV.stopFightLoop();

    // 1. Poderes equipados e trilha inicial 100% preenchidos em startNextMatch
    assert.ok(env.elements.get('hud-left-powers').textContent.length > 0);
    assert.ok(env.elements.get('hud-right-powers').textContent.length > 0);
    assert.equal(env.elements.get('hud-left-trail').style.width, '100%');
    assert.equal(env.elements.get('hud-right-trail').style.width, '100%');

    // 2. Dirty-checking: sem mudança de HP, zero escritas adicionais na trilha/HUD
    domCounters.textWrites = 0;
    domCounters.styleWrites = 0;
    TV.updateFightHud();
    assert.equal(domCounters.textWrites + domCounters.styleWrites, 0);

    // Ao sofrer dano, barra e trilha atualizam juntas
    TV.sim.fighters[0].hp = 70;
    TV.updateFightHud();
    assert.equal(env.elements.get('hud-left-bar').style.width, '70%');
    assert.equal(env.elements.get('hud-left-trail').style.width, '70%');

    // 3. Avança até o campeão e valida resumo da campanha em #champion-sub
    while (TV.phase !== 'champion') {
      if (TV.phase === 'bracket') {
        TV.startNextMatch();
        TV.stopFightLoop();
      }
      TV.sim.finished = true;
      TV.sim.winnerId = TV.sim.fighters[0].id;
      TV.onFightFinished();
    }
    assert.match(env.elements.get('champion-sub').textContent, /vitória/i);

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Arena Xilogravura Solar (#47): cache offscreen de backdrop/grade frontal e tingimento das 6 cores', async () => {
  const canvasCounters = { total: 0 };
  const env = setupRinhaDom({ canvasCounters });
  const { ROOSTER_COLORS } = await importEsm('games/rinha-de-milhoes/js/data.js');
  const {
    clearRenderCaches,
    getArenaBackdropCanvas,
    getArenaFrontRailCanvas,
    getTintedRoosterCanvas
  } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    // 1. Todas as 6 cores (incluindo 'natural' / Sombrio) geram e cacheiam sprites tingidos
    const sprites = new Map();
    for (const c of ROOSTER_COLORS) {
      const beforeCalls = canvasCounters.total;
      const spr = getTintedRoosterCanvas(c.id);
      assert.ok(spr, `Sprite deve ser gerado para ${c.id}`);
      assert.ok(canvasCounters.total > beforeCalls, `Cor ${c.id} deve desenhar no cache offscreen`);
      assert.equal(getTintedRoosterCanvas(c.id), spr, `Segunda chamada de ${c.id} deve reutilizar cache`);
      sprites.set(c.id, spr);
    }
    assert.equal(new Set(sprites.values()).size, 6);

    // 2. Backdrop normal, Morte Súbita e grade frontal usam cache offscreen e respeitam clearRenderCaches()
    const bgNorm = getArenaBackdropCanvas(1280, 720, false);
    const bgSd = getArenaBackdropCanvas(1280, 720, true);
    const frontRail = getArenaFrontRailCanvas(1280, 720);
    assert.ok(bgNorm && bgSd && frontRail);
    assert.notEqual(bgNorm, bgSd);
    assert.equal(getArenaBackdropCanvas(1280, 720, false), bgNorm);
    assert.equal(getArenaFrontRailCanvas(1280, 720), frontRail);

    clearRenderCaches();
    assert.notEqual(getArenaBackdropCanvas(1280, 720, false), bgNorm);
    assert.notEqual(getArenaFrontRailCanvas(1280, 720), frontRail);
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Landing, poleiros do Lobby e árvore do Chaveamento (#51): slots vazios e conectores em chave', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    // 1. Lobby vazio (0/8) exibe 4 poleiros livres
    TV.startHost();
    const list = env.elements.get('tv-lobby-players');
    assert.equal(list.children.length, 4);
    assert.equal(list.children.filter(c => c.className === 'tv-perch-slot').length, 4);

    // 2. Com 4 bots, preenche os 4 poleiros (0 livres)
    TV.fillWithBots();
    assert.equal(list.children.length, 4);
    assert.equal(list.children.filter(c => c.className === 'tv-player-chip').length, 4);

    // 3. Chaveamento de 4 galos renderiza 1 coluna conectora com 1 fork
    TV.startTournament();
    const rounds4 = env.elements.get('tv-bracket-rounds');
    const connCols4 = rounds4.children.filter(c => c.className === 'bracket-connector-col');
    assert.equal(connCols4.length, 1);
    assert.equal(connCols4[0].children.length, 1);

    // 4. Voltando ao lobby e expandindo para 8 galos -> 2 colunas conectoras (2 forks nas Quartas, 1 nas Semis)
    TV.backToLobby();
    TV.fillWithBots();
    assert.equal(list.children.length, 8);
    TV.startTournament();
    const rounds8 = env.elements.get('tv-bracket-rounds');
    const connCols8 = rounds8.children.filter(c => c.className === 'bracket-connector-col');
    assert.equal(connCols8.length, 2);
    assert.equal(connCols8[0].children.length, 2);
    assert.equal(connCols8[1].children.length, 1);

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});


test('Party Chaos E2E (#48/#52/#53/#54 + Fases 1-3): Plateia, Suborno 1x, Torcida, Prompt 5s e Prêmios', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.startHost();
    const muted = TV.toggleMute();
    assert.equal(muted, true);
    assert.equal(TV.toggleMute(), false);

    // 2 jogadores humanos + 2 bots
    const makeConn = peerId => {
      const c = new env.FakeConn(peerId, TV.peer);
      c.remoteConn = { open: true, emit() {} };
      c.received = [];
      c.send = payload => c.received.push(payload);
      return c;
    };

    const p1Conn = makeConn('phone-chaos-1');
    const p2Conn = makeConn('phone-chaos-2');
    TV.handleClientMessage(p1Conn, { type: 'join', name: 'Faísca' });
    TV.handleClientMessage(p2Conn, { type: 'join', name: 'Tropeiro' });
    TV.fillWithBots();
    TV.startTournament();

    // Plateia entra no meio do torneio sem erro!
    const audConn = makeConn('phone-aud-1');
    TV.handleClientMessage(audConn, { type: 'join', name: 'Zé Plateia', role: 'audience' });
    assert.equal(TV.audience.length, 1);
    const audSync = audConn.received.at(-1);
    assert.equal(audSync.role, 'audience');

    // Plateia aposta no chaveamento
    TV.handleClientMessage(audConn, {
      type: 'bracket_bet',
      matchId: TV.activeMatch.id,
      fighterId: TV.activeMatch.fighterA.id
    });
    assert.equal(TV.matchBets[TV.audience[0].id], TV.activeMatch.fighterA.id);

    // Renderiza prompt 5s (Carta na Manga) no celular se ativo
    const p1Sync = p1Conn.received.at(-1);
    Phone.playerId = p1Sync.you.id;
    Phone.renderSpectator(p1Sync);
    if (p1Sync.activePrompt) {
      const firstChoice = p1Sync.activePrompt.options[0].choiceId;
      TV.handleClientMessage(p1Conn, {
        type: 'prompt_choice',
        promptId: p1Sync.activePrompt.promptId,
        choiceId: firstChoice
      });
    }

    // Inicia luta e testa Torcida + Suborno 1x
    TV.startNextMatch();
    TV.stopFightLoop();
    TV.sim.subState = 'combat';
    TV.broadcastSync();
    const audFightSync = audConn.received.at(-1);
    assert.equal(audFightSync.canBribe, true);
    Phone.playerId = audFightSync.you.id;
    Phone.renderSpectator(audFightSync);
    assert.equal(env.elements.get('phone-cheer-slot').classList.contains('hidden'), false);

    // Envia torcida e valida bolha na TV
    TV.handleClientMessage(audConn, { type: 'cheer', emoji: '🔥' });
    assert.equal(env.elements.get('tv-cheer-layer').children.length, 1);

    // Envia Suborno 1x -> canBribe passa a falso
    TV.handleClientMessage(audConn, { type: 'bribe_referee', matchId: TV.activeMatch.id });
    assert.equal(Boolean(audConn.received.at(-1).canBribe), false);

    // Dispara Final Secreto do Amor e finaliza o torneio até Campeão + Prêmios
    TV.triggerSecretEndingNow('love');
    TV.sim.finished = true;
    TV.onFightFinished();

    // Finaliza lutas restantes
    let guard = 0;
    while (TV.phase !== 'champion' && guard < 10) {
      guard += 1;
      TV.startNextMatch();
      TV.stopFightLoop();
      TV.sim.winnerId = TV.sim.fighters[0].id;
      TV.sim.finished = true;
      TV.onFightFinished();
    }

    assert.equal(TV.phase, 'champion');
    assert.ok(TV.lastAwards.length >= 1);
    assert.ok(env.elements.get('champion-awards').children.length >= 1);

    // Celular renderiza Campeão + colocação + prêmios
    const champSync = audConn.received.at(-1);
    assert.equal(champSync.phase, 'champion');
    assert.ok(champSync.champion?.rooster);
    Phone.renderSpectator(champSync);
    assert.equal(env.elements.get('phone-champion-slot').classList.contains('hidden'), false);

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('UX de Prompts (Carta 15s / Jo-Ken-Pô 14s + subtítulo) e Reconexão Automática no Celular', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { startGenreHijack, stepFightSim } = await importEsm('games/rinha-de-milhoes/js/arena-sim.js');
  const { HIJACK_TYPES } = await importEsm('games/rinha-de-milhoes/js/minigames.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.startHost();
    const makeConn = peerId => {
      const c = new env.FakeConn(peerId, TV.peer);
      c.remoteConn = { open: true, emit() {} };
      c.received = [];
      c.send = payload => c.received.push(payload);
      return c;
    };

    const p1Conn = makeConn('phone-ux-1');
    const p2Conn = makeConn('phone-ux-2');
    TV.handleClientMessage(p1Conn, { type: 'join', name: 'Galo Um' });
    TV.handleClientMessage(p2Conn, { type: 'join', name: 'Galo Dois' });
    TV.startTournament();

    // Carta na Manga tem 22s e subtítulo renderizado no celular
    const p1Sync = p1Conn.received.at(-1);
    assert.equal(p1Sync.activePrompt?.kind, 'round_card');
    assert.equal(p1Sync.activePrompt?.durationMs, 22000);
    Phone.playerId = p1Sync.you.id;
    Phone.renderSpectator(p1Sync);
    const slot = env.elements.get('phone-prompt-slot');
    assert.equal(slot.classList.contains('hidden'), false);
    const subEl = slot.children.find(ch => ch.className === 'prompt-subtitle');
    assert.ok(subEl && subEl.textContent.includes('carta'));

    // Resolve carta para liberar a luta
    TV.handleClientMessage(p1Conn, {
      type: 'prompt_choice',
      promptId: p1Sync.activePrompt.promptId,
      choiceId: p1Sync.activePrompt.options[0].choiceId
    });
    const p2Sync = p2Conn.received.at(-1);
    TV.handleClientMessage(p2Conn, {
      type: 'prompt_choice',
      promptId: p2Sync.activePrompt.promptId,
      choiceId: p2Sync.activePrompt.options[0].choiceId
    });

    // Jo-Ken-Pô: whistle 3.5s -> choice 20.0s + prompt 20000ms
    TV.startNextMatch();
    TV.stopFightLoop();
    const rpsSpec = HIJACK_TYPES.find(h => h.id === 'rps');
    startGenreHijack(TV.sim, rpsSpec);
    assert.equal(TV.sim.subState, 'hijack_whistle');
    assert.equal(TV.sim.hijack.timer, 3.5);
    for (let i = 0; i < 72; i += 1) stepFightSim(TV.sim, 0.05, () => 0.5);
    assert.equal(TV.sim.subState, 'hijack_choice');
    assert.ok(TV.sim.hijack.timer > 19.5 && TV.sim.hijack.timer <= 20.0);
    TV.maybeOrchestrateHijack();
    const rpsSync = p1Conn.received.at(-1);
    assert.equal(rpsSync.activePrompt?.kind, 'hijack_rps');
    assert.equal(rpsSync.activePrompt?.durationMs, 20000);
    assert.ok(rpsSync.activePrompt?.subtitle.includes('Ciclo dos 5 Elementos'));
    Phone.playerId = rpsSync.you.id;
    Phone.renderPromptSlot(rpsSync);
    const wheelEl = slot.children.find(ch => ch.className === 'rps-wheel');
    assert.ok(wheelEl, 'Deve renderizar o pentagrama de 5 elementos');
    const nodeBtns = wheelEl.children.filter(ch => (ch.className || '').includes('rps-node-btn'));
    assert.equal(nodeBtns.length, 5);
    const svgHtml = wheelEl.children[0]?.innerHTML || '';
    for (const verb of ['derrete', 'queima', 'apaga', 'enferruja', 'represa', 'abafa', 'rompe', 'absorve', 'corta', 'escava']) {
      assert.ok(svgHtml.includes(verb), `SVG deve conter ${verb}`);
    }
    const rinhaHtml = fs.readFileSync(path.join(ROOT, 'games/rinha-de-milhoes/index.html'), 'utf8');
    for (const id of ['modal-tutorial', 'btn-landing-tutorial', 'btn-tv-tutorial', 'btn-close-tutorial']) {
      assert.ok(rinhaHtml.includes(`id="${id}"`), `index.html deve conter #${id}`);
    }
    nodeBtns[0].dispatchEvent({ type: 'click' });
    const updatedWheel = slot.children.find(ch => ch.className === 'rps-wheel');
    const updatedBtns = updatedWheel.children.filter(ch => (ch.className || '').includes('rps-node-btn'));
    assert.ok(updatedBtns[0].className.includes('is-picked'));
    assert.ok(updatedBtns[1].className.includes('is-dimmed'));

    // Reconexão automática no Phone: queda silenciosa agenda retry sem mostrar banner de imediato
    TV.players.find(p => p.name === 'Galo Um').connected = false;
    Phone.openPhoneMode(TV.roomCode);
    Phone.connectToHost(TV.roomCode, 'Galo Um', 'fighter');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(Phone.hasJoined, true);
    assert.ok(!env.elements.get('phone-reconnect-banner') || env.elements.get('phone-reconnect-banner').classList.contains('hidden'));

    Phone.conn.emit('close');
    assert.equal(Phone.reconnecting, true);
    assert.equal(Phone.reconnectAttempt, 1);
    assert.ok(!env.elements.get('phone-reconnect-banner') || env.elements.get('phone-reconnect-banner').classList.contains('hidden'));

    // Após esgotar tentativas automáticas, exibe banner de fallback e manualReconnect oculta
    Phone.clearReconnectTimer();
    Phone.reconnecting = false;
    Phone.reconnectAttempt = 5;
    Phone.scheduleReconnect();
    assert.equal(Phone.reconnectBannerEl.classList.contains('hidden'), false);
    Phone.manualReconnect();
    assert.equal(Phone.reconnectBannerEl.classList.contains('hidden'), true);

    Phone.leaveRoom();
    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('TV.initPeer e Phone.connectToHost configuram iceServers (Google STUN e Twilio STUN)', async () => {
  const env = setupRinhaDom();
  const peerCalls = [];
  const OrigFakePeer = env.FakePeer;
  env.fakeWin.Peer = class SpyPeer extends OrigFakePeer {
    constructor(...args) {
      super(args[0]);
      peerCalls.push(args);
    }
  };

  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    TV.roomCode = 'ICET';
    await TV.initPeer();
    assert.equal(peerCalls.length, 1);
    assert.equal(peerCalls[0][0], 'rinha-milhoes-ICET');
    const tvIce = peerCalls[0][1]?.config?.iceServers;
    assert.ok(Array.isArray(tvIce));

    await Phone.connectToHost('ICET', 'Galo Ice');
    assert.equal(peerCalls.length, 2);
    const phoneOpts = typeof peerCalls[1][0] === 'object' ? peerCalls[1][0] : peerCalls[1][1];
    const phoneIce = phoneOpts?.config?.iceServers;
    assert.ok(Array.isArray(phoneIce));

    for (const iceServers of [tvIce, phoneIce]) {
      assert.deepEqual(iceServers, [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
        { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
      ]);
    }

    Phone.leaveRoom();
    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});

test('Phone: #phone-status-dot reflete estados de conexão, etapas, ICE e diagnóstico ao clicar', async () => {
  const env = setupRinhaDom();
  const { TV } = await importEsm('games/rinha-de-milhoes/js/tv-host.js');
  const { Phone } = await importEsm('games/rinha-de-milhoes/js/phone-controller.js');
  const { clearRenderCaches } = await importEsm('games/rinha-de-milhoes/js/rooster-render.js');

  clearRenderCaches();
  try {
    const dot = env.elements.get('phone-status-dot');
    assert.ok(dot, '#phone-status-dot deve existir em index.html');

    Phone.openPhoneMode('STAT');
    assert.equal(Phone.connectionStatus, 'disconnected');
    assert.equal(Phone.connectStage, 'Aguardando');
    assert.equal(dot.classList.contains('is-connecting'), false);
    assert.equal(dot.classList.contains('is-connected'), false);
    assert.equal(dot.classList.contains('is-error'), false);

    // Clicar antes de conectar abre diagnóstico com status desconectado, etapa, Peer ID e ICE STUN
    dot.dispatchEvent({ type: 'click' });
    assert.ok(Phone.diagEl, 'Deve criar painel de diagnóstico');
    assert.equal(Phone.diagEl.classList.contains('hidden'), false);
    const initialText = Phone.diagEl.children.map(c => c.textContent).join(' | ');
    assert.ok(initialText.includes('Desconectado'));
    assert.ok(initialText.includes('Etapa: Aguardando'));
    assert.ok(initialText.includes('Peer ID: —'));
    assert.ok(initialText.includes('Estado ICE: —'));
    assert.ok(initialText.includes('STUN+TURN (4 STUN, 1 TURN)'));
    assert.ok(!initialText.includes('Último erro'));

    // Segundo clique fecha o diagnóstico
    dot.dispatchEvent({ type: 'click' });
    assert.equal(Phone.diagEl.classList.contains('hidden'), true);

    // Inicia TV e conecta celular: conectando -> conectado
    await TV.startHost();
    const connectPromise = Phone.connectToHost(TV.roomCode, 'Galo Status', 'fighter');
    assert.equal(Phone.connectionStatus, 'connecting');
    assert.equal(Phone.connectStage, '1/3 Broker PeerJS');
    assert.equal(dot.classList.contains('is-connecting'), true);

    await connectPromise;
    await new Promise(r => setTimeout(r, 25));
    assert.equal(Phone.connectionStatus, 'connected');
    assert.equal(Phone.connectStage, 'Conectado');
    assert.equal(dot.classList.contains('is-connected'), true);
    assert.equal(dot.classList.contains('is-connecting'), false);

    // Abre diagnóstico conectado
    dot.dispatchEvent({ type: 'click' });
    assert.equal(Phone.diagEl.classList.contains('hidden'), false);
    const connectedText = Phone.diagEl.children.map(c => c.textContent).join(' | ');
    assert.ok(connectedText.includes('Conectado'));
    assert.ok(connectedText.includes('Etapa: Conectado'));
    assert.ok(connectedText.includes(TV.roomCode));
    assert.ok(connectedText.includes(`Peer ID: ${Phone.peer.id}`));
    assert.ok(connectedText.includes('Estado ICE: —'));
    assert.ok(connectedText.includes('STUN+TURN (4 STUN, 1 TURN)'));

    // Queda com erro atualiza ao vivo para reconectando e registra último erro
    Phone.conn.emit('error', { type: 'network' });
    assert.equal(Phone.connectionStatus, 'connecting');
    assert.equal(dot.classList.contains('is-connecting'), true);
    const reconnectText = Phone.diagEl.children.map(c => c.textContent).join(' | ');
    assert.ok(reconnectText.includes('Reconectando'));
    assert.ok(reconnectText.includes('Último erro'));

    // Esgotar tentativas muda para estado de erro (vermelho)
    Phone.clearReconnectTimer();
    Phone.reconnecting = false;
    Phone.reconnectAttempt = 5;
    Phone.scheduleReconnect();
    assert.equal(Phone.connectionStatus, 'error');
    assert.equal(dot.classList.contains('is-error'), true);
    const errorText = Phone.diagEl.children.map(c => c.textContent).join(' | ');
    assert.ok(errorText.includes('Erro'));
    assert.ok(errorText.includes('Último erro'));

    // Sair reseta status e fecha diagnóstico
    Phone.leaveRoom();
    assert.equal(Phone.connectionStatus, 'disconnected');
    assert.equal(Phone.connectStage, 'Aguardando');
    assert.equal(Phone.diagEl.classList.contains('hidden'), true);

    // Verifica etapas intermediárias (2/3 WebRTC ICE -> 3/3 Aguardando TV) e timeout de 15s com iceConnectionState
    const scheduledTimeouts = [];
    const origSetTimeout = global.setTimeout;
    const origClearTimeout = global.clearTimeout;
    global.setTimeout = (fn, ms, ...args) => {
      scheduledTimeouts.push({ fn, ms });
      return origSetTimeout(fn, ms, ...args);
    };
    class ManualPeer {
      constructor() {
        this.id = 'manual-peer-1';
        this.handlers = new Map();
      }
      on(ev, fn) {
        if (!this.handlers.has(ev)) this.handlers.set(ev, []);
        this.handlers.get(ev).push(fn);
      }
      emit(ev, payload) {
        for (const fn of this.handlers.get(ev) || []) fn(payload);
      }
      connect() {
        this.lastConn = {
          peerConnection: { iceConnectionState: 'checking' },
          handlers: new Map(),
          on(ev, fn) {
            if (!this.handlers.has(ev)) this.handlers.set(ev, []);
            this.handlers.get(ev).push(fn);
          },
          emit(ev, payload) {
            for (const fn of this.handlers.get(ev) || []) fn(payload);
          },
          send() {},
          close() {}
        };
        return this.lastConn;
      }
      destroy() {}
    }
    const prevPeer = env.fakeWin.Peer;
    env.fakeWin.Peer = ManualPeer;
    try {
      await Phone.connectToHost('WAIT', 'Galo Timeout', 'fighter');
      const handshakeEntry = scheduledTimeouts.find(t => t.ms === 15000);
      assert.ok(handshakeEntry, 'Timeout de handshake deve ser 15000ms');
      assert.equal(Phone.connectStage, '1/3 Broker PeerJS');

      Phone.peer.emit('open', Phone.peer.id);
      assert.equal(Phone.connectStage, '2/3 WebRTC ICE');

      // Dispara timeout em 2/3 WebRTC ICE com iceConnectionState = 'checking'
      handshakeEntry.fn();
      assert.ok(Phone.lastError.includes('2/3 WebRTC ICE'), 'lastError deve incluir etapa');
      assert.ok(Phone.lastError.includes('checking'), 'lastError deve incluir iceConnectionState');
      assert.equal(Phone.connectionStatus, 'error');

      // Verifica também 3/3 Aguardando TV antes do state_sync
      await Phone.connectToHost('WAIT', 'Galo Stage3', 'fighter');
      Phone.peer.emit('open', Phone.peer.id);
      Phone.conn.emit('open');
      assert.equal(Phone.connectStage, '3/3 Aguardando TV');
      Phone.leaveRoom();
    } finally {
      global.setTimeout = origSetTimeout;
      global.clearTimeout = origClearTimeout;
      env.fakeWin.Peer = prevPeer;
    }

    TV.cleanup();
  } finally {
    clearRenderCaches();
    env.teardown();
  }
});
