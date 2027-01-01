/**
 * Arcana WS Peer — Adaptador WebSocket (porta 443) 100% compatível com a API do PeerJS
 * usada pelos 4 jogos da central Arcana (TV Host + Celular).
 *
 * Quando `window.ARCANA_WS_URL` (ou `?ws=wss://...`) está configurado, substitui `window.Peer`
 * por WebSocket puro (zero ICE/STUN/TURN). Caso contrário, mantém o PeerJS original intacto.
 */
(function initArcanaWsPeer(globalObj) {
  'use strict';

  // Substitua pela URL do seu Cloudflare Worker após o deploy, ex.:
  // 'wss://arcana-ws-relay.<seu-subdominio>.workers.dev'
  const DEFAULT_WS_URL = 'wss://gabrielrleal-github-io.gabrielxleal.workers.dev';

  function resolveWsUrl() {
    try {
      const search = globalObj.location?.search || '';
      const params = new URLSearchParams(search);
      const fromQuery = params.get('ws');
      if (fromQuery === 'peerjs' || fromQuery === 'off') return '';
      if (fromQuery === 'local') return 'ws://localhost:8787';
      if (fromQuery && /^wss?:\/\//i.test(fromQuery)) return fromQuery.replace(/\/+$/, '');
    } catch {
      // ignore
    }
    const configured =
      (typeof globalObj.ARCANA_WS_URL === 'string' && globalObj.ARCANA_WS_URL.trim()) ||
      DEFAULT_WS_URL;
    return configured.replace(/\/+$/, '');
  }

  class MiniEmitter {
    constructor() {
      this._listeners = new Map();
    }
    on(event, fn) {
      if (typeof fn !== 'function') return this;
      if (!this._listeners.has(event)) this._listeners.set(event, new Set());
      this._listeners.get(event).add(fn);
      return this;
    }
    once(event, fn) {
      if (typeof fn !== 'function') return this;
      const wrapped = (...args) => {
        this.off(event, wrapped);
        fn(...args);
      };
      return this.on(event, wrapped);
    }
    off(event, fn) {
      const set = this._listeners.get(event);
      if (set) set.delete(fn);
      return this;
    }
    emit(event, ...args) {
      const set = this._listeners.get(event);
      if (!set) return;
      for (const fn of Array.from(set)) {
        try {
          fn(...args);
        } catch (err) {
          console.error('[ArcanaWsPeer]', event, err);
        }
      }
    }
  }

  function makePeerError(type, message) {
    const err = new Error(message || type);
    err.type = type;
    return err;
  }

  function randomClientId() {
    return 'c-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  class WsDataConnection extends MiniEmitter {
    constructor(peerId, sendFn, closeFn) {
      super();
      this.peer = peerId;
      this.open = false;
      this._sendFn = sendFn;
      this._closeFn = closeFn;
      this.peerConnection = {
        iceConnectionState: 'checking',
        connectionState: 'connecting',
        addEventListener() {},
      };
    }

    _markOpen() {
      if (this.open) return;
      this.open = true;
      this.peerConnection.iceConnectionState = 'connected';
      this.peerConnection.connectionState = 'connected';
      this.emit('open');
    }

    _markClosed() {
      const wasOpen = this.open;
      this.open = false;
      this.peerConnection.iceConnectionState = 'closed';
      this.peerConnection.connectionState = 'closed';
      if (wasOpen) this.emit('close');
    }

    send(data) {
      if (!this.open) return;
      this._sendFn(data);
    }

    close() {
      if (this._closeFn) this._closeFn();
      this._markClosed();
    }
  }

  class ArcanaWsPeer extends MiniEmitter {
    constructor(idOrOpts, maybeOpts) {
      super();
      const hasExplicitId = typeof idOrOpts === 'string' && idOrOpts.trim().length > 0;
      const opts = hasExplicitId ? maybeOpts || {} : idOrOpts || {};
      this._wsBaseUrl = (opts.wsUrl || resolveWsUrl()).replace(/\/+$/, '');
      this._isHost = hasExplicitId;
      this.id = hasExplicitId ? idOrOpts.trim() : randomClientId();
      this.destroyed = false;
      this.disconnected = false;
      this._ws = null;
      this._pingTimer = null;
      this._hostConns = new Map(); // peerId -> WsDataConnection (host mode)
      this._clientConn = null; // WsDataConnection (client mode)
      this._targetRoomId = null;

      if (this._isHost) {
        this._openHostSocket();
      } else {
        // Cliente: abre localmente e conecta ao roomId quando peer.connect(roomId) for chamado
        setTimeout(() => {
          if (this.destroyed) return;
          this.emit('open', this.id);
        }, 0);
      }
    }

    _startPing(ws) {
      this._stopPing();
      this._pingTimer = setInterval(() => {
        if (ws.readyState === 1) {
          try {
            ws.send('ping');
          } catch {
            // ignore
          }
        }
      }, 25000);
    }

    _stopPing() {
      if (this._pingTimer) {
        clearInterval(this._pingTimer);
        this._pingTimer = null;
      }
    }

    _openHostSocket() {
      if (this.destroyed) return;
      const WsCtor = globalObj.WebSocket;
      if (typeof WsCtor !== 'function') {
        this.emit('error', makePeerError('browser-incompatible', 'WebSocket indisponível.'));
        return;
      }

      const url = `${this._wsBaseUrl}/room/${encodeURIComponent(this.id)}?role=host&peerId=${encodeURIComponent(this.id)}`;
      const ws = new WsCtor(url);
      this._ws = ws;
      this.disconnected = false;
      let openedOnce = false;

      ws.addEventListener('open', () => {
        if (this.destroyed || this._ws !== ws) return;
        this._startPing(ws);
      });

      ws.addEventListener('message', (event) => {
        if (this.destroyed || this._ws !== ws) return;
        if (event.data === 'pong') return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg?.type === '__sys') {
          if (msg.event === 'open') {
            openedOnce = true;
            this.disconnected = false;
            this.emit('open', this.id);
          } else if (msg.event === 'unavailable-id') {
            this.emit('error', makePeerError('unavailable-id', 'ID de sala já em uso.'));
            this.destroy();
          } else if (msg.event === 'client-open' && msg.peerId) {
            const clientId = String(msg.peerId);
            const conn = new WsDataConnection(
              clientId,
              (payload) => {
                if (this._ws && this._ws.readyState === 1) {
                  this._ws.send(JSON.stringify({ type: '__data', to: clientId, data: payload }));
                }
              },
              () => {
                if (this._ws && this._ws.readyState === 1) {
                  try {
                    this._ws.send(JSON.stringify({ type: '__close', to: clientId }));
                  } catch {
                    // ignore
                  }
                }
                this._hostConns.delete(clientId);
              }
            );
            this._hostConns.set(clientId, conn);
            this.emit('connection', conn);
            conn._markOpen();
          } else if (msg.event === 'client-close' && msg.peerId) {
            const conn = this._hostConns.get(String(msg.peerId));
            if (conn) {
              this._hostConns.delete(String(msg.peerId));
              conn._markClosed();
            }
          }
          return;
        }

        if (msg?.type === '__data' && msg.from) {
          const conn = this._hostConns.get(String(msg.from));
          if (conn) conn.emit('data', msg.data);
        }
      });

      ws.addEventListener('error', () => {
        if (this.destroyed || this._ws !== ws) return;
        this.emit('error', makePeerError('network', 'Erro na conexão WebSocket da TV.'));
      });

      ws.addEventListener('close', (ev) => {
        this._stopPing();
        if (this.destroyed || this._ws !== ws) return;
        this.disconnected = true;
        if (!openedOnce && ev?.code !== 4001) {
          this.emit('error', makePeerError('network', 'Não foi possível abrir a sala WebSocket.'));
        }
        this.emit('disconnected');
      });
    }

    connect(targetRoomId) {
      if (this.destroyed) return null;
      this._targetRoomId = String(targetRoomId || '').trim();
      const WsCtor = globalObj.WebSocket;

      let ws = null;
      const conn = new WsDataConnection(
        this._targetRoomId,
        (payload) => {
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: '__data', data: payload }));
          }
        },
        () => {
          this._stopPing();
          if (ws && (ws.readyState === 0 || ws.readyState === 1)) {
            try {
              ws.close(1000, 'client-leave');
            } catch {
              // ignore
            }
          }
        }
      );
      this._clientConn = conn;

      if (typeof WsCtor !== 'function') {
        setTimeout(() => {
          if (!this.destroyed) {
            this.emit('error', makePeerError('browser-incompatible', 'WebSocket indisponível.'));
          }
        }, 0);
        return conn;
      }

      const url = `${this._wsBaseUrl}/room/${encodeURIComponent(this._targetRoomId)}?role=client&peerId=${encodeURIComponent(this.id)}`;
      ws = new WsCtor(url);
      this._ws = ws;
      let sysErrorEmitted = false;

      ws.addEventListener('open', () => {
        if (this.destroyed || this._ws !== ws) return;
        this._startPing(ws);
      });

      ws.addEventListener('message', (event) => {
        if (this.destroyed || this._ws !== ws) return;
        if (event.data === 'pong') return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg?.type === '__sys') {
          if (msg.event === 'open') {
            conn._markOpen();
          } else if (msg.event === 'peer-unavailable') {
            sysErrorEmitted = true;
            this.emit('error', makePeerError('peer-unavailable', 'Sala não encontrada na TV.'));
          }
          return;
        }

        if (msg?.type === '__data') {
          conn.emit('data', msg.data);
        }
      });

      ws.addEventListener('error', () => {
        if (this.destroyed || this._ws !== ws || sysErrorEmitted) return;
        conn.emit('error', makePeerError('network', 'Erro na conexão WebSocket.'));
      });

      ws.addEventListener('close', (ev) => {
        this._stopPing();
        if (this.destroyed || this._ws !== ws) return;
        if (!conn.open && !sysErrorEmitted) {
          const type = ev?.code === 4004 ? 'peer-unavailable' : 'network';
          this.emit('error', makePeerError(type, 'Não foi possível conectar à sala.'));
        }
        conn._markClosed();
      });

      return conn;
    }

    reconnect() {
      if (this.destroyed) return;
      if (this._isHost) {
        this._openHostSocket();
      }
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.disconnected = true;
      this._stopPing();
      for (const conn of this._hostConns.values()) {
        conn._markClosed();
      }
      this._hostConns.clear();
      if (this._clientConn) {
        this._clientConn._markClosed();
        this._clientConn = null;
      }
      if (this._ws) {
        try {
          this._ws.close(1000, 'destroy');
        } catch {
          // ignore
        }
        this._ws = null;
      }
      this.emit('close');
    }
  }

  // Expõe a classe para testes e permite chaveamento automático sobre window.Peer
  globalObj.ArcanaWsPeer = ArcanaWsPeer;

  if (resolveWsUrl()) {
    globalObj._OriginalPeerJS = globalObj.Peer;
    Object.defineProperty(globalObj, 'Peer', {
      configurable: true,
      get() {
        return ArcanaWsPeer;
      },
      set(val) {
        globalObj._OriginalPeerJS = val;
      },
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ArcanaWsPeer, WsDataConnection, resolveWsUrl };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
