import { DurableObject } from 'cloudflare:workers';

function isOriginAllowed(origin, env) {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  const list = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.includes(origin);
}

function sanitizeId(raw, maxLen = 64) {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, maxLen);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'arcana-ws-relay' }), {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }

    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{2,64})$/);
    if (!match) {
      return new Response('Not found', { status: 404 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const origin = request.headers.get('Origin') || '';
    if (!isOriginAllowed(origin, env)) {
      return new Response('Forbidden origin', { status: 403 });
    }

    const roomId = sanitizeId(match[1]);
    const stub = env.ROOM_RELAY.get(env.ROOM_RELAY.idFromName(roomId));
    return stub.fetch(request);
  },
};

export class RoomRelay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('ping', 'pong')
    );
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomId = sanitizeId(url.pathname.replace(/^\/room\//, ''));
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'client';
    const peerId =
      sanitizeId(url.searchParams.get('peerId')) ||
      (role === 'host' ? roomId : `c-${crypto.randomUUID().slice(0, 12)}`);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const existingHosts = this.ctx.getWebSockets('host');

    if (role === 'host') {
      if (existingHosts.length > 0) {
        server.accept();
        server.send(JSON.stringify({ type: '__sys', event: 'unavailable-id' }));
        server.close(4001, 'unavailable-id');
        return new Response(null, { status: 101, webSocket: client });
      }
      this.ctx.acceptWebSocket(server, ['host', `id:${peerId}`]);
      server.serializeAttachment({ role: 'host', peerId, roomId });
      server.send(JSON.stringify({ type: '__sys', event: 'open', id: peerId }));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (existingHosts.length === 0) {
      server.accept();
      server.send(JSON.stringify({ type: '__sys', event: 'peer-unavailable' }));
      server.close(4004, 'peer-unavailable');
      return new Response(null, { status: 101, webSocket: client });
    }

    // Fecha eventual conexão zumbi com mesmo peerId
    for (const oldWs of this.ctx.getWebSockets(`id:${peerId}`)) {
      try {
        oldWs.close(4002, 'replaced');
      } catch {
        // ignore
      }
    }

    this.ctx.acceptWebSocket(server, ['client', `id:${peerId}`]);
    server.serializeAttachment({ role: 'client', peerId, roomId });
    server.send(JSON.stringify({ type: '__sys', event: 'open', id: peerId }));

    const hostWs = existingHosts[0];
    try {
      hostWs.send(JSON.stringify({ type: '__sys', event: 'client-open', peerId }));
    } catch {
      // ignore
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    const meta = ws.deserializeAttachment();
    if (!meta || typeof rawMessage !== 'string') return;

    let msg;
    try {
      msg = JSON.parse(rawMessage);
    } catch {
      return;
    }

    if (meta.role === 'client') {
      if (msg?.type !== '__data') return;
      const hostWs = this.ctx.getWebSockets('host')[0];
      if (!hostWs) {
        try {
          ws.close(4004, 'host-gone');
        } catch {
          // ignore
        }
        return;
      }
      try {
        hostWs.send(
          JSON.stringify({ type: '__data', from: meta.peerId, data: msg.data })
        );
      } catch {
        // ignore
      }
      return;
    }

    // Mensagens do host para um cliente específico
    const targetId = sanitizeId(msg?.to);
    if (!targetId) return;
    const targets = this.ctx.getWebSockets(`id:${targetId}`);

    if (msg?.type === '__close') {
      for (const target of targets) {
        try {
          target.close(1000, 'closed-by-host');
        } catch {
          // ignore
        }
      }
      return;
    }

    if (msg?.type === '__data') {
      const payload = JSON.stringify({ type: '__data', data: msg.data });
      for (const target of targets) {
        try {
          target.send(payload);
        } catch {
          // ignore
        }
      }
    }
  }

  async webSocketClose(ws) {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    this.handleDisconnect(ws);
  }

  handleDisconnect(ws) {
    const meta = ws.deserializeAttachment();
    if (!meta) return;

    if (meta.role === 'host') {
      for (const clientWs of this.ctx.getWebSockets('client')) {
        try {
          clientWs.close(1000, 'host-closed');
        } catch {
          // ignore
        }
      }
      return;
    }

    const hostWs = this.ctx.getWebSockets('host')[0];
    if (hostWs) {
      try {
        hostWs.send(
          JSON.stringify({ type: '__sys', event: 'client-close', peerId: meta.peerId })
        );
      } catch {
        // ignore
      }
    }
  }
}
