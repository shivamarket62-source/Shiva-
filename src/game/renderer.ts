import {
  ARENA_H,
  ARENA_W,
  Barrel,
  DASH_COOLDOWN,
  GameEvent,
  GameSnapshot,
  MapId,
  MAX_HP,
  MAX_SHIELD,
  Obstacle,
  PickupPad,
  PLAYER_RADIUS,
  PlayerState,
  WEAPONS,
} from './types';
import { MAPS } from './maps';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  size: number;
  sizeEnd: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'smoke' | 'ring' | 'wood' | 'casing' | 'flash' | 'dust';
  rot: number;
  vrot: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_PARTICLES = 320;
const MAX_FLOATS = 24;

export class ArenaRenderer {
  private bgCache = new Map<MapId, HTMLCanvasElement>();
  private decalCanvas: HTMLCanvasElement;
  private decalCtx: CanvasRenderingContext2D;
  private particles: Particle[];
  private pCursor = 0;
  private floats: FloatingText[];
  private fCursor = 0;
  private currentMap: MapId | null = null;
  private currentRound = 0;
  private time = 0;
  private hitmarkerTimer = 0;
  private hurtVignette = 0;

  // Viewport transform cached for screenToWorld
  public viewScale = 1;
  public viewOffsetX = 0;
  public viewOffsetY = 0;

  constructor() {
    this.decalCanvas = document.createElement('canvas');
    this.decalCanvas.width = ARENA_W;
    this.decalCanvas.height = ARENA_H;
    this.decalCtx = this.decalCanvas.getContext('2d')!;

    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      drag: 0.9,
      size: 4,
      sizeEnd: 1,
      color: '#fff',
      alpha: 1,
      life: 0,
      maxLife: 0.4,
      kind: 'spark',
      rot: 0,
      vrot: 0,
    }));

    this.floats = Array.from({ length: MAX_FLOATS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -40,
      text: '',
      color: '#fff',
      life: 0,
      maxLife: 0.6,
      scale: 1,
    }));
  }

  clearDecals(): void {
    this.decalCtx.clearRect(0, 0, ARENA_W, ARENA_H);
  }

  private spawnParticle(p: Partial<Particle> & { x: number; y: number; maxLife: number }): void {
    const slot = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.x = p.x;
    slot.y = p.y;
    slot.vx = p.vx ?? 0;
    slot.vy = p.vy ?? 0;
    slot.drag = p.drag ?? 3.2;
    slot.size = p.size ?? 4;
    slot.sizeEnd = p.sizeEnd ?? slot.size;
    slot.color = p.color ?? '#fde68a';
    slot.alpha = p.alpha ?? 1;
    slot.life = p.maxLife;
    slot.maxLife = p.maxLife;
    slot.kind = p.kind ?? 'spark';
    slot.rot = p.rot ?? 0;
    slot.vrot = p.vrot ?? 0;
  }

  private spawnFloat(x: number, y: number, text: string, color: string, scale = 1): void {
    const slot = this.floats[this.fCursor];
    this.fCursor = (this.fCursor + 1) % MAX_FLOATS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -52;
    slot.text = text;
    slot.color = color;
    slot.life = 0.62;
    slot.maxLife = 0.62;
    slot.scale = scale;
  }

  handleEvents(events: GameEvent[], localSlot: 0 | 1 | null): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'round_start') {
        this.clearDecals();
      } else if (ev.type === 'shot') {
        const cos = Math.cos(ev.angle);
        const sin = Math.sin(ev.angle);
        // Muzzle flash burst
        this.spawnParticle({
          x: ev.x,
          y: ev.y,
          maxLife: ev.weapon === 'sniper' ? 0.11 : 0.065,
          size: ev.weapon === 'shotgun' ? 22 : ev.weapon === 'sniper' ? 26 : 15,
          sizeEnd: 3,
          color: ev.weapon === 'sniper' ? '#fef9c3' : '#fbbf24',
          kind: 'flash',
          rot: ev.angle,
        });
        // Gunsmoke puff
        for (let k = 0; k < (ev.weapon === 'shotgun' ? 4 : 2); k++) {
          const sp = 40 + Math.random() * 80;
          const a = ev.angle + (Math.random() - 0.5) * 0.6;
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 5,
            size: 5 + Math.random() * 4,
            sizeEnd: 14,
            color: '#e5e0d5',
            alpha: 0.45,
            maxLife: 0.28 + Math.random() * 0.18,
            kind: 'smoke',
          });
        }
        // Brass casing ejected rightwards
        const ejAngle = ev.angle + Math.PI * 0.5 + (Math.random() - 0.5) * 0.45;
        const ejSp = 90 + Math.random() * 55;
        const cx = ev.x - cos * 14;
        const cy = ev.y - sin * 14;
        this.spawnParticle({
          x: cx,
          y: cy,
          vx: Math.cos(ejAngle) * ejSp,
          vy: Math.sin(ejAngle) * ejSp,
          drag: 7.5,
          size: ev.weapon === 'shotgun' ? 4.5 : 3.2,
          color: ev.weapon === 'shotgun' ? '#b91c1c' : '#d4a13e',
          maxLife: 0.45,
          kind: 'casing',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 24,
        });
      } else if (ev.type === 'hit') {
        if (localSlot !== null) {
          if (ev.targetId === localSlot) {
            this.hurtVignette = Math.min(1, this.hurtVignette + (ev.heavy ? 0.85 : 0.45));
          } else {
            this.hitmarkerTimer = 0.18;
          }
        }
        this.spawnFloat(
          ev.x + (Math.random() - 0.5) * 14,
          ev.y - 16,
          `-${ev.damage}`,
          ev.shielded ? '#38bdf8' : ev.heavy ? '#fde047' : '#ffffff',
          ev.heavy ? 1.25 : 0.98
        );
        const count = ev.heavy ? 14 : 7;
        for (let k = 0; k < count; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 80 + Math.random() * (ev.heavy ? 240 : 150);
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 6,
            size: ev.heavy ? 4.5 : 3,
            sizeEnd: 0.5,
            color: ev.shielded ? '#38bdf8' : ev.targetId === 0 ? '#60a5fa' : '#f87171',
            maxLife: 0.22 + Math.random() * 0.2,
            kind: 'spark',
          });
        }
      } else if (ev.type === 'wall_hit') {
        const baseA = Math.atan2(ev.ny, ev.nx);
        for (let k = 0; k < 4; k++) {
          const a = baseA + (Math.random() - 0.5) * 1.4;
          const sp = 60 + Math.random() * 140;
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 6,
            size: ev.wood ? 4 : 2.8,
            sizeEnd: 0.5,
            color: ev.wood ? '#a16207' : '#fef3c7',
            maxLife: 0.18 + Math.random() * 0.14,
            kind: ev.wood ? 'wood' : 'spark',
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 14,
          });
        }
        // Subtle chip decal
        this.decalCtx.fillStyle = ev.wood ? 'rgba(92,58,24,0.35)' : 'rgba(30,28,24,0.3)';
        this.decalCtx.beginPath();
        this.decalCtx.arc(ev.x, ev.y, 2.5, 0, Math.PI * 2);
        this.decalCtx.fill();
      } else if (ev.type === 'crate_break') {
        const cx = ev.x + ev.w / 2;
        const cy = ev.y + ev.h / 2;
        for (let k = 0; k < 16; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 70 + Math.random() * 210;
          this.spawnParticle({
            x: cx + (Math.random() - 0.5) * 26,
            y: cy + (Math.random() - 0.5) * 26,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 5,
            size: 6 + Math.random() * 6,
            sizeEnd: 3,
            color: k % 3 === 0 ? '#6b4226' : '#a47148',
            maxLife: 0.45 + Math.random() * 0.3,
            kind: 'wood',
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 18,
          });
        }
        // Stamp plank debris onto decal canvas
        this.decalCtx.save();
        this.decalCtx.translate(cx, cy);
        for (let k = 0; k < 6; k++) {
          this.decalCtx.rotate(Math.random() * Math.PI);
          this.decalCtx.fillStyle = k % 2 === 0 ? 'rgba(107,66,38,0.45)' : 'rgba(164,113,72,0.4)';
          this.decalCtx.fillRect(-14 + Math.random() * 14, -4 + Math.random() * 10, 18, 4);
        }
        this.decalCtx.restore();
      } else if (ev.type === 'barrel_explode') {
        // Shockwave ring
        this.spawnParticle({
          x: ev.x,
          y: ev.y,
          size: 16,
          sizeEnd: ev.radius * 1.12,
          color: '#fb923c',
          alpha: 0.9,
          maxLife: 0.36,
          kind: 'ring',
        });
        // Inner fireball flash
        this.spawnParticle({
          x: ev.x,
          y: ev.y,
          size: 46,
          sizeEnd: 10,
          color: '#fef08a',
          alpha: 0.95,
          maxLife: 0.18,
          kind: 'flash',
        });
        // Fire + smoke plume
        for (let k = 0; k < 28; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 50 + Math.random() * 340;
          const isSmoke = k > 13;
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: isSmoke ? 3.5 : 4.8,
            size: isSmoke ? 12 + Math.random() * 10 : 8 + Math.random() * 8,
            sizeEnd: isSmoke ? 28 : 2,
            color: isSmoke ? '#3a3530' : k % 2 === 0 ? '#f97316' : '#facc15',
            alpha: isSmoke ? 0.72 : 0.95,
            maxLife: isSmoke ? 0.65 + Math.random() * 0.4 : 0.3 + Math.random() * 0.25,
            kind: isSmoke ? 'smoke' : 'spark',
          });
        }
        // Scorch crater decal
        const grad = this.decalCtx.createRadialGradient(ev.x, ev.y, 4, ev.x, ev.y, 64);
        grad.addColorStop(0, 'rgba(18, 15, 12, 0.85)');
        grad.addColorStop(0.55, 'rgba(34, 28, 22, 0.5)');
        grad.addColorStop(1, 'rgba(34, 28, 22, 0)');
        this.decalCtx.fillStyle = grad;
        this.decalCtx.beginPath();
        this.decalCtx.arc(ev.x, ev.y, 64, 0, Math.PI * 2);
        this.decalCtx.fill();
      } else if (ev.type === 'dash') {
        for (let k = 0; k < 8; k++) {
          const a = Math.atan2(-ev.dirY, -ev.dirX) + (Math.random() - 0.5) * 1.1;
          const sp = 40 + Math.random() * 110;
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 5,
            size: 6 + Math.random() * 4,
            sizeEnd: 13,
            color: '#d6cab6',
            alpha: 0.55,
            maxLife: 0.28 + Math.random() * 0.14,
            kind: 'dust',
          });
        }
      } else if (ev.type === 'pickup') {
        const col = ev.pickupType === 'medkit' ? '#10b981' : ev.pickupType === 'shield' ? '#0ea5e9' : '#f59e0b';
        this.spawnParticle({
          x: ev.x,
          y: ev.y,
          size: 8,
          sizeEnd: 46,
          color: col,
          alpha: 0.9,
          maxLife: 0.34,
          kind: 'ring',
        });
        const label = ev.pickupType === 'medkit' ? '+38 HP' : ev.pickupType === 'shield' ? '+35 ARMOR' : 'SPEED';
        this.spawnFloat(ev.x, ev.y - 18, label, col, 1.08);
      } else if (ev.type === 'kill') {
        this.spawnParticle({
          x: ev.x,
          y: ev.y,
          size: 14,
          sizeEnd: 78,
          color: ev.victimId === 0 ? '#3b82f6' : '#ef4444',
          alpha: 0.9,
          maxLife: 0.42,
          kind: 'ring',
        });
        for (let k = 0; k < 22; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 270;
          this.spawnParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            drag: 4.5,
            size: 5 + Math.random() * 4,
            sizeEnd: 1,
            color: ev.victimId === 0 ? '#60a5fa' : '#f87171',
            maxLife: 0.45 + Math.random() * 0.25,
            kind: 'spark',
          });
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'casing') {
          // Stamp settled brass casing onto ground decal layer
          this.decalCtx.save();
          this.decalCtx.translate(p.x, p.y);
          this.decalCtx.rotate(p.rot);
          this.decalCtx.fillStyle = p.color;
          this.decalCtx.globalAlpha = 0.72;
          this.decalCtx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
          this.decalCtx.restore();
        }
        p.active = false;
        continue;
      }
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = 0; i < MAX_FLOATS; i++) {
      const f = this.floats[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.max(0, 1 - 3.5 * dt);
    }

    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    this.hurtVignette = Math.max(0, this.hurtVignette - dt * 2.1);
  }

  private getBackgroundCanvas(mapId: MapId): HTMLCanvasElement {
    const cached = this.bgCache.get(mapId);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = ARENA_W;
    c.height = ARENA_H;
    const ctx = c.getContext('2d')!;
    const theme = MAPS[mapId].theme;

    if (theme === 'sandstone') {
      // Warm sunlit desert courtyard
      ctx.fillStyle = '#c8b08a';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle alternating stone courtyard flagstones
      const tile = 64;
      for (let y = 0; y < ARENA_H; y += tile) {
        for (let x = 0; x < ARENA_W; x += tile) {
          const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
          const shift = ((hash / 255) - 0.5) * 14;
          ctx.fillStyle = `rgb(${202 + shift}, ${178 + shift}, ${140 + shift * 0.8})`;
          ctx.fillRect(x, y, tile, tile);
          ctx.strokeStyle = 'rgba(110, 88, 56, 0.16)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
        }
      }
      // Faint tactical center ring
      ctx.strokeStyle = 'rgba(130, 96, 56, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ARENA_W / 2, ARENA_H / 2, 130, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ARENA_W / 2, 26);
      ctx.lineTo(ARENA_W / 2, ARENA_H - 26);
      ctx.setLineDash([10, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (theme === 'industrial') {
      // Concrete shipping yard
      ctx.fillStyle = '#9aa0a2';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      const tile = 80;
      for (let y = 0; y < ARENA_H; y += tile) {
        for (let x = 0; x < ARENA_W; x += tile) {
          const hash = ((x * 19349663) ^ (y * 83492791)) & 255;
          const shift = ((hash / 255) - 0.5) * 10;
          ctx.fillStyle = `rgb(${150 + shift}, ${156 + shift}, ${157 + shift})`;
          ctx.fillRect(x, y, tile, tile);
          ctx.strokeStyle = 'rgba(42, 48, 52, 0.16)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
        }
      }
      // Painted loading lane markings
      ctx.strokeStyle = 'rgba(217, 155, 38, 0.34)';
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(40, ARENA_H / 2);
      ctx.lineTo(ARENA_W - 40, ARENA_H / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Crossroads sunlit slate plaza
      ctx.fillStyle = '#a8aeb4';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      const tile = 64;
      for (let y = 0; y < ARENA_H; y += tile) {
        for (let x = 0; x < ARENA_W; x += tile) {
          const checker = ((x / tile + y / tile) % 2) === 0;
          ctx.fillStyle = checker ? '#aeb4ba' : '#a1a8af';
          ctx.fillRect(x, y, tile, tile);
          ctx.strokeStyle = 'rgba(55, 65, 76, 0.13)';
          ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
        }
      }
      // Crosshair plaza accent
      ctx.strokeStyle = 'rgba(50, 62, 74, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ARENA_W / 2, ARENA_H / 2, 165, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle procedural pebble/dust speckle grain
    for (let i = 0; i < 650; i++) {
      const gx = (i * 997) % ARENA_W;
      const gy = (i * 613) % ARENA_H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(25,20,14,0.08)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Spawn side subtle floor markings
    ctx.fillStyle = 'rgba(37, 99, 235, 0.14)';
    ctx.beginPath();
    ctx.arc(MAPS[mapId].spawns[0].x, MAPS[mapId].spawns[0].y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
    ctx.beginPath();
    ctx.arc(MAPS[mapId].spawns[1].x, MAPS[mapId].spawns[1].y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Soft warm vignette around outer border for visual depth
    const edge = ctx.createRadialGradient(ARENA_W / 2, ARENA_H / 2, ARENA_H * 0.42, ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(28, 22, 16, 0.22)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    this.bgCache.set(mapId, c);
    return c;
  }

  screenToWorld(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } {
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.viewOffsetX) / this.viewScale,
      y: (sy - this.viewOffsetY) / this.viewScale,
    };
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    snap: GameSnapshot,
    dt: number,
    opts: {
      localSlot: 0 | 1 | null;
      aimWorld?: { x: number; y: number } | null;
      isDemo?: boolean;
      cameraPan?: { x: number; y: number };
    }
  ): void {
    this.time += dt;
    this.updateParticles(dt);

    if (this.currentMap !== snap.mapId || this.currentRound !== snap.round) {
      this.currentMap = snap.mapId;
      this.currentRound = snap.round;
      this.clearDecals();
    }

    // Outer frame fill matching warm dark arena rim
    ctx.fillStyle = '#1b1916';
    ctx.fillRect(0, 0, width, height);

    // Fit full 1280x720 tactical arena cleanly inside viewport (letterbox-safe)
    const pad = opts.isDemo ? 0 : 12;
    const availW = Math.max(100, width - pad * 2);
    const availH = Math.max(100, height - pad * 2);
    const scale = opts.isDemo
      ? Math.max(width / ARENA_W, height / ARENA_H)
      : Math.min(availW / ARENA_W, availH / ARENA_H);

    this.viewScale = scale;
    const drawW = ARENA_W * scale;
    const drawH = ARENA_H * scale;
    let ox = (width - drawW) / 2;
    let oy = (height - drawH) / 2;

    if (opts.cameraPan) {
      ox += opts.cameraPan.x;
      oy += opts.cameraPan.y;
    }

    // Camera shake using trauma squared
    const shakeMag = snap.screenShake * snap.screenShake * 18;
    const sx = (Math.random() - 0.5) * 2 * shakeMag;
    const sy = (Math.random() - 0.5) * 2 * shakeMag;

    this.viewOffsetX = ox;
    this.viewOffsetY = oy;

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // 1. Cached textured ground
    const bg = this.getBackgroundCanvas(snap.mapId);
    ctx.drawImage(bg, 0, 0);

    // 2. Persistent decals (shell casings, scorch marks, crate debris)
    ctx.drawImage(this.decalCanvas, 0, 0);

    // 3. Pickup pads & dropped loot
    for (let i = 0; i < snap.pickupPads.length; i++) {
      this.drawPickupPad(ctx, snap.pickupPads[i]);
    }
    for (let i = 0; i < snap.loot.length; i++) {
      this.drawLoot(ctx, snap.loot[i].x, snap.loot[i].y, snap.loot[i].type, snap.loot[i].life);
    }

    // 4. Cast directional shadows for walls, crates, barrels
    ctx.fillStyle = 'rgba(28, 22, 16, 0.24)';
    for (let i = 0; i < snap.obstacles.length; i++) {
      const o = snap.obstacles[i];
      if (o.hp <= 0) continue;
      ctx.fillRect(o.x + 8, o.y + 10, o.w, o.h);
    }
    for (let i = 0; i < snap.barrels.length; i++) {
      const b = snap.barrels[i];
      if (b.exploded) continue;
      ctx.beginPath();
      ctx.arc(b.x + 6, b.y + 7, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Sniper laser sight telegraphs
    for (let i = 0; i < 2; i++) {
      const p = snap.players[i];
      if (p.alive && p.weapon === 'sniper' && snap.phase === 'fighting') {
        this.drawLaserSight(ctx, p, snap.obstacles);
      }
    }

    // 6. Players
    for (let i = 0; i < 2; i++) {
      this.drawPlayer(ctx, snap.players[i], opts.localSlot === i);
    }

    // 7. Obstacles (solid walls, pillars, crates, containers)
    for (let i = 0; i < snap.obstacles.length; i++) {
      const o = snap.obstacles[i];
      if (o.hp <= 0) continue;
      this.drawObstacle(ctx, o, snap.mapId);
    }

    // 8. Explosive barrels
    for (let i = 0; i < snap.barrels.length; i++) {
      const b = snap.barrels[i];
      if (!b.exploded) this.drawBarrel(ctx, b);
    }

    // 9. Bullets & crisp tracers
    this.drawBullets(ctx, snap);

    // 10. Pooled particles
    this.drawParticles(ctx);

    // 11. Floating damage/pickup numbers
    this.drawFloats(ctx);

    // 12. Diegetic aiming reticle (only during active manual play)
    if (!opts.isDemo && opts.aimWorld && snap.phase === 'fighting') {
      this.drawCrosshair(ctx, opts.aimWorld.x, opts.aimWorld.y, snap.players[opts.localSlot ?? 0]);
    }

    ctx.restore();

    // Screen-space critical hurt / hit edge vignette (no blur)
    if (!opts.isDemo) {
      const localP = opts.localSlot !== null ? snap.players[opts.localSlot] : null;
      const lowHp = localP && localP.alive && localP.hp < 32 ? (32 - localP.hp) / 32 : 0;
      const vAlpha = Math.max(this.hurtVignette * 0.38, lowHp * 0.25);
      if (vAlpha > 0.01) {
        const vig = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.34,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        vig.addColorStop(0, 'rgba(220, 38, 38, 0)');
        vig.addColorStop(1, `rgba(220, 38, 38, ${vAlpha.toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, mapId: MapId): void {
    const theme = MAPS[mapId].theme;

    if (o.kind === 'crate') {
      ctx.fillStyle = '#9c6639';
      ctx.fillRect(o.x, o.y, o.w, o.h);
      // Inner recessed slats
      ctx.fillStyle = '#b47d4a';
      ctx.fillRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
      // Diagonal brace
      ctx.strokeStyle = '#754724';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(o.x + 7, o.y + 7);
      ctx.lineTo(o.x + o.w - 7, o.y + o.h - 7);
      ctx.stroke();
      // Outline
      ctx.strokeStyle = '#4e2f16';
      ctx.lineWidth = 2;
      ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
      // Damage cracks
      if (o.hp < o.maxHp) {
        ctx.strokeStyle = 'rgba(38, 22, 10, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x + o.w * 0.25, o.y + o.h * 0.65);
        ctx.lineTo(o.x + o.w * 0.55, o.y + o.h * 0.42);
        ctx.lineTo(o.x + o.w * 0.78, o.y + o.h * 0.55);
        ctx.stroke();
      }
      return;
    }

    if (o.kind === 'container') {
      const base = o.colorHint ?? '#486075';
      ctx.fillStyle = base;
      ctx.fillRect(o.x, o.y, o.w, o.h);
      // Corrugated steel ribs
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      if (o.w > o.h) {
        for (let x = o.x + 10; x < o.x + o.w - 8; x += 14) {
          ctx.fillRect(x, o.y + 4, 4, o.h - 8);
        }
      } else {
        for (let y = o.y + 10; y < o.y + o.h - 8; y += 14) {
          ctx.fillRect(o.x + 4, y, o.w - 8, 4);
        }
      }
      ctx.strokeStyle = 'rgba(20, 24, 28, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
      return;
    }

    // Walls & pillars matching map theme
    const topFill = theme === 'sandstone' ? '#6d5c48' : theme === 'industrial' ? '#495057' : '#4a5562';
    const bevelFill = theme === 'sandstone' ? '#8b775e' : theme === 'industrial' ? '#636c74' : '#657282';
    const edgeStroke = theme === 'sandstone' ? '#3d3124' : '#262b30';

    ctx.fillStyle = topFill;
    ctx.fillRect(o.x, o.y, o.w, o.h);
    // Sunlit top-left bevel
    ctx.fillStyle = bevelFill;
    ctx.fillRect(o.x + 3, o.y + 3, Math.max(0, o.w - 6), Math.max(0, o.h - 6));

    // Special center fountain detail on courtyard
    if (o.id === 'cy-center') {
      ctx.fillStyle = '#3f6f7f';
      ctx.fillRect(o.x + 16, o.y + 16, o.w - 32, o.h - 32);
      ctx.fillStyle = '#60a5b8';
      ctx.beginPath();
      ctx.arc(o.x + o.w / 2, o.y + o.h / 2, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6c6ad';
      ctx.beginPath();
      ctx.arc(o.x + o.w / 2, o.y + o.h / 2, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = edgeStroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
  }

  private drawBarrel(ctx: CanvasRenderingContext2D, b: Barrel): void {
    const pulsing = b.fuseTimer > 0 && Math.sin(this.time * 40) > 0;
    ctx.save();
    ctx.translate(b.x, b.y);
    // Danger ring if damaged or primed
    if (b.fuseTimer > 0 || b.hp < b.maxHp) {
      ctx.strokeStyle = pulsing ? 'rgba(254, 240, 138, 0.9)' : 'rgba(239, 68, 68, 0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = b.flashTimer > 0 || pulsing ? '#fef08a' : '#c23225';
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3b1512';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner metal rim & hazard stripe
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius - 5, 0, Math.PI * 2);
    ctx.stroke();

    // Flame diamond icon
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 1);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5, 1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawPickupPad(ctx: CanvasRenderingContext2D, pad: PickupPad): void {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.fillStyle = 'rgba(28, 25, 22, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pad.active ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    if (pad.active) {
      this.drawLoot(ctx, pad.x, pad.y, pad.type, 10);
    }
  }

  private drawLoot(ctx: CanvasRenderingContext2D, x: number, y: number, type: 'medkit' | 'shield' | 'speed', life: number): void {
    if (life < 3 && Math.sin(this.time * 18) < 0) return;
    const bob = Math.sin(this.time * 4 + x * 0.1) * 2.5;
    ctx.save();
    ctx.translate(x, y + bob);

    ctx.fillStyle = type === 'medkit' ? '#10b981' : type === 'shield' ? '#0ea5e9' : '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(-13, -13, 26, 26, 6);
    ctx.fill();
    ctx.strokeStyle = '#1b1916';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    if (type === 'medkit') {
      ctx.fillRect(-3, -8, 6, 16);
      ctx.fillRect(-8, -3, 16, 6);
    } else if (type === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, -5);
      ctx.lineTo(6, 3);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 3);
      ctx.lineTo(-7, -5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(-6, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 9);
      ctx.lineTo(6, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLaserSight(ctx: CanvasRenderingContext2D, p: PlayerState, obstacles: Obstacle[]): void {
    const startX = p.x + Math.cos(p.aim) * 32;
    const startY = p.y + Math.sin(p.aim) * 32;
    const maxLen = 900;
    const endX = startX + Math.cos(p.aim) * maxLen;
    const endY = startY + Math.sin(p.aim) * maxLen;

    // Clip ray at first obstacle
    let bestT = 1;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.hp <= 0) continue;
      // Inline simple slab ray check for speed
      const dx = endX - startX;
      const dy = endY - startY;
      let tMin = 0;
      let tMax = 1;
      if (Math.abs(dx) < 1e-8) {
        if (startX < o.x || startX > o.x + o.w) continue;
      } else {
        let t1 = (o.x - startX) / dx;
        let t2 = (o.x + o.w - startX) / dx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      if (Math.abs(dy) < 1e-8) {
        if (startY < o.y || startY > o.y + o.h) continue;
      } else {
        let t1 = (o.y - startY) / dy;
        let t2 = (o.y + o.h - startY) / dy;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      if (tMin >= 0 && tMin < bestT) bestT = tMin;
    }

    const hx = startX + (endX - startX) * bestT;
    const hy = startY + (endY - startY) * bestT;
    ctx.save();
    ctx.strokeStyle = p.team === 'blue' ? 'rgba(59, 130, 246, 0.34)' : 'rgba(239, 68, 68, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerState, isLocal: boolean): void {
    const primary = p.team === 'blue' ? '#2563eb' : '#dc2626';
    const light = p.team === 'blue' ? '#60a5fa' : '#f87171';
    const dark = p.team === 'blue' ? '#1e3a8a' : '#7f1d1d';

    ctx.save();
    ctx.translate(p.x, p.y);

    if (!p.alive) {
      // KO topple fade
      const fade = Math.max(0.2, 1 - p.koTimer * 0.9);
      ctx.globalAlpha = fade;
      ctx.rotate(p.aim + 1.2);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(0, 0, PLAYER_RADIUS * 1.15, PLAYER_RADIUS * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(24, 18, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 6, PLAYER_RADIUS + 2, PLAYER_RADIUS, 0, 0, Math.PI * 2);
    ctx.fill();

    // Local player subtle ring + dash cooldown arc
    if (isLocal) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 8, 0, Math.PI * 2);
      ctx.stroke();

      if (p.dashCooldown > 0) {
        const pct = 1 - p.dashCooldown / DASH_COOLDOWN;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_RADIUS + 8, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.stroke();
      }
    }

    // Speed buff golden aura ring
    if (p.speedBuffTimer > 0) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Squash & stretch during dash + subtle gait bob synced to distance
    const isDashing = p.dashTimer > 0;
    const bob = Math.sin(p.walkDist * 0.085) * 1.6;
    ctx.rotate(p.aim);
    if (isDashing) {
      ctx.scale(1.24, 0.8);
      ctx.globalAlpha = 0.84;
    } else {
      ctx.translate(0, bob * 0.45);
    }

    const flash = p.hitFlash > 0;

    // Shoulders / torso vest
    ctx.fillStyle = flash ? '#ffffff' : primary;
    ctx.strokeStyle = '#1b1916';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-12, -16, 22, 32, 9);
    ctx.fill();
    ctx.stroke();

    // Backpack pouch
    ctx.fillStyle = flash ? '#fef3c7' : dark;
    ctx.fillRect(-16, -9, 7, 18);

    // Weapon silhouette with recoil kickback
    const recoilOffset = p.recoil;
    ctx.save();
    ctx.translate(8 - recoilOffset, 6);
    ctx.fillStyle = '#252320';
    ctx.strokeStyle = '#11100e';
    ctx.lineWidth = 1.5;

    if (p.weapon === 'sniper') {
      ctx.fillRect(-4, -3, 32, 6);
      ctx.fillStyle = '#524b42';
      ctx.fillRect(6, -4, 9, 8);
    } else if (p.weapon === 'shotgun') {
      ctx.fillRect(-3, -4, 24, 8);
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(4, -3.5, 9, 7);
    } else if (p.weapon === 'smg') {
      ctx.fillRect(-2, -3, 18, 6);
      ctx.fillStyle = '#403b35';
      ctx.fillRect(5, 2, 4, 5);
    } else {
      ctx.fillRect(-3, -3.2, 24, 6.4);
      ctx.fillStyle = '#403b35';
      ctx.fillRect(5, -2.5, 7, 5);
    }
    ctx.restore();

    // Hands gripping gun
    ctx.fillStyle = '#e6c29f';
    ctx.beginPath();
    ctx.arc(8 - recoilOffset * 0.5, 9, 4.2, 0, Math.PI * 2);
    ctx.arc(14 - recoilOffset * 0.5, 5, 4, 0, Math.PI * 2);
    ctx.fill();

    // Tactical helmet
    ctx.fillStyle = flash ? '#ffffff' : light;
    ctx.strokeStyle = '#1b1916';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Helmet visor facing aim direction
    ctx.fillStyle = flash ? '#e2e8f0' : '#1e293b';
    ctx.beginPath();
    ctx.roundRect(4, -6, 6, 12, 2.5);
    ctx.fill();

    ctx.restore();

    // Diegetic overhead compact health + shield bar (unobtrusive, clear contrast)
    const barW = 42;
    const barX = p.x - barW / 2;
    const barY = p.y - PLAYER_RADIUS - 16;
    ctx.fillStyle = 'rgba(20, 18, 15, 0.82)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
    ctx.fillStyle = primary;
    ctx.fillRect(barX, barY, barW * (p.hp / MAX_HP), 4);
    if (p.shield > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(barX, barY - 3, barW * (p.shield / MAX_SHIELD), 2);
    }

    // Diegetic reload arc next to player
    if (p.reloadTimer > 0 && p.reloadTotal > 0) {
      const pct = 1 - p.reloadTimer / p.reloadTotal;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 13, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawBullets(ctx: CanvasRenderingContext2D, snap: GameSnapshot): void {
    for (let i = 0; i < snap.bullets.length; i++) {
      const b = snap.bullets[i];
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const nx = b.vx / sp;
      const ny = b.vy / sp;
      const tailX = b.x - nx * b.tracerLength;
      const tailY = b.y - ny * b.tracerLength;

      const grad = ctx.createLinearGradient(tailX, tailY, b.x, b.y);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, b.color);

      ctx.strokeStyle = grad;
      ctx.lineWidth = b.weapon === 'sniper' ? 4 : b.radius * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const t = 1 - p.life / p.maxLife;
      const size = p.size + (p.sizeEnd - p.size) * t;
      const alpha = p.alpha * (1 - t);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 5 * (1 - t));
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'flash') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wood' || p.kind === 'casing') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-size, -size * 0.42, size * 2, size * 0.84);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.5, size), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawFloats(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_FLOATS; i++) {
      const f = this.floats[i];
      if (!f.active) continue;
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(16 * f.scale)}px "Barlow Condensed", sans-serif`;
      ctx.strokeStyle = '#1b1916';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, player: PlayerState): void {
    const spreadGap = 7 + player.recoil * 1.4 + (WEAPONS[player.weapon].spread * 28);
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-spreadGap - 6, 0); ctx.lineTo(-spreadGap, 0);
    ctx.moveTo(spreadGap, 0); ctx.lineTo(spreadGap + 6, 0);
    ctx.moveTo(0, -spreadGap - 6); ctx.lineTo(0, -spreadGap);
    ctx.moveTo(0, spreadGap); ctx.lineTo(0, spreadGap + 6);
    ctx.stroke();

    // Hitmarker X flash
    if (this.hitmarkerTimer > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-9, -9); ctx.lineTo(-3, -3);
      ctx.moveTo(9, -9); ctx.lineTo(3, -3);
      ctx.moveTo(-9, 9); ctx.lineTo(-3, 3);
      ctx.moveTo(9, 9); ctx.lineTo(3, 3);
      ctx.stroke();
    }

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
