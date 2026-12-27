import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GameEngine } from './src/game/engine';
import {
  ClientMsg,
  EMPTY_INPUT,
  FIXED_DT,
  GameEvent,
  MapId,
  PlayerInput,
  RoomInfo,
  ServerMsg,
} from './src/game/types';
import { MAPS } from './src/game/maps';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  slot: 0 | 1 | null;
  name: string;
  lastInput: PlayerInput;
}

interface RoomMemberState {
  id: string;
  slot: 0 | 1;
  name: string;
  ready: boolean;
  connected: boolean;
}

interface Room {
  code: string;
  mapId: MapId;
  status: 'waiting' | 'playing';
  hostId: string;
  members: Map<string, RoomMemberState>;
  clients: Map<string, ConnectedClient>;
  engine: GameEngine | null;
  pendingEvents: GameEvent[];
  snapshotCounter: number;
  createdAt: number;
}

const rooms = new Map<string, Room>();
let nextClientNum = 1;

function generateRoomCode(): string {
  for (let tries = 0; tries < 50; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function sanitizeName(raw: string, fallback: string): string {
  const cleaned = String(raw ?? '').trim().replace(/[^\w\s-]/g, '').slice(0, 14);
  return cleaned || fallback;
}

function sanitizeMapId(raw: string): MapId {
  if (raw === 'courtyard' || raw === 'depot' || raw === 'crossroads') return raw;
  return 'courtyard';
}

function send(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function serializeRoom(room: Room): RoomInfo {
  const members = Array.from(room.members.values()).sort((a, b) => a.slot - b.slot);
  return {
    code: room.code,
    mapId: room.mapId,
    status: room.status,
    hostId: room.hostId,
    members,
  };
}

function broadcastRoom(room: Room, msg: ServerMsg): void {
  const payload = JSON.stringify(msg);
  for (const client of room.clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  client.slot = null;
  client.lastInput = { ...EMPTY_INPUT };
  if (!room) return;

  room.clients.delete(client.id);
  const member = room.members.get(client.id);
  if (member) {
    room.members.delete(client.id);
  }

  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }

  // Promote remaining player to host and return to waiting lobby
  const remaining = Array.from(room.members.values())[0];
  if (remaining) {
    room.hostId = remaining.id;
    remaining.ready = false;
  }
  if (room.status === 'playing') {
    room.status = 'waiting';
    room.engine = null;
    room.pendingEvents = [];
    broadcastRoom(room, { type: 'opponent_left', room: serializeRoom(room) });
  } else {
    broadcastRoom(room, { type: 'room_updated', room: serializeRoom(room) });
  }
}

function startRoomMatch(room: Room): void {
  const members = Array.from(room.members.values()).sort((a, b) => a.slot - b.slot);
  if (members.length < 2) return;

  const p0 = members.find((m) => m.slot === 0)?.name ?? 'Blue';
  const p1 = members.find((m) => m.slot === 1)?.name ?? 'Red';

  room.status = 'playing';
  room.engine = new GameEngine({
    mapId: room.mapId,
    mode: 'online',
    p1Name: p0,
    p2Name: p1,
    seed: Math.floor(Math.random() * 1_000_000),
  });
  room.pendingEvents = [];
  room.snapshotCounter = 0;

  for (const c of room.clients.values()) {
    c.lastInput = { ...EMPTY_INPUT };
  }

  broadcastRoom(room, {
    type: 'match_started',
    room: serializeRoom(room),
    snapshot: room.engine.getSnapshot(),
  });
}

// Single authoritative 60 Hz simulation loop driving all active online rooms
let lastLoopTime = Date.now();
let accumulator = 0;

setInterval(() => {
  const now = Date.now();
  const frameDt = Math.min(0.05, (now - lastLoopTime) / 1000);
  lastLoopTime = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    accumulator -= FIXED_DT;

    for (const room of rooms.values()) {
      if (room.status !== 'playing' || !room.engine) continue;

      let input0: PlayerInput = EMPTY_INPUT;
      let input1: PlayerInput = EMPTY_INPUT;
      for (const client of room.clients.values()) {
        if (client.slot === 0) input0 = client.lastInput;
        else if (client.slot === 1) input1 = client.lastInput;
      }

      room.engine.step(FIXED_DT, [input0, input1]);
      const evs = room.engine.consumeEvents();
      if (evs.length > 0) {
        room.pendingEvents.push(...evs);
      }

      room.snapshotCounter++;
      // Broadcast snapshots at 30 Hz (or immediately on discrete events)
      if (room.snapshotCounter >= 2 || room.pendingEvents.length > 0) {
        room.snapshotCounter = 0;
        const events = room.pendingEvents;
        room.pendingEvents = [];
        broadcastRoom(room, {
          type: 'snapshot',
          snapshot: room.engine.getSnapshot(),
          events,
          serverTime: now,
        });
      }
    }
  }
}, 16);

// Periodically prune stale empty rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 || now - room.createdAt > 1000 * 60 * 180) {
      if (room.clients.size === 0) rooms.delete(code);
    }
  }
}, 60_000);

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health & room lookup endpoint for UX checks
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Room not found' });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      mapId: room.mapId,
      players: room.members.size,
      status: room.status,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      id: `c${nextClientNum++}`,
      ws,
      roomCode: null,
      slot: null,
      name: 'Player',
      lastInput: { ...EMPTY_INPUT },
    };

    ws.on('message', (raw) => {
      let msg: ClientMsg;
      try {
        msg = JSON.parse(raw.toString()) as ClientMsg;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        send(ws, { type: 'pong', t: msg.t });
        return;
      }

      if (msg.type === 'create_room') {
        removeClientFromRoom(client);
        const code = generateRoomCode();
        const mapId = sanitizeMapId(msg.mapId);
        const name = sanitizeName(msg.name, 'Player 1');
        client.name = name;
        client.slot = 0;
        client.roomCode = code;

        const room: Room = {
          code,
          mapId,
          status: 'waiting',
          hostId: client.id,
          members: new Map([
            [client.id, { id: client.id, slot: 0, name, ready: true, connected: true }],
          ]),
          clients: new Map([[client.id, client]]),
          engine: null,
          pendingEvents: [],
          snapshotCounter: 0,
          createdAt: Date.now(),
        };
        rooms.set(code, room);

        send(ws, {
          type: 'room_joined',
          room: serializeRoom(room),
          youId: client.id,
          yourSlot: 0,
        });
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room_error', message: `Room "${code}" not found. Check the code and try again.` });
          return;
        }
        if (room.members.size >= 2) {
          send(ws, { type: 'room_error', message: `Room "${code}" is already full.` });
          return;
        }

        removeClientFromRoom(client);
        const takenSlots = new Set(Array.from(room.members.values()).map((m) => m.slot));
        const slot: 0 | 1 = takenSlots.has(0) ? 1 : 0;
        const name = sanitizeName(msg.name, slot === 0 ? 'Player 1' : 'Player 2');

        client.name = name;
        client.slot = slot;
        client.roomCode = code;

        room.members.set(client.id, { id: client.id, slot, name, ready: true, connected: true });
        room.clients.set(client.id, client);

        const serialized = serializeRoom(room);
        send(ws, {
          type: 'room_joined',
          room: serialized,
          youId: client.id,
          yourSlot: slot,
        });
        broadcastRoom(room, { type: 'room_updated', room: serialized });
        return;
      }

      if (msg.type === 'leave_room') {
        removeClientFromRoom(client);
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;

      if (msg.type === 'select_map' && room.hostId === client.id && room.status === 'waiting') {
        const m = sanitizeMapId(msg.mapId);
        if (MAPS[m]) {
          room.mapId = m;
          broadcastRoom(room, { type: 'room_updated', room: serializeRoom(room) });
        }
        return;
      }

      if (msg.type === 'set_ready') {
        const member = room.members.get(client.id);
        if (member) {
          member.ready = Boolean(msg.ready);
          broadcastRoom(room, { type: 'room_updated', room: serializeRoom(room) });
        }
        return;
      }

      if (msg.type === 'start_match' && room.hostId === client.id) {
        if (room.members.size === 2) {
          startRoomMatch(room);
        } else {
          send(ws, { type: 'room_error', message: 'Waiting for your friend to join this room.' });
        }
        return;
      }

      if (msg.type === 'rematch' && room.status === 'playing' && room.engine) {
        if (room.members.size === 2) {
          room.engine.resetMatch(room.mapId);
          room.pendingEvents = [];
          broadcastRoom(room, {
            type: 'match_started',
            room: serializeRoom(room),
            snapshot: room.engine.getSnapshot(),
          });
        }
        return;
      }

      if (msg.type === 'player_input' && room.status === 'playing' && msg.input) {
        const inp = msg.input;
        client.lastInput = {
          moveX: Math.max(-1, Math.min(1, Number(inp.moveX) || 0)),
          moveY: Math.max(-1, Math.min(1, Number(inp.moveY) || 0)),
          aimAngle: Number.isFinite(inp.aimAngle) ? inp.aimAngle : 0,
          firing: Boolean(inp.firing),
          dash: Boolean(inp.dash),
          reload: Boolean(inp.reload),
          weaponSwitch: inp.weaponSwitch ?? null,
          weaponCycle: typeof inp.weaponCycle === 'number' ? inp.weaponCycle : undefined,
        };
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Duel Yard server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Duel Yard server:', err);
  process.exit(1);
});
