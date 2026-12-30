const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { checkJsFileSyntax } = require('../scripts/ci-check.js');

const ROOT = path.resolve(__dirname, '..');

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
      if (force) {
        set.add(token);
        return true;
      }
      set.delete(token);
      return false;
    },
    contains(token) {
      return set.has(token);
    },
    toArray() {
      return Array.from(set);
    }
  };
}

function createFakeElement(tag = 'div', id = '') {
  let classNameValue = '';
  const classList = createFakeClassList();
  const children = [];
  const attributes = new Map();

  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    style: {},
    value: '',
    placeholder: '',
    disabled: false,
    textContent: '',
    _innerHTML: '',
    children,
    classList,
    onclick: null,
    get className() {
      return classNameValue;
    },
    set className(val) {
      classNameValue = String(val || '');
      for (const existing of classList.toArray()) classList.remove(existing);
      for (const token of classNameValue.split(/\s+/).filter(Boolean)) classList.add(token);
    },
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(val) {
      this._innerHTML = String(val || '');
      if (this._innerHTML === '') children.length = 0;
      this.textContent = this._innerHTML.replace(/<[^>]+>/g, '');
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    remove() {},
    focus() {},
    setSelectionRange() {},
    setAttribute(name, val) {
      attributes.set(name, String(val));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    querySelectorAll(selector) {
      const sel = String(selector || '').trim();
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return children.filter(c => c.classList.contains(cls));
      }
      const tagUpper = sel.toUpperCase();
      return children.filter(c => c.tagName === tagUpper);
    }
  };

  return el;
}

function installFakeBrowserEnv() {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const elements = new Map();

  const getOrCreate = (id, tag = 'div') => {
    if (!elements.has(id)) elements.set(id, createFakeElement(tag, id));
    return elements.get(id);
  };

  const doc = {
    getElementById(id) {
      return getOrCreate(id);
    },
    createElement(tag) {
      return createFakeElement(tag);
    },
    querySelectorAll(selector) {
      const parts = String(selector || '').trim().split(/\s+/);
      if (parts.length === 2 && parts[0].startsWith('#')) {
        const parent = elements.get(parts[0].slice(1));
        return parent ? parent.querySelectorAll(parts[1]) : [];
      }
      return [];
    }
  };

  globalThis.document = doc;
  globalThis.window = {
    location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:8765', pathname: '/games/kukukaya/index.html', href: 'http://127.0.0.1:8765/games/kukukaya/index.html' }
  };

  return {
    doc,
    elements,
    getOrCreate,
    restore() {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  };
}

test('TDD: main.js deve ser um ES Module sintaticamente válido (sem imports duplicados)', () => {
  const mainPath = path.join(ROOT, 'games/kukukaya/js/main.js');
  assert.doesNotThrow(() => checkJsFileSyntax(mainPath, true));
});

test('TDD: todas as classes CSS usadas em index.html e módulos JS do Kukukaya existem no CSS compilado ou local', () => {
  const tw = fs.readFileSync(path.join(ROOT, 'games/kukukaya/tailwind.local.css'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'games/kukukaya/kukukaya.css'), 'utf8');
  const combined = `${tw}\n${css}`;

  const defined = new Set();
  const classDefRe = /\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[a-zA-Z0-9_-])+)/g;
  let match;
  while ((match = classDefRe.exec(combined))) {
    const unescaped = match[1]
      .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/\\(.)/g, '$1');
    defined.add(unescaped);
  }

  const targetFiles = [
    'games/kukukaya/index.html',
    'games/kukukaya/js/tv-host.js',
    'games/kukukaya/js/phone-controller.js',
    'games/kukukaya/js/main.js'
  ];

  const usedClasses = new Set();
  for (const relPath of targetFiles) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    for (const cm of content.matchAll(/class(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g)) {
      const raw = cm[1] ?? cm[2] ?? cm[3] ?? '';
      const resolved = raw.replace(/\$\{[^}]*\}/g, expr => {
        const literals = [];
        for (const sm of expr.matchAll(/'([^']*)'|"([^"]*)"/g)) {
          literals.push(sm[1] ?? sm[2]);
        }
        return ` ${literals.join(' ')} `;
      });
      for (const cls of resolved.split(/\s+/)) {
        if (cls) usedClasses.add(cls);
      }
    }
  }

  const missing = [...usedClasses].filter(cls => !defined.has(cls)).sort();
  assert.deepEqual(missing, []);
});

test('TDD funcional: fluxo completo do Celular simulando os 4 perfis de usuários', async () => {
  const env = installFakeBrowserEnv();
  try {
    const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
    const { validateStartText, cleanEndText } = await import('../games/kukukaya/js/utils.js');

    const sent = [];
    const origSend = Phone.send;
    Phone.send = payload => sent.push(payload);

    try {
      // 1. Entrada na sala como jogadora 0 (Ana)
      Phone.handleHostMessage({
        type: 'joined',
        playerIdx: 0,
        name: 'Ana',
        isLeader: true,
        roomCode: 'TEST'
      });
      assert.equal(Phone.playerIdx, 0);
      assert.equal(env.getOrCreate('phone-player-badge').textContent, 'Ana • Sala TEST');

      // 2. Passo 1
      Phone.handleHostMessage({
        type: 'phase_step1',
        emojis: ['🐕', '🔥'],
        timeLeft: 90
      });
      assert.equal(env.getOrCreate('phone-s1-emojis').textContent, '🐕 🔥');

      // 3. Passo 2 — chips, placeholder visível, erros dos 4 perfis e limpeza
      Phone.handleHostMessage({
        type: 'phase_step2',
        emojis: ['🐕', '🔥'],
        cardName: 'O Cachorro em Brasa',
        timeLeft: 90
      });

      const startersContainer = env.getOrCreate('phone-s2-starters');
      const startInput = env.getOrCreate('input-start-text', 'textarea');
      const prefixBar = env.getOrCreate('phone-s2-prefix-bar');
      const prefixText = env.getOrCreate('phone-s2-prefix-text');

      assert.equal(startersContainer.children.length, 4);
      assert.equal(startInput.value, '');
      assert.equal(prefixText.textContent, 'O Cachorro em Brasa anuncia');
      assert.equal(prefixBar.classList.contains('hidden'), false);
      assert.equal(startersContainer.children[0].getAttribute('aria-pressed'), 'true');
      assert.match(startInput.placeholder, /^Ex: /);

      // Perfil apressado envia vazio
      assert.deepEqual(
        validateStartText(startInput.value, Phone.selectedStep2Starter.prefix),
        { ok: false, error: 'Complete a frase com a sua ideia!' }
      );

      // Perfil perdido escreve uma pergunta
      assert.deepEqual(
        validateStartText('vai dar bom?', Phone.selectedStep2Starter.prefix),
        { ok: false, error: 'Escreva uma previsão, não uma pergunta!' }
      );

      // Troca para chip Você vai... e depois Livre
      startersContainer.children[2].onclick();
      assert.equal(prefixText.textContent, 'Você vai');
      assert.equal(startersContainer.children[2].getAttribute('aria-pressed'), 'true');

      startersContainer.children[3].onclick();
      assert.equal(prefixBar.classList.contains('hidden'), true);
      assert.equal(startersContainer.children[3].getAttribute('aria-pressed'), 'true');

      // Perfil apressado no modo Livre envia 1 palavra
      assert.deepEqual(
        validateStartText('Cogumelo', Phone.selectedStep2Starter.prefix),
        { ok: false, error: 'Escreva pelo menos uma frase curta!' }
      );

      // Volta para ...anuncia e repete prefixo + ponto final
      startersContainer.children[0].onclick();
      assert.equal(prefixBar.classList.contains('hidden'), false);
      const step2Res = validateStartText(
        'O Cachorro em Brasa anuncia um boleto gigante.',
        Phone.selectedStep2Starter.prefix
      );
      assert.deepEqual(step2Res, {
        ok: true,
        value: 'O Cachorro em Brasa anuncia um boleto gigante'
      });

      // 4. Passo 3 — Profecia ao Vivo com O Tempo (ENQUANTO) e A Condição (A NÃO SER QUE)
      Phone.handleHostMessage({
        type: 'phase_step3',
        emojis: ['🐕', '🔥'],
        cardName: 'O Cachorro em Brasa da Meia-Noite',
        startText: 'O Cachorro em Brasa da Meia-Noite anuncia um boleto gigante.',
        bridgeId: 'tempo',
        timeLeft: 90
      });

      assert.equal(env.getOrCreate('phone-s3-bridge-title').textContent, 'O Tempo');
      assert.equal(env.getOrCreate('phone-s3-bridge-word').textContent, 'ENQUANTO');
      assert.equal(env.getOrCreate('phone-s3-start').textContent, 'O Cachorro em Brasa da Meia-Noite anuncia um boleto gigante');

      const endInput = env.getOrCreate('input-end-text', 'textarea');
      const liveEnd = env.getOrCreate('phone-s3-live-end');
      assert.equal(liveEnd.classList.contains('is-placeholder'), true);

      endInput.value = '...enquanto você só queria dormir em paz';
      Phone.updateStep3LivePreview();
      assert.equal(liveEnd.classList.contains('is-placeholder'), false);
      assert.equal(liveEnd.textContent, 'você só queria dormir em paz');

      Phone.handleHostMessage({
        type: 'phase_step3',
        emojis: ['👁️', '🍄'],
        cardName: 'O Olho Cogumelo',
        startText: 'Você vai achar dinheiro no bolso',
        bridgeId: 'condicao',
        timeLeft: 90
      });
      assert.equal(env.getOrCreate('phone-s3-bridge-word').textContent, 'A NÃO SER QUE');
      assert.match(endInput.placeholder, /antes da meia-noite/);

      const cleanedEnd = cleanEndText('...a não ser que você esqueça a carteira.', Phone.currentStep3Bridge.word);
      assert.equal(cleanedEnd, 'você esqueça a carteira.');

      const sealGrid = env.getOrCreate('phone-seal-grid');
      assert.ok(sealGrid.children.length > 0);
      assert.equal(sealGrid.children[0].getAttribute('role'), 'radio');
      assert.equal(sealGrid.children[0].getAttribute('aria-checked'), 'false');
      sealGrid.children[0].onclick();
      assert.equal(sealGrid.children[0].getAttribute('aria-checked'), 'true');

      // 5. Votação em duas etapas (carta própria bloqueada)
      const voteReadings = [
        {
          idx: 0,
          emojis: ['🐕', '🔥'],
          cardName: 'O Cachorro em Brasa',
          startText: 'O Cachorro em Brasa anuncia um boleto gigante',
          bridge: { id: 'tempo', title: 'O Tempo', word: 'ENQUANTO...', icon: '⏳' },
          endText: 'você só queria dormir em paz.',
          sealId: 'bobo',
          targetName: 'Ana',
          question: 'Vou ficar rico?',
          endAuthorIdx: 0,
          votes: 0
        },
        {
          idx: 1,
          emojis: ['👁️', '🍄'],
          cardName: 'O Olho Cogumelo',
          startText: 'Você vai encontrar O Olho Cogumelo',
          bridge: { id: 'oposicao', title: 'A Oposição', word: 'MAS...', icon: '⚔️' },
          endText: 'ele só quer café.',
          sealId: 'lua',
          targetName: 'Bruno',
          question: 'Por que estou solteiro?',
          endAuthorIdx: 1,
          votes: 0
        }
      ];

      Phone.handleHostMessage({ type: 'phase_vote', myIdx: 0, readings: voteReadings });
      const voteList = env.getOrCreate('phone-vote-list');
      const btnConfirmVote = env.getOrCreate('btn-confirm-vote', 'button');
      assert.equal(voteList.children.length, 2);
      assert.equal(voteList.children[0].disabled, true);
      assert.equal(voteList.children[1].disabled, false);
      assert.equal(btnConfirmVote.disabled, true);

      voteList.children[1].onclick();
      assert.equal(btnConfirmVote.disabled, false);
      assert.match(btnConfirmVote.textContent, /Bruno/);
      Phone.confirmVote();
      assert.deepEqual(sent.at(-1), { type: 'submit_vote', cardIdx: 1 });

      // 6. Galeria com delta de votos
      Phone.handleHostMessage({ type: 'phase_gallery', votes: [0, 1] });
      const galleryList = env.getOrCreate('phone-gallery-list');
      assert.equal(galleryList.children.length, 2);
      assert.equal(galleryList.children[0].innerHTML.includes('ENQUANTO...'), false);
      assert.equal(galleryList.children[0].innerHTML.includes('ENQUANTO'), true);
      const shareBtn = galleryList.children[0].children.find(c => c.tagName === 'BUTTON');
      assert.equal(shareBtn.classList.contains('touch-target'), true);
    } finally {
      Phone.send = origSend;
    }
  } finally {
    env.restore();
  }
});

test('TDD funcional: simulação completa de 4 jogadores na TV (lobby até placar final)', async () => {
  const env = installFakeBrowserEnv();
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Typewriter } = await import('../games/kukukaya/js/utils.js');

  const prevState = {
    phase: TV.phase,
    players: TV.players,
    cards: TV.cards,
    round: TV.round,
    minWritingPhaseMs: TV.minWritingPhaseMs,
    autoReveal: TV.autoReveal
  };

  try {
    TV.minWritingPhaseMs = 0;
    TV.autoReveal = false;
    TV.players = [];
    TV.cards = [];
    TV.round = 1;
    TV.phase = 'lobby';
    TV.phaseController = null;

    const makeConn = peerId => {
      const sentMessages = [];
      return {
        peer: peerId,
        open: true,
        sentMessages,
        send(payload) {
          sentMessages.push(payload);
        }
      };
    };

    const conns = ['p1', 'p2', 'p3', 'p4'].map(makeConn);
    const names = ['Ana', 'Bruno', 'Carla', 'Diego'];

    names.forEach((name, idx) => {
      TV.handlePlayerMessage(conns[idx], { type: 'join', name });
    });
    assert.equal(TV.players.length, 4);

    // Rejeita nome duplicado ativo
    const dupConn = makeConn('p-dup');
    TV.handlePlayerMessage(dupConn, { type: 'join', name: 'ana' });
    assert.equal(dupConn.sentMessages[0].type, 'error');

    // Inicia rodada
    TV.startRound();
    assert.equal(TV.phase, 'step1');
    assert.equal(TV.cards.length, 4);

    // Passo 1
    conns.forEach((conn, idx) => {
      TV.handlePlayerMessage(conn, {
        type: 'submit_step1',
        cardName: `Carta ${idx + 1}`,
        question: `Pergunta ${idx + 1}?`
      });
    });
    await new Promise(r => setTimeout(r, 650));
    assert.equal(TV.phase, 'step2');

    // Passo 2 (com pontuação final que deve ser limpa)
    conns.forEach((conn, idx) => {
      TV.handlePlayerMessage(conn, {
        type: 'submit_step2',
        startText: `Carta ${idx + 1} anuncia sorte inesperada...`
      });
    });
    await new Promise(r => setTimeout(r, 650));
    assert.equal(TV.phase, 'step3');

    // Passo 3 (repetindo conjunção da própria carta para validar limpeza na TV)
    conns.forEach((conn, idx) => {
      const cardIdx = (idx + 2) % 4;
      const bridgeWord = TV.cards[cardIdx].bridge.word.replace(/\.+$/, '');
      TV.handlePlayerMessage(conn, {
        type: 'submit_step3',
        endText: `${bridgeWord} você precisa pagar o café.`,
        sealId: 'lua'
      });
    });
    await new Promise(r => setTimeout(r, 650));
    assert.equal(TV.phase, 'reveal');

    // Revelação das 4 tiragens (tempos 0..3) sem '...' duplos no meio
    for (let card = 0; card < 4; card++) {
      for (let tempo = 0; tempo < 3; tempo++) {
        TV.advanceReveal();
      }
      Typewriter.stopAndFlush();
      assert.equal(env.getOrCreate('interp-part1').textContent.endsWith('...'), false);
      assert.equal(env.getOrCreate('interp-part2').textContent.includes('...'), false);
      assert.match(env.getOrCreate('interp-part3').textContent, /\.”$/);
      TV.advanceReveal();
    }
    assert.equal(TV.phase, 'voting');

    // Tentativa de auto-voto na carta fechada pelo próprio jogador deve ser ignorada
    const selfCardIdx = TV.cards.findIndex(c => c.endAuthorIdx === 0);
    TV.handlePlayerMessage(conns[0], { type: 'submit_vote', cardIdx: selfCardIdx });
    assert.equal(TV.players[0].submitted, false);

    // Todos os 4 votam validamente em uma carta que não iniciaram nem fecharam
    [0, 1, 2, 3].forEach((idx) => {
      const validCard = TV.cards.find(c => c.endAuthorIdx !== idx && c.startAuthorIdx !== idx)
        || TV.cards.find(c => c.endAuthorIdx !== idx);
      TV.handlePlayerMessage(conns[idx], { type: 'submit_vote', cardIdx: validCard.idx });
    });

    await new Promise(r => setTimeout(r, 650));
    assert.equal(TV.phase, 'results');

    const totalScore = TV.players.reduce((acc, p) => acc + p.score, 0);
    assert.ok(totalScore >= 200);
    assert.equal(env.getOrCreate('tv-scoreboard').children.length, 4);
    assert.equal(env.getOrCreate('tv-gallery').children.length, 4);
  } finally {
    clearInterval(TV.timer);
    clearTimeout(TV.autoRevealTimer);
    TV.phase = prevState.phase;
    TV.players = prevState.players;
    TV.cards = prevState.cards;
    TV.round = prevState.round;
    TV.minWritingPhaseMs = prevState.minWritingPhaseMs;
    TV.autoReveal = prevState.autoReveal;
    env.restore();
  }
});

test('Polimento mobile e placar (#28): badge, bots oculto em 4/4, formatBotStart e empates em #1', async () => {
  const css = fs.readFileSync(path.join(ROOT, 'games/kukukaya/kukukaya.css'), 'utf8');
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /#btn-submit-step2[\s\S]*position:\s*sticky[\s\S]*--vk-inset/);
  assert.match(css, /\.anim-fade\s*\{\s*animation:\s*fadeSlideUp\s+0\.18s/);

  const { formatBotStart } = await import('../games/kukukaya/js/utils.js');
  assert.equal(
    formatBotStart('{carta} revela um segredo', 'O Gato Místico'),
    'O Gato Místico revela um segredo'
  );

  const env = installFakeBrowserEnv();
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Typewriter } = await import('../games/kukukaya/js/utils.js');
  const prevPlayers = TV.players;
  const prevCards = TV.cards;
  const prevPhase = TV.phase;

  try {
    Phone.openPhoneMode('wxyz');
    assert.equal(env.getOrCreate('phone-player-badge').textContent, 'Sala WXYZ • Pronto para entrar');
    Phone.openPhoneMode('');
    assert.equal(env.getOrCreate('phone-player-badge').textContent, 'Pronto para entrar');

    TV.phase = 'lobby';
    TV.players = [
      { id: '1', name: 'Ana', isBot: false, conn: null, score: 100, question: 'Q1?' },
      { id: '2', name: 'Beto', isBot: false, conn: null, score: 100, question: 'Q2?' },
      { id: '3', name: 'Caio', isBot: false, conn: null, score: 0, question: 'Q3?' },
      { id: '4', name: 'Duda', isBot: false, conn: null, score: 0, question: 'Q4?' }
    ];
    TV.renderLobbySlots();
    const fillBtn = env.getOrCreate('btn-fill-bots', 'button');
    assert.equal(fillBtn.disabled, true);
    assert.equal(fillBtn.classList.contains('hidden'), true);

    TV.cards = [
      { idx: 0, targetIdx: 0, creatorIdx: 0, emojis: ['🐕', '🔥'], cardName: 'C1', question: 'Q1?', startAuthorIdx: 0, startText: 'S1', bridge: { id: 'e_ainda', word: 'E AINDA' }, endAuthorIdx: 1, endText: 'F1', sealId: 'lua', votes: 3 },
      { idx: 1, targetIdx: 1, creatorIdx: 1, emojis: ['🐈', '🌊'], cardName: 'C2', question: 'Q2?', startAuthorIdx: 2, startText: 'S2', bridge: { id: 'mas', word: 'MAS' }, endAuthorIdx: 3, endText: 'F2', sealId: 'sol', votes: 0 },
      { idx: 2, targetIdx: 2, creatorIdx: 2, emojis: ['🦉', '⚡'], cardName: 'C3', question: 'Q3?', startAuthorIdx: 2, startText: 'S3', bridge: { id: 'mas', word: 'MAS' }, endAuthorIdx: 3, endText: 'F3', sealId: 'sol', votes: 0 },
      { idx: 3, targetIdx: 3, creatorIdx: 3, emojis: ['🐍', '🌙'], cardName: 'C4', question: 'Q4?', startAuthorIdx: 2, startText: 'S4', bridge: { id: 'mas', word: 'MAS' }, endAuthorIdx: 3, endText: 'F4', sealId: 'sol', votes: 0 }
    ];
    TV.players.forEach(p => { p.score = 100; });
    TV.players[2].score = 0;
    TV.players[3].score = 0;
    TV.finishVoting();

    const sb = env.getOrCreate('tv-scoreboard');
    assert.equal(sb.children.length, 4);
    assert.ok(sb.children[0].className.includes('bg-amber-500/15'));
    assert.ok(sb.children[1].className.includes('bg-amber-500/15'));
    assert.match(sb.children[0].innerHTML, /#1/);
    assert.match(sb.children[1].innerHTML, /#1/);
    assert.ok(!sb.children[2].className.includes('bg-amber-500/15'));
    assert.match(sb.children[2].innerHTML, /#3/);

    // Bug #5 + Telemetria: em caso de empate, o banner vencedor exibe TODAS as profecias empatadas e registra round_completed
    const { TELEMETRY_EVENTS, getTelemetryBuffer, clearTelemetryBuffer } = await import('../games/kukukaya/js/telemetry.js');
    clearTelemetryBuffer();
    TV.phase = 'voting';
    TV.cards[0].votes = 2;
    TV.cards[1].votes = 2;
    TV.cards[2].votes = 0;
    TV.finishVoting();
    assert.match(env.getOrCreate('tv-results-heading').textContent, /Empate Místico.*2 Vencedoras/);
    const tieBannerHtml = env.getOrCreate('tv-winner-banner').innerHTML;
    assert.match(tieBannerHtml, /winner-tie-grid/);
    assert.match(tieBannerHtml, /A Sorte de Ana/);
    assert.match(tieBannerHtml, /A Sorte de Beto/);
    assert.match(tieBannerHtml, /S1/);
    assert.match(tieBannerHtml, /S2/);
    const completedEvt = getTelemetryBuffer().find(e => e.event === TELEMETRY_EVENTS.ROUND_COMPLETED);
    assert.ok(completedEvt);
    assert.equal(completedEvt.payload.winnerCount, 2);
    assert.equal(completedEvt.payload.hadTie, true);
    clearTelemetryBuffer();

    // (#29 + Fase 1) Revelação TV: 3 cartas com emojis unificados nos medalhões, just-flipped exclusivo, Typewriter e galeria sem botões PNG na TV
    const html = fs.readFileSync(path.join(ROOT, 'games/kukukaya/index.html'), 'utf8');
    assert.match(css, /\.card-medallion-omen/);
    assert.match(css, /\.card-medallion-witch/);
    assert.match(css, /\.card-medallion-destiny/);
    assert.match(css, /\.card-emoji-pair/);
    assert.match(css, /\.card-emoji-solo/);
    assert.match(html, /Baixe seu Story pelo celular/);

    TV.cards = [
      { idx: 0, targetIdx: 0, creatorIdx: 0, emojis: ['🐕', '🔥'], cardName: 'A Sentença', question: 'Q1?', startAuthorIdx: 0, startText: 'A Sentença revela que tudo muda hoje', bridge: { id: 'oposicao', title: 'A Oposição', word: 'MAS', icon: '⚔️' }, endAuthorIdx: 1, endText: 'ninguém vai acreditar.', sealId: 'lua', votes: 3 }
    ];
    TV.phase = 'reveal';
    TV.autoReveal = false;
    TV.revealCardIdx = 0;
    TV.revealTempo = 1;
    TV.renderRevealState();
    assert.equal(env.getOrCreate('card1-emojis').textContent, '🐕 🔥');
    assert.equal(env.getOrCreate('card2-svg').textContent, '⚔️');
    assert.equal(env.getOrCreate('card3-svg').textContent, '🌙');
    assert.equal(env.getOrCreate('card1-emojis').innerHTML.includes('<svg'), false);
    assert.equal(env.getOrCreate('card2-svg').innerHTML.includes('<svg'), false);
    assert.equal(env.getOrCreate('card3-svg').innerHTML.includes('<svg'), false);
    assert.equal(env.getOrCreate('card1-emojis').getAttribute('aria-label'), '🐕 🔥');
    assert.equal(env.getOrCreate('card2-svg').getAttribute('aria-label'), 'A Oposição');
    assert.equal(env.getOrCreate('card3-svg').getAttribute('aria-label'), 'A Lua');
    assert.equal(env.getOrCreate('tarot-slot-1').classList.contains('is-flipped'), true);
    assert.equal(env.getOrCreate('tarot-slot-1').classList.contains('just-flipped'), true);
    assert.equal(env.getOrCreate('tarot-slot-2').classList.contains('just-flipped'), false);

    Typewriter.stopAndFlush();
    assert.match(env.getOrCreate('interp-part1').innerHTML, /<span class="font-ritual text-amber-300">A Sentença<\/span>/);

    TV.revealTempo = 2;
    TV.renderRevealState();
    assert.match(env.getOrCreate('interp-part1').innerHTML, /<span class="font-ritual text-amber-300">A Sentença<\/span>/);
    assert.equal(env.getOrCreate('tarot-slot-1').classList.contains('is-flipped'), true);
    assert.equal(env.getOrCreate('tarot-slot-1').classList.contains('just-flipped'), false);
    assert.equal(env.getOrCreate('tarot-slot-2').classList.contains('is-flipped'), true);
    assert.equal(env.getOrCreate('tarot-slot-2').classList.contains('just-flipped'), true);

    TV.revealTempo = 3;
    TV.renderRevealState();
    assert.ok(Typewriter.timer !== null);
    Typewriter.stopAndFlush();
    assert.equal(Typewriter.timer, null);
    assert.equal(env.getOrCreate('interp-part3').textContent, 'ninguém vai acreditar.”');

    const gal = env.getOrCreate('tv-gallery');
    assert.equal(gal.children.length, 4);
    assert.doesNotMatch(gal.children[0].innerHTML, /<button/i);
  } finally {
    clearTimeout(TV.autoRevealTimer);
    Typewriter.stopAndFlush();
    TV.players = prevPlayers;
    TV.cards = prevCards;
    TV.phase = prevPhase;
    env.restore();
  }
});

test('Mesas dinâmicas de 3 a 8 jogadores e lista de conectados no celular (#32)', async () => {
  const env = installFakeBrowserEnv();
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Typewriter, buildRoundDeck } = await import('../games/kukukaya/js/utils.js');
  const { WITCH_CARDS, DESTINY_SEALS } = await import('../games/kukukaya/js/data.js');

  const prevState = {
    phase: TV.phase,
    players: TV.players,
    cards: TV.cards,
    round: TV.round,
    minWritingPhaseMs: TV.minWritingPhaseMs,
    autoReveal: TV.autoReveal
  };

  try {
    // Valida anel para N = 3, 4, 5, 8 (sem sobreposição de alvo e autores e com deck de 8 válido)
    for (const n of [3, 4, 5, 8]) {
      const deck = buildRoundDeck(n, WITCH_CARDS, DESTINY_SEALS);
      assert.equal(deck.length, n);
      deck.forEach((c, i) => {
        assert.ok(c.bridge && c.bridge.id);
        assert.ok(c.sealId);
        assert.notEqual(c.startAuthorIdx, c.targetIdx);
        assert.notEqual(c.endAuthorIdx, c.targetIdx);
        assert.equal(c.targetIdx, n === 3 ? i : (i + 3) % n);
      });
    }

    // Lobby no celular exibe lista de nomes e dica de 1 Bot quando houver 2 humanos
    Phone.handleHostMessage({ type: 'lobby_update', count: 2, canStart: false, players: ['Ana', 'Beto'] });
    const listEl = env.getOrCreate('phone-lobby-players');
    assert.equal(listEl.children.length, 2);
    assert.equal(listEl.children[0].textContent, '👑 Ana');
    assert.equal(listEl.children[1].textContent, 'Beto');
    assert.equal(env.getOrCreate('phone-lobby-bot-hint').classList.contains('hidden'), false);

    Phone.handleHostMessage({ type: 'lobby_update', count: 3, canStart: true, players: ['Ana', 'Beto', 'Caio'] });
    assert.equal(env.getOrCreate('phone-lobby-bot-hint').classList.contains('hidden'), true);
    assert.equal(env.getOrCreate('phone-host-start-wrap').classList.contains('hidden'), false);

    // Simulação completa ponta a ponta com N = 3 e N = 8 jogadores (e rejeição do 9º)
    for (const n of [3, 5, 8]) {
      TV.minWritingPhaseMs = 0;
      TV.autoReveal = false;
      TV.players = [];
      TV.cards = [];
      TV.round = 1;
      TV.phase = 'lobby';
      TV.phaseController = null;

      const conns = Array.from({ length: n }, (_, i) => ({
        peer: `peer-${n}-${i}`,
        open: true,
        sentMessages: [],
        send(payload) { this.sentMessages.push(payload); }
      }));
      conns.forEach((conn, i) => TV.handlePlayerMessage(conn, { type: 'join', name: `Jog${i + 1}` }));
      assert.equal(TV.players.length, n);

      if (n === 8) {
        const extra = { peer: 'peer-9', open: true, sentMessages: [], send(p) { this.sentMessages.push(p); } };
        TV.handlePlayerMessage(extra, { type: 'join', name: 'Nono' });
        assert.equal(TV.players.length, 8);
        assert.equal(extra.sentMessages[0].type, 'error');
      }

      TV.startRound();
      assert.equal(TV.cards.length, n);

      conns.forEach((conn, idx) => {
        TV.handlePlayerMessage(conn, { type: 'submit_step1', cardName: `Carta ${idx}`, question: `Q${idx}?` });
      });
      await new Promise(r => setTimeout(r, 650));
      assert.equal(TV.phase, 'step2');

      conns.forEach((conn, idx) => {
        TV.handlePlayerMessage(conn, { type: 'submit_step2', startText: `Início ${idx} fica estranho` });
      });
      await new Promise(r => setTimeout(r, 650));
      assert.equal(TV.phase, 'step3');

      conns.forEach((conn, idx) => {
        TV.handlePlayerMessage(conn, { type: 'submit_step3', endText: `desfecho ${idx}.`, sealId: 'lua' });
      });
      await new Promise(r => setTimeout(r, 650));
      assert.equal(TV.phase, 'reveal');

      for (let card = 0; card < n; card++) {
        TV.advanceReveal();
        TV.advanceReveal();
        TV.advanceReveal();
        Typewriter.stopAndFlush();
        TV.advanceReveal();
      }
      assert.equal(TV.phase, 'voting');

      conns.forEach((conn, idx) => {
        const validCard = TV.cards.find(c => c.endAuthorIdx !== idx && c.startAuthorIdx !== idx)
          || TV.cards.find(c => c.endAuthorIdx !== idx);
        TV.handlePlayerMessage(conn, { type: 'submit_vote', cardIdx: validCard.idx });
      });
      await new Promise(r => setTimeout(r, 650));
      assert.equal(TV.phase, 'results');
      assert.equal(env.getOrCreate('tv-scoreboard').children.length, n);
      assert.equal(env.getOrCreate('tv-gallery').children.length, n);
    }
  } finally {
    clearInterval(TV.timer);
    clearTimeout(TV.autoRevealTimer);
    Typewriter.stopAndFlush();
    TV.phase = prevState.phase;
    TV.players = prevState.players;
    TV.cards = prevState.cards;
    TV.round = prevState.round;
    TV.minWritingPhaseMs = prevState.minWritingPhaseMs;
    TV.autoReveal = prevState.autoReveal;
    env.restore();
  }
});

test('Reações ao vivo na revelação (#31): throttle no celular/TV, XSS-safe e animação GPU', async () => {
  const css = fs.readFileSync(path.join(ROOT, 'games/kukukaya/kukukaya.css'), 'utf8');
  assert.match(css, /@keyframes\s+floatReactionUp[\s\S]*transform:\s*translate3d/);
  assert.match(css, /\.reaction-btn[\s\S]*min-height:\s*48px/);

  const env = installFakeBrowserEnv();
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const { TV } = await import('../games/kukukaya/js/tv-host.js');

  const prevPhase = TV.phase;
  const prevPlayers = TV.players;
  const origSend = Phone.send;
  const sent = [];
  Phone.send = payload => sent.push(payload);
  Phone.lastReactionSentAt = 0;

  try {
    Phone.handleHostMessage({ type: 'phase_wait', title: 'TV', sub: 'Olhe', allowReactions: true });
    assert.equal(env.getOrCreate('phone-reaction-bar').classList.contains('hidden'), false);

    assert.equal(Phone.sendReaction('🔥'), true);
    assert.equal(Phone.sendReaction('😂'), false); // throttled < 450ms
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0], { type: 'send_reaction', emoji: '🔥' });

    Phone.handleHostMessage({ type: 'phase_wait', title: 'Aguardando', sub: '', allowReactions: false });
    assert.equal(env.getOrCreate('phone-reaction-bar').classList.contains('hidden'), true);

    const conn1 = { peer: 'p1', open: true, send() {} };
    TV.phase = 'reveal';
    TV.players = [{ id: 'p1', name: '<img src=x onerror=alert(1)>', conn: conn1, isBot: false, score: 0 }];
    const layer = env.getOrCreate('tv-reactions-layer');
    layer.innerHTML = '';

    TV.handlePlayerMessage(conn1, { type: 'send_reaction', emoji: '💀' });
    TV.handlePlayerMessage(conn1, { type: 'send_reaction', emoji: '😂' }); // throttled < 450ms
    assert.equal(layer.children.length, 1);
    const bubble = layer.children[0];
    assert.equal(bubble.children[0].textContent, '💀');
    assert.equal(bubble.children[1].textContent, '<img src=x onerror=alert(1)>');
  } finally {
    Phone.send = origSend;
    TV.phase = prevPhase;
    TV.players = prevPlayers;
    env.restore();
  }
});

test('Modo Show Automático na revelação e controles exclusivos do líder (#34)', async () => {
  const env = installFakeBrowserEnv();
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Typewriter } = await import('../games/kukukaya/js/utils.js');

  const prevState = {
    phase: TV.phase,
    players: TV.players,
    cards: TV.cards,
    round: TV.round,
    autoReveal: TV.autoReveal,
    revealTempo: TV.revealTempo,
    revealCardIdx: TV.revealCardIdx
  };

  try {
    const sent0 = [];
    const sent1 = [];
    const conn0 = { peer: 'p0', open: true, send: p => sent0.push(p) };
    const conn1 = { peer: 'p1', open: true, send: p => sent1.push(p) };
    TV.phaseController = null;
    TV.phase = 'step3';
    TV.players = [
      { id: 'p0', name: 'Ana', conn: conn0, isBot: false, score: 0, question: 'Q0?', submitted: false },
      { id: 'p1', name: 'Beto', conn: conn1, isBot: false, score: 0, question: 'Q1?', submitted: false },
      { id: 'p2', name: 'Caio', conn: null, isBot: true, score: 0, question: 'Q2?', submitted: false }
    ];
    TV.cards = [
      { idx: 0, targetIdx: 0, creatorIdx: 0, emojis: ['🐕', '🔥'], cardName: 'C1', startAuthorIdx: 1, startText: 'Início 1', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS...', icon: '⚔️' }, endAuthorIdx: 2, endText: 'fim 1.', sealId: 'lua', votes: 2 },
      { idx: 1, targetIdx: 1, creatorIdx: 1, emojis: ['🐈', '🌊'], cardName: 'C2', startAuthorIdx: 2, startText: 'Início 2', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS...', icon: '⚔️' }, endAuthorIdx: 0, endText: 'fim 2.', sealId: 'lua', votes: 1 },
      { idx: 2, targetIdx: 2, creatorIdx: 2, emojis: ['🦉', '⚡'], cardName: 'C3', startAuthorIdx: 0, startText: 'Início 3', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS...', icon: '⚔️' }, endAuthorIdx: 1, endText: 'fim 3.', sealId: 'lua', votes: 0 }
    ];

    TV.startRevealPhase();
    assert.equal(TV.phase, 'reveal');
    assert.equal(TV.autoReveal, true);
    assert.equal(sent0.find(m => m.type === 'phase_wait').showRevealControls, true);
    assert.equal(sent1.find(m => m.type === 'phase_wait').showRevealControls, false);

    // Não-líder é ignorado
    TV.handlePlayerMessage(conn1, { type: 'host_reveal_control', action: 'toggle_pause' });
    assert.equal(TV.autoReveal, true);
    TV.handlePlayerMessage(conn1, { type: 'host_reveal_control', action: 'next' });
    assert.equal(TV.revealTempo, 0);

    // Líder pausa, retoma e avança
    TV.handlePlayerMessage(conn0, { type: 'host_reveal_control', action: 'toggle_pause' });
    assert.equal(TV.autoReveal, false);
    assert.equal(sent0.at(-1).type, 'reveal_control_state');
    assert.equal(sent0.at(-1).paused, true);

    TV.handlePlayerMessage(conn0, { type: 'host_reveal_control', action: 'toggle_pause' });
    assert.equal(TV.autoReveal, true);

    TV.handlePlayerMessage(conn0, { type: 'host_reveal_control', action: 'next' });
    assert.equal(TV.revealTempo, 1);

    // Extensão de +3s no Tempo 3 por reações nos últimos segundos (máx. 2x)
    TV.revealTempo = 3;
    TV.revealPauseDeadline = Date.now() + 2000;
    TV.revealReactionExtensions = 0;
    assert.equal(TV.extendRevealPauseForReaction(), true);
    assert.equal(TV.revealReactionExtensions, 1);
    TV.revealPauseDeadline = Date.now() + 2000;
    assert.equal(TV.extendRevealPauseForReaction(), true);
    assert.equal(TV.revealReactionExtensions, 2);
    TV.revealPauseDeadline = Date.now() + 2000;
    assert.equal(TV.extendRevealPauseForReaction(), false); // teto atingido

    // Celular do líder exibe controles durante revelação e nova rodada na galeria
    Phone.playerIdx = 0;
    Phone.handleHostMessage({
      type: 'phase_wait',
      title: 'Olhe para a TV!',
      sub: '...',
      allowReactions: true,
      showRevealControls: true,
      autoRevealPaused: false
    });
    assert.equal(env.getOrCreate('phone-leader-reveal-controls').classList.contains('hidden'), false);
    assert.match(env.getOrCreate('btn-phone-reveal-pause', 'button').textContent, /Pausar/);
    Phone.handleHostMessage({ type: 'reveal_control_state', paused: true });
    assert.match(env.getOrCreate('btn-phone-reveal-pause', 'button').textContent, /Retomar/);

    Phone.handleHostMessage({ type: 'phase_gallery', readings: TV.getReadingsPayload(), canStartNewRound: true });
    assert.equal(env.getOrCreate('phone-leader-new-round-wrap').classList.contains('hidden'), false);
    Phone.handleHostMessage({ type: 'phase_gallery', readings: TV.getReadingsPayload(), canStartNewRound: false });
    assert.equal(env.getOrCreate('phone-leader-new-round-wrap').classList.contains('hidden'), true);

    // Nova rodada via celular: ignora não-líder e aceita líder em results
    TV.phase = 'results';
    const prevRound = TV.round;
    TV.handlePlayerMessage(conn1, { type: 'host_new_round_from_phone' });
    assert.equal(TV.round, prevRound);
    TV.handlePlayerMessage(conn0, { type: 'host_new_round_from_phone' });
    assert.equal(TV.round, prevRound + 1);
    assert.equal(TV.phase, 'step1');
  } finally {
    clearInterval(TV.timer);
    clearTimeout(TV.autoRevealTimer);
    Typewriter.stopAndFlush();
    TV.phase = prevState.phase;
    TV.players = prevState.players;
    TV.cards = prevState.cards;
    TV.round = prevState.round;
    TV.autoReveal = prevState.autoReveal;
    TV.revealTempo = prevState.revealTempo;
    TV.revealCardIdx = prevState.revealCardIdx;
    env.restore();
  }
});

test('Sem seletor na TV e com títulos cômicos no placar (#33)', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'games/kukukaya/index.html'), 'utf8');
  assert.doesNotMatch(html, /tv-pack-selector/);

  const env = installFakeBrowserEnv();
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const prevState = {
    phase: TV.phase,
    players: TV.players,
    cards: TV.cards
  };

  try {
    const sent0 = [];
    const conn0 = { peer: 'p0', open: true, send: p => sent0.push(p) };
    TV.phaseController = null;
    TV.phase = 'lobby';
    TV.players = [
      { id: 'p0', name: 'Ana', conn: conn0, isBot: false, score: 100, question: 'Q0?', submitted: false },
      { id: 'p1', name: 'Beto', conn: { peer: 'p1', open: true, send() {} }, isBot: false, score: 0, question: 'Q1?', submitted: false },
      { id: 'p2', name: 'Caio', conn: { peer: 'p2', open: true, send() {} }, isBot: false, score: 0, question: 'Q2?', submitted: false }
    ];
    TV.cards = [
      { idx: 0, targetIdx: 0, creatorIdx: 0, emojis: ['🐕', '🔥'], cardName: 'C0', startAuthorIdx: 1, startText: 'S0', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS', icon: '⚔️' }, endAuthorIdx: 2, endText: 'F0.', sealId: 'lua', votes: 2 },
      { idx: 1, targetIdx: 1, creatorIdx: 1, emojis: ['🐈', '🌊'], cardName: 'C1', startAuthorIdx: 2, startText: 'S1', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS', icon: '⚔️' }, endAuthorIdx: 0, endText: 'F1.', sealId: 'lua', votes: 0 },
      { idx: 2, targetIdx: 2, creatorIdx: 2, emojis: ['🦉', '⚡'], cardName: 'C2', startAuthorIdx: 0, startText: 'S2', bridge: { id: 'mas', title: 'A Oposição', word: 'MAS', icon: '⚔️' }, endAuthorIdx: 1, endText: 'F2.', sealId: 'lua', votes: 0 }
    ];

    TV.finishVoting();
    const sb = env.getOrCreate('tv-scoreboard');
    assert.match(sb.children.map(c => c.innerHTML).join(' '), /Oráculo Supremo|Profeta|Forjador|Mão do Destino/);
  } finally {
    clearInterval(TV.timer);
    clearTimeout(TV.autoRevealTimer);
    TV.phase = prevState.phase;
    TV.players = prevState.players;
    TV.cards = prevState.cards;
    env.restore();
  }
});

test('TV.initPeer exibe erros amigáveis e reconecta sinalização automaticamente', async () => {
  const env = installFakeBrowserEnv();
  const prevPeer = globalThis.Peer;
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const prevBaseMs = TV.peerReconnectBaseMs;
  const prevPeerInst = TV.peer;
  const prevRoomCode = TV.roomCode;

  try {
    let listeners = {};
    let reconnectCalls = 0;
    globalThis.Peer = function FakePeer() {
      const inst = {
        destroyed: false,
        disconnected: true,
        on(event, fn) {
          listeners[event] = fn;
        },
        reconnect() {
          reconnectCalls += 1;
        }
      };
      return inst;
    };

    TV.roomCode = 'ABCD';
    TV.peerReconnectBaseMs = 10;
    TV.initPeer();

    const statusEl = env.getOrCreate('tv-peer-status');
    listeners.error({ type: 'socket-error' });
    assert.equal(statusEl.textContent.includes('socket-error'), false);
    assert.equal(statusEl.textContent.includes('PeerJS'), false);
    assert.match(statusEl.textContent, /conexão|Wi-Fi/i);

    listeners.disconnected();
    assert.match(statusEl.textContent, /Reconectando portal P2P/i);
    await new Promise(resolve => setTimeout(resolve, 35));
    assert.equal(reconnectCalls, 1);

    listeners.open();
    assert.equal(TV.peerReconnectAttempts, 0);
    assert.match(statusEl.textContent, /Portal P2P ativo/i);
  } finally {
    clearTimeout(TV.peerReconnectTimer);
    TV.peerReconnectBaseMs = prevBaseMs;
    TV.peer = prevPeerInst;
    TV.roomCode = prevRoomCode;
    if (prevPeer === undefined) delete globalThis.Peer;
    else globalThis.Peer = prevPeer;
    env.restore();
  }
});

test('TV.removePlayerFromLobby remove bots ou libera assento no lobby e promove próximo líder', async () => {
  const env = installFakeBrowserEnv();
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const prevState = {
    phase: TV.phase,
    players: TV.players,
    roomCode: TV.roomCode
  };

  try {
    const sent0 = [];
    const sent1 = [];
    let closed0 = false;
    const conn0 = { peer: 'p0', open: true, send: p => sent0.push(p), close() { closed0 = true; } };
    const conn1 = { peer: 'p1', open: true, send: p => sent1.push(p) };

    TV.phase = 'lobby';
    TV.roomCode = 'ROOM';
    TV.players = [
      { id: 'p0', name: 'Ana', isBot: false, conn: conn0, score: 0, question: '', submitted: false },
      { id: 'p1', name: 'Beto', isBot: false, conn: conn1, score: 0, question: '', submitted: false },
      { id: 'bot-1', name: 'Zefa (Bot)', isBot: true, conn: null, score: 0, question: '', submitted: false }
    ];
    TV.renderLobbySlots();

    const slots = env.getOrCreate('tv-lobby-slots');
    const removeBotBtn = slots.children[2].children.find(c => c.tagName === 'BUTTON');
    assert.ok(removeBotBtn);
    removeBotBtn.onclick();
    assert.equal(TV.players.length, 2);
    assert.equal(env.getOrCreate('btn-start-ritual', 'button').disabled, true);

    TV.removePlayerFromLobby(0);
    assert.equal(TV.players.length, 1);
    assert.equal(closed0, true);
    assert.equal(sent0.some(m => m.type === 'error'), true);
    assert.equal(sent1.some(m => m.type === 'joined' && m.isLeader === true && m.playerIdx === 0), true);

    TV.phase = 'step1';
    TV.removePlayerFromLobby(0);
    assert.equal(TV.players.length, 1);
  } finally {
    TV.phase = prevState.phase;
    TV.players = prevState.players;
    TV.roomCode = prevState.roomCode;
    env.restore();
  }
});

test('PeerJS é carregado sob demanda (lazy-load) em TV.initPeer e Phone.joinRoom sem pesar no boot', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'games/kukukaya/index.html'), 'utf8');
  assert.equal(/peerjs\.min\.js/.test(html), false);

  const prevPeer = globalThis.Peer;
  const prevWindowPeer = globalThis.window?.Peer;
  delete globalThis.Peer;

  const env = installFakeBrowserEnv();
  const appendedScripts = [];
  const origCreateElement = env.doc.createElement.bind(env.doc);

  let shouldFailScript = false;
  env.doc.head = {
    appendChild(el) {
      appendedScripts.push(el);
      queueMicrotask(() => {
        if (shouldFailScript) {
          el._listeners.error?.();
        } else {
          globalThis.Peer = function LazyFakePeer() {
            return {
              destroyed: false,
              disconnected: false,
              on() {},
              connect() {
                return { on() {} };
              },
              destroy() {}
            };
          };
          el._listeners.load?.();
        }
      });
      return el;
    }
  };
  env.doc.createElement = tag => {
    if (String(tag).toLowerCase() !== 'script') return origCreateElement(tag);
    return {
      tagName: 'SCRIPT',
      src: '',
      async: false,
      dataset: {},
      _listeners: {},
      addEventListener(type, fn) {
        this._listeners[type] = fn;
      },
      remove() {}
    };
  };

  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const prevTvPeer = TV.peer;
  const prevTvRoomCode = TV.roomCode;
  const prevPhonePeer = Phone.peer;

  try {
    // 1) Falha no carregamento do script na TV mostra erro amigável e permite nova tentativa
    shouldFailScript = true;
    TV.roomCode = 'LAZY';
    TV.initPeer();
    await new Promise(r => setTimeout(r, 15));
    assert.match(env.getOrCreate('tv-peer-status').textContent, /Erro ao carregar a conexão P2P local/);
    assert.equal(appendedScripts.length, 1);
    assert.equal(appendedScripts[0].src, './vendor/peerjs.min.js');

    // 2) Retry bem-sucedido carrega Peer sob demanda e cria instância na TV
    shouldFailScript = false;
    TV.initPeer();
    await new Promise(r => setTimeout(r, 15));
    assert.ok(TV.peer);
    assert.equal(appendedScripts.length, 2);

    // 3) Celular carrega PeerJS sob demanda quando globalThis.Peer não existe ainda
    delete globalThis.Peer;
    const phoneEnv = installFakeBrowserEnv();
    const phoneScripts = [];
    const origPhoneCreate = phoneEnv.doc.createElement.bind(phoneEnv.doc);
    phoneEnv.doc.head = {
      appendChild(el) {
        phoneScripts.push(el);
        queueMicrotask(() => {
          globalThis.Peer = function PhoneLazyFakePeer() {
            return {
              on() {},
              connect() { return { on() {} }; },
              destroy() {}
            };
          };
          el._listeners.load?.();
        });
        return el;
      }
    };
    phoneEnv.doc.createElement = tag => {
      if (String(tag).toLowerCase() !== 'script') return origPhoneCreate(tag);
      return {
        tagName: 'SCRIPT',
        src: '',
        async: false,
        dataset: {},
        _listeners: {},
        addEventListener(type, fn) { this._listeners[type] = fn; },
        remove() {}
      };
    };
    try {
      phoneEnv.getOrCreate('input-room-code', 'input').value = 'LAZY';
      phoneEnv.getOrCreate('input-player-name', 'input').value = 'Ana';
      Phone.joinRoom();
      await new Promise(r => setTimeout(r, 15));
      assert.ok(Phone.peer);
      assert.equal(phoneScripts.length, 1);
      assert.equal(phoneScripts[0].src, './vendor/peerjs.min.js');
    } finally {
      phoneEnv.restore();
    }
  } finally {
    clearTimeout(TV.peerReconnectTimer);
    TV.peer = prevTvPeer;
    TV.roomCode = prevTvRoomCode;
    Phone.peer = prevPhonePeer;
    if (prevPeer === undefined) delete globalThis.Peer;
    else globalThis.Peer = prevPeer;
    if (prevWindowPeer !== undefined && globalThis.window) globalThis.window.Peer = prevWindowPeer;
    env.restore();
  }
});

test('Tutorial e Modo Automático proporcional ao texto no Kukukaya', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'games/kukukaya/index.html'), 'utf8');
  for (const id of ['modal-tutorial', 'btn-landing-tutorial', 'btn-tv-tutorial', 'btn-close-tutorial']) {
    assert.ok(html.includes(`id="${id}"`), `index.html deve conter #${id}`);
  }

  const env = installFakeBrowserEnv();
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const prevPhase = TV.phase;
  const prevAuto = TV.autoReveal;
  try {
    assert.equal(TV.calcRevealReadDelayMs(200, 'texto longo de teste', 60, 5000), 200);
    const shortMs = TV.calcRevealReadDelayMs(7000, 'curto', 65, 11000);
    const longMs = TV.calcRevealReadDelayMs(7000, 'a'.repeat(160), 65, 11000);
    assert.ok(longMs > shortMs && longMs <= 18000);

    const autoBtn = env.getOrCreate('btn-reveal-auto');
    const nextBtn = env.getOrCreate('btn-reveal-next');
    TV.phase = 'lobby';
    TV.autoReveal = true;
    TV.updateAutoRevealButton();
    assert.equal(autoBtn.classList.contains('hidden'), true);

    TV.phase = 'reveal';
    TV.updateAutoRevealButton();
    assert.equal(autoBtn.classList.contains('hidden'), false);
    assert.equal(nextBtn.classList.contains('hidden'), true);

    TV.autoReveal = false;
    TV.updateAutoRevealButton();
    assert.equal(nextBtn.classList.contains('hidden'), false);
    assert.ok(autoBtn.textContent.includes('Retomar'));
  } finally {
    TV.phase = prevPhase;
    TV.autoReveal = prevAuto;
    env.restore();
  }
});

test('TV.initPeer e Phone.joinRoom configuram iceServers apenas com STUN confiáveis', async () => {
  const env = installFakeBrowserEnv();
  const prevPeer = globalThis.Peer;
  const { TV } = await import('../games/kukukaya/js/tv-host.js');
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const prevTvPeer = TV.peer;
  const prevTvRoomCode = TV.roomCode;
  const prevPhonePeer = Phone.peer;
  const prevPhoneConn = Phone.conn;
  const prevPhoneAttemptId = Phone.connAttemptId;

  const peerCalls = [];
  try {
    globalThis.Peer = function FakePeer(...args) {
      peerCalls.push(args);
      return {
        destroyed: false,
        disconnected: false,
        on() {},
        connect() { return { on() {} }; },
        destroy() {}
      };
    };

    TV.roomCode = 'ICET';
    TV.initPeer();
    assert.equal(peerCalls.length, 1);
    assert.equal(peerCalls[0][0], 'kukukaya-ICET');
    const tvIce = peerCalls[0][1]?.config?.iceServers;
    assert.ok(Array.isArray(tvIce));

    env.getOrCreate('input-room-code', 'input').value = 'ICET';
    env.getOrCreate('input-player-name', 'input').value = 'Bia';
    Phone.joinRoom();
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
        {
          urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
          username: 'peerjs',
          credential: 'peerjsp'
        }
      ]);
    }
  } finally {
    clearTimeout(TV.peerReconnectTimer);
    clearTimeout(Phone.connTimeout);
    Phone.connAttemptId = prevPhoneAttemptId + 1;
    TV.peer = prevTvPeer;
    TV.roomCode = prevTvRoomCode;
    Phone.peer = prevPhonePeer;
    Phone.conn = prevPhoneConn;
    if (prevPeer === undefined) delete globalThis.Peer;
    else globalThis.Peer = prevPeer;
    env.restore();
  }
});

test('Celular: bolinha #phone-status-dot e diagnóstico de conexão (Status, Etapa, Sala, Peer ID, ICE, Estado ICE, último erro)', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'games/kukukaya/index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'games/kukukaya/js/main.js'), 'utf8');
  for (const id of [
    'phone-status-dot',
    'phone-conn-diag',
    'phone-diag-status',
    'phone-diag-stage',
    'phone-diag-room',
    'phone-diag-peer-id',
    'phone-diag-ice',
    'phone-diag-ice-state',
    'phone-diag-error',
    'btn-close-phone-diag'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html deve conter #${id}`);
  }
  assert.match(mainJs, /phone-status-dot[\s\S]*toggleConnectionDiagnostics/);
  assert.match(mainJs, /btn-close-phone-diag[\s\S]*closeConnectionDiagnostics/);

  const env = installFakeBrowserEnv();
  const prevPeer = globalThis.Peer;
  const { Phone } = await import('../games/kukukaya/js/phone-controller.js');
  const prevPeerInst = Phone.peer;
  const prevConn = Phone.conn;
  const prevRoomCode = Phone.roomCode;
  const prevPlayerIdx = Phone.playerIdx;
  const prevAttemptId = Phone.connAttemptId;
  const prevTimeoutMs = Phone.connTimeoutMs;

  try {
    let peerListeners = {};
    let connListeners = {};
    let fakePeerObj = null;
    let fakeConnObj = null;
    globalThis.Peer = function FakeDiagPeer() {
      peerListeners = {};
      fakePeerObj = {
        id: 'peer-phone-123',
        destroyed: false,
        on(ev, fn) { peerListeners[ev] = fn; },
        connect() {
          connListeners = {};
          fakeConnObj = {
            open: true,
            peerConnection: {
              iceConnectionState: 'checking',
              addEventListener() {}
            },
            on(ev, fn) { connListeners[ev] = fn; },
            send() {},
            close() {}
          };
          return fakeConnObj;
        },
        reconnect() {},
        destroy() {}
      };
      return fakePeerObj;
    };

    const dot = env.getOrCreate('phone-status-dot', 'button');
    const diagModal = env.getOrCreate('phone-conn-diag');

    // 1) Estado inicial desconectado (cinza) + abrir/fechar diagnóstico
    Phone.openPhoneMode('ABCD');
    assert.equal(Phone.connectStage, 'Aguardando');
    assert.equal(dot.classList.contains('status-dot-disconnected'), true);
    assert.equal(dot.getAttribute('data-status'), 'disconnected');
    assert.equal(diagModal.classList.contains('hidden'), true);

    Phone.toggleConnectionDiagnostics();
    assert.equal(diagModal.classList.contains('hidden'), false);
    assert.equal(dot.getAttribute('aria-expanded'), 'true');
    assert.equal(env.getOrCreate('phone-diag-status').textContent, 'Desconectado');
    assert.equal(env.getOrCreate('phone-diag-stage').textContent, 'Aguardando');
    assert.equal(env.getOrCreate('phone-diag-room').textContent, 'ABCD');
    assert.equal(env.getOrCreate('phone-diag-peer-id').textContent, '—');
    assert.equal(env.getOrCreate('phone-diag-ice').textContent, 'STUN + TURN (4 STUN, 2 TURN)');
    assert.equal(env.getOrCreate('phone-diag-ice-state').textContent, '—');
    assert.equal(env.getOrCreate('phone-diag-error').textContent, 'Nenhum');

    Phone.toggleConnectionDiagnostics();
    assert.equal(diagModal.classList.contains('hidden'), true);
    assert.equal(dot.getAttribute('aria-expanded'), 'false');

    // 2) Conectando (amarelo) ao iniciar joinRoom -> Broker PeerJS -> WebRTC ICE -> Aguardando TV
    env.getOrCreate('input-room-code', 'input').value = 'ABCD';
    env.getOrCreate('input-player-name', 'input').value = 'Ana';
    Phone.joinRoom();
    assert.equal(dot.classList.contains('status-dot-connecting'), true);
    assert.equal(dot.getAttribute('data-status'), 'connecting');
    assert.equal(Phone.connectStage, '1/3 Broker PeerJS');

    peerListeners.open('peer-phone-123');
    assert.equal(Phone.connectStage, '2/3 WebRTC ICE');
    Phone.openConnectionDiagnostics();
    assert.equal(env.getOrCreate('phone-diag-stage').textContent, '2/3 WebRTC ICE');
    assert.equal(env.getOrCreate('phone-diag-peer-id').textContent, 'peer-phone-123');
    assert.equal(env.getOrCreate('phone-diag-ice-state').textContent, 'checking');

    // 3) Canal aberto -> Aguardando TV -> Conectado ao receber joined
    fakeConnObj.peerConnection.iceConnectionState = 'connected';
    connListeners.open();
    assert.equal(Phone.connectStage, '3/3 Aguardando TV');
    assert.equal(dot.classList.contains('status-dot-connected'), true);
    assert.equal(dot.getAttribute('data-status'), 'connected');
    Phone.handleHostMessage({ type: 'joined', playerIdx: 0, name: 'Ana', roomCode: 'ABCD' });
    assert.equal(Phone.connectStage, 'Conectado');
    assert.equal(dot.classList.contains('status-dot-connected'), true);

    Phone.openConnectionDiagnostics();
    assert.equal(env.getOrCreate('phone-diag-status').textContent, 'Conectado');
    assert.equal(env.getOrCreate('phone-diag-stage').textContent, 'Conectado');
    assert.equal(env.getOrCreate('phone-diag-room').textContent, 'ABCD');
    assert.equal(env.getOrCreate('phone-diag-peer-id').textContent, 'peer-phone-123');
    assert.equal(env.getOrCreate('phone-diag-ice-state').textContent, 'connected');
    assert.equal(env.getOrCreate('phone-diag-error').textContent, 'Nenhum');

    // 4) Erro / queda de conexão (vermelho) e diagnóstico exibe o último erro
    peerListeners.error({ type: 'network' });
    assert.equal(dot.classList.contains('status-dot-error'), true);
    assert.equal(dot.getAttribute('data-status'), 'error');
    assert.equal(env.getOrCreate('phone-diag-status').textContent, 'Erro / Desconectado');
    assert.match(env.getOrCreate('phone-diag-error').textContent, /Wi-Fi|conexão/i);

    // 5) Timeout inclui etapa e iceConnectionState em lastError
    Phone.leaveRoom();
    assert.equal(Phone.connectStage, 'Aguardando');
    assert.equal(dot.classList.contains('status-dot-disconnected'), true);
    assert.equal(dot.getAttribute('data-status'), 'disconnected');
    assert.equal(diagModal.classList.contains('hidden'), true);
    assert.equal(Phone.getConnectionDiagnostics().lastError, 'Nenhum');

    Phone.connTimeoutMs = 20;
    Phone.joinRoom();
    peerListeners.open('peer-phone-123');
    await new Promise(r => setTimeout(r, 40));
    assert.equal(Phone.connStatus, 'error');
    assert.match(Phone.lastError, /Tempo esgotado em 2\/3 WebRTC ICE \(ICE: checking\)/);
  } finally {
    clearTimeout(Phone.connTimeout);
    Phone.connAttemptId = prevAttemptId + 1;
    Phone.connTimeoutMs = prevTimeoutMs;
    Phone.peer = prevPeerInst;
    Phone.conn = prevConn;
    Phone.roomCode = prevRoomCode;
    Phone.playerIdx = prevPlayerIdx;
    Phone.leaving = false;
    if (prevPeer === undefined) delete globalThis.Peer;
    else globalThis.Peer = prevPeer;
    env.restore();
  }
});
