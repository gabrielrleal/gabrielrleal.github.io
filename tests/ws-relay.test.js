import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createLocalRelayServer } = require('../scripts/ws-relay-local.js');
const { ArcanaWsPeer } = require('../tools/arcana-ws-peer.js');

describe('Arcana WS Relay + ArcanaWsPeer (E2E WebSocket real)', () => {
  let relay;
  let wsUrl;

  before(async () => {
    relay = createLocalRelayServer(0);
    const { port } = await relay.listen();
    wsUrl = `ws://127.0.0.1:${port}`;
  });

  after(async () => {
    await relay.close();
  });

  it('conecta TV (host) e 2 celulares simultâneos e troca mensagens bidirecionais', async () => {
    const roomId = 'arcana-rima-TEST';
    const hostPeer = new ArcanaWsPeer(roomId, { wsUrl });

    await new Promise((resolve, reject) => {
      hostPeer.once('open', (id) => {
        assert.equal(id, roomId);
        resolve();
      });
      hostPeer.once('error', reject);
    });

    const hostReceived = [];
    hostPeer.on('connection', (conn) => {
      conn.on('data', (data) => {
        hostReceived.push({ from: conn.peer, data });
        conn.send({ type: 'joined', ok: true, name: data.name });
      });
    });

    const phone1 = new ArcanaWsPeer({ wsUrl });
    const phone2 = new ArcanaWsPeer({ wsUrl });

    const joinPhone = (phone, name) =>
      new Promise((resolve, reject) => {
        phone.once('open', () => {
          const conn = phone.connect(roomId);
          conn.once('open', () => conn.send({ type: 'join', name }));
          conn.once('data', (msg) => resolve(msg));
          conn.once('error', reject);
        });
        phone.once('error', reject);
      });

    const [res1, res2] = await Promise.all([
      joinPhone(phone1, 'Gabriel'),
      joinPhone(phone2, 'Namorada'),
    ]);

    assert.deepEqual(res1, { type: 'joined', ok: true, name: 'Gabriel' });
    assert.deepEqual(res2, { type: 'joined', ok: true, name: 'Namorada' });
    assert.equal(hostReceived.length, 2);

    phone1.destroy();
    phone2.destroy();
    hostPeer.destroy();
  });

  it('retorna peer-unavailable quando a sala não existe na TV', async () => {
    const phone = new ArcanaWsPeer({ wsUrl });
    const err = await new Promise((resolve) => {
      phone.once('open', () => {
        phone.connect('arcana-rima-NOPE');
      });
      phone.once('error', resolve);
    });
    assert.equal(err.type, 'peer-unavailable');
    phone.destroy();
  });

  it('retorna unavailable-id quando já existe um host com o mesmo código', async () => {
    const roomId = 'arcana-rima-DUP1';
    const host1 = new ArcanaWsPeer(roomId, { wsUrl });
    await new Promise((resolve) => host1.once('open', resolve));

    const host2 = new ArcanaWsPeer(roomId, { wsUrl });
    const err = await new Promise((resolve) => host2.once('error', resolve));
    assert.equal(err.type, 'unavailable-id');

    host1.destroy();
    host2.destroy();
  });
});
