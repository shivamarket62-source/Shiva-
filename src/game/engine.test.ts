import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GameEngine,
  hasLineOfSight,
  resolveCircleRect,
  segmentCircleHit,
  segmentRectHit,
} from './engine';
import { createBotMemory, computeBotInput } from './ai';
import { EMPTY_INPUT, ROUNDS_TO_WIN, WEAPONS } from './types';

test('resolveCircleRect pushes player cleanly outside obstacle', () => {
  const res = resolveCircleRect(105, 105, 18, { x: 100, y: 100, w: 80, h: 80 });
  assert.equal(res.collided, true);
  assert.ok(res.y <= 82.001 || res.x <= 82.001, 'player must be pushed outside wall');
});

test('segmentRectHit detects bullet hitting cover wall with normal', () => {
  const hit = segmentRectHit(0, 50, 200, 50, { x: 100, y: 20, w: 40, h: 60 });
  assert.ok(hit !== null);
  assert.equal(Math.round(hit.x), 100);
  assert.equal(hit.nx, -1);
  assert.equal(hit.ny, 0);
});

test('segmentCircleHit detects player hit along swept bullet segment', () => {
  const hit = segmentCircleHit(0, 100, 300, 100, 150, 105, 18);
  assert.ok(hit !== null);
  assert.ok(hit.x > 130 && hit.x < 140);
});

test('direct rifle shots damage opponent and win round at 0 HP', () => {
  const engine = new GameEngine({ mapId: 'crossroads', mode: 'solo', skipCountdown: true });
  // Place both fighters in clear open corridor facing each other
  engine.players[0].x = 200;
  engine.players[0].y = 110;
  engine.players[0].aim = 0;
  engine.players[1].x = 340;
  engine.players[1].y = 110;
  engine.players[1].aim = Math.PI;

  assert.equal(hasLineOfSight(200, 110, 340, 110, engine.obstacles), true);

  let hitCount = 0;
  for (let i = 0; i < 200 && engine.phase === 'fighting'; i++) {
    engine.step(1 / 60, [
      { ...EMPTY_INPUT, aimAngle: 0, firing: true },
      { ...EMPTY_INPUT, aimAngle: Math.PI, firing: false },
    ]);
    const evs = engine.consumeEvents();
    hitCount += evs.filter((e) => e.type === 'hit').length;
  }

  assert.ok(hitCount >= 5, `expected multiple hits, got ${hitCount}`);
  assert.equal(engine.players[1].alive, false);
  assert.equal(engine.phase, 'round_end');
  assert.equal(engine.roundWinner, 0);
  assert.equal(engine.players[0].roundsWon, 1);
});

test('match transitions to match_end when a player reaches ROUNDS_TO_WIN', () => {
  const engine = new GameEngine({ mapId: 'courtyard', mode: 'local', skipCountdown: true });
  engine.players[0].roundsWon = ROUNDS_TO_WIN - 1;
  engine.players[0].x = 180;
  engine.players[0].y = 85;
  engine.players[1].x = 250;
  engine.players[1].y = 85;
  engine.players[1].hp = 10;

  for (let i = 0; i < 30 && engine.phase === 'fighting'; i++) {
    engine.step(1 / 60, [
      { ...EMPTY_INPUT, aimAngle: 0, firing: true, weaponSwitch: 'sniper' },
      { ...EMPTY_INPUT },
    ]);
  }

  assert.equal(engine.phase, 'match_end');
  assert.equal(engine.matchWinner, 0);
  assert.equal(engine.players[0].roundsWon, ROUNDS_TO_WIN);
});

test('explosive barrels chain-react and damage nearby players', () => {
  const engine = new GameEngine({ mapId: 'courtyard', mode: 'solo', skipCountdown: true });
  const b0 = engine.barrels[0];
  engine.barrels[1].x = b0.x + 80;
  engine.barrels[1].y = b0.y;
  engine.players[1].x = b0.x + 40;
  engine.players[1].y = b0.y;
  const startHp = engine.players[1].hp;

  engine.explodeBarrel(b0, 0);
  assert.equal(b0.exploded, true);
  assert.ok(engine.players[1].hp < startHp, 'barrel explosion must damage nearby player');
  assert.ok(engine.barrels[1].fuseTimer > 0, 'nearby barrel must prime chain fuse');

  // Tick forward past fuse timer and hitstop
  for (let i = 0; i < 30; i++) {
    engine.step(1 / 60, [EMPTY_INPUT, EMPTY_INPUT]);
  }
  assert.equal(engine.barrels[1].exploded, true, 'chained barrel must explode');
});

test('bot AI moves and fires when enemy is in clear line of sight', () => {
  const engine = new GameEngine({ mapId: 'crossroads', mode: 'solo', skipCountdown: true });
  engine.players[0].x = 200;
  engine.players[0].y = 110;
  engine.players[1].x = 460;
  engine.players[1].y = 110;
  engine.players[1].aim = Math.PI;
  const mem = createBotMemory(0.95);
  let sawFire = false;

  for (let i = 0; i < 40; i++) {
    const inp = computeBotInput(engine.getSnapshot(), 1, mem, 1 / 60);
    if (inp.firing) sawFire = true;
    engine.step(1 / 60, [EMPTY_INPUT, inp]);
  }
  assert.equal(sawFire, true, 'bot should fire when target is directly visible');
  assert.ok(engine.players[1].shotsFired >= 1);
  assert.ok(WEAPONS.rifle.damage > 0);
});
