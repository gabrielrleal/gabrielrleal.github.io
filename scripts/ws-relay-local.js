#!/usr/bin/env node
'use strict';

/**
 * Servidor WebSocket local para testar o transporte Arcana (mesmo protocolo do Cloudflare Worker).
 * Uso: node scripts/ws-relay-local.js   (porta padrão: 8787)
 */

const http = require('node:http');
const { WebSocketServer } = require('ws');

function sanitizeId(raw, maxLen = 64) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

function createLocalRelayServer(port = 8787) {
  /** @type {Map<string, { host: any, hostId: string, clients: Map<string, any> }>} */
  const rooms = new Map();

  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, service: 'arcana-ws-relay-local', rooms: rooms.size }));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{2,64})$/);
    if (!match) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    const roomId = sanitizeId(match[1]);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'client';
    const peerId =
      sanitizeId(url.searchParams.get('peerId')) ||
      (role === 'host' ? roomId : `c-${Math.random().toString(36).slice(2, 10)}`);

    wss.handleUpgrade(req, socket, head, (ws) => {
      handleSocket(ws, roomId, role, peerId);
    });
  });

  function sendJson(ws, obj) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  function handleSocket(ws, roomId, role, peerId) {
    if (role === 'host') {
      const existing = rooms.get(roomId);
      if (existing && existing.host && existing.host.readyState === 1) {
        sendJson(ws, { type: '__sys', event: 'unavailable-id' });
        ws.close(4001, 'unavailable-id');
        return;
      }

      const room = { host: ws, hostId: peerId, clients: new Map() };
      rooms.set(roomId, room);
      sendJson(ws, { type: '__sys', event: 'open', id: peerId });

      ws.on('message', (raw) => {
        const text = raw.toString();
        if (text === 'ping') {
          if (ws.readyState === 1) ws.send('pong');
          return;
        }
        let msg;
        try {
          msg = JSON.parse(text);
        } catch {
          return;
        }
        const targetId = sanitizeId(msg?.to);
        if (!targetId) return;
        const targetWs = room.clients.get(targetId);
        if (!targetWs) return;
        if (msg.type === '__close') {
          targetWs.close(1000, 'closed-by-host');
          room.clients.delete(targetId);
        } else if (msg.type === '__data') {
          sendJson(targetWs, { type: '__data', data: msg.data });
        }
      });

      ws.on('close', () => {
        if (rooms.get(roomId) === room) {
          rooms.delete(roomId);
        }
        for (const clientWs of room.clients.values()) {
          try {
            clientWs.close(1000, 'host-closed');
          } catch {
            // ignore
          }
        }
        room.clients.clear();
      });
      return;
    }

    // Cliente
    const room = rooms.get(roomId);
    if (!room || !room.host || room.host.readyState !== 1) {
      sendJson(ws, { type: '__sys', event: 'peer-unavailable' });
      ws.close(4004, 'peer-unavailable');
      return;
    }

    const oldClient = room.clients.get(peerId);
    if (oldClient) {
      try {
        oldClient.close(4002, 'replaced');
      } catch {
        // ignore
      }
    }

    room.clients.set(peerId, ws);
    sendJson(ws, { type: '__sys', event: 'open', id: peerId });
    sendJson(room.host, { type: '__sys', event: 'client-open', peerId });

    ws.on('message', (raw) => {
      const text = raw.toString();
      if (text === 'ping') {
        if (ws.readyState === 1) ws.send('pong');
        return;
      }
      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }
      if (msg?.type === '__data') {
        sendJson(room.host, { type: '__data', from: peerId, data: msg.data });
      }
    });

    ws.on('close', () => {
      if (room.clients.get(peerId) === ws) {
        room.clients.delete(peerId);
        sendJson(room.host, { type: '__sys', event: 'client-close', peerId });
      }
    });
  }

  return {
    server,
    wss,
    rooms,
    listen: () =>
      new Promise((resolve) => {
        server.listen(port, () => {
          const addr = server.address();
          resolve({ port: typeof addr === 'object' ? addr.port : port });
        });
      }),
    close: () =>
      new Promise((resolve) => {
        for (const ws of wss.clients) {
          try {
            ws.terminate();
          } catch {
            // ignore
          }
        }
        wss.close(() => server.close(() => resolve()));
      }),
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  const relay = createLocalRelayServer(port);
  relay.listen().then(({ port: boundPort }) => {
    console.log(`Arcana WS Relay local rodando em ws://localhost:${boundPort}`);
  });
}

module.exports = { createLocalRelayServer };
