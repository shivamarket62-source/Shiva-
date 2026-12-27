import {
  ARENA_H,
  ARENA_W,
  Bullet,
  GameEvent,
  GameMode,
  GameSnapshot,
  MapId,
  MAX_HP,
  MAX_SHIELD,
  Obstacle,
  Barrel,
  PickupPad,
  PickupType,
  PICKUP_RESPAWN_TIME,
  PLAYER_RADIUS,
  PlayerInput,
  PlayerState,
  Rect,
  RoundPhase,
  ROUNDS_TO_WIN,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  DroppedLoot,
  EMPTY_INPUT,
} from './types';
import { MAPS } from './maps';

const BASE_MOVE_SPEED = 278;
const ROUND_COUNTDOWN = 1.6;
const ROUND_END_PAUSE = 1.85;
const ROUND_TIME_LIMIT = 90;
const BARREL_RADIUS = 18;
const BARREL_BLAST_RADIUS = 132;
const BARREL_MAX_DAMAGE = 68;
const BARREL_HP = 36;
const CRATE_HP = 45;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function resolveCircleRect(
  cx: number,
  cy: number,
  radius: number,
  rect: Rect
): { x: number; y: number; collided: boolean } {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) {
    return { x: cx, y: cy, collided: false };
  }

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return {
      x: cx + (dx / dist) * push,
      y: cy + (dy / dist) * push,
      collided: true,
    };
  }

  // Center is inside rect — push to nearest edge
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const minEdge = Math.min(left, right, top, bottom);
  if (minEdge === left) return { x: rect.x - radius, y: cy, collided: true };
  if (minEdge === right) return { x: rect.x + rect.w + radius, y: cy, collided: true };
  if (minEdge === top) return { x: cx, y: rect.y - radius, collided: true };
  return { x: cx, y: rect.y + rect.h + radius, collided: true };
}

/** Slab method segment-AABB intersection returning earliest hit t in [0,1] and normal. */
export function segmentRectHit(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Rect
): { t: number; x: number; y: number; nx: number; ny: number } | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let tMin = 0;
  let tMax = 1;
  let nx = 0;
  let ny = 0;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < rect.x || x1 > rect.x + rect.w) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (rect.x - x1) * invD;
    let t2 = (rect.x + rect.w - x1) * invD;
    let hitNx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      hitNx = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = hitNx;
      ny = 0;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < rect.y || y1 > rect.y + rect.h) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (rect.y - y1) * invD;
    let t2 = (rect.y + rect.h - y1) * invD;
    let hitNy = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      hitNy = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = hitNy;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > 1) return null;
  return {
    t: tMin,
    x: x1 + dx * tMin,
    y: y1 + dy * tMin,
    nx,
    ny,
  };
}

/** Segment vs circle earliest hit t in [0,1]. */
export function segmentCircleHit(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): { t: number; x: number; y: number } | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-8) {
    if (fx * fx + fy * fy <= r * r) return { t: 0, x: x1, y: y1 };
    return null;
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return { t: t1, x: x1 + dx * t1, y: y1 + dy * t1 };
  if (t2 >= 0 && t2 <= 1 && c <= 0) return { t: 0, x: x1, y: y1 };
  return null;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: Obstacle[]
): boolean {
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.hp <= 0) continue;
    if (segmentRectHit(x1, y1, x2, y2, o)) return false;
  }
  return true;
}

export function createFullAmmo(): Record<WeaponId, number> {
  return {
    rifle: WEAPONS.rifle.magSize,
    shotgun: WEAPONS.shotgun.magSize,
    sniper: WEAPONS.sniper.magSize,
    smg: WEAPONS.smg.magSize,
  };
}

export function createPlayer(
  id: 0 | 1,
  name: string,
  spawn: { x: number; y: number; aim: number },
  roundsWon = 0,
  prev?: PlayerState
): PlayerState {
  return {
    id,
    name,
    team: id === 0 ? 'blue' : 'red',
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    aim: spawn.aim,
    hp: MAX_HP,
    shield: 0,
    alive: true,
    weapon: prev?.weapon ?? 'rifle',
    ammo: createFullAmmo(),
    reloadTimer: 0,
    reloadTotal: 0,
    fireCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    speedBuffTimer: 0,
    hitFlash: 0,
    recoil: 0,
    walkDist: 0,
    koTimer: 0,
    sniperCharge: 0,
    roundsWon,
    kills: prev?.kills ?? 0,
    shotsFired: prev?.shotsFired ?? 0,
    shotsHit: prev?.shotsHit ?? 0,
    damageDealt: prev?.damageDealt ?? 0,
    prevDash: false,
    prevReload: false,
    dashBuffer: 0,
    lastCycleSeq: 0,
  };
}

export interface EngineOptions {
  mapId?: MapId;
  mode?: GameMode;
  p1Name?: string;
  p2Name?: string;
  skipCountdown?: boolean;
  seed?: number;
}

export class GameEngine {
  tick = 0;
  mapId: MapId;
  mode: GameMode;
  round = 1;
  phase: RoundPhase = 'countdown';
  phaseTimer = ROUND_COUNTDOWN;
  roundWinner: 0 | 1 | null = null;
  matchWinner: 0 | 1 | null = null;
  timeRemaining = ROUND_TIME_LIMIT;
  players: [PlayerState, PlayerState];
  obstacles: Obstacle[] = [];
  barrels: Barrel[] = [];
  pickupPads: PickupPad[] = [];
  loot: DroppedLoot[] = [];
  bullets: Bullet[] = [];
  hitstop = 0;
  screenShake = 0;

  private nextBulletId = 1;
  private nextLootId = 1;
  private events: GameEvent[] = [];
  private rngState: number;
  private p1Name: string;
  private p2Name: string;
  private skipCountdown: boolean;

  constructor(opts: EngineOptions = {}) {
    this.mapId = opts.mapId ?? 'courtyard';
    this.mode = opts.mode ?? 'solo';
    this.p1Name = opts.p1Name ?? 'Blue';
    this.p2Name = opts.p2Name ?? (this.mode === 'solo' ? 'Bot' : 'Red');
    this.skipCountdown = opts.skipCountdown ?? false;
    this.rngState = opts.seed ?? 133742;

    const map = MAPS[this.mapId];
    this.players = [
      createPlayer(0, this.p1Name, map.spawns[0]),
      createPlayer(1, this.p2Name, map.spawns[1]),
    ];
    this.setupRound(true);
  }

  private rand(): number {
    // Simple deterministic LCG so unit tests are repeatable
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  setNames(p1: string, p2: string): void {
    this.p1Name = p1;
    this.p2Name = p2;
    this.players[0].name = p1;
    this.players[1].name = p2;
  }

  resetMatch(mapId?: MapId): void {
    if (mapId) this.mapId = mapId;
    this.round = 1;
    this.matchWinner = null;
    this.roundWinner = null;
    this.tick = 0;
    this.hitstop = 0;
    this.screenShake = 0;
    this.events = [];
    const map = MAPS[this.mapId];
    this.players = [
      createPlayer(0, this.p1Name, map.spawns[0]),
      createPlayer(1, this.p2Name, map.spawns[1]),
    ];
    this.setupRound(true);
  }

  setupRound(isFirstRound = false): void {
    const map = MAPS[this.mapId];
    this.obstacles = map.obstacles.map((o) => ({
      ...o,
      hp: o.destructible ? CRATE_HP : 99999,
      maxHp: o.destructible ? CRATE_HP : 99999,
    }));
    this.barrels = map.barrels.map((b) => ({
      ...b,
      radius: BARREL_RADIUS,
      hp: BARREL_HP,
      maxHp: BARREL_HP,
      exploded: false,
      flashTimer: 0,
      fuseTimer: 0,
    }));
    this.pickupPads = map.pickupPads.map((p) => ({
      ...p,
      active: true,
      respawnTimer: 0,
    }));
    this.loot = [];
    this.bullets = [];
    this.roundWinner = null;
    this.timeRemaining = ROUND_TIME_LIMIT;
    this.hitstop = 0;

    const p0Prev = isFirstRound ? undefined : this.players[0];
    const p1Prev = isFirstRound ? undefined : this.players[1];
    this.players = [
      createPlayer(0, this.p1Name, map.spawns[0], p0Prev?.roundsWon ?? 0, p0Prev),
      createPlayer(1, this.p2Name, map.spawns[1], p1Prev?.roundsWon ?? 0, p1Prev),
    ];

    if (this.skipCountdown || this.mode === 'demo') {
      this.phase = 'fighting';
      this.phaseTimer = 0;
    } else {
      this.phase = 'countdown';
      this.phaseTimer = isFirstRound ? 1.1 : ROUND_COUNTDOWN;
    }
    this.events.push({ type: 'round_start', round: this.round });
  }

  consumeEvents(): GameEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  step(dtRaw: number, inputs: [PlayerInput, PlayerInput]): void {
    const dt = clamp(dtRaw, 0, 0.05);
    this.tick++;

    // Always decay visual feedback timers even during hitstop
    this.screenShake = Math.max(0, this.screenShake - dt * 2.6);
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.recoil = Math.max(0, p.recoil - dt * 36);
      if (!p.alive) p.koTimer += dt;
    }
    for (let i = 0; i < this.barrels.length; i++) {
      this.barrels[i].flashTimer = Math.max(0, this.barrels[i].flashTimer - dt);
    }

    if (this.hitstop > 0) {
      // Never swallow weapon switch inputs during brief hitstop freeze
      for (let i = 0; i < 2; i++) {
        this.handleWeaponSwitch(this.players[i], inputs[i]);
      }
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    // Handle round phases
    if (this.phase === 'countdown') {
      this.phaseTimer -= dt;
      // Allow aiming during countdown for snappy feel
      for (let i = 0; i < 2; i++) {
        this.players[i].aim = inputs[i].aimAngle;
        this.handleWeaponSwitch(this.players[i], inputs[i]);
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.phaseTimer = 0;
      }
      return;
    }

    if (this.phase === 'round_end') {
      this.phaseTimer -= dt;
      // Let bullets fly briefly for flair
      this.updateBullets(dt * 0.5);
      if (this.phaseTimer <= 0) {
        if (this.mode === 'demo') {
          this.round = 1;
          this.setupRound(true);
        } else {
          this.round++;
          this.setupRound(false);
        }
      }
      return;
    }

    if (this.phase === 'match_end') {
      this.updateBullets(dt * 0.3);
      return;
    }

    // Active fighting phase
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // Update players
    this.updatePlayer(this.players[0], inputs[0], dt);
    this.updatePlayer(this.players[1], inputs[1], dt);

    // Separate overlapping players
    this.separatePlayers();

    // Update pickups & loot
    this.updatePickups(dt);

    // Update barrel chain fuses
    this.updateBarrels(dt);

    // Update bullets
    this.updateBullets(dt);

    // Check round end condition
    this.checkRoundResult();
  }

  private handleWeaponSwitch(p: PlayerState, input: PlayerInput): void {
    if (input.weaponSwitch && input.weaponSwitch !== p.weapon && WEAPONS[input.weaponSwitch]) {
      p.weapon = input.weaponSwitch;
      p.reloadTimer = 0;
      p.reloadTotal = 0;
      p.fireCooldown = Math.min(p.fireCooldown, 0.14);
      p.sniperCharge = 0;
    } else if (input.weaponCycle && input.weaponCycle !== p.lastCycleSeq) {
      p.lastCycleSeq = input.weaponCycle;
      const idx = WEAPON_ORDER.indexOf(p.weapon);
      const next = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
      p.weapon = next;
      p.reloadTimer = 0;
      p.reloadTotal = 0;
      p.fireCooldown = Math.min(p.fireCooldown, 0.14);
      p.sniperCharge = 0;
    }
  }

  private updatePlayer(p: PlayerState, input: PlayerInput, dt: number): void {
    if (!p.alive) return;

    p.aim = input.aimAngle;
    this.handleWeaponSwitch(p, input);

    const spec = WEAPONS[p.weapon];

    // Timers
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.speedBuffTimer = Math.max(0, p.speedBuffTimer - dt);
    p.dashBuffer = Math.max(0, p.dashBuffer - dt);

    // Edge triggers & input buffering for dash
    const dashJustPressed = input.dash && !p.prevDash;
    const reloadJustPressed = input.reload && !p.prevReload;
    p.prevDash = input.dash;
    p.prevReload = input.reload;

    if (dashJustPressed) p.dashBuffer = 0.12;

    // Movement vector normalized
    let mx = clamp(input.moveX, -1, 1);
    let my = clamp(input.moveY, -1, 1);
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }

    // Trigger dash if buffered and ready
    if (p.dashBuffer > 0 && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashBuffer = 0;
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      if (mLen > 0.1) {
        p.dashDirX = mx;
        p.dashDirY = my;
      } else {
        p.dashDirX = Math.cos(p.aim);
        p.dashDirY = Math.sin(p.aim);
      }
      this.events.push({
        type: 'dash',
        playerId: p.id,
        x: p.x,
        y: p.y,
        dirX: p.dashDirX,
        dirY: p.dashDirY,
      });
    }

    const speedBuff = p.speedBuffTimer > 0 ? 1.28 : 1.0;
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
    } else {
      const targetSpeed = BASE_MOVE_SPEED * spec.moveMult * speedBuff;
      const targetVx = mx * targetSpeed;
      const targetVy = my * targetSpeed;
      // Snappy acceleration / deceleration
      const accel = mLen > 0.05 ? 20 : 18;
      const t = Math.min(1, accel * dt);
      p.vx += (targetVx - p.vx) * t;
      p.vy += (targetVy - p.vy) * t;
    }

    const oldX = p.x;
    const oldY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Resolve collisions against obstacles & barrels
    this.resolveActorCollisions(p);

    // Track walk distance for gait bob sync
    p.walkDist += Math.hypot(p.x - oldX, p.y - oldY);

    // Reload logic
    if (p.reloadTimer > 0) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloadTimer = 0;
        p.reloadTotal = 0;
        p.ammo[p.weapon] = spec.magSize;
        this.events.push({ type: 'reload_done', playerId: p.id, weapon: p.weapon });
      }
    } else if (reloadJustPressed && p.ammo[p.weapon] < spec.magSize) {
      this.startReload(p);
    }

    // Firing logic
    if (input.firing && p.reloadTimer <= 0 && p.fireCooldown <= 0 && p.dashTimer <= 0.03) {
      if (p.ammo[p.weapon] <= 0) {
        this.startReload(p);
      } else {
        this.fireWeapon(p);
      }
    }
  }

  private startReload(p: PlayerState): void {
    const spec = WEAPONS[p.weapon];
    p.reloadTimer = spec.reloadTime;
    p.reloadTotal = spec.reloadTime;
    this.events.push({ type: 'reload_start', playerId: p.id, weapon: p.weapon });
  }

  private fireWeapon(p: PlayerState): void {
    const spec = WEAPONS[p.weapon];
    p.ammo[p.weapon] = Math.max(0, p.ammo[p.weapon] - 1);
    p.fireCooldown = spec.fireInterval;
    p.recoil = Math.min(12, p.recoil + spec.recoilKick);
    p.shotsFired++;

    const muzzleX = p.x + Math.cos(p.aim) * spec.muzzleLength;
    const muzzleY = p.y + Math.sin(p.aim) * spec.muzzleLength;

    for (let i = 0; i < spec.pellets; i++) {
      const spreadOffset =
        spec.pellets === 1
          ? (this.rand() - 0.5) * spec.spread
          : ((i / (spec.pellets - 1)) - 0.5) * spec.spread + (this.rand() - 0.5) * 0.04;
      const angle = p.aim + spreadOffset;
      const bvx = Math.cos(angle) * spec.bulletSpeed;
      const bvy = Math.sin(angle) * spec.bulletSpeed;
      const maxLife = spec.range / spec.bulletSpeed;

      this.bullets.push({
        id: this.nextBulletId++,
        ownerId: p.id,
        weapon: p.weapon,
        x: muzzleX,
        y: muzzleY,
        prevX: p.x + Math.cos(p.aim) * 10,
        prevY: p.y + Math.sin(p.aim) * 10,
        vx: bvx,
        vy: bvy,
        radius: spec.bulletRadius,
        damage: spec.damage,
        knockback: spec.knockback,
        life: maxLife,
        maxLife,
        piercing: spec.piercing,
        hitIds: [],
        color: spec.tracerColor,
        tracerLength: spec.tracerLength,
      });
    }

    // Small recoil knockback on shooter for shotguns/snipers
    if (p.weapon === 'shotgun' || p.weapon === 'sniper') {
      p.vx -= Math.cos(p.aim) * (p.weapon === 'sniper' ? 95 : 125);
      p.vy -= Math.sin(p.aim) * (p.weapon === 'sniper' ? 95 : 125);
      this.screenShake = Math.min(0.65, this.screenShake + (p.weapon === 'sniper' ? 0.14 : 0.12));
    }

    this.events.push({
      type: 'shot',
      playerId: p.id,
      x: muzzleX,
      y: muzzleY,
      angle: p.aim,
      weapon: p.weapon,
    });

    // Auto-reload when magazine hits 0
    if (p.ammo[p.weapon] === 0) {
      this.startReload(p);
    }
  }

  private resolveActorCollisions(p: PlayerState): void {
    // Hard arena clamp safety
    p.x = clamp(p.x, PLAYER_RADIUS, ARENA_W - PLAYER_RADIUS);
    p.y = clamp(p.y, PLAYER_RADIUS, ARENA_H - PLAYER_RADIUS);

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.hp <= 0) continue;
      const res = resolveCircleRect(p.x, p.y, PLAYER_RADIUS, o);
      if (res.collided) {
        p.x = res.x;
        p.y = res.y;
      }
    }

    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.exploded) continue;
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const minDist = PLAYER_RADIUS + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }
    }
  }

  private separatePlayers(): void {
    const a = this.players[0];
    const b = this.players[1];
    if (!a.alive || !b.alive) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = PLAYER_RADIUS * 2;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = (minDist - dist) * 0.5;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      this.resolveActorCollisions(a);
      this.resolveActorCollisions(b);
    }
  }

  private updatePickups(dt: number): void {
    for (let i = 0; i < this.pickupPads.length; i++) {
      const pad = this.pickupPads[i];
      if (!pad.active) {
        pad.respawnTimer -= dt;
        if (pad.respawnTimer <= 0) pad.active = true;
        continue;
      }
      for (let j = 0; j < 2; j++) {
        const p = this.players[j];
        if (!p.alive) continue;
        if (Math.hypot(p.x - pad.x, p.y - pad.y) <= PLAYER_RADIUS + 20) {
          if (this.applyPickup(p, pad.type, pad.x, pad.y)) {
            pad.active = false;
            pad.respawnTimer = PICKUP_RESPAWN_TIME;
            break;
          }
        }
      }
    }

    for (let i = this.loot.length - 1; i >= 0; i--) {
      const item = this.loot[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.loot.splice(i, 1);
        continue;
      }
      for (let j = 0; j < 2; j++) {
        const p = this.players[j];
        if (!p.alive) continue;
        if (Math.hypot(p.x - item.x, p.y - item.y) <= PLAYER_RADIUS + 18) {
          if (this.applyPickup(p, item.type, item.x, item.y)) {
            this.loot.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private applyPickup(p: PlayerState, type: PickupType, x: number, y: number): boolean {
    if (type === 'medkit') {
      if (p.hp >= MAX_HP) return false;
      p.hp = Math.min(MAX_HP, p.hp + 38);
    } else if (type === 'shield') {
      if (p.shield >= MAX_SHIELD) return false;
      p.shield = Math.min(MAX_SHIELD, p.shield + 35);
    } else if (type === 'speed') {
      p.speedBuffTimer = 7;
    }
    this.events.push({ type: 'pickup', playerId: p.id, pickupType: type, x, y });
    return true;
  }

  private updateBarrels(dt: number): void {
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.exploded) continue;
      if (b.fuseTimer > 0) {
        b.fuseTimer -= dt;
        if (b.fuseTimer <= 0) {
          this.explodeBarrel(b);
        }
      }
    }
  }

  explodeBarrel(b: Barrel, instigatorId?: 0 | 1): void {
    if (b.exploded) return;
    b.exploded = true;
    b.hp = 0;
    this.hitstop = Math.max(this.hitstop, 0.055);
    this.screenShake = Math.min(1.0, this.screenShake + 0.65);

    this.events.push({
      type: 'barrel_explode',
      x: b.x,
      y: b.y,
      radius: BARREL_BLAST_RADIUS,
    });

    // Damage players in blast radius
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= BARREL_BLAST_RADIUS) {
        const falloff = 1 - (dist / BARREL_BLAST_RADIUS) * 0.72;
        const dmg = Math.round(BARREL_MAX_DAMAGE * falloff);
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        p.vx += nx * 380 * falloff;
        p.vy += ny * 380 * falloff;
        const killer = instigatorId !== undefined ? instigatorId : (i === 0 ? 1 : 0);
        this.damagePlayer(p, killer, dmg, true, b.x, b.y);
      }
    }

    // Damage nearby crates
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (!o.destructible || o.hp <= 0) continue;
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const dist = Math.hypot(cx - b.x, cy - b.y);
      if (dist <= BARREL_BLAST_RADIUS + 20) {
        this.damageCrate(o, 100);
      }
    }

    // Chain-react nearby barrels with short delay
    for (let i = 0; i < this.barrels.length; i++) {
      const other = this.barrels[i];
      if (other.exploded || other.id === b.id || other.fuseTimer > 0) continue;
      if (Math.hypot(other.x - b.x, other.y - b.y) <= BARREL_BLAST_RADIUS + 24) {
        other.fuseTimer = 0.16;
        other.flashTimer = 0.2;
      }
    }
  }

  private damageCrate(o: Obstacle, dmg: number): void {
    if (!o.destructible || o.hp <= 0) return;
    o.hp -= dmg;
    if (o.hp <= 0) {
      o.hp = 0;
      this.events.push({ type: 'crate_break', x: o.x, y: o.y, w: o.w, h: o.h });
      // 45% chance to drop useful pickup
      const roll = this.rand();
      if (roll < 0.45) {
        const type: PickupType = roll < 0.2 ? 'medkit' : roll < 0.35 ? 'shield' : 'speed';
        this.loot.push({
          id: `loot-${this.nextLootId++}`,
          x: o.x + o.w / 2,
          y: o.y + o.h / 2,
          type,
          life: 16,
        });
      }
    }
  }

  private damagePlayer(
    target: PlayerState,
    attackerId: 0 | 1,
    amount: number,
    heavy: boolean,
    hitX: number,
    hitY: number
  ): void {
    if (!target.alive) return;
    // Brief i-frames during mid dash
    if (!heavy && target.dashTimer > DASH_DURATION * 0.3) return;

    let remaining = amount;
    let absorbedByShield = false;
    if (target.shield > 0) {
      absorbedByShield = true;
      const take = Math.min(target.shield, remaining);
      target.shield -= take;
      remaining -= take;
    }
    if (remaining > 0) {
      target.hp = Math.max(0, target.hp - remaining);
    }

    target.hitFlash = heavy ? 0.14 : 0.08;
    if (attackerId !== target.id) {
      this.players[attackerId].damageDealt += amount;
      this.players[attackerId].shotsHit++;
    }

    this.events.push({
      type: 'hit',
      targetId: target.id,
      x: hitX,
      y: hitY,
      damage: amount,
      heavy,
      shielded: absorbedByShield,
    });

    if (heavy) {
      this.hitstop = Math.max(this.hitstop, 0.042);
      this.screenShake = Math.min(0.85, this.screenShake + 0.24);
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.koTimer = 0;
      const killerId: 0 | 1 = target.id === 0 ? 1 : 0;
      this.players[killerId].kills++;
      this.hitstop = Math.max(this.hitstop, 0.068);
      this.screenShake = Math.min(1.0, this.screenShake + 0.52);
      this.events.push({
        type: 'kill',
        victimId: target.id,
        killerId,
        x: target.x,
        y: target.y,
      });
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x;
      b.prevY = b.y;
      const nextX = b.x + b.vx * dt;
      const nextY = b.y + b.vy * dt;
      b.life -= dt;

      let removed = false;

      // Check closest obstacle hit
      let bestObs: { t: number; x: number; y: number; nx: number; ny: number; obs: Obstacle } | null = null;
      for (let oIdx = 0; oIdx < this.obstacles.length; oIdx++) {
        const obs = this.obstacles[oIdx];
        if (obs.hp <= 0) continue;
        const hit = segmentRectHit(b.prevX, b.prevY, nextX, nextY, obs);
        if (hit && (!bestObs || hit.t < bestObs.t)) {
          bestObs = { ...hit, obs };
        }
      }

      // Check barrel hit
      let bestBarrel: { t: number; x: number; y: number; barrel: Barrel } | null = null;
      for (let brIdx = 0; brIdx < this.barrels.length; brIdx++) {
        const barrel = this.barrels[brIdx];
        if (barrel.exploded) continue;
        const hit = segmentCircleHit(b.prevX, b.prevY, nextX, nextY, barrel.x, barrel.y, barrel.radius + b.radius * 0.6);
        if (hit && (!bestBarrel || hit.t < bestBarrel.t)) {
          bestBarrel = { ...hit, barrel };
        }
      }

      // Check enemy player hit
      const target = this.players[b.ownerId === 0 ? 1 : 0];
      let playerHit: { t: number; x: number; y: number } | null = null;
      if (target.alive && !b.hitIds.includes(target.id)) {
        playerHit = segmentCircleHit(
          b.prevX,
          b.prevY,
          nextX,
          nextY,
          target.x,
          target.y,
          PLAYER_RADIUS + b.radius * 0.5
        );
      }

      const tObs = bestObs ? bestObs.t : 99;
      const tBarrel = bestBarrel ? bestBarrel.t : 99;
      const tPlayer = playerHit ? playerHit.t : 99;

      // Resolve earliest hit
      if (tPlayer <= tObs && tPlayer <= tBarrel && playerHit) {
        b.hitIds.push(target.id);
        const speed = Math.hypot(b.vx, b.vy) || 1;
        target.vx += (b.vx / speed) * b.knockback;
        target.vy += (b.vy / speed) * b.knockback;
        this.damagePlayer(
          target,
          b.ownerId,
          b.damage,
          b.weapon === 'sniper' || b.damage >= 35,
          playerHit.x,
          playerHit.y
        );
        if (!b.piercing) {
          removed = true;
        }
      } else if (tBarrel <= tObs && bestBarrel) {
        const br = bestBarrel.barrel;
        br.hp -= b.damage;
        br.flashTimer = 0.1;
        this.events.push({
          type: 'wall_hit',
          x: bestBarrel.x,
          y: bestBarrel.y,
          nx: (bestBarrel.x - br.x) / br.radius,
          ny: (bestBarrel.y - br.y) / br.radius,
          wood: false,
        });
        if (br.hp <= 0) {
          this.explodeBarrel(br, b.ownerId);
        }
        removed = true;
      } else if (bestObs) {
        this.events.push({
          type: 'wall_hit',
          x: bestObs.x,
          y: bestObs.y,
          nx: bestObs.nx,
          ny: bestObs.ny,
          wood: bestObs.obs.destructible,
        });
        if (bestObs.obs.destructible) {
          this.damageCrate(bestObs.obs, b.damage);
        }
        removed = true;
      }

      b.x = nextX;
      b.y = nextY;

      if (removed || b.life <= 0 || b.x < 0 || b.x > ARENA_W || b.y < 0 || b.y > ARENA_H) {
        this.bullets.splice(i, 1);
      }
    }
  }

  private checkRoundResult(): void {
    const p0 = this.players[0];
    const p1 = this.players[1];

    let winner: 0 | 1 | null = null;
    if (!p0.alive && p1.alive) winner = 1;
    else if (!p1.alive && p0.alive) winner = 0;
    else if (!p0.alive && !p1.alive) {
      // Mutual kill tie-breaker: higher damage dealt this round or p0
      winner = p0.damageDealt >= p1.damageDealt ? 0 : 1;
    } else if (this.timeRemaining <= 0) {
      winner = p0.hp + p0.shield >= p1.hp + p1.shield ? 0 : 1;
    }

    if (winner === null) return;

    this.roundWinner = winner;
    if (this.mode !== 'demo') {
      this.players[winner].roundsWon++;
    }

    if (this.mode !== 'demo' && this.players[winner].roundsWon >= ROUNDS_TO_WIN) {
      this.phase = 'match_end';
      this.matchWinner = winner;
      this.events.push({
        type: 'match_end',
        winnerId: winner,
        blueScore: p0.roundsWon,
        redScore: p1.roundsWon,
      });
    } else {
      this.phase = 'round_end';
      this.phaseTimer = ROUND_END_PAUSE;
      this.events.push({
        type: 'round_end',
        winnerId: winner,
        round: this.round,
        blueScore: p0.roundsWon,
        redScore: p1.roundsWon,
      });
    }
  }

  getSnapshot(): GameSnapshot {
    return {
      tick: this.tick,
      mapId: this.mapId,
      mode: this.mode,
      round: this.round,
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      roundWinner: this.roundWinner,
      matchWinner: this.matchWinner,
      timeRemaining: this.timeRemaining,
      players: [
        { ...this.players[0], ammo: { ...this.players[0].ammo } },
        { ...this.players[1], ammo: { ...this.players[1].ammo } },
      ],
      obstacles: this.obstacles.map((o) => ({ ...o })),
      barrels: this.barrels.map((b) => ({ ...b })),
      pickupPads: this.pickupPads.map((p) => ({ ...p })),
      loot: this.loot.map((l) => ({ ...l })),
      bullets: this.bullets.map((b) => ({ ...b, hitIds: [...b.hitIds] })),
      hitstop: this.hitstop,
      screenShake: this.screenShake,
    };
  }
}
