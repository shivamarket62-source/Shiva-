import {
  ARENA_H,
  ARENA_W,
  GameSnapshot,
  PlayerInput,
  WeaponId,
} from './types';
import { hasLineOfSight, normalizeAngle } from './engine';

export interface BotMemory {
  strafeDir: number;
  strafeTimer: number;
  weaponTimer: number;
  sniperWindup: number;
  reactionCooldown: number;
  preferredRange: number;
  skill: number; // 0.55 - 1.0
}

export function createBotMemory(skill = 0.78): BotMemory {
  return {
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    strafeTimer: 0.9,
    weaponTimer: 8,
    sniperWindup: 0,
    reactionCooldown: 0.15,
    preferredRange: 300,
    skill,
  };
}

/**
 * Multi-policy tactical bot AI:
 * - Seeks nearby medkit/shield when hurt
 * - Picks cover-peeking flank strafes around obstacle sightlines
 * - Dodges fast incoming enemy projectiles with Dash
 * - Telegraphs Sniper shots with a brief laser lock windup
 */
export function computeBotInput(
  snap: GameSnapshot,
  botId: 0 | 1,
  mem: BotMemory,
  dt: number
): PlayerInput {
  const me = snap.players[botId];
  const enemy = snap.players[botId === 0 ? 1 : 0];

  if (!me.alive || !enemy.alive) {
    return {
      moveX: 0,
      moveY: 0,
      aimAngle: me.aim,
      firing: false,
      dash: false,
      reload: false,
    };
  }

  mem.strafeTimer -= dt;
  mem.weaponTimer -= dt;
  if (mem.strafeTimer <= 0) {
    mem.strafeDir = Math.random() > 0.45 ? -mem.strafeDir : mem.strafeDir;
    mem.strafeTimer = 0.75 + Math.random() * 1.1;
  }

  const dx = enemy.x - me.x;
  const dy = enemy.y - me.y;
  const dist = Math.hypot(dx, dy) || 1;
  const dirX = dx / dist;
  const dirY = dy / dist;

  const canSee = hasLineOfSight(me.x, me.y, enemy.x, enemy.y, snap.obstacles);

  // Switch weapon tactically based on engagement range
  let weaponSwitch: WeaponId | null = null;
  if (mem.weaponTimer <= 0 && snap.phase === 'fighting') {
    if (dist < 220 && me.weapon !== 'shotgun') {
      weaponSwitch = 'shotgun';
      mem.preferredRange = 175;
    } else if (dist > 520 && canSee && me.weapon !== 'sniper') {
      weaponSwitch = 'sniper';
      mem.preferredRange = 540;
    } else if (dist > 260 && dist <= 520 && me.weapon !== 'rifle' && me.weapon !== 'smg') {
      weaponSwitch = Math.random() > 0.4 ? 'rifle' : 'smg';
      mem.preferredRange = weaponSwitch === 'smg' ? 240 : 340;
    }
    mem.weaponTimer = 5.5 + Math.random() * 4.5;
  }

  // Movement target: pickup when low HP/shield
  let moveX = 0;
  let moveY = 0;
  let seekingPickup = false;

  if (me.hp < 55) {
    const meds = [
      ...snap.pickupPads.filter((p) => p.active && p.type === 'medkit'),
      ...snap.loot.filter((l) => l.type === 'medkit'),
    ];
    if (meds.length > 0) {
      meds.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
      const nearest = meds[0];
      if (Math.hypot(nearest.x - me.x, nearest.y - me.y) < 380) {
        const pdx = nearest.x - me.x;
        const pdy = nearest.y - me.y;
        const pd = Math.hypot(pdx, pdy) || 1;
        moveX = pdx / pd;
        moveY = pdy / pd;
        seekingPickup = true;
      }
    }
  }

  if (!seekingPickup) {
    // Strafe perpendicular + maintain preferred range
    const perpX = -dirY * mem.strafeDir;
    const perpY = dirX * mem.strafeDir;
    const rangeErr = dist - mem.preferredRange;

    let forwardWeight = 0;
    if (!canSee) {
      // Flank aggressively around cover
      forwardWeight = 0.55;
    } else if (rangeErr > 75) {
      forwardWeight = 0.65;
    } else if (rangeErr < -65) {
      forwardWeight = -0.65;
    }

    moveX = perpX * 0.9 + dirX * forwardWeight;
    moveY = perpY * 0.9 + dirY * forwardWeight;
  }

  // Gentle wall avoidance so bot doesn't hug edges
  const margin = 95;
  if (me.x < margin) moveX += 0.9;
  if (me.x > ARENA_W - margin) moveX -= 0.9;
  if (me.y < margin) moveY += 0.9;
  if (me.y > ARENA_H - margin) moveY -= 0.9;

  // Avoid standing next to low-HP barrels
  for (let i = 0; i < snap.barrels.length; i++) {
    const b = snap.barrels[i];
    if (b.exploded) continue;
    const bdx = me.x - b.x;
    const bdy = me.y - b.y;
    const bd = Math.hypot(bdx, bdy);
    if (bd < 95 && (b.fuseTimer > 0 || b.hp < b.maxHp)) {
      moveX += (bdx / (bd || 1)) * 1.4;
      moveY += (bdy / (bd || 1)) * 1.4;
    }
  }

  // Check incoming bullets to trigger tactical Dash dodge
  let dash = false;
  if (me.dashCooldown <= 0 && snap.phase === 'fighting') {
    for (let i = 0; i < snap.bullets.length; i++) {
      const b = snap.bullets[i];
      if (b.ownerId === botId) continue;
      const bdx = me.x - b.x;
      const bdy = me.y - b.y;
      const bd = Math.hypot(bdx, bdy);
      if (bd < 165) {
        const bSpeed = Math.hypot(b.vx, b.vy) || 1;
        const dot = (bdx * b.vx + bdy * b.vy) / (bd * bSpeed);
        if (dot > 0.86 && Math.random() < 0.14 * mem.skill) {
          dash = true;
          moveX = -b.vy / bSpeed * mem.strafeDir;
          moveY = b.vx / bSpeed * mem.strafeDir;
          break;
        }
      }
    }
  }

  // Predictive slight lead aiming with smooth angular tracking
  const leadTime = Math.min(0.28, dist / 1400) * mem.skill;
  const targetX = enemy.x + enemy.vx * leadTime;
  const targetY = enemy.y + enemy.vy * leadTime;
  const desiredAim = Math.atan2(targetY - me.y, targetX - me.x);
  const diff = normalizeAngle(desiredAim - me.aim);
  const turnSpeed = (4.5 + mem.skill * 4.5) * dt;
  const nextAim = me.aim + Math.max(-turnSpeed, Math.min(turnSpeed, diff));

  const aimedClose = Math.abs(diff) < 0.24;
  let firing = false;

  if (snap.phase === 'fighting' && canSee && aimedClose) {
    if (me.weapon === 'sniper') {
      mem.sniperWindup += dt;
      if (mem.sniperWindup >= 0.42) {
        firing = true;
        mem.sniperWindup = 0;
      }
    } else {
      mem.sniperWindup = 0;
      firing = true;
    }
  } else {
    mem.sniperWindup = Math.max(0, mem.sniperWindup - dt * 1.5);
  }

  const mLen = Math.hypot(moveX, moveY);
  if (mLen > 0.01) {
    moveX /= mLen;
    moveY /= mLen;
  }

  const ammo = me.ammo[me.weapon];
  const shouldReload = !canSee && ammo < 4 && me.reloadTimer <= 0;

  return {
    moveX,
    moveY,
    aimAngle: nextAim,
    firing,
    dash,
    reload: shouldReload,
    weaponSwitch,
  };
}
