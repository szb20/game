/* TD.Config — game balance, layout, wave definitions. DOM-free. */
(function (global) {
  'use strict';

  const C = {};

  /* ---------- palette (fantasy dusk) ---------- */
  C.COLOR = {
    bg: [0.055, 0.07, 0.12],
    grass: [0.21, 0.40, 0.20],
    grassLight: [0.27, 0.47, 0.24],
    grassDark: [0.15, 0.28, 0.15],
    dirt: [0.39, 0.31, 0.21],
    dirtDark: [0.30, 0.24, 0.17],
    wood: [0.43, 0.30, 0.17],
    woodDark: [0.30, 0.20, 0.12],
    straw: [0.74, 0.57, 0.28],
    stone: [0.46, 0.48, 0.51],
    stoneDark: [0.32, 0.34, 0.38],
    leaf: [0.19, 0.37, 0.15],
    goblinSkin: [0.40, 0.64, 0.28],
    goblinDark: [0.27, 0.46, 0.19],
    wolfFur: [0.42, 0.46, 0.52],
    magicBlue: [0.30, 0.62, 1.0],
    magicPurple: [0.56, 0.36, 0.96],
    fire: [1, 0.55, 0.16],
    gold: [1, 0.80, 0.34],
    cyan: [0.3, 0.62, 1.0],
    magenta: [0.56, 0.36, 0.96],
    orange: [1, 0.55, 0.16],
    green: [0.4, 0.64, 0.28],
    red: [1, 0.25, 0.3],
    white: [1, 1, 1]
  };

  /* ---------- layout ---------- */
  C.MAP_HALF = 18;                 // board spans -18..18
  C.CORE_POS = { x: 0, z: 0 };
  C.CORE_RADIUS = 2.3;
  C.CORE_MAX_HP = 150;
  C.PAD_RADIUS = 1.55;

  // Strategic high-angle camera (isometric-ish TD view).
  C.CAMERA = {
    elevation: 52 * Math.PI / 180,  // radians from the ground plane
    distance: 70,
    fov: 44 * Math.PI / 180,
    targetY: 0.6
  };

  // Tile grid: 12x12 tiles, each 3 world units. Tower placement snaps to tile centers.
  C.TILE = {
    size: 3,
    count: 12,
    get center() {
      const half = (C.TILE.count - 1) * C.TILE.size / 2;
      return (i) => -half + i * C.TILE.size;
    }
  };

  // Recommended sentry tiles (decorative markers only)
  C.PADS = [
    { id: 'a', x: -4.5, z: -10.5, label: '哨位 A' },
    { id: 'b', x: 1.5, z: 10.5, label: '哨位 B' },
    { id: 'c', x: 10.5, z: 4.5, label: '哨位 C' },
    { id: 'd', x: -13.5, z: -4.5, label: '哨位 D' }
  ];

  // Single enemy gate on the west side.
  C.GATES = {
    WEST: { x: -16.5, z: 1.5 }
  };

  // Waypoint path along tile centers (gate -> core). Right-angle turns on the grid.
  C.PATHS = {
    WEST: [
      [-16.5, 1.5], [-7.5, 1.5], [-7.5, -7.5],
      [4.5, -7.5], [4.5, 7.5], [7.5, 7.5],
      [7.5, -1.5], [1.5, -1.5], [0, 0]
    ]
  };

  // Decor that blocks building, listed as occupied tile centers (x, z).
  C.OCCUPIED = [
    // great tree occupies the center 3x3 (handled by minCoreDist too)
    // cottages (2x2 tiles each)
    [-13.5, -13.5], [-10.5, -13.5], [-13.5, -10.5], [-10.5, -10.5],
    [10.5, -13.5], [13.5, -13.5], [10.5, -10.5], [13.5, -10.5],
    [-13.5, 10.5], [-10.5, 10.5], [-13.5, 13.5], [-10.5, 13.5],
    [13.5, 10.5], [16.5, 10.5], [13.5, 13.5], [16.5, 13.5],
    [13.5, -4.5], [16.5, -4.5], [13.5, -1.5], [16.5, -1.5],
    [-16.5, 4.5], [-13.5, 4.5], [-16.5, 7.5], [-13.5, 7.5],
    // well
    [-4.5, 12],
    // corner trees
    [-16.5, -16.5], [16.5, -16.5], [16.5, 16.5], [-16.5, 16.5]
  ];

  /* ---------- grid building rules ---------- */
  C.BUILD = {
    grid: 3,             // tiles are 3 units; placement snaps to tile centers
    minPathDist: 1.5,    // keep clear of the goblin road (half tile)
    minCoreDist: 3.5,    // keep clear of the great tree
    minTowerDist: 1.6,   // one tower per tile
    maxCoord: 16.5       // inside the map boundary
  };

  /* ---------- towers ---------- */
  C.TOWERS = {
    pulse: {
      id: 'pulse',
      name: '箭塔',
      en: 'BOW TOWER',
      desc: '猎手驻守的木制箭楼，箭矢连绵，适合拦截轻装哥布林。',
      cost: 90,
      upgradeCost: 60,
      range: 7,
      damage: 10,
      rate: 1.1,          // shots per second
      projSpeed: 26,
      color: C.COLOR.gold,
      glow: [0.9, 0.75, 0.4],
      splash: 0,
      pierce: 0,
      levelUp: { damage: 0.22, range: 0.1, rate: 0.13 },
      maxLevel: 3
    },
    ion: {
      id: 'ion',
      name: '法师塔',
      en: 'ARCANA TOWER',
      desc: '石砌奥术塔，凝聚魔法晶核，命中后迸发范围奥能，克制哥布林群。',
      cost: 190,
      upgradeCost: 110,
      range: 9,
      damage: 34,
      rate: 0.75,
      projSpeed: 20,
      color: C.COLOR.magicPurple,
      glow: [0.62, 0.4, 1],
      splash: 1.25,
      pierce: 0,
      levelUp: { damage: 0.24, range: 0.1, rate: 0.12 },
      maxLevel: 3
    },
    phase: {
      id: 'phase',
      name: '巨弩塔',
      en: 'BALLISTA TOWER',
      desc: '重装木石弩炮，射程最远、射速最快，弩矢可贯穿多个目标。',
      cost: 300,
      upgradeCost: 160,
      range: 12.5,
      damage: 18,
      rate: 2.6,
      projSpeed: 32,
      color: C.COLOR.fire,
      glow: [1, 0.6, 0.2],
      splash: 0,
      pierce: 2,
      levelUp: { damage: 0.22, range: 0.1, rate: 0.12 },
      maxLevel: 3
    }
  };

  /* ---------- enemies ---------- */
  C.ENEMIES = {
    drone: {
      id: 'drone',
      name: '哥布林喽啰',
      en: 'GOBLIN SCOUT',
      hp: 42,
      speed: 3.4,
      gold: 14,
      coreDamage: 7,
      radius: 0.55,
      color: C.COLOR.goblinSkin,
      glow: [0.55, 0.85, 0.35]
    },
    tank: {
      id: 'tank',
      name: '哥布林勇士',
      en: 'GOBLIN BRUTE',
      hp: 150,
      speed: 1.75,
      gold: 34,
      coreDamage: 18,
      radius: 0.95,
      color: C.COLOR.goblinDark,
      glow: [0.85, 0.62, 0.22]
    },
    agile: {
      id: 'agile',
      name: '哥布林狼骑',
      en: 'WOLF RIDER',
      hp: 60,
      speed: 5.5,
      gold: 18,
      coreDamage: 8,
      radius: 0.5,
      color: C.COLOR.wolfFur,
      glow: [0.95, 0.3, 0.25]
    }
  };

  // per-wave hp/speed scaling
  C.WAVE_SCALE = (wave) => ({
    hp: 1 + 0.35 * (wave - 1),
    speed: 1 + 0.035 * (wave - 1),
    gold: 1 + 0.1 * (wave - 1)
  });

  /* ---------- waves ---------- */
  // gates: NW NE SE SW. each entry: {type, gate}
  C.WAVES = [
    {
      n: 1,
      interval: 0.7,
      bonus: 80,
      spawns: [
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' }
      ]
    },
    {
      n: 2,
      interval: 0.52,
      bonus: 100,
      spawns: [
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' }
      ]
    },
    {
      n: 3,
      interval: 0.44,
      bonus: 120,
      spawns: [
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'tank', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'tank', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }
      ]
    },
    {
      n: 4,
      interval: 0.4,
      bonus: 140,
      spawns: [
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'tank', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'tank', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'tank', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }, { type: 'drone', gate: 'WEST' }
      ]
    },
    {
      n: 5,
      interval: 0.34,
      bonus: 180,
      spawns: [
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'tank', gate: 'WEST' }, { type: 'agile', gate: 'WEST' },
        { type: 'drone', gate: 'WEST' }, { type: 'drone', gate: 'WEST' },
        { type: 'agile', gate: 'WEST' }
      ]
    }
  ];

  C.START_GOLD = 600;
  C.COUNTDOWN = 3;        // seconds before wave 1 / between waves
  C.GAME_SPEED_MAX = 2;

  global.TD = global.TD || {};
  global.TD.Config = C;
  if (typeof module !== 'undefined') module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
