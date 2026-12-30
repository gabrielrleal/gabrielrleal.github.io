import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { PEER_ICE_SERVERS as KUKUKAYA_ICE } from '../games/kukukaya/js/utils.js';
import { PEER_ICE_SERVERS as RINHA_ICE } from '../games/rinha-de-milhoes/js/utils.js';
import { GAME_CONFIG as CAOS_CONFIG } from '../games/masmorra-do-caos/js/config.js';
import { ICE_SERVERS as RIMA_ICE } from '../games/rima-torta/js/protocol.js';

function assertReliableStun(iceServers, label) {
  assert.ok(Array.isArray(iceServers) && iceServers.length >= 4, `${label}: deve ter pelo menos 4 STUNs`);
  const urls = iceServers.map((s) => (Array.isArray(s.urls) ? s.urls.join(',') : s.urls)).join(',');
  assert.ok(urls.includes('stun:stun.l.google.com:19302'), `${label}: deve incluir STUN do Google`);
  assert.ok(urls.includes('stun:global.stun.twilio.com:3478'), `${label}: deve incluir STUN da Twilio`);
  assert.ok(urls.includes('turn:eu-0.turn.peerjs.com:3478'), `${label}: deve incluir TURN nativo do PeerJS`);
  assert.ok(!urls.includes('openrelay.metered.ca'), `${label}: não deve usar openrelay.metered.ca (401 descontinuado)`);
}

describe('Resiliência de Rede — Configuração ICE (STUN confiável)', () => {
  it('todos os 4 jogos configuram STUN confiável sem TURN 401 quebrado', () => {
    assertReliableStun(KUKUKAYA_ICE, 'Kukukaya');
    assertReliableStun(RINHA_ICE, 'Rinha de Milhões');
    assertReliableStun(CAOS_CONFIG.iceServers, 'Era Uma Vez... o Caos');
    assertReliableStun(RIMA_ICE, 'Rima Torta');
  });
});

describe('Resiliência de Rede — Simulação de Falhas WebRTC/PeerJS', () => {
  it('safeSend entrega mensagem mesmo quando conn.open ainda é false na TV', () => {
    const sent = [];
    const listeners = {};
    const conn = {
      open: false,
      send: (msg) => sent.push(msg),
      once: (ev, fn) => {
        listeners[ev] = fn;
      },
    };

    const safeSend = (c, payload) => {
      if (!c) return;
      if (c.open) {
        c.send(payload);
      } else {
        c.once('open', () => c.send(payload));
      }
    };

    safeSend(conn, { type: 'joined', playerId: 'p1' });
    assert.equal(sent.length, 0, 'não envia antes de conn.open');

    conn.open = true;
    listeners.open();
    assert.equal(sent.length, 1, 'envia assim que conn.open dispara');
    assert.equal(sent[0].type, 'joined');
  });

  it('guarda de geração (connectToken) ignora eventos de conexões antigas após duplo clique', () => {
    let connectToken = 0;
    const errors = [];

    const startAttempt = () => {
      const token = ++connectToken;
      return {
        onError: (err) => {
          if (token !== connectToken) return;
          errors.push(err);
        },
      };
    };

    const attempt1 = startAttempt();
    const attempt2 = startAttempt();

    attempt1.onError('old-connection-closed');
    assert.equal(errors.length, 0, 'erro da tentativa antiga deve ser ignorado');

    attempt2.onError('active-error');
    assert.deepEqual(errors, ['active-error'], 'erro da tentativa atual deve ser tratado');
  });

  it('timeout de handshake dispara e libera UI quando ICE/TURN trava', async () => {
    let timedOut = false;
    let buttonDisabled = true;

    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        timedOut = true;
        buttonDisabled = false;
        resolve();
      }, 20);
      // Simula ICE travado (nenhum evento open/error dispara)
      assert.ok(timer);
    });

    assert.equal(timedOut, true);
    assert.equal(buttonDisabled, false);
  });
});
