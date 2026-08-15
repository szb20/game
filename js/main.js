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
  const shadowMesh = models.mesh('shadowQuad', TD.Geo.plane(1, 1, [1, 1, 1], [0, 0, 0]));
  const tileOkMesh = models.mesh('tileOk', TD.Geo.box(3, 0.06, 3, [1, 1, 1], [0.22, 0.85, 0.4]));
  const tileBadMesh = models.mesh('tileBad', TD.Geo.box(3, 0.06, 3, [1, 1, 1], [1, 0.28, 0.28]));
  const rangePart = { mesh: rangeMesh, additive: true };
  const padSelPart = { mesh: padSelMesh, additive: true };
  const tileOkPart = { mesh: tileOkMesh, additive: true };
  const tileBadPart = { mesh: tileBadMesh, additive: true };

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
    const elev = C.CAMERA.elevation;
    const d = C.CAMERA.distance;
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
    engine.setCamera(
      { x: ex, y: ey, z: ez },
      { x: 0, y: C.CAMERA.targetY, z: 0 },
      C.CAMERA.fov,
      aspect
    );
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
    // gate torches
    const lights = an.gateLights || [];
    for (let i = 0; i < lights.length; i++) {
      for (const l of lights[i]) {
        const ph = 0.5 + 0.5 * Math.sin(time * 8 + i * 2);
        pushPart(l, l.model, { emissiveMul: 0.55 + ph * 0.85 });
      }
    }
    // corner lanterns
    for (let i = 0; i < an.pylonLights.length; i++) {
      const l = an.pylonLights[i];
      const ph = 0.5 + 0.5 * Math.sin(time * 5 + (l.seed || i) * 2.7);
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
    const scale = 1 + (lvl - 1) * 0.06;
    const em = 0.7 + (lvl - 1) * 0.25 + t.corePulse * 0.8;
    const x = t.x, z = t.z;
    const yaw = t.yaw;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const recoil = t.recoil;

    if (t.type === 'pulse') {
      // wooden base + stone ring + legs
      pushPart(rig.parts[0], M.compose(x, 0.14, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.2, z, 0, 0, 0, 1, 1, 1));
      for (let i = 2; i < 6; i++) pushPart(rig.parts[i], rig.parts[i].model);
      // rotating platform + rails
      pushPart(rig.anim.yaw, M.compose(x, 0.58, z, yaw, 0, 0, scale, scale, scale));
      rig.anim.rails.forEach((r, i) => {
        const a = yaw + i * Math.PI / 2 + Math.PI / 4;
        pushPart(r, M.compose(x + Math.sin(a) * 0.32, 0.75, z + Math.cos(a) * 0.32,
          a, 0, 0, 1, 1, 1));
      });
      // archer torso + head
      pushPart(rig.parts[11], M.compose(x + sx * 0.04, 0.72, z + cz * 0.04, yaw, 0, 0,
        scale, scale, scale));
      pushPart(rig.anim.core, M.compose(x + sx * 0.07, 0.88, z + cz * 0.07, yaw, 0, 0,
        scale, scale, scale), { emissiveMul: 0.4 + t.corePulse * 0.3 });
      // bow arms spread ahead
      rig.anim.barrels.forEach((b, i) => {
        const side = i === 0 ? 1 : -1;
        const armYaw = yaw + side * (Math.PI / 2 - 0.3);
        const bx = x + sx * (0.18 - recoil * 0.12);
        const bz = z + cz * (0.18 - recoil * 0.12);
        const ox = Math.cos(yaw) * side * 0.16;
        const oz = -Math.sin(yaw) * side * 0.16;
        pushPart(b, M.compose(bx + ox, 0.74, bz + oz, armYaw, 0.28, 0,
          scale, scale, scale), { emissiveMul: 0.3 });
      });
      // bowstring at the limb tips
      pushPart(rig.parts[15], M.compose(x + sx * (0.37 - recoil * 0.2), 0.77, z + cz * (0.37 - recoil * 0.2),
        yaw, 0, 0, 1, 1, 1), { emissiveMul: 0.35 + recoil * 0.25 });
      // nocked arrow pulls back with recoil
      pushPart(rig.anim.arrow,
        M.compose(x + sx * (0.3 - recoil * 0.24), 0.8, z + cz * (0.3 - recoil * 0.24), yaw, 0, 0,
          scale, scale, scale),
        { emissiveMul: 0.5 + recoil * 0.3 });
      // rear lantern
      const lp = 1 + Math.sin(time * 7 + t.id) * 0.15;
      pushPart(rig.anim.lantern, M.compose(x - sx * 0.2, 0.82, z - cz * 0.2, 0, 0, 0,
        lp, lp, lp), { emissiveMul: 0.4 + 0.3 * Math.sin(time * 7 + t.id) });
    } else if (t.type === 'ion') {
      // stone keep + magic ring + body + cap
      pushPart(rig.parts[0], M.compose(x, 0.15, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.22, z, 0, 0, 0,
        1 + Math.sin(time * 3.4 + t.id) * 0.06, 1, 1 + Math.sin(time * 3.4 + t.id) * 0.06),
        { emissiveMul: 0.5 + t.corePulse * 0.45 });
      pushPart(rig.parts[2], M.compose(x, 0.78, z, 0, 0, 0, scale, scale, scale));
      pushPart(rig.parts[3], M.compose(x, 1.32, z, 0, 0, 0, scale, scale, scale));
      // floating crystal slowly turns
      pushPart(rig.anim.yaw, M.compose(x, 1.68, z, 0, 0, 0, scale, scale, scale),
        { emissiveMul: 0.45 + t.corePulse * 0.35 });
      // tip pulse on recoil
      pushPart(rig.anim.barrel, M.compose(x, 1.95, z, 0, 0, 0,
        scale + recoil * 0.18, scale + recoil * 0.18, scale + recoil * 0.18),
        { emissiveMul: 0.4 + recoil * 0.5 });
      // rune rings on the tower body
      rig.anim.coils.forEach((c, i) => {
        const yy = 0.82 + i * 0.34;
        pushPart(c, M.compose(x, yy, z, time * (i ? -1 : 1) * 0.7, 0, 0,
          scale + Math.sin(time * 6 + i) * 0.05, 1, scale + Math.sin(time * 6 + i) * 0.05),
          { emissiveMul: 0.35 + 0.25 * Math.sin(time * 6 + i * 2) });
      });
      // energy heart visible at the cap
      const cp = 1 + t.corePulse * 0.12;
      pushPart(rig.anim.core, M.compose(x, 1.68, z, 0, 0, 0, cp, cp, cp),
        { emissiveMul: 0.5 + t.corePulse * 0.3 });
    } else {
      // ballista: stone base + magic ring + wooden frame
      pushPart(rig.parts[0], M.compose(x, 0.16, z, 0, 0, 0, 1, 1, 1));
      pushPart(rig.parts[1], M.compose(x, 0.23, z, 0, 0, 0,
        1 + Math.sin(time * 3.8 + t.id) * 0.06, 1, 1 + Math.sin(time * 3.8 + t.id) * 0.06),
        { emissiveMul: 0.5 + t.corePulse * 0.45 });
      pushPart(rig.anim.yaw, M.compose(x, 0.58, z, yaw, 0, 0, scale, scale, scale));
      // bow arms spread ahead
      rig.anim.prongs.forEach((p, i) => {
        const side = i === 0 ? 1 : -1;
        const armYaw = yaw + side * (Math.PI / 2 - 0.32);
        const bx = x + sx * 0.28;
        const bz = z + cz * 0.28;
        const ox = Math.cos(yaw) * side * 0.24;
        const oz = -Math.sin(yaw) * side * 0.24;
        pushPart(p, M.compose(bx + ox, 0.6, bz + oz, armYaw, 0.25, 0,
          scale, scale, scale), { emissiveMul: 0.3 });
      });
      // string at the limb tips
      pushPart(rig.parts[5], M.compose(x + sx * 0.5, 0.64, z + cz * 0.5,
        yaw, 0, 0, 1, 1, 1), { emissiveMul: 0.35 + t.corePulse * 0.3 });
      const cp = 1 + t.corePulse * 0.1;
      pushPart(rig.anim.core, M.compose(x, 0.62, z, 0, 0, 0, cp, cp, cp),
        { emissiveMul: 0.5 + t.corePulse * 0.25 });
      // bolt drawn back on recoil
      pushPart(rig.anim.bolt, M.compose(x + sx * (0.24 - recoil * 0.24), 0.62,
        z + cz * (0.24 - recoil * 0.24), yaw, 0, 0, scale, scale, scale),
        { emissiveMul: 0.45 + recoil * 0.3 });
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
    const s = rig.bodySize || 0.8;
    const half = s / 2;
    const bob = Math.sin(e.wob * 2) * 0.045;

    // body cube sits on the ground and faces the direction of travel
    pushPart(rig.parts[0], M.compose(x, y + bob, z, h, 0, 0, 1, 1, 1),
      { emissiveMul: flash });
    // small glowing eye on the front face
    pushPart(rig.parts[1],
      M.compose(x + sx * (half + 0.02), y + bob, z + cz * (half + 0.02), h, 0, 0, 1, 1, 1),
      { emissiveMul: 0.9 + 0.3 * Math.sin(e.wob * 4) });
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
    // flat ground quads with a radial-gradient shadow texture (soft falloff)
    const add = (x, z, r, alpha) => {
      if (r <= 0.01) return;
      list.push({ x, z, r, alpha });
    };
    for (const t of game.towers) add(t.x, t.z, 1.55, 0.5);
    for (const e of game.enemies) {
      if (e.state !== 'alive') continue;
      const r = C.ENEMIES[e.type].radius * 1.25;
      add(e.x, e.z, r, 0.42);
    }
    add(0, 0, 3.1, 0.55);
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
      pushPart(tileOkPart, M.compose(s.x, 0.08, s.z, 0, 0, 0, 1, 1, 1),
        { emissiveMul: 0.8, alpha: 0.5 });
    }
    // hover tile highlight
    if (ui.hoverTile && !ui.selectedTower &&
        (!ui.selectedSpot || ui.hoverTile.x !== ui.selectedSpot.x || ui.hoverTile.z !== ui.selectedSpot.z)) {
      const h = ui.hoverTile;
      pushPart(h.ok ? tileOkPart : tileBadPart, M.compose(h.x, 0.06, h.z, 0, 0, 0, 1, 1, 1),
        { emissiveMul: h.ok ? 0.65 : 0.6, alpha: h.ok ? 0.32 : 0.28 });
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
    // flat ground shadows (before entities so they never overdraw them)
    for (const sh of syncShadows()) {
      engine.drawLit(shadowMesh, M.compose(sh.x, 0.02, sh.z, 0, 0, 0, sh.r * 2, 1, sh.r * 2),
        { texture: engine.texShadow, texAlpha: true, alpha: sh.alpha });
    }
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
