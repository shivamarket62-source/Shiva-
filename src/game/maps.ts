import { ARENA_H, ARENA_W, MapDefinition, MapId } from './types';

const WALL_T = 26;

function perimeterWalls() {
  return [
    { id: 'wall-top', x: 0, y: 0, w: ARENA_W, h: WALL_T, kind: 'wall' as const, destructible: false },
    { id: 'wall-bot', x: 0, y: ARENA_H - WALL_T, w: ARENA_W, h: WALL_T, kind: 'wall' as const, destructible: false },
    { id: 'wall-left', x: 0, y: WALL_T, w: WALL_T, h: ARENA_H - WALL_T * 2, kind: 'wall' as const, destructible: false },
    { id: 'wall-right', x: ARENA_W - WALL_T, y: WALL_T, w: WALL_T, h: ARENA_H - WALL_T * 2, kind: 'wall' as const, destructible: false },
  ];
}

export const MAPS: Record<MapId, MapDefinition> = {
  courtyard: {
    id: 'courtyard',
    name: 'Sunlit Courtyard',
    theme: 'sandstone',
    description: 'Balanced pillars, timber crates, central fountain cover.',
    spawns: [
      { x: 130, y: ARENA_H / 2, aim: 0 },
      { x: ARENA_W - 130, y: ARENA_H / 2, aim: Math.PI },
    ],
    obstacles: [
      ...perimeterWalls(),
      // Central sandstone fountain pillar
      { id: 'cy-center', x: ARENA_W / 2 - 58, y: ARENA_H / 2 - 58, w: 116, h: 116, kind: 'pillar', destructible: false },
      // Symmetrical flanking L-walls
      { id: 'cy-nw', x: 280, y: 145, w: 120, h: 34, kind: 'wall', destructible: false },
      { id: 'cy-nw2', x: 280, y: 179, w: 34, h: 86, kind: 'wall', destructible: false },
      { id: 'cy-sw', x: 280, y: ARENA_H - 179, w: 120, h: 34, kind: 'wall', destructible: false },
      { id: 'cy-sw2', x: 280, y: ARENA_H - 265, w: 34, h: 86, kind: 'wall', destructible: false },
      { id: 'cy-ne', x: ARENA_W - 400, y: 145, w: 120, h: 34, kind: 'wall', destructible: false },
      { id: 'cy-ne2', x: ARENA_W - 314, y: 179, w: 34, h: 86, kind: 'wall', destructible: false },
      { id: 'cy-se', x: ARENA_W - 400, y: ARENA_H - 179, w: 120, h: 34, kind: 'wall', destructible: false },
      { id: 'cy-se2', x: ARENA_W - 314, y: ARENA_H - 265, w: 34, h: 86, kind: 'wall', destructible: false },
      // Destructible timber crates
      { id: 'cy-c1', x: 465, y: 215, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'cy-c2', x: 465, y: ARENA_H - 265, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'cy-c3', x: ARENA_W - 515, y: 215, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'cy-c4', x: ARENA_W - 515, y: ARENA_H - 265, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'cy-c5', x: 215, y: ARENA_H / 2 - 26, w: 46, h: 52, kind: 'crate', destructible: true },
      { id: 'cy-c6', x: ARENA_W - 261, y: ARENA_H / 2 - 26, w: 46, h: 52, kind: 'crate', destructible: true },
    ],
    barrels: [
      { id: 'cy-b1', x: 430, y: ARENA_H / 2 },
      { id: 'cy-b2', x: ARENA_W - 430, y: ARENA_H / 2 },
      { id: 'cy-b3', x: ARENA_W / 2, y: 125 },
      { id: 'cy-b4', x: ARENA_W / 2, y: ARENA_H - 125 },
    ],
    pickupPads: [
      { id: 'cy-p1', x: ARENA_W / 2, y: 195, type: 'medkit' },
      { id: 'cy-p2', x: ARENA_W / 2, y: ARENA_H - 195, type: 'shield' },
    ],
  },
  depot: {
    id: 'depot',
    name: 'Cargo Depot',
    theme: 'industrial',
    description: 'Steel shipping lanes with explosive barrel choke points.',
    spawns: [
      { x: 120, y: 150, aim: 0.25 },
      { x: ARENA_W - 120, y: ARENA_H - 150, aim: Math.PI + 0.25 },
    ],
    obstacles: [
      ...perimeterWalls(),
      // Steel cargo containers
      { id: 'dp-1', x: 230, y: 110, w: 180, h: 58, kind: 'container', destructible: false, colorHint: '#3b5978' },
      { id: 'dp-2', x: ARENA_W - 410, y: ARENA_H - 168, w: 180, h: 58, kind: 'container', destructible: false, colorHint: '#7b4338' },
      { id: 'dp-3', x: 260, y: 425, w: 64, h: 170, kind: 'container', destructible: false, colorHint: '#54624c' },
      { id: 'dp-4', x: ARENA_W - 324, y: 125, w: 64, h: 170, kind: 'container', destructible: false, colorHint: '#54624c' },
      { id: 'dp-5', x: ARENA_W / 2 - 90, y: ARENA_H / 2 - 28, w: 180, h: 56, kind: 'container', destructible: false, colorHint: '#6c6256' },
      // Timber supply crates
      { id: 'dp-c1', x: 470, y: 190, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'dp-c2', x: 526, y: 190, w: 46, h: 46, kind: 'crate', destructible: true },
      { id: 'dp-c3', x: ARENA_W - 520, y: ARENA_H - 240, w: 50, h: 50, kind: 'crate', destructible: true },
      { id: 'dp-c4', x: ARENA_W - 572, y: ARENA_H - 236, w: 46, h: 46, kind: 'crate', destructible: true },
      { id: 'dp-c5', x: 140, y: ARENA_H / 2 - 24, w: 48, h: 48, kind: 'crate', destructible: true },
      { id: 'dp-c6', x: ARENA_W - 188, y: ARENA_H / 2 - 24, w: 48, h: 48, kind: 'crate', destructible: true },
    ],
    barrels: [
      { id: 'dp-b1', x: 440, y: ARENA_H / 2 },
      { id: 'dp-b2', x: ARENA_W - 440, y: ARENA_H / 2 },
      { id: 'dp-b3', x: 465, y: 515 },
      { id: 'dp-b4', x: ARENA_W - 465, y: 205 },
      { id: 'dp-b5', x: ARENA_W / 2, y: 120 },
      { id: 'dp-b6', x: ARENA_W / 2, y: ARENA_H - 120 },
    ],
    pickupPads: [
      { id: 'dp-p1', x: ARENA_W / 2, y: 230, type: 'shield' },
      { id: 'dp-p2', x: ARENA_W / 2, y: ARENA_H - 230, type: 'medkit' },
      { id: 'dp-p3', x: ARENA_W / 2 - 235, y: 130, type: 'speed' },
      { id: 'dp-p4', x: ARENA_W / 2 + 235, y: ARENA_H - 130, type: 'speed' },
    ],
  },
  crossroads: {
    id: 'crossroads',
    name: 'Crossroads Plaza',
    theme: 'slate',
    description: 'Long sniper lanes split by four symmetrical stone shields.',
    spawns: [
      { x: 125, y: ARENA_H / 2, aim: 0 },
      { x: ARENA_W - 125, y: ARENA_H / 2, aim: Math.PI },
    ],
    obstacles: [
      ...perimeterWalls(),
      // Four quadrant concrete shields
      { id: 'cr-1', x: 350, y: 175, w: 96, h: 42, kind: 'pillar', destructible: false },
      { id: 'cr-2', x: ARENA_W - 446, y: 175, w: 96, h: 42, kind: 'pillar', destructible: false },
      { id: 'cr-3', x: 350, y: ARENA_H - 217, w: 96, h: 42, kind: 'pillar', destructible: false },
      { id: 'cr-4', x: ARENA_W - 446, y: ARENA_H - 217, w: 96, h: 42, kind: 'pillar', destructible: false },
      // Mid narrow blockers
      { id: 'cr-m1', x: ARENA_W / 2 - 22, y: 150, w: 44, h: 110, kind: 'wall', destructible: false },
      { id: 'cr-m2', x: ARENA_W / 2 - 22, y: ARENA_H - 260, w: 44, h: 110, kind: 'wall', destructible: false },
      // Corner crate clusters
      { id: 'cr-c1', x: 225, y: 290, w: 48, h: 48, kind: 'crate', destructible: true },
      { id: 'cr-c2', x: 225, y: ARENA_H - 338, w: 48, h: 48, kind: 'crate', destructible: true },
      { id: 'cr-c3', x: ARENA_W - 273, y: 290, w: 48, h: 48, kind: 'crate', destructible: true },
      { id: 'cr-c4', x: ARENA_W - 273, y: ARENA_H - 338, w: 48, h: 48, kind: 'crate', destructible: true },
      { id: 'cr-c5', x: ARENA_W / 2 - 26, y: ARENA_H / 2 - 26, w: 52, h: 52, kind: 'crate', destructible: true },
    ],
    barrels: [
      { id: 'cr-b1', x: 525, y: 280 },
      { id: 'cr-b2', x: ARENA_W - 525, y: 280 },
      { id: 'cr-b3', x: 525, y: ARENA_H - 280 },
      { id: 'cr-b4', x: ARENA_W - 525, y: ARENA_H - 280 },
    ],
    pickupPads: [
      { id: 'cr-p1', x: ARENA_W / 2, y: 88, type: 'speed' },
      { id: 'cr-p2', x: ARENA_W / 2, y: ARENA_H - 88, type: 'medkit' },
      { id: 'cr-p3', x: ARENA_W / 2 - 140, y: ARENA_H / 2, type: 'shield' },
      { id: 'cr-p4', x: ARENA_W / 2 + 140, y: ARENA_H / 2, type: 'shield' },
    ],
  },
};

export const MAP_LIST: MapDefinition[] = [MAPS.courtyard, MAPS.depot, MAPS.crossroads];
