import { ClientMsg, MapId, PlayerInput, ServerMsg } from './types';

export type ServerListener = (msg: ServerMsg) => void;
export type StatusListener = (connected: boolean) => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<ServerListener>();
  private statusListeners = new Set<StatusListener>();
  private inputSeq = 0;
  private pingTimer: number | null = null;
  public rttMs = 0;
  public connected = false;

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const ws = this.ws!;
        ws.addEventListener('open', () => resolve(), { once: true });
        ws.addEventListener('error', () => reject(new Error('WebSocket failed')), { once: true });
      });
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.emitStatus(true);
        this.startPingLoop();
        resolve();
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerMsg;
          if (msg.type === 'pong') {
            this.rttMs = Math.max(1, Math.round(performance.now() - msg.t));
            return;
          }
          for (const listener of this.listeners) {
            listener(msg);
          }
        } catch {
          // Ignore malformed packet
        }
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.stopPingLoop();
        this.emitStatus(false);
        if (this.ws === ws) this.ws = null;
      });

      ws.addEventListener('error', () => {
        if (!this.connected) reject(new Error('Could not connect to game server'));
      });
    });
  }

  disconnect(): void {
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.emitStatus(false);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', t: performance.now() });
    }, 3000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  onMessage(listener: ServerListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private emitStatus(connected: boolean): void {
    for (const listener of this.statusListeners) listener(connected);
  }

  send(msg: ClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  async createRoom(name: string, mapId: MapId): Promise<void> {
    await this.connect();
    this.send({ type: 'create_room', name, mapId });
  }

  async joinRoom(code: string, name: string): Promise<void> {
    await this.connect();
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name });
  }

  selectMap(mapId: MapId): void {
    this.send({ type: 'select_map', mapId });
  }

  startMatch(): void {
    this.send({ type: 'start_match' });
  }

  rematch(): void {
    this.send({ type: 'rematch' });
  }

  leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  sendInput(input: PlayerInput): void {
    this.send({ type: 'player_input', input, seq: ++this.inputSeq });
  }
}

export const multiplayer = new MultiplayerClient();
