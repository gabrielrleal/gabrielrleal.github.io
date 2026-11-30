const test = require('node:test');
const assert = require('node:assert/strict');

test('data.js expõe baralhos válidos e sem IDs duplicados', async () => {
  const data = await import('../games/kukukaya/js/data.js');

  assert.ok(Array.isArray(data.REALMS) && data.REALMS.length >= 2);
  assert.ok(Array.isArray(data.WITCH_CARDS) && data.WITCH_CARDS.length > 0);
  assert.ok(Array.isArray(data.DESTINY_SEALS) && data.DESTINY_SEALS.length > 0);
  assert.ok(Array.isArray(data.SECRET_QUESTIONS) && data.SECRET_QUESTIONS.length > 0);
  assert.equal(data.BOT_NAMES.length, 4);
  assert.equal(data.STEP_DURATION, 90);

  const witchIds = new Set(data.WITCH_CARDS.map(c => c.id));
  assert.equal(witchIds.size, data.WITCH_CARDS.length);

  const sealIds = new Set(data.DESTINY_SEALS.map(s => s.id));
  assert.equal(sealIds.size, data.DESTINY_SEALS.length);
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
