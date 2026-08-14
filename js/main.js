/* GREEN TIDE — boot & render loop. */
(function () {
  'use strict';

  const M = window.TD.Math;
  const C = window.TD.Config;
  const COL = C.COLOR;

  const canvas = document.getElementById('game-canvas');
  const engine = new TD.Engine(canvas);
  const models = new TD.Models(engine);
  const audio = new TD.Audio();
  window.TD.audio = audio;

  const game = new TD.Game();
  const ui = new TD.UI(engine, game);
  // debug hooks for headless QA
  window.__game = game;
  window.__engine = engine;
  window.__ui = ui;

  /* ---------- scene ---------- */
  const station = models.buildVillage();
  const stationOpaque = [], stationAdditive = [];
  for (const p of station.parts) {
    if (p.additive) stationAdditive.push(p);
    else stationOpaque.push(p);
  }

  // generic shock ring meshes cached per color
  const ringMeshes = {};
  function shockRing(color) {
    const key = color.join(',');
    if (!ringMeshes[key]) {
      ringMeshes[key] = models.mesh('shock' + key,
        TD.Geo.ring(1, 0.82, 32, [1, 1, 1], color));
    }
    return ringMeshes[key];
  }

  const rangeMesh = models.mesh('range', TD.Geo.ring(1, 0.96, 48, [1, 1, 1], [0.25, 1, 1]));
  const padSelMesh = models.mesh('padSel', TD.Geo.ring(1, 0.78, 32, [1, 1, 1], [1, 0.9, 0.4]));
  const rangePart = { mesh: rangeMesh, additive: true };
  const padSelPart = { mesh: padSelMesh, additive: true };

  const towerRigs = new Map();
  const enemyRigs = new Map();
  const projMeshes = {};

  function resetEntities() {
    towerRigs.clear();
    enemyRigs.clear();
  }

  ui.onStart = () => {
    game.startGame();
    resetEntities();
    ui.showBattle();
  };

  /* ---------- camera ---------- */
  let camAz = Math.PI / 4;
  let titleCam = true;

  function updateCamera(dt) {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const elev = 34 * Math.PI / 180;
    const d = 46;
    let az = Math.PI / 4;
    if (game.state === 'title') {
      titleCam = true;
      camAz += dt * 0.06;
      az = camAz;
    } else if (titleCam) {
      titleCam = false;
      camAz = Math.PI / 4;
    }
    let ex = d * Math.cos(elev) * Math.sin(az);
    let ey = d * Math.sin(elev);
    let ez = d * Math.cos(elev) * Math.cos(az);
    if (game.shake > 0) {
      const s = game.shake * 0.6;
      ex += (Math.random() - 0.5) * s;
      ey += (Math.random() - 0.5) * s * 0.6;
      ez += (Math.random() - 0.5) * s;
    }
    engine.setCamera({ x: ex, y: ey, z: ez }, { x: 0, y: 0.4, z: 0 }, 42 * Math.PI / 180, aspect);
  }

  /* ---------- entity sync ---------- */
  const frameOpaque = [];
  const frameAdditive = [];

  function pushPart(part, model, opts) {
    part.model = model;
    if (opts) {
      part.emissiveMul = opts.emissiveMul;
      part.alpha = opts.alpha;
      part.colorMul = opts.colorMul;
    }
    (part.additive ? frameAdditive : frameOpaque).push(part);
  }

  function syncStation(time) {
    const an = station.anim;
    // great tree: canopy breathes, golden heart pulses
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.1);
    pushPart(an.coreCanopy, M.compose(0, 3.4, 0, 0, 0, 0,
      1 + pulse * 0.035, 1 + pulse * 0.035, 1 + pulse * 0.035),
      { emissiveMul: 0.75 + pulse * 0.35 });
    pushPart(an.coreGlow, M.compose(0, 2.62 + pulse * 0.07, 0, time * 0.4, 0, 0,
      1 + pulse * 0.16, 1 + pulse * 0.16, 1 + pulse * 0.16),
      { emissiveMul: 0.7 + pulse * 0.8 });
    pushPart(an.coreRing1, M.compose(0, 2.75, 0, time * 0.55, Math.PI / 2, 0, 1, 1, 1),
      { emissiveMul: 0.5 + pulse * 0.5 });
    pushPart(an.coreRing2, M.compose(0, 2.92, 0, -time * 0.42, Math.PI / 2 + 0.5, 0, 1, 1, 1),
      { emissiveMul: 0.38 + pulse * 0.4 });
    // build pad torches (3 flames per pad) + ground halos
    for (let i = 0; i < C.PADS.length; i++) {
      const pad = C.PADS[i];
      const sel = !!(ui.selectedSpot &&
        Math.hypot(ui.selectedSpot.x - pad.x, ui.selectedSpot.z - pad.z) < 1.0);
      for (let k = 0; k < 3; k++) {
        const fl = an.padBeams[i * 3 + k];
        const ph = 0.5 + 0.5 * Math.sin(time * 9 + i * 2.1 + k * 1.3);
        const a = i * Math.PI / 2 + Math.PI / 4 + k * Math.PI * 2 / 3;
        const tx = pad.x + Math.cos(a) * 1.2;
        const tz = pad.z + Math.sin(a) * 1.2;
        pushPart(fl, M.compose(tx, 1.12 + ph * 0.07, tz, 0, 0, 0,
          1 + ph * 0.4, 1 + ph * 0.4, 1 + ph * 0.4),
          { emissiveMul: 0.6 + ph * 0.75 });
      }
      const halo = an.padHalos[i];
      const hp = Math.sin(time * 2.4 + i * 1.7);
      pushPart(halo, M.compose(pad.x, 0.36, pad.z, 0, 0, 0,
        1 + hp * 0.12 + (sel ? 0.2 : 0), 1, 1 + hp * 0.12 + (sel ? 0.2 : 0)),
        { emissiveMul: sel ? 1.3 : 0.5 + hp * 0.4 });
    }
    // gate torches
    const lights = an.gateLights || [];
    for (let i = 0; i < lights.length; i++) {
      for (const l of lights[i]) {
        const ph = 0.5 + 0.5 * Math.sin(time * 8 + i * 2);
        pushPart(l, l.model, { emissiveMul: 0.55 + ph * 0.85 });
      }
    }
    // corner lanterns
    for (const l of an.pylonLights) {
      const ph = 0.5 + 0.5 * Math.sin(time * 5 + l.model[12] * 3);
      pushPart(l, l.model, { emissiveMul: 0.45 + ph * 0.75 });
    }
  }

  function syncTowers(time) {
    // build rigs for new towers
    for (const t of game.towers) {
      if (!towerRigs.has(t.id)) towerRigs.set(t.id, models.buildTower(t.type));
    }
    for (const [id, rig] of towerRigs) {
      const t = game.towers.find(x => x.id === id);
      if (!t) { towerRigs.delete(id); continue; }
      syncTowerRig(t, rig, time);
    }
  }

  function syncTowerRig(t, rig, time) {
    const def = C.TOWERS[t.type];
    const lvl = t.level;
    const scale = 1 + (lvl - 1) * 0.07;
    const em = 1 + (lvl - 1) * 0.3 + t.corePulse * 1.2;
    const x = t.x, z = t.z;
    const yaw = t.yaw;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const recoil = t.recoil;

    if (t.type === 'pulse') {
      // wooden base + stone ring + legs
      pushPart(rig.parts[0], M.compose(x, 0.225, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.34, z, 0, 0, 0, 1, 1, 1));
      for (let i = 2; i < 6; i++) pushPart(rig.parts[i], rig.parts[i].model);
      // rotating platform + rails
      pushPart(rig.anim.yaw, M.compose(x, 1.05, z, yaw, 0, 0, scale, scale, scale));
      rig.anim.rails.forEach((r, i) => {
        const a = yaw + i * Math.PI / 2 + Math.PI / 4;
        pushPart(r, M.compose(x + Math.sin(a) * 0.58, 1.32, z + Math.cos(a) * 0.58,
          a, 0, 0, 1, 1, 1));
      });
      // archer torso + head
      pushPart(rig.parts[11], M.compose(x + sx * 0.06, 1.26, z + cz * 0.06, yaw, 0, 0,
        scale, scale, scale));
      const hp = 1 + Math.sin(time * 5 + t.id) * 0.05;
      pushPart(rig.anim.core, M.compose(x + sx * 0.13, 1.52, z + cz * 0.13, yaw, 0, 0,
        hp * scale, hp * scale, hp * scale),
        { emissiveMul: em });
      // bow arms spread ahead
      rig.anim.barrels.forEach((b, i) => {
        const side = i === 0 ? 1 : -1;
        const armYaw = yaw + side * (Math.PI / 2 - 0.3);
        const bx = x + sx * (0.32 - recoil * 0.2);
        const bz = z + cz * (0.32 - recoil * 0.2);
        const ox = Math.cos(yaw) * side * 0.28;
        const oz = -Math.sin(yaw) * side * 0.28;
        pushPart(b, M.compose(bx + ox, 1.3, bz + oz, armYaw, 0.28, 0,
          scale, scale, scale), { emissiveMul: 0.35 + recoil * 0.3 });
      });
      // bowstring at the limb tips
      pushPart(rig.parts[15], M.compose(x + sx * (0.66 - recoil * 0.3), 1.35, z + cz * (0.66 - recoil * 0.3),
        yaw, 0, 0, 1, 1, 1), { emissiveMul: 0.4 + recoil * 0.5 });
      // nocked arrow pulls back with recoil
      pushPart(rig.anim.arrow,
        M.compose(x + sx * (0.55 - recoil * 0.42), 1.4, z + cz * (0.55 - recoil * 0.42), yaw, 0, 0,
          scale, scale, scale),
        { emissiveMul: 0.75 + recoil * 0.4 });
      // rear lantern
      const lp = 1 + Math.sin(time * 7 + t.id) * 0.12;
      pushPart(rig.anim.lantern, M.compose(x - sx * 0.38, 1.5, z - cz * 0.38, 0, 0, 0,
        lp, lp, lp), { emissiveMul: 0.6 + 0.5 * Math.sin(time * 7 + t.id) });
    } else if (t.type === 'ion') {
      // stone keep + magic ring + body + cap
      pushPart(rig.parts[0], M.compose(x, 0.275, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.38, z, 0, 0, 0,
        1 + Math.sin(time * 3.4 + t.id) * 0.07, 1, 1 + Math.sin(time * 3.4 + t.id) * 0.07),
        { emissiveMul: 0.7 + t.corePulse * 0.7 });
      pushPart(rig.parts[2], M.compose(x, 1.48, z, 0, 0, 0, scale, scale, scale));
      pushPart(rig.parts[3], M.compose(x, 2.5, z, 0, 0, 0, scale, scale, scale));
      // floating crystal slowly turns
      const bob2 = 1 + Math.sin(time * 2.2 + t.id) * 0.04;
      pushPart(rig.anim.yaw, M.compose(x, 2.85 * bob2, z, time * 0.8 + t.id, 0, 0,
        scale * bob2, scale * bob2, scale * bob2),
        { emissiveMul: 0.55 + t.corePulse * 0.6 });
      // tip pulse on recoil
      pushPart(rig.anim.barrel, M.compose(x, 3.25, z, 0, 0, 0,
        scale + recoil * 0.18, scale + recoil * 0.18, scale + recoil * 0.18),
        { emissiveMul: 0.5 + recoil * 0.8 });
      pushPart(rig.anim.muzzle, M.compose(x, 3.28, z, 0, 0, 0,
        scale + t.corePulse * 0.25, scale + t.corePulse * 0.25, scale + t.corePulse * 0.25),
        { emissiveMul: 0.6 + t.corePulse });
      // rune rings on the tower body
      rig.anim.coils.forEach((c, i) => {
        const yy = 1.55 + i * 0.65;
        pushPart(c, M.compose(x, yy, z, time * (i ? -1 : 1) * 0.7, 0, 0,
          scale + Math.sin(time * 6 + i) * 0.06, 1, scale + Math.sin(time * 6 + i) * 0.06),
          { emissiveMul: 0.55 + 0.4 * Math.sin(time * 6 + i * 2) });
      });
      // energy heart visible at the cap
      const cp = 1 + Math.sin(time * 4.2 + t.id) * 0.08 + t.corePulse * 0.2;
      pushPart(rig.anim.core, M.compose(x, 2.78 * bob2, z, 0, 0, 0, cp, cp, cp),
        { emissiveMul: em });
    } else {
      // ballista: stone base + magic ring + wooden frame
      pushPart(rig.parts[0], M.compose(x, 0.3, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.4, z, 0, 0, 0,
        1 + Math.sin(time * 3.8 + t.id) * 0.07, 1, 1 + Math.sin(time * 3.8 + t.id) * 0.07),
        { emissiveMul: 0.7 + t.corePulse * 0.7 });
      const bob = 1 + Math.sin(time * 2.8 + t.id) * 0.05;
      pushPart(rig.anim.yaw, M.compose(x, 1.05 * bob, z, yaw, 0, 0, scale, scale, scale));
      // bow arms spread ahead
      rig.anim.prongs.forEach((p, i) => {
        const side = i === 0 ? 1 : -1;
        const armYaw = yaw + side * (Math.PI / 2 - 0.32);
        const bx = x + sx * 0.5;
        const bz = z + cz * 0.5;
        const ox = Math.cos(yaw) * side * 0.42;
        const oz = -Math.sin(yaw) * side * 0.42;
        pushPart(p, M.compose(bx + ox, 1.05 * bob, bz + oz, armYaw, 0.25, 0,
          scale, scale, scale), { emissiveMul: 0.4 + t.corePulse * 0.4 });
      });
      // string at the limb tips
      pushPart(rig.parts[5], M.compose(x + sx * 0.88, 1.1 * bob, z + cz * 0.88,
        yaw, 0, 0, 1, 1, 1), { emissiveMul: 0.5 + t.corePulse * 0.4 });
      pushPart(rig.anim.orbRing, M.compose(x, 1.05 * bob, z, time * 1.1 + t.id, Math.PI / 2, 0,
        scale * (1 + Math.sin(time * 4) * 0.04), 1, scale * (1 + Math.sin(time * 4) * 0.04)),
        { emissiveMul: 0.6 + t.corePulse * 0.5 });
      const cp = 1 + Math.sin(time * 5.5 + t.id) * 0.08 + t.corePulse * 0.2;
      pushPart(rig.anim.core, M.compose(x, 1.12 * bob, z, 0, 0, 0, cp, cp, cp),
        { emissiveMul: em });
      // bolt drawn back on recoil
      pushPart(rig.anim.bolt, M.compose(x + sx * (0.42 - recoil * 0.42), 1.12 * bob,
        z + cz * (0.42 - recoil * 0.42), yaw, 0, 0, scale, scale, scale),
        { emissiveMul: 0.75 + recoil * 0.4 });
    }
  }

  function syncEnemies() {
    for (const e of game.enemies) {
      if (!enemyRigs.has(e.id)) enemyRigs.set(e.id, models.buildEnemy(e.type));
    }
    for (const [id, rig] of enemyRigs) {
      const e = game.enemies.find(x => x.id === id);
      if (!e) { enemyRigs.delete(id); continue; }
      syncEnemyRig(e, rig);
    }
  }

  function syncEnemyRig(e, rig) {
    const flash = 1 + e.flash * 7;
    const h = e.heading;
    const sx = Math.sin(h), cz = Math.cos(h);
    const x = e.x, z = e.z, y = e.y;

    if (e.type === 'drone') {
      // goblin scout: hunched, red eyes, swinging club
      const wob = Math.sin(e.wob) * 0.12;
      const step = Math.sin(e.wob * 2);
      const armSw = Math.sin(e.wob * 2) * 0.25;
      pushPart(rig.parts[0], M.compose(x, y + 0.38 + wob * 0.4, z, h, 0.22 + Math.sin(e.wob * 0.5) * 0.06, 0, 1, 1, 1),
        { emissiveMul: flash });
      pushPart(rig.parts[1], M.compose(x + sx * 0.26, y + 0.78 + wob, z + cz * 0.26, h, 0, 0, 1, 1, 1),
        { emissiveMul: flash });
      const eo = Math.cos(h) * 0.24, eoz = -Math.sin(h) * 0.24;
      pushPart(rig.parts[2], M.compose(x + eo, y + 0.84 + wob, z + eoz, h, 0, 0.35, 1, 1, 1),
        { emissiveMul: flash });
      pushPart(rig.parts[3], M.compose(x - eo, y + 0.84 + wob, z - eoz, h, 0, -0.35, 1, 1, 1),
        { emissiveMul: flash });
      const ox = Math.cos(h) * 0.36, oz = -Math.sin(h) * 0.36;
      pushPart(rig.parts[4], M.compose(x + ox, y + 0.55 + wob + armSw * 0.1, z + oz,
        h + armSw * 0.4, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[5], M.compose(x - ox, y + 0.55 + wob - armSw * 0.1, z - oz,
        h - armSw * 0.4, 0, 0, 1, 1, 1), { emissiveMul: flash });
      const lp = 0.28;
      pushPart(rig.parts[6], M.compose(x + Math.cos(h) * step * lp, y + 0.15, z - Math.sin(h) * step * lp,
        h, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[7], M.compose(x - Math.cos(h) * step * lp, y + 0.15, z + Math.sin(h) * step * lp,
        h, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.anim.club, M.compose(x + sx * 0.48, y + 0.76 + wob + armSw * 0.12, z + cz * 0.48,
        h, armSw * 0.8, 0, 1, 1, 1), { emissiveMul: flash });
      rig.anim.eyes.forEach((ey, i) => {
        const ex = x + sx * 0.34 + (i === 0 ? eo * 0.5 : -eo * 0.5);
        const ez = z + cz * 0.34 + (i === 0 ? eoz * 0.5 : -eoz * 0.5);
        pushPart(ey, M.compose(ex, y + 0.8 + wob, ez, 0, 0, 0,
          1 + Math.sin(e.wob * 2) * 0.15, 1 + Math.sin(e.wob * 2) * 0.15, 1),
          { emissiveMul: 0.8 + 0.4 * Math.sin(e.wob * 2 + i) });
      });
    } else if (e.type === 'tank') {
      // goblin brute: shield + maul, heavy gait
      const rock = Math.sin(e.wob * 0.8) * 0.04;
      const step = Math.sin(e.wob * 1.5);
      const armSw = Math.sin(e.wob * 1.5) * 0.2;
      pushPart(rig.parts[0], M.compose(x, y + 0.5, z, h, 0, rock, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[1], M.compose(x + sx * 0.42, y + 1.12, z + cz * 0.42, h, 0, 0, 1, 1, 1), { emissiveMul: flash });
      const eo = Math.cos(h) * 0.34, eoz = -Math.sin(h) * 0.34;
      pushPart(rig.parts[2], M.compose(x + eo, y + 1.2, z + eoz, h, 0, 0.35, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[3], M.compose(x - eo, y + 1.2, z - eoz, h, 0, -0.35, 1, 1, 1), { emissiveMul: flash });
      const ox = Math.cos(h) * 0.55, oz = -Math.sin(h) * 0.55;
      pushPart(rig.parts[4], M.compose(x + ox, y + 0.78 + armSw * 0.08, z + oz,
        h + armSw * 0.3, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[5], M.compose(x - ox, y + 0.78 - armSw * 0.08, z - oz,
        h - armSw * 0.3, 0, 0, 1, 1, 1), { emissiveMul: flash });
      const lp = 0.36;
      pushPart(rig.parts[6], M.compose(x + Math.cos(h) * step * lp, y + 0.21, z - Math.sin(h) * step * lp,
        h, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[7], M.compose(x - Math.cos(h) * step * lp, y + 0.21, z + Math.sin(h) * step * lp,
        h, 0, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.anim.shield, M.compose(x - ox, y + 0.82, z - oz, h - Math.PI / 2, 0, 0, 1, 1, 1),
        { emissiveMul: flash });
      pushPart(rig.anim.maul, M.compose(x + sx * 0.62, y + 1.0 + armSw * 0.1, z + cz * 0.62,
        h, -armSw * 0.5, 0, 1, 1, 1), { emissiveMul: flash });
      rig.anim.eyes.forEach((ey, i) => {
        const ex = x + sx * 0.52 + (i === 0 ? eo * 0.55 : -eo * 0.55);
        const ez = z + cz * 0.52 + (i === 0 ? eoz * 0.55 : -eoz * 0.55);
        pushPart(ey, M.compose(ex, y + 1.16, ez, 0, 0, 0, 1, 1, 1),
          { emissiveMul: 0.9 + Math.sin(e.wob) * 0.2 });
      });
    } else {
      // wolf rider: galloping wolf + spear-wielding goblin
      const bob = Math.sin(e.wob) * 0.08;
      const pitch = Math.sin(e.wob * 2) * 0.08;
      const step = Math.sin(e.wob * 2.2);
      pushPart(rig.parts[0], M.compose(x, y + 0.42 + bob, z, h, pitch, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[1], M.compose(x + sx * 0.9, y + 0.58 + bob, z + cz * 0.9, h, 0, 0, 1, 1, 1),
        { emissiveMul: flash });
      const eo = Math.cos(h) * 0.16, eoz = -Math.sin(h) * 0.16;
      pushPart(rig.parts[2], M.compose(x + sx * 0.92 + eo, y + 0.78 + bob, z + cz * 0.92 + eoz,
        h, 0, 0.4, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[3], M.compose(x + sx * 0.92 - eo, y + 0.78 + bob, z + cz * 0.92 - eoz,
        h, 0, -0.4, 1, 1, 1), { emissiveMul: flash });
      for (let i = 0; i < 4; i++) {
        const ph = i % 2 === 0 ? step : -step;
        const side = (i < 2 ? 1 : -1) * 0.24;
        const lx = x + Math.cos(h) * (i % 2 === 0 ? 0.35 : -0.35) * ph + Math.sin(h) * side;
        const lz = z - Math.sin(h) * (i % 2 === 0 ? 0.35 : -0.35) * ph - Math.cos(h) * side;
        pushPart(rig.parts[4 + i], M.compose(lx, y + 0.25, lz, 0, 0, 0, 1, 1, 1), { emissiveMul: flash });
      }
      pushPart(rig.parts[8], M.compose(x - sx * 0.9, y + 0.5 + bob, z - cz * 0.9,
        h, 0.3 + Math.sin(e.wob * 2) * 0.15, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[9], M.compose(x, y + 0.9 + bob, z, h, pitch, 0, 1, 1, 1), { emissiveMul: flash });
      pushPart(rig.parts[10], M.compose(x + sx * 0.1, y + 1.2 + bob, z + cz * 0.1, h, 0, 0, 1, 1, 1),
        { emissiveMul: flash });
      pushPart(rig.anim.spear, M.compose(x + sx * 0.3, y + 1.0 + bob, z + cz * 0.3, h, 0.5, 0, 1, 1, 1),
        { emissiveMul: flash });
      pushPart(rig.parts[12], M.compose(x + sx * 0.85, y + 1.12 + bob, z + cz * 0.85,
        h, 0.5, 0, 1, 1, 1), { emissiveMul: flash });
      rig.anim.eyes.forEach((ey, i) => {
        const ex = x + sx * 1.08 + (i === 0 ? eo : -eo);
        const ez = z + cz * 1.08 + (i === 0 ? eoz : -eoz);
        pushPart(ey, M.compose(ex, y + 0.66 + bob, ez, 0, 0, 0, 1, 1, 1),
          { emissiveMul: 0.9 + Math.sin(e.wob * 2) * 0.2 });
      });
    }
  }

  function syncProjectiles() {
    for (const p of game.projectiles) {
      if (!projMeshes[p.type]) {
        projMeshes[p.type] = models.projectile(p.type, C.TOWERS[p.type].glow);
      }
    }
  }

  function syncShadows() {
    const list = [];
    for (const t of game.towers) {
      list.push({ center: [t.x, 0.02, t.z], size: 1.7, color: [0, 0, 0, 0.42], tex: 2 });
    }
    for (const e of game.enemies) {
      if (e.state !== 'alive') continue;
      const r = C.ENEMIES[e.type].radius * 1.6;
      list.push({ center: [e.x, 0.02, e.z], size: r, color: [0, 0, 0, 0.38], tex: 2 });
    }
    list.push({ center: [0, 0.02, 0], size: 3.1, color: [0, 0, 0, 0.45], tex: 2 });
    return list;
  }

  /* ---------- render ---------- */
  function render(time) {
    frameOpaque.length = 0;
    frameAdditive.length = 0;

    syncStation(time);
    syncTowers(time);
    syncEnemies();
    syncProjectiles();

    // selected tower range ring / build spot marker
    if (ui.selectedTower) {
      const t = ui.selectedTower;
      const stats = game.towerStats(t);
      pushPart(rangePart, M.compose(t.x, 0.1, t.z, 0, 0, 0, stats.range, 1, stats.range),
        { emissiveMul: 1, alpha: 0.5 });
    } else if (ui.selectedSpot) {
      const s = ui.selectedSpot;
      pushPart(padSelPart, M.compose(s.x, 0.12, s.z, 0, 0, 0,
        1.6 + Math.sin(time * 3) * 0.08, 1, 1.6 + Math.sin(time * 3) * 0.08),
        { emissiveMul: 0.9 + Math.sin(time * 3) * 0.3, alpha: 0.75 });
    }

    // shock rings
    for (const r of game.rings) {
      const mesh = shockRing(r.color);
      frameAdditive.push({
        mesh, additive: true,
        model: M.compose(r.x, 0.1, r.z, 0, 0, 0, r.r, 1, r.r),
        emissiveMul: r.alpha,
        alpha: r.alpha
      });
    }

    engine.begin();
    for (const p of stationOpaque) engine.drawLit(p.mesh, p.model, { texture: p.texture });
    for (const p of frameOpaque) engine.drawLit(p.mesh, p.model, {
      emissiveMul: p.emissiveMul, alpha: p.alpha, colorMul: p.colorMul
    });
    for (const p of stationAdditive) engine.drawLit(p.mesh, p.model, {
      additive: true, emissiveMul: p.emissiveMul, alpha: p.alpha
    });
    for (const p of frameAdditive) engine.drawLit(p.mesh, p.model, {
      additive: true, emissiveMul: p.emissiveMul, alpha: p.alpha
    });

    // projectiles (streaks + cores)
    for (const p of game.projectiles) {
      const mesh = projMeshes[p.type].mesh;
      const pr = Math.atan2(p.x - p.prevX, p.z - p.prevZ);
      engine.drawLit(mesh, M.compose(p.x, p.y, p.z, pr, 0, 0, 1, 1, 1),
        { additive: true, emissiveMul: 1.4 });
      const tail = [
        p.prevX, p.prevY, p.prevZ,
        p.x, p.y, p.z
      ];
      const col = [p.color[0], p.color[1], p.color[2], p.color[0], p.color[1], p.color[2]];
      engine.drawLines(tail, col, 0.75, true);
    }

    // particles + shadows
    const parts = [];
    for (const p of game.particles) {
      parts.push({
        center: p.center,
        size: M.lerp(p.size, p.sizeEnd, 1 - p.life / p.maxLife),
        color: [p.color[0], p.color[1], p.color[2], p.alpha * (p.life / p.maxLife)],
        tex: p.tex === undefined ? 0 : p.tex
      });
    }
    parts.push(...syncShadows());
    engine.drawParticles(parts);
  }

  /* ---------- loop ---------- */
  let last = performance.now();
  let prevState = game.state;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    game.update(dt);
    ui.frame();
    updateCamera(dt);
    render(game.time);

    // state transitions for end screens
    if (game.state !== prevState) {
      if (game.state === 'victory' || game.state === 'defeat') {
        ui.showEnd(game.state === 'victory', game.getStats());
      }
      prevState = game.state;
    }

    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function resize() {
    engine.resize();
  }
  window.addEventListener('resize', resize);
  resize();
  ui.showTitle();

  // demo mode: auto-start with a full tower loadout (used for visual QA)
  const params = new URLSearchParams(location.search);
  if (params.get('demo')) {
    audio.init();
    game.startGame();
    resetEntities();
    ui.showBattle();
    const loadout = (params.get('towers') || 'phase,ion,pulse,pulse').split(',');
    loadout.forEach((t, i) => {
      const p = C.PADS[i % C.PADS.length];
      game.tryBuild(p.x, p.z, t);
    });
    game.skipCountdown();
    game.toast('info', '演示模式：自动部署完成，观测防御阵列');
  }

  requestAnimationFrame(frame);
})();
