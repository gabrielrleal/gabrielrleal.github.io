import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ArcanaWsPeer } = require('../tools/arcana-ws-peer.js');

/**
 * Relay WebSocket em memória (zero dependências externas, mesmo protocolo do worker/src/index.js)
 * para validar TV + múltiplos celulares em CI sem precisar de npm install ou portas TCP.
 */
function installInMemoryRelay() {
  const prevWebSocket = globalThis.WebSocket;
  const rooms = new Map();

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this._listeners = new Map();
      queueMicrotask(() => this._connect());
    }

    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }

    _emit(ev, payload) {
      const set = this._listeners.get(ev);
      if (!set) return;
      for (const fn of Array.from(set)) fn(payload);
    }

    _connect() {
      const parsed = new URL(this.url);
      const roomId = decodeURIComponent(parsed.pathname.replace(/^\/room\//, ''));
      const role = parsed.searchParams.get('role') === 'host' ? 'host' : 'client';
      const peerId = decodeURIComponent(parsed.searchParams.get('peerId') || roomId);
      this._meta = { roomId, role, peerId };
      this.readyState = 1;
      this._emit('open', {});

      if (role === 'host') {
        const existing = rooms.get(roomId);
        if (existing && existing.host && existing.host.readyState === 1) {
          this._emit('message', { data: JSON.stringify({ type: '__sys', event: 'unavailable-id' }) });
          this.close(4001, 'unavailable-id');
          return;
        }
        rooms.set(roomId, { host: this, clients: new Map() });
        this._emit('message', { data: JSON.stringify({ type: '__sys', event: 'open', id: peerId }) });
        return;
      }

      const room = rooms.get(roomId);
      if (!room || !room.host || room.host.readyState !== 1) {
        this._emit('message', { data: JSON.stringify({ type: '__sys', event: 'peer-unavailable' }) });
        this.close(4004, 'peer-unavailable');
        return;
      }

      room.clients.set(peerId, this);
      room.host._emit('message', {
        data: JSON.stringify({ type: '__sys', event: 'client-open', peerId }),
      });
      this._emit('message', { data: JSON.stringify({ type: '__sys', event: 'open', id: peerId }) });
    }

    send(raw) {
      if (this.readyState !== 1) return;
      if (raw === 'ping') {
        this._emit('message', { data: 'pong' });
        return;
      }
      const msg = JSON.parse(raw);
      const { roomId, role, peerId } = this._meta;
      const room = rooms.get(roomId);
      if (!room) return;

      if (role === 'client' && msg?.type === '__data') {
        room.host._emit('message', {
          data: JSON.stringify({ type: '__data', from: peerId, data: msg.data }),
        });
        return;
      }

      if (role === 'host' && msg?.to) {
        const target = room.clients.get(msg.to);
        if (!target) return;
        if (msg.type === '__close') {
          target.close(1000, 'closed-by-host');
        } else if (msg.type === '__data') {
          target._emit('message', { data: JSON.stringify({ type: '__data', data: msg.data }) });
        }
      }
    }

    close(code = 1000, reason = '') {
      if (this.readyState === 3) return;
      this.readyState = 3;
      const meta = this._meta;
      if (meta) {
        const room = rooms.get(meta.roomId);
        if (room) {
          if (meta.role === 'host' && room.host === this) {
            rooms.delete(meta.roomId);
            for (const c of room.clients.values()) c.close(1000, 'host-closed');
          } else if (meta.role === 'client' && room.clients.get(meta.peerId) === this) {
            room.clients.delete(meta.peerId);
            room.host._emit('message', {
              data: JSON.stringify({ type: '__sys', event: 'client-close', peerId: meta.peerId }),
            });
          }
        }
      }
      this._emit('close', { code, reason });
    }
  }

  globalThis.WebSocket = FakeWebSocket;
  return () => {
    globalThis.WebSocket = prevWebSocket;
    rooms.clear();
  };
}

describe('ArcanaWsPeer + protocolo Worker WebSocket (zero-dep)', () => {
  let restoreWs;
  const wsUrl = 'wss://arcana-ws-relay.example.workers.dev';

  beforeEach(() => {
    restoreWs = installInMemoryRelay();
  });

  afterEach(() => {
    restoreWs();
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
