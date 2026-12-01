const test = require('node:test');
const assert = require('node:assert/strict');

test('protocol.js: sanitizeText limpa espaços e aplica limite de tamanho', async () => {
  const { sanitizeText } = await import('../games/kukukaya/js/protocol.js');
  assert.equal(sanitizeText('  Olá   mundo \n teste  ', 10), 'Olá mundo');
  assert.equal(sanitizeText(null, 10), '');
  assert.equal(sanitizeText(12345, 10), '');
});

test('protocol.js: parseClientMessage valida join, submits e rejeita payloads malformados', async () => {
  const { parseClientMessage, LIMITS } = await import('../games/kukukaya/js/protocol.js');

  assert.equal(parseClientMessage(null), null);
  assert.equal(parseClientMessage({}), null);
  assert.equal(parseClientMessage({ type: 'unknown_event' }), null);

  const joined = parseClientMessage({ type: 'join', name: '   ' });
  assert.deepEqual(joined, { type: 'join', name: 'Viajante' });

  const longJoin = parseClientMessage({ type: 'join', name: 'A'.repeat(50) });
  assert.equal(longJoin.name.length, LIMITS.name);

  const step1 = parseClientMessage({
    type: 'submit_step1',
    cardName: 'O Gato Cósmico',
    question: 'Vou ficar rico?'
  });
  assert.deepEqual(step1, {
    type: 'submit_step1',
    cardName: 'O Gato Cósmico',
    question: 'Vou ficar rico?'
  });

  const step3Valid = parseClientMessage(
    { type: 'submit_step3', endText: 'fim épico', sealId: 'lua' },
    ['lua', 'sol']
  );
  assert.equal(step3Valid.sealId, 'lua');

  const step3InvalidSeal = parseClientMessage(
    { type: 'submit_step3', endText: 'fim épico', sealId: 'hack' },
    ['lua', 'sol']
  );
  assert.equal(step3InvalidSeal.sealId, null);

  assert.deepEqual(parseClientMessage({ type: 'submit_vote', cardIdx: 2 }), {
    type: 'submit_vote',
    cardIdx: 2
  });
  assert.deepEqual(parseClientMessage({ type: 'submit_vote', cardIdx: 7 }), {
    type: 'submit_vote',
    cardIdx: 7
  });
  assert.equal(parseClientMessage({ type: 'submit_vote', cardIdx: 8 }), null);
  assert.equal(parseClientMessage({ type: 'submit_vote', cardIdx: '1' }), null);

  assert.deepEqual(parseClientMessage({ type: 'send_reaction', emoji: '😂' }), {
    type: 'send_reaction',
    emoji: '😂'
  });
  assert.equal(parseClientMessage({ type: 'send_reaction', emoji: '🤖' }), null);
  assert.equal(parseClientMessage({ type: 'send_reaction', emoji: '<script>' }), null);

  assert.deepEqual(parseClientMessage({ type: 'host_reveal_control', action: 'toggle_pause' }), {
    type: 'host_reveal_control',
    action: 'toggle_pause'
  });
  assert.deepEqual(parseClientMessage({ type: 'host_reveal_control', action: 'next' }), {
    type: 'host_reveal_control',
    action: 'next'
  });
  assert.equal(parseClientMessage({ type: 'host_reveal_control', action: 'rewind' }), null);
  assert.deepEqual(parseClientMessage({ type: 'host_new_round_from_phone' }), {
    type: 'host_new_round_from_phone'
  });
});

test('protocol.js: parseHostMessage valida eventos do Host incluindo delta de phase_gallery', async () => {
  const { parseHostMessage } = await import('../games/kukukaya/js/protocol.js');

  assert.equal(parseHostMessage(null), null);
  assert.equal(parseHostMessage({ type: 'timer_sync', timeLeft: -5 }), null);
  assert.deepEqual(parseHostMessage({ type: 'timer_sync', timeLeft: 42.9 }), {
    type: 'timer_sync',
    timeLeft: 42
  });

  assert.equal(parseHostMessage({ type: 'phase_step1', emojis: ['🔥'], timeLeft: 90 }), null);
  assert.deepEqual(parseHostMessage({ type: 'phase_step1', emojis: ['🔥', '🌙'], timeLeft: 90 }), {
    type: 'phase_step1',
    emojis: ['🔥', '🌙'],
    timeLeft: 90
  });

  const deltaGallery = parseHostMessage({ type: 'phase_gallery', votes: [2, 1, 0, 1] });
  assert.deepEqual(deltaGallery, {
    type: 'phase_gallery',
    readings: null,
    votes: [2, 1, 0, 1]
  });
  assert.equal(parseHostMessage({ type: 'phase_gallery' }), null);

  assert.deepEqual(
    parseHostMessage({ type: 'joined', playerIdx: 7, name: 'Ana', isLeader: false, roomCode: 'KUKU' }),
    { type: 'joined', playerIdx: 7, name: 'Ana', isLeader: false, roomCode: 'KUKU' }
  );
  assert.equal(parseHostMessage({ type: 'joined', playerIdx: 8, name: 'Ana' }), null);

  assert.deepEqual(
    parseHostMessage({ type: 'lobby_update', count: 8, canStart: true, players: ['Ana', 'Beto'] }),
    { type: 'lobby_update', count: 8, canStart: true, players: ['Ana', 'Beto'] }
  );
  assert.equal(parseHostMessage({ type: 'lobby_update', count: 9, canStart: true }), null);

  assert.deepEqual(
    parseHostMessage({
      type: 'phase_wait',
      title: 'TV',
      sub: 'Olhe',
      allowReactions: true,
      showRevealControls: true,
      autoRevealPaused: false
    }),
    {
      type: 'phase_wait',
      title: 'TV',
      sub: 'Olhe',
      allowReactions: true,
      showRevealControls: true,
      autoRevealPaused: false
    }
  );
  assert.deepEqual(parseHostMessage({ type: 'reveal_control_state', paused: true }), {
    type: 'reveal_control_state',
    paused: true
  });
  assert.deepEqual(parseHostMessage({ type: 'phase_gallery', votes: [1, 2], canStartNewRound: true }), {
    type: 'phase_gallery',
    readings: null,
    votes: [1, 2],
    canStartNewRound: true
  });
});

test('protocol.js: applyVotesDelta atualiza apenas votos mantendo leituras cacheadas', async () => {
  const { applyVotesDelta } = await import('../games/kukukaya/js/protocol.js');
  const cached = [
    { idx: 0, cardName: 'A', votes: 0 },
    { idx: 1, cardName: 'B', votes: 0 }
  ];
  const merged = applyVotesDelta(cached, [3, 1]);
  assert.deepEqual(merged, [
    { idx: 0, cardName: 'A', votes: 3 },
    { idx: 1, cardName: 'B', votes: 1 }
  ]);
  // Não muta o array original
  assert.equal(cached[0].votes, 0);
});
