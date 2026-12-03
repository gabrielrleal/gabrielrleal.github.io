const test = require('node:test');
const assert = require('node:assert/strict');

test('data.js expõe baralhos válidos e sem IDs duplicados', async () => {
  const data = await import('../games/kukukaya/js/data.js');

  assert.ok(Array.isArray(data.REALMS) && data.REALMS.length >= 2);
  assert.ok(Array.isArray(data.WITCH_CARDS) && data.WITCH_CARDS.length > 0);
  assert.ok(Array.isArray(data.DESTINY_SEALS) && data.DESTINY_SEALS.length > 0);
  assert.ok(Array.isArray(data.SECRET_QUESTIONS) && data.SECRET_QUESTIONS.length > 0);
  assert.equal(data.BOT_NAMES.length, 8);
  assert.equal(new Set(data.BOT_NAMES).size, 8);
  assert.equal(data.STEP_DURATION, 90);

  const witchIds = new Set(data.WITCH_CARDS.map(c => c.id));
  assert.equal(witchIds.size, data.WITCH_CARDS.length);
  for (const card of data.WITCH_CARDS) {
    assert.equal(typeof card.placeholder, 'string');
    assert.ok(card.placeholder.trim().length > 5);
    assert.equal(card.placeholder.startsWith('...'), false);
    assert.equal(typeof card.icon, 'string');
    assert.ok(card.icon.trim().length > 0);
    assert.equal('svg' in card, false);
  }
  const tempoCard = data.WITCH_CARDS.find(c => c.id === 'tempo');
  assert.equal(tempoCard?.word, 'ENQUANTO...');

  const sealIds = new Set(data.DESTINY_SEALS.map(s => s.id));
  assert.equal(sealIds.size, data.DESTINY_SEALS.length);
  for (const seal of data.DESTINY_SEALS) {
    assert.equal(typeof seal.icon, 'string');
    assert.ok(seal.icon.trim().length > 0);
    assert.equal('svg' in seal, false);
  }
});

test('utils.js: escapeHtml previne injeção de HTML/XSS', async () => {
  const { escapeHtml } = await import('../games/kukukaya/js/utils.js');
  const escaped = escapeHtml('<img src=x onerror="alert(\'xss\')">&');
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
  assert.equal(escaped.includes('"'), false);
  assert.ok(escaped.includes('&lt;img'));
  assert.ok(escaped.includes('&amp;'));
});

test('utils.js: generateRoomCode gera código de 4 letras válidas', async () => {
  const { generateRoomCode } = await import('../games/kukukaya/js/utils.js');
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.match(code, /^[A-Z]{4}$/);
    assert.equal(code.includes('I'), false);
    assert.equal(code.includes('O'), false);
  }
});

test('utils.js: drawTwoRealmEmojis sorteia dois emojis distintos', async () => {
  const { drawTwoRealmEmojis } = await import('../games/kukukaya/js/utils.js');
  for (let i = 0; i < 10; i++) {
    const pair = drawTwoRealmEmojis();
    assert.ok(Array.isArray(pair));
    assert.equal(pair.length, 2);
    assert.notEqual(pair[0], pair[1]);
  }
});

test('utils.js: needsManualPublicUrl distingue origem direta de file:// e Google Sites', async () => {
  const { needsManualPublicUrl } = await import('../games/kukukaya/js/utils.js');
  assert.equal(needsManualPublicUrl({ protocol: 'https:', hostname: 'gabrielrleal.github.io' }), false);
  assert.equal(needsManualPublicUrl({ protocol: 'http:', hostname: '127.0.0.1' }), false);
  assert.equal(needsManualPublicUrl({ protocol: 'file:', hostname: '' }), true);
  assert.equal(needsManualPublicUrl({ protocol: 'https:', hostname: '1234-googleusercontent.com' }), true);
  assert.equal(needsManualPublicUrl({ protocol: 'https:', hostname: 'www.gstatic.com' }), true);
});

test('utils.js: buildInviteUrl preserva caminho do jogo no iframe da Arcana e trata fallbacks', async () => {
  const { buildInviteUrl } = await import('../games/kukukaya/js/utils.js');

  assert.equal(
    buildInviteUrl({
      roomCode: 'ABCD',
      location: {
        protocol: 'http:',
        hostname: '127.0.0.1',
        origin: 'http://127.0.0.1:8765',
        pathname: '/games/kukukaya/index.html',
        href: 'http://127.0.0.1:8765/games/kukukaya/index.html'
      },
      referrer: 'http://127.0.0.1:8765/'
    }),
    'http://127.0.0.1:8765/games/kukukaya/index.html?sala=ABCD'
  );

  assert.equal(
    buildInviteUrl({
      roomCode: 'WXYZ',
      location: { protocol: 'file:', hostname: '', href: 'file:///tmp/index.html' },
      savedUrl: 'https://meu-site.com/jogo?x=1#y'
    }),
    'https://meu-site.com/jogo?sala=WXYZ'
  );

  assert.equal(
    buildInviteUrl({
      roomCode: 'ABCD',
      location: { protocol: 'https:', hostname: 'abc.googleusercontent.com', href: 'https://abc.googleusercontent.com/embed' },
      referrer: 'https://sites.google.com/view/x?a=1'
    }),
    'https://sites.google.com/view/x?sala=ABCD'
  );

  assert.equal(
    buildInviteUrl({
      roomCode: 'ABCD',
      location: { protocol: 'https:', hostname: 'abc.googleusercontent.com', href: 'https://abc.googleusercontent.com/embed?foo=bar#baz' }
    }),
    'https://abc.googleusercontent.com/embed?sala=ABCD'
  );

  assert.equal(
    buildInviteUrl({
      roomCode: 'A B&C',
      location: {
        protocol: 'https:',
        hostname: 'example.com',
        origin: 'https://example.com',
        pathname: '/games/kukukaya/index.html',
        href: 'https://example.com/games/kukukaya/index.html'
      }
    }),
    'https://example.com/games/kukukaya/index.html?sala=A%20B%26C'
  );
});

test('utils.js: peerErrorMessage retorna mensagens amigáveis sem expor códigos técnicos', async () => {
  const { peerErrorMessage } = await import('../games/kukukaya/js/utils.js');
  const types = ['peer-unavailable', 'network', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'browser-incompatible', 'weird-internal-error'];
  for (const type of types) {
    const msg = peerErrorMessage(type);
    assert.equal(typeof msg, 'string');
    assert.ok(msg.length > 10);
    assert.equal(msg.includes(type), false);
  }
  assert.match(peerErrorMessage('peer-unavailable'), /Sala não encontrada/i);
  assert.match(peerErrorMessage('network'), /Wi-Fi|conexão/i);
});

test('utils.js: shouldConfirmExit exige confirmação apenas com mesa ativa ou jogadores no lobby', async () => {
  const { shouldConfirmExit } = await import('../games/kukukaya/js/utils.js');
  assert.equal(shouldConfirmExit({ tvVisible: false, phase: 'step1', playerCount: 4 }), false);
  assert.equal(shouldConfirmExit({ tvVisible: true, phase: 'lobby', playerCount: 0 }), false);
  assert.equal(shouldConfirmExit({ tvVisible: true, phase: 'lobby', playerCount: 2 }), true);
  assert.equal(shouldConfirmExit({ tvVisible: true, phase: 'step1', playerCount: 3 }), true);
  assert.equal(shouldConfirmExit({ tvVisible: true, phase: 'reveal', playerCount: 3 }), true);
  assert.equal(shouldConfirmExit({ tvVisible: true, phase: 'voting', playerCount: 3 }), true);
});

test('utils.js: formatBridgeWord e buildStep2Starters formatam corretamente', async () => {
  const { formatBridgeWord, buildStep2Starters } = await import('../games/kukukaya/js/utils.js');
  assert.equal(formatBridgeWord('MAS...'), 'MAS');
  assert.equal(formatBridgeWord(' A NÃO SER QUE… '), 'A NÃO SER QUE');

  const starters = buildStep2Starters('O Olho Cogumelo');
  assert.equal(starters.length, 4);
  assert.equal(starters[0].id, 'anuncia');
  assert.equal(starters[0].label, '...anuncia');
  assert.equal(starters[0].prefix, 'O Olho Cogumelo anuncia ');
  assert.ok(starters[0].placeholder.length > 5);

  assert.equal(starters[1].id, 'traz');
  assert.equal(starters[1].label, '...traz');
  assert.equal(starters[1].prefix, 'O Olho Cogumelo traz ');

  assert.equal(starters[2].id, 'voce_vai');
  assert.equal(starters[2].label, 'Você vai...');
  assert.equal(starters[2].prefix, 'Você vai ');

  assert.equal(starters[3].id, 'livre');
  assert.equal(starters[3].label, '✍️ Livre');
  assert.equal(starters[3].prefix, '');
  assert.ok(starters[3].placeholder.length > 5);

  const fallback = buildStep2Starters('');
  assert.equal(fallback[0].prefix, 'Essa carta anuncia ');
});

test('utils.js: composeStartText, cleanStartText e validateStartText tratam prefixos e modo Livre', async () => {
  const { cleanStartText, composeStartText, validateStartText } = await import('../games/kukukaya/js/utils.js');
  assert.equal(cleanStartText('  Você vai   achar dinheiro... '), 'Você vai achar dinheiro');
  assert.equal(cleanStartText('O Olho anuncia sorte.,;'), 'O Olho anuncia sorte');

  assert.equal(composeStartText('Uma virada no mês.', 'O Olho anuncia '), 'O Olho anuncia uma virada no mês');
  assert.equal(composeStartText('O Olho anuncia um boleto gigante', 'O Olho anuncia '), 'O Olho anuncia um boleto gigante');
  assert.equal(composeStartText('RH vai descobrir tudo', 'Você vai '), 'Você vai RH vai descobrir tudo');
  assert.equal(composeStartText('Wi-Fi cai na sexta', 'O Olho anuncia '), 'O Olho anuncia Wi-Fi cai na sexta');
  assert.equal(composeStartText('O Olho anuncia', 'O Olho anuncia '), '');
  assert.equal(composeStartText('Você vai achar dinheiro.', ''), 'Você vai achar dinheiro');

  assert.equal(validateStartText('   ', 'Você vai ').ok, false);
  assert.match(validateStartText('   ', 'Você vai ').error, /Complete/i);
  assert.match(validateStartText('   ', '').error, /Escreva o começo/i);
  assert.match(validateStartText('achar dinheiro?', 'Você vai ').error, /pergunta/i);
  assert.match(validateStartText('Você vai', 'Você vai ').error, /Complete/i);
  assert.match(validateStartText('Cogumelo', '').error, /frase/i);

  assert.deepEqual(validateStartText('Achar dinheiro.', 'Você vai '), {
    ok: true,
    value: 'Você vai achar dinheiro'
  });
  assert.deepEqual(validateStartText('O Olho está te vigiando.', ''), {
    ok: true,
    value: 'O Olho está te vigiando'
  });
});

test('utils.js: cleanEndText remove reticências, conjunção repetida e ajusta maiúscula sem quebrar siglas', async () => {
  const { cleanEndText, ensureEndPunctuation } = await import('../games/kukukaya/js/utils.js');

  assert.equal(cleanEndText('...Você perde tudo', 'MAS...'), 'você perde tudo');
  assert.equal(cleanEndText('Mas ele foge rápido', 'MAS...'), 'ele foge rápido');
  assert.equal(cleanEndText('a nao ser que, você corra', 'A NÃO SER QUE...'), 'você corra');
  assert.equal(cleanEndText('Ou entao o boleto vence', 'OU ENTÃO...'), 'o boleto vence');
  assert.equal(cleanEndText('Massagem grátis no spa', 'MAS...'), 'massagem grátis no spa');
  assert.equal(cleanEndText('RH descobre o atraso', 'ATÉ QUE...'), 'RH descobre o atraso');
  assert.equal(cleanEndText('Wi-Fi cai na hora', 'ENQUANTO...'), 'Wi-Fi cai na hora');

  assert.equal(ensureEndPunctuation('tudo muda'), 'tudo muda.');
  assert.equal(ensureEndPunctuation('tudo muda!'), 'tudo muda!');
  assert.equal(ensureEndPunctuation(''), '');
});

test('utils.js: loadScriptOnce deduplica carregamento e permite retry após erro', async () => {
  const { loadScriptOnce } = await import('../games/kukukaya/js/utils.js');

  function createFakeDoc() {
    const appended = [];
    const listeners = new WeakMap();
    return {
      appended,
      head: {
        appendChild(el) {
          appended.push(el);
        }
      },
      querySelector() {
        return appended.find(el => el.dataset.loaded === 'true') || null;
      },
      createElement() {
        const map = new Map();
        const el = {
          src: '',
          async: false,
          dataset: {},
          removed: false,
          addEventListener(type, fn) {
            if (!map.has(type)) map.set(type, []);
            map.get(type).push(fn);
          },
          dispatch(type) {
            for (const fn of map.get(type) || []) fn();
          },
          remove() {
            el.removed = true;
          }
        };
        listeners.set(el, map);
        return el;
      }
    };
  }

  const doc1 = createFakeDoc();
  const p1 = loadScriptOnce('./vendor/qrcode.min.js', doc1);
  const p2 = loadScriptOnce('./vendor/qrcode.min.js', doc1);
  assert.equal(p1, p2);
  assert.equal(doc1.appended.length, 1);

  doc1.appended[0].dispatch('load');
  await p1;
  await p2;
  assert.equal(doc1.appended[0].dataset.loaded, 'true');

  // Nova chamada após carregado não injeta outro <script>
  await loadScriptOnce('./vendor/qrcode.min.js', doc1);
  assert.equal(doc1.appended.length, 1);

  // Erro limpa cache e remove tag, permitindo nova tentativa
  const doc2 = createFakeDoc();
  const pErr = loadScriptOnce('./vendor/qrcode.min.js', doc2);
  assert.equal(doc2.appended.length, 1);
  doc2.appended[0].dispatch('error');
  await assert.rejects(pErr, /Falha ao carregar script/);
  assert.equal(doc2.appended[0].removed, true);

  const pRetry = loadScriptOnce('./vendor/qrcode.min.js', doc2);
  assert.equal(doc2.appended.length, 2);
  doc2.appended[1].dispatch('load');
  await pRetry;
});

test('story-card.js (#30): renderização 9:16 com banner vencedor, destaque dourado, créditos e Web Share fallback', async () => {
  const {
    drawHighlightedProphecyCanvas,
    renderStoryCardCanvas,
    shareOrDownloadStoryCard
  } = await import('../games/kukukaya/js/story-card.js');

  const drawnCalls = [];
  let vectorOps = 0;
  const fakeCtx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'center',
    lineCap: 'round',
    lineJoin: 'round',
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    strokeRect() {},
    save() {},
    restore() {},
    beginPath() {},
    arc() { vectorOps += 1; },
    ellipse() { vectorOps += 1; },
    rect() { vectorOps += 1; },
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    closePath() {},
    fill() { vectorOps += 1; },
    stroke() { vectorOps += 1; },
    setLineDash() {},
    measureText: text => ({ width: String(text).length * 14 }),
    fillText(text, x, y) {
      drawnCalls.push({ text: String(text), x, y, color: this.fillStyle, font: this.font });
    }
  };
  const fakeCanvas = {
    getContext: () => fakeCtx,
    toDataURL: () => 'data:image/png;base64,ZmFrZQ==',
    toBlob: cb => cb(new Blob(['png'], { type: 'image/png' }))
  };

  const sampleReading = {
    idx: 0,
    targetIdx: 0,
    emojis: ['🦊', '⚡'],
    cardName: 'A Raposa Elétrica',
    question: 'Vou conseguir tirar férias este ano?',
    startText: 'Você vai ganhar uma promoção surpresa',
    bridge: { id: 'oposicao', title: 'A Oposição', word: 'MAS...', icon: '⚔️' },
    endText: 'seu chefe vai pedir o relatório no domingo',
    sealId: 'lua',
    targetName: 'Gabriel',
    creatorName: 'Mariana',
    startAuthorName: 'Bruno',
    endAuthorName: 'Larissa',
    votes: 3,
    isWinner: true
  };

  renderStoryCardCanvas(sampleReading, fakeCanvas);

  assert.ok(vectorOps > 30);
  assert.ok(drawnCalls.some(c => c.text.includes('PROFECIA VENCEDORA')));
  assert.ok(drawnCalls.some(c => c.text === 'MAS' && c.color === '#d4af37'));
  assert.ok(!drawnCalls.some(c => c.text.includes('MAS...')));
  assert.ok(drawnCalls.some(c => c.text.includes('JOGUE NA TV COM AMIGOS') && c.y <= 1680));
  assert.ok(drawnCalls.some(c => c.text.includes('gabrielrleal.github.io') && c.y <= 1680));
  const creditCalls = drawnCalls.filter(c => c.text.includes('Carta:') || c.text.includes('Destino:'));
  assert.ok(creditCalls.length >= 1);

  drawnCalls.length = 0;
  renderStoryCardCanvas(sampleReading, fakeCanvas, { brand: { shortUrl: 'arcana.gg' } });
  assert.ok(drawnCalls.some(c => c.text.includes('arcana.gg') && c.y <= 1680));

  drawnCalls.length = 0;
  drawHighlightedProphecyCanvas(
    fakeCtx,
    [
      { text: 'Oi mundo', color: '#f4ecd8', font: '20px serif' },
      { text: 'PORÉM', color: '#d4af37', font: 'bold 20px serif' },
      { text: 'amanhã', color: '#f4ecd8', font: '20px serif' }
    ],
    540,
    100,
    800,
    40,
    4
  );
  assert.ok(drawnCalls.some(c => c.text === 'PORÉM' && c.color === '#d4af37'));

  const {
    TELEMETRY_EVENTS,
    getTelemetryBuffer,
    clearTelemetryBuffer
  } = await import('../games/kukukaya/js/telemetry.js');
  clearTelemetryBuffer();

  const sharedPayloads = [];
  const resShared = await shareOrDownloadStoryCard(sampleReading, {
    canvas: fakeCanvas,
    navigator: {
      canShare: ({ files }) => Array.isArray(files) && files.length === 1,
      share: async payload => {
        sharedPayloads.push(payload);
      }
    }
  });
  assert.equal(resShared, 'shared');
  assert.equal(sharedPayloads.length, 1);
  assert.equal(getTelemetryBuffer().at(-1)?.event, TELEMETRY_EVENTS.STORY_EXPORTED);
  assert.equal(getTelemetryBuffer().at(-1)?.payload.method, 'share');

  const countBeforeCancel = getTelemetryBuffer().length;
  const resCancelled = await shareOrDownloadStoryCard(sampleReading, {
    canvas: fakeCanvas,
    navigator: {
      canShare: () => true,
      share: async () => {
        const err = new Error('cancelled');
        err.name = 'AbortError';
        throw err;
      }
    }
  });
  assert.equal(resCancelled, 'cancelled');
  assert.equal(getTelemetryBuffer().length, countBeforeCancel);

  // Fallback para download quando navigator.share não existe
  const prevDoc = globalThis.document;
  const prevSetTimeout = globalThis.setTimeout;
  const createdLinks = [];
  const toastContainer = { appendChild() {} };
  globalThis.setTimeout = () => 0;
  globalThis.document = {
    body: { appendChild() {} },
    getElementById: id => (id === 'story-canvas' ? fakeCanvas : toastContainer),
    createElement: tag => {
      const el = { tag, className: '', style: {}, textContent: '', clicked: false, click() { this.clicked = true; }, remove() {} };
      if (tag === 'a') createdLinks.push(el);
      return el;
    }
  };
  try {
    const resFallback = await shareOrDownloadStoryCard(sampleReading, {
      canvas: fakeCanvas,
      navigator: {}
    });
    assert.equal(resFallback, 'downloaded');
    assert.equal(createdLinks[0].clicked, true);
    assert.match(createdLinks[0].download, /^kukukaya-sorte-gabriel\.png$/);
    assert.equal(getTelemetryBuffer().at(-1)?.event, TELEMETRY_EVENTS.STORY_EXPORTED);
    assert.equal(getTelemetryBuffer().at(-1)?.payload.method, 'download');
  } finally {
    clearTelemetryBuffer();
    globalThis.setTimeout = prevSetTimeout;
    globalThis.document = prevDoc;
  }
});

test('QUESTION_PACKS e títulos do placar (#33)', async () => {
  const { QUESTION_PACKS, SECRET_QUESTIONS } = await import('../games/kukukaya/js/data.js');
  const { assignScoreboardTitles } = await import('../games/kukukaya/js/utils.js');

  assert.equal(QUESTION_PACKS.length, 4);
  const ids = QUESTION_PACKS.map(p => p.id);
  assert.deepEqual(ids, ['classico', 'role', 'firma', 'amor']);
  const totalQuestions = QUESTION_PACKS.reduce((sum, pack) => sum + pack.questions.length, 0);
  assert.equal(SECRET_QUESTIONS.length, totalQuestions);
  assert.equal(SECRET_QUESTIONS.length, 46);

  for (const pack of QUESTION_PACKS) {
    assert.ok(pack.label && pack.icon);
    assert.ok(Array.isArray(pack.questions) && pack.questions.length >= 8);
    pack.questions.forEach(q => assert.ok(typeof q === 'string' && q.trim().length > 5 && SECRET_QUESTIONS.includes(q)));
  }

  const players = [
    { name: 'Ana', score: 200 },
    { name: 'Beto', score: 100 },
    { name: 'Caio', score: 0 },
    { name: 'Duda', score: 0 }
  ];
  const cards = [
    { creatorIdx: 2, startAuthorIdx: 3, endAuthorIdx: 0, votes: 3 },
    { creatorIdx: 1, startAuthorIdx: 0, endAuthorIdx: 1, votes: 1 }
  ];
  const titles = assignScoreboardTitles(players, cards);
  assert.equal(titles.length, 4);
  assert.equal(titles[0], '👑 Oráculo Supremo');
  assert.equal(titles[3], '🃏 Profeta do Caos');
  assert.equal(titles[2], '🔮 Forjador da Carta');
  assert.ok(titles[1].length > 3);
});

test('tarot-art.js cobre todos os 40 símbolos, 7 cartas da bruxa e 8 selos do destino em SVG e Canvas', async () => {
  const { REALMS, WITCH_CARDS, DESTINY_SEALS } = await import('../games/kukukaya/js/data.js');
  const {
    REALM_GLYPHS,
    WITCH_ART,
    SEAL_ART,
    renderOmenPairSvg,
    renderWitchCardSvg,
    renderDestinySealSvg,
    drawOmenPairCanvas,
    drawWitchCardCanvas,
    drawDestinySealCanvas
  } = await import('../games/kukukaya/js/tarot-art.js');

  let drawOps = 0;
  const fakeCtx = {
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    fillStyle: '',
    strokeStyle: '',
    save() {},
    restore() {},
    setLineDash() {},
    beginPath() {},
    arc() { drawOps += 1; },
    ellipse() { drawOps += 1; },
    rect() { drawOps += 1; },
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() { drawOps += 1; },
    stroke() { drawOps += 1; }
  };

  const allEmojis = REALMS.flatMap(r => r.emojis);
  assert.equal(allEmojis.length, 40);
  for (const emoji of allEmojis) {
    assert.ok(Array.isArray(REALM_GLYPHS[emoji]), `Falta glifo para ${emoji}`);
    const svg = renderOmenPairSvg([emoji, '🌙']);
    assert.match(svg, /^<svg /);
    assert.match(svg, /<\/svg>$/);
  }

  for (const card of WITCH_CARDS) {
    assert.ok(Array.isArray(WITCH_ART[card.id]), `Falta arte para ${card.id}`);
    const svg = renderWitchCardSvg(card.id);
    assert.match(svg, /^<svg /);
    drawWitchCardCanvas(fakeCtx, card.id, 100, 100, 60);
  }

  for (const seal of DESTINY_SEALS) {
    assert.ok(Array.isArray(SEAL_ART[seal.id]), `Falta selo para ${seal.id}`);
    const svg = renderDestinySealSvg(seal.id);
    assert.match(svg, /^<svg /);
    drawDestinySealCanvas(fakeCtx, seal.id, 100, 100, 60);
  }

  drawOmenPairCanvas(fakeCtx, ['🐕', '🔥'], 100, 100, 60);
  assert.ok(drawOps > 50);

  // Fallbacks seguros para entradas desconhecidas
  assert.match(renderOmenPairSvg(['❓', '⁉️']), /<svg /);
  assert.match(renderWitchCardSvg('desconhecida'), /<svg /);
  assert.match(renderDestinySealSvg('desconhecido'), /<svg /);
});

test('telemetry.js registra eventos desacoplados sem quebrar em falhas ou modo estático', async () => {
  const {
    TELEMETRY_EVENTS,
    setTelemetryTransport,
    trackEvent,
    getTelemetryBuffer,
    clearTelemetryBuffer
  } = await import('../games/kukukaya/js/telemetry.js');

  assert.deepEqual(TELEMETRY_EVENTS, {
    ROOM_CREATED: 'room_created',
    ROUND_STARTED: 'round_started',
    ROUND_COMPLETED: 'round_completed',
    STORY_EXPORTED: 'story_exported'
  });

  const store = new Map();
  const prevStorage = globalThis.localStorage;
  const prevWindow = globalThis.window;
  const prevCustomEvent = globalThis.CustomEvent;
  const dispatched = [];

  globalThis.localStorage = {
    setItem: (k, v) => store.set(k, v),
    removeItem: k => store.delete(k)
  };
  globalThis.CustomEvent = class FakeCustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  globalThis.window = {
    dispatchEvent: evt => dispatched.push(evt)
  };

  try {
    clearTelemetryBuffer();
    assert.equal(trackEvent(''), null);

    // Sanitiza apenas primitivos seguros
    const received = [];
    setTelemetryTransport(entry => {
      received.push(entry);
      if (entry.payload.throwTest) throw new Error('falha simulada no transporte');
    });

    const entry = trackEvent(TELEMETRY_EVENTS.ROOM_CREATED, {
      embedded: false,
      round: 1,
      nested: { secret: 'ignored' },
      fn: () => {},
      invalidNum: Number.NaN,
      throwTest: true
    });

    assert.equal(entry.event, 'room_created');
    assert.equal(entry.payload.embedded, false);
    assert.equal(entry.payload.round, 1);
    assert.equal('nested' in entry.payload, false);
    assert.equal('fn' in entry.payload, false);
    assert.equal('invalidNum' in entry.payload, false);
    assert.equal(received.length, 1);
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, 'arcana:telemetry');

    const persisted = JSON.parse(store.get('arcana_kukukaya_telemetry'));
    assert.equal(persisted.length, 1);
    assert.equal(persisted[0].event, 'room_created');

    // Ring buffer limitado a 50 entradas
    for (let i = 0; i < 60; i++) {
      trackEvent(TELEMETRY_EVENTS.ROUND_STARTED, { seq: i });
    }
    const buf = getTelemetryBuffer();
    assert.equal(buf.length, 50);
    assert.equal(buf[0].payload.seq, 10);
    assert.equal(buf[49].payload.seq, 59);

    clearTelemetryBuffer();
    assert.equal(getTelemetryBuffer().length, 0);
    assert.equal(store.has('arcana_kukukaya_telemetry'), false);
  } finally {
    setTelemetryTransport(null);
    clearTelemetryBuffer();
    globalThis.localStorage = prevStorage;
    globalThis.window = prevWindow;
    globalThis.CustomEvent = prevCustomEvent;
  }
});
