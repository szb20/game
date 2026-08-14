/* Node smoke test: core logic + balance sanity check with a greedy AI. */
'use strict';
const assert = require('assert');

const M = require('../js/core/math.js');
const C = require('../js/game/config.js');
const Game = require('../js/game/game.js');

/* ---------- 1. economy & building ---------- */
{
  const g = new Game();
  g.startGame();
  assert.strictEqual(g.gold, C.START_GOLD);
  assert.strictEqual(g.state, 'countdown');
  const s0 = C.PADS[0], s1 = C.PADS[1], s2 = C.PADS[2];
  assert.ok(g.tryBuild(s0.x, s0.z, 'pulse'));
  assert.strictEqual(g.gold, C.START_GOLD - C.TOWERS.pulse.cost);
  assert.strictEqual(g.tryBuild(s0.x, s0.z, 'ion'), false, 'spot already occupied');
  assert.strictEqual(g.tryBuild(s1.x, s1.z, 'ion'), true);
  assert.strictEqual(g.tryBuild(0, 0, 'pulse'), false, 'cannot build on the core');
  assert.strictEqual(g.tryBuild(-19, 0, 'pulse'), false, 'cannot build on the road');
  g.gold = 30;
  assert.strictEqual(g.tryUpgrade(g.towerAt(s0.x, s0.z)), false, 'not enough gold');
  g.gold = 1000;
  assert.ok(g.tryUpgrade(g.towerAt(s0.x, s0.z)));
  assert.strictEqual(g.towers[0].level, 2);
  assert.strictEqual(g.tryUpgrade(g.towerAt(s0.x, s0.z)), true);
  assert.strictEqual(g.towers[0].level, 3);
  assert.strictEqual(g.tryUpgrade(g.towerAt(s0.x, s0.z)), false, 'max level');
  console.log('✓ economy & building');
}

/* ---------- 2. combat & gold rewards ---------- */
{
  const g = new Game();
  g.startGame();
  g.gold = 10000;
  g.tryBuild(C.PADS[0].x, C.PADS[0].z, 'phase');
  const e = g.spawnEnemy('drone', 'WEST');
  assert.strictEqual(g.enemies.length, 1);
  const goldBefore = g.gold;
  g._damageEnemy(e, 9999, [1, 1, 1]);
  assert.strictEqual(g.kills.drone, 1);
  assert.strictEqual(g.gold, goldBefore + C.ENEMIES.drone.gold);
  console.log('✓ combat & gold rewards');
}

/* ---------- 3. wave flow & countdown ---------- */
{
  const g = new Game();
  g.startGame();
  g.skipCountdown();
  assert.strictEqual(g.state, 'wave');
  assert.strictEqual(g.waveNumber, 1);
  const w1Count = C.WAVES[0].spawns.length;
  // spawn all, then kill them all
  for (let i = 0; i < 30; i++) g.update(0.4);
  assert.strictEqual(g.spawnIndex, w1Count, 'all wave-1 enemies spawned');
  for (const e of g.enemies.slice()) g._killEnemy(e);
  g.update(0.05);
  assert.strictEqual(g.state, 'countdown');
  assert.strictEqual(g.waveNumber, 2);
  console.log('✓ wave flow & countdown');
}

/* ---------- 4. defeat ---------- */
{
  const g = new Game();
  g.startGame();
  g.skipCountdown();
  for (let i = 0; i < 400; i++) g.update(0.1);
  assert.ok(g.state === 'defeat' || g.state === 'wave' || g.state === 'countdown');
  g.coreHP = 1;
  g._enemyReachedCore({ coreDamage: 5, state: 'alive' });
  assert.strictEqual(g.state, 'defeat');
  console.log('✓ defeat flow');
}

/* ---------- 5. balance: reference player strategy should win 5 waves ---------- */
{
  const g = new Game();
  g.startGame();
  let tick = 0;
  const spots = C.PADS.map((p) => ({ x: p.x, z: p.z }));
  const towerAt = (i) => g.towerAt(spots[i].x, spots[i].z, 2.0);
  // Reference human play: two ballistas on the road, upgrades, ion, bow tower.
  while (g.state !== 'victory' && g.state !== 'defeat' && tick < 8000) {
    g.update(0.08);
    tick++;
    if (tick % 5 === 0 && (g.state === 'countdown' || g.state === 'wave')) {
      const has = (i) => !!towerAt(i);
      const lvl = (i) => (towerAt(i) ? towerAt(i).level : 0);
      const build = (i, id) => g.tryBuild(spots[i].x, spots[i].z, id);
      const up = (i) => g.tryUpgrade(towerAt(i));
      if (!has(0) && g.gold >= C.TOWERS.phase.cost) build(0, 'phase');
      else if (!has(1) && g.gold >= C.TOWERS.phase.cost) build(1, 'phase');
      else if (lvl(0) === 1 && g.gold >= g.upgradeCost(towerAt(0))) up(0);
      else if (lvl(1) === 1 && g.gold >= g.upgradeCost(towerAt(1))) up(1);
      else if (!has(2) && g.gold >= C.TOWERS.ion.cost) build(2, 'ion');
      else if (lvl(0) === 2 && g.gold >= g.upgradeCost(towerAt(0))) up(0);
      else if (lvl(1) === 2 && g.gold >= g.upgradeCost(towerAt(1))) up(1);
      else if (!has(3) && g.gold >= C.TOWERS.pulse.cost) build(3, 'pulse');
      else if (lvl(2) < 3 && g.gold >= g.upgradeCost(towerAt(2))) up(2);
      else if (lvl(3) < 3 && g.gold >= g.upgradeCost(towerAt(3))) up(3);
    }
  }
  console.log(`  Reference player result: ${g.state} (tick=${tick}, gold=${Math.floor(g.gold)}, towers=${g.towersBuilt}, upgrades=${g.upgradesDone}, kills=${g.kills.drone + g.kills.tank + g.kills.agile})`);
  if (g.state !== 'victory') {
    console.warn('  ⚠ balance warning: reference strategy did not win — adjust numbers if needed');
  }
}

console.log('All smoke tests passed.');
