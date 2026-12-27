export type WeaponId = 'rifle' | 'shotgun' | 'sniper' | 'smg';
export type MapId = 'courtyard' | 'depot' | 'crossroads';
export type GameMode = 'solo' | 'local' | 'online' | 'demo';
export type RoundPhase = 'countdown' | 'fighting' | 'round_end' | 'match_end';
export type PickupType = 'medkit' | 'shield' | 'speed';

export const ARENA_W = 1280;
export const ARENA_H = 720;
export const PLAYER_RADIUS = 18;
export const MAX_HP = 100;
export const MAX_SHIELD = 50;
export const ROUNDS_TO_WIN = 3;
export const DASH_COOLDOWN = 1.5;
export const DASH_DURATION = 0.17;
export const DASH_SPEED = 740;
export const PICKUP_RESPAWN_TIME = 14;
export const FIXED_DT = 1 / 60;

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  slotKey: number;
  damage: number;
  pellets: number;
  spread: number; // radians
  fireInterval: number; // seconds
  bulletSpeed: number;
  bulletRadius: number;
  range: number;
  magSize: number;
  reloadTime: number;
  moveMult: number;
  knockback: number;
  muzzleLength: number;
  recoilKick: number;
  piercing: boolean;
  tracerColor: string;
  tracerLength: number;
}

export const WEAPON_ORDER: WeaponId[] = ['rifle', 'shotgun', 'sniper', 'smg'];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: 'rifle',
    name: 'AR-47 Rifle',
    shortName: 'AR-47',
    role: 'Balanced Auto',
    slotKey: 1,
    damage: 18,
    pellets: 1,
    spread: 0.045,
    fireInterval: 0.145,
    bulletSpeed: 1080,
    bulletRadius: 3.5,
    range: 920,
    magSize: 20,
    reloadTime: 1.25,
    moveMult: 1.0,
    knockback: 110,
    muzzleLength: 28,
    recoilKick: 4.5,
    piercing: false,
    tracerColor: '#fbbf24',
    tracerLength: 34,
  },
  shotgun: {
    id: 'shotgun',
    name: 'M12 Shotgun',
    shortName: 'M12',
    role: 'Close Spread',
    slotKey: 2,
    damage: 13,
    pellets: 5,
    spread: 0.28,
    fireInterval: 0.62,
    bulletSpeed: 900,
    bulletRadius: 3,
    range: 360,
    magSize: 6,
    reloadTime: 1.5,
    moveMult: 0.96,
    knockback: 230,
    muzzleLength: 26,
    recoilKick: 8,
    piercing: false,
    tracerColor: '#fb923c',
    tracerLength: 24,
  },
  sniper: {
    id: 'sniper',
    name: 'SR-9 Sniper',
    shortName: 'SR-9',
    role: 'Heavy Piercing',
    slotKey: 3,
    damage: 62,
    pellets: 1,
    spread: 0.008,
    fireInterval: 0.98,
    bulletSpeed: 1750,
    bulletRadius: 4.2,
    range: 1350,
    magSize: 4,
    reloadTime: 1.65,
    moveMult: 0.88,
    knockback: 340,
    muzzleLength: 35,
    recoilKick: 10,
    piercing: true,
    tracerColor: '#fef08a',
    tracerLength: 68,
  },
  smg: {
    id: 'smg',
    name: 'MP-5 SMG',
    shortName: 'MP-5',
    role: 'Fast Rush',
    slotKey: 4,
    damage: 11,
    pellets: 1,
    spread: 0.11,
    fireInterval: 0.075,
    bulletSpeed: 960,
    bulletRadius: 2.8,
    range: 620,
    magSize: 30,
    reloadTime: 1.0,
    moveMult: 1.12,
    knockback: 65,
    muzzleLength: 22,
    recoilKick: 3,
    piercing: false,
    tracerColor: '#fde68a',
    tracerLength: 24,
  },
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Obstacle extends Rect {
  id: string;
  kind: 'wall' | 'pillar' | 'crate' | 'container';
  hp: number;
  maxHp: number;
  destructible: boolean;
  colorHint?: string;
}

export interface Barrel {
  id: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  exploded: boolean;
  flashTimer: number;
  fuseTimer: number; // > 0 when primed by chain blast
}

export interface PickupPad {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  active: boolean;
  respawnTimer: number;
}

export interface DroppedLoot {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  life: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  theme: 'sandstone' | 'industrial' | 'slate';
  description: string;
  spawns: [{ x: number; y: number; aim: number }, { x: number; y: number; aim: number }];
  obstacles: Array<Omit<Obstacle, 'hp' | 'maxHp'>>;
  barrels: Array<{ id: string; x: number; y: number }>;
  pickupPads: Array<{ id: string; x: number; y: number; type: PickupType }>;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  aimAngle: number;
  firing: boolean;
  dash: boolean;
  reload: boolean;
  weaponSwitch?: WeaponId | null;
  weaponCycle?: number;
}

export interface PlayerState {
  id: 0 | 1;
  name: string;
  team: 'blue' | 'red';
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  hp: number;
  shield: number;
  alive: boolean;
  weapon: WeaponId;
  ammo: Record<WeaponId, number>;
  reloadTimer: number;
  reloadTotal: number;
  fireCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  speedBuffTimer: number;
  hitFlash: number;
  recoil: number;
  walkDist: number;
  koTimer: number;
  sniperCharge: number; // telegraph timer for AI/visuals
  // Match stats
  roundsWon: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  damageDealt: number;
  // Internal edge tracking
  prevDash: boolean;
  prevReload: boolean;
  dashBuffer: number;
  lastCycleSeq: number;
}

export interface Bullet {
  id: number;
  ownerId: 0 | 1;
  weapon: WeaponId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  piercing: boolean;
  hitIds: number[];
  color: string;
  tracerLength: number;
}

export type GameEvent =
  | { type: 'shot'; playerId: 0 | 1; x: number; y: number; angle: number; weapon: WeaponId }
  | { type: 'hit'; targetId: 0 | 1; x: number; y: number; damage: number; heavy: boolean; shielded: boolean }
  | { type: 'wall_hit'; x: number; y: number; nx: number; ny: number; wood: boolean }
  | { type: 'crate_break'; x: number; y: number; w: number; h: number }
  | { type: 'barrel_explode'; x: number; y: number; radius: number }
  | { type: 'dash'; playerId: 0 | 1; x: number; y: number; dirX: number; dirY: number }
  | { type: 'reload_start'; playerId: 0 | 1; weapon: WeaponId }
  | { type: 'reload_done'; playerId: 0 | 1; weapon: WeaponId }
  | { type: 'pickup'; playerId: 0 | 1; pickupType: PickupType; x: number; y: number }
  | { type: 'kill'; victimId: 0 | 1; killerId: 0 | 1; x: number; y: number }
  | { type: 'round_end'; winnerId: 0 | 1; round: number; blueScore: number; redScore: number }
  | { type: 'match_end'; winnerId: 0 | 1; blueScore: number; redScore: number }
  | { type: 'round_start'; round: number };

export interface GameSnapshot {
  tick: number;
  mapId: MapId;
  mode: GameMode;
  round: number;
  phase: RoundPhase;
  phaseTimer: number;
  roundWinner: 0 | 1 | null;
  matchWinner: 0 | 1 | null;
  timeRemaining: number;
  players: [PlayerState, PlayerState];
  obstacles: Obstacle[];
  barrels: Barrel[];
  pickupPads: PickupPad[];
  loot: DroppedLoot[];
  bullets: Bullet[];
  hitstop: number;
  screenShake: number;
}

export interface RoomMember {
  id: string;
  slot: 0 | 1;
  name: string;
  ready: boolean;
  connected: boolean;
}

export interface RoomInfo {
  code: string;
  mapId: MapId;
  status: 'waiting' | 'playing';
  hostId: string;
  members: RoomMember[];
}

export type ClientMsg =
  | { type: 'create_room'; name: string; mapId: MapId }
  | { type: 'join_room'; code: string; name: string }
  | { type: 'select_map'; mapId: MapId }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'start_match' }
  | { type: 'rematch' }
  | { type: 'leave_room' }
  | { type: 'player_input'; input: PlayerInput; seq: number }
  | { type: 'ping'; t: number };

export type ServerMsg =
  | { type: 'room_joined'; room: RoomInfo; youId: string; yourSlot: 0 | 1 }
  | { type: 'room_updated'; room: RoomInfo }
  | { type: 'room_error'; message: string }
  | { type: 'match_started'; room: RoomInfo; snapshot: GameSnapshot }
  | { type: 'snapshot'; snapshot: GameSnapshot; events: GameEvent[]; serverTime: number }
  | { type: 'opponent_left'; room: RoomInfo }
  | { type: 'pong'; t: number };

export const EMPTY_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aimAngle: 0,
  firing: false,
  dash: false,
  reload: false,
  weaponSwitch: null,
};
