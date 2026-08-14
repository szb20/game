/* TD.Models - procedural fantasy village, towers & goblin enemies. No assets. */
(function (global) {
  'use strict';

  const M = global.TD.Math;
  const G = global.TD.Geo;
  const C = global.TD.Config;
  const COL = C.COLOR;

  class Models {
    constructor(engine) {
      this.engine = engine;
      this.meshCache = new Map();
    }

    mesh(key, geo) {
      if (!this.meshCache.has(key)) this.meshCache.set(key, this.engine.makeMesh(geo));
      return this.meshCache.get(key);
    }

    /* ================= village ================= */
    buildVillage() {
      const engine = this.engine;
      const parts = []; // {mesh, model, additive, alpha, emissiveMul}
      const anim = {};

      // --- ground ---
      const groundTex = engine.makeTexture(this._groundTexture(), true);
      const groundMesh = this.mesh('ground', G.plane(C.MAP_HALF * 2, C.MAP_HALF * 2, [1, 1, 1], [0, 0, 0]));
      parts.push({ mesh: groundMesh, model: M.m4(), texture: groundTex });

      // --- boundary fence ---
      const postGeo = G.box(0.22, 1.0, 0.22, COL.woodDark, [0, 0, 0]);
      const railGeo = G.box(1.2, 0.09, 0.09, COL.wood, [0, 0, 0]);
      const postMesh = this.mesh('fencePost', postGeo);
      const railMesh = this.mesh('fenceRail', railGeo);
      const H = C.MAP_HALF;
      const fenceSides = [
        { along: 'z', fixed: -H - 0.15, a: -H + 1, b: H - 1 },
        { along: 'z', fixed: H + 0.15, a: -H + 1, b: H - 1 },
        { along: 'x', fixed: -H - 0.15, a: -H + 1, b: H - 1 },
        { along: 'x', fixed: H + 0.15, a: -H + 1, b: H - 1 }
      ];
      for (const s of fenceSides) {
        for (let p = s.a; p <= s.b; p += 1.1) {
          const px = s.along === 'x' ? s.fixed : p;
          const pz = s.along === 'z' ? s.fixed : p;
          parts.push({ mesh: postMesh, model: M.compose(px, 0.5, pz, 0, 0, 0, 1, 1, 1) });
        }
        for (let p = s.a; p < s.b; p += 1.1) {
          const cx = s.along === 'x' ? s.fixed : p + 0.55;
          const cz = s.along === 'z' ? s.fixed : p + 0.55;
          const ry = s.along === 'x' ? 0 : Math.PI / 2;
          parts.push({ mesh: railMesh, model: M.compose(cx, 0.62, cz, ry, 0, 0, 1, 1, 1) });
          parts.push({ mesh: railMesh, model: M.compose(cx, 0.3, cz, ry, 0, 0, 1, 1, 1) });
        }
      }

      // --- corner watch trees ---
      const trunkGeo = G.cylinder(0.28, 0.38, 3.4, 7, COL.woodDark, [0, 0, 0]);
      const trunkMesh = this.mesh('cornerTrunk', trunkGeo);
      const leafGeo = G.sphere(1.35, 10, COL.leaf, [0.02, 0.12, 0.06]);
      const leafMesh = this.mesh('cornerLeaf', leafGeo);
      const lanternGeo = G.sphere(0.14, 8, [1, 1, 1], [1, 0.55, 0.2]);
      const lanternMesh = this.mesh('cornerLantern', lanternGeo);
      anim.pylonLights = [];
      // single gate on the west side
      const gp = C.GATES.WEST;
      const gate = this.buildGate(gp.x, gp.z, 'WEST');
      for (const part of gate.parts) parts.push(part);
      anim.gateLights = [gate.lights];
      // corner watch trees (decorative)
      const corners = [
        { x: -H + 2.0, z: -H + 2.0 }, { x: H - 2.0, z: -H + 2.0 },
        { x: H - 2.0, z: H - 2.0 }, { x: -H + 2.0, z: H - 2.0 }
      ];
      for (const c of corners) {
        parts.push({ mesh: trunkMesh, model: M.compose(c.x, 1.7, c.z, 0, 0, 0, 1, 1, 1) });
        parts.push({ mesh: leafMesh, model: M.compose(c.x, 4.0, c.z, 0, 0, 0, 1, 0.9, 1) });
        const l = { mesh: lanternMesh, additive: true, alpha: 0.95, model: M.m4(), idx: parts.length };
        parts.push(l);
        anim.pylonLights.push(l);
      }

      // --- build pads: wooden platforms + torches ---
      const padBase = G.cylinder(1.55, 1.75, 0.3, 7, COL.wood, [0, 0, 0]);
      const padBaseMesh = this.mesh('padBase', padBase);
      const padStone = G.ring(1.62, 1.3, 20, COL.stone, [0, 0, 0]);
      const padStoneMesh = this.mesh('padStone', padStone);
      const torchGeo = G.cylinder(0.06, 0.08, 0.9, 6, COL.woodDark, [0, 0, 0]);
      const torchMesh = this.mesh('torch', torchGeo);
      const flameGeo = G.sphere(0.14, 8, [1, 1, 1], [1, 0.55, 0.18]);
      const flameMesh = this.mesh('flame', flameGeo);
      const haloGeo = G.ring(0.95, 0.6, 20, [1, 1, 1], [1, 0.6, 0.2]);
      const haloMesh = this.mesh('padHalo', haloGeo);
      anim.padBeams = [];
      anim.padHalos = [];
      C.PADS.forEach((pad, i) => {
        const { x, z } = pad;
        parts.push({ mesh: padBaseMesh, model: M.compose(x, 0.15, z, 0, 0, 0, 1, 1, 1) });
        parts.push({ mesh: padStoneMesh, model: M.compose(x, 0.31, z, 0, 0, 0, 1, 1, 1) });
        const a = i * Math.PI / 2 + Math.PI / 4;
        for (let k = 0; k < 3; k++) {
          const pa = a + k * Math.PI * 2 / 3;
          const tx = x + Math.cos(pa) * 1.2, tz = z + Math.sin(pa) * 1.2;
          parts.push({ mesh: torchMesh, model: M.compose(tx, 0.65, tz, pa, 0, 0, 1, 1, 1) });
          const flame = { mesh: flameMesh, additive: true, alpha: 0.95, model: M.m4(), idx: parts.length };
          parts.push(flame);
          anim.padBeams.push(flame);
        }
        const halo = { mesh: haloMesh, additive: true, alpha: 0.7, model: M.m4(), idx: parts.length };
        parts.push(halo);
        anim.padHalos.push(halo);
      });

      // --- core: great tree ---
      const coreStone = G.cylinder(3.3, 3.7, 0.8, 9, COL.stone, [0, 0, 0]);
      const coreStoneMesh = this.mesh('coreStone', coreStone);
      const coreTrunk = G.cylinder(0.65, 0.95, 2.6, 8, COL.woodDark, [0.02, 0.1, 0.05]);
      const coreTrunkMesh = this.mesh('coreTrunk', coreTrunk);
      const coreCanopy = G.sphere(1.9, 14, COL.leaf, [0.06, 0.25, 0.1]);
      const coreCanopyMesh = this.mesh('coreCanopy', coreCanopy);
      const coreGlow = G.sphere(0.55, 10, [1, 1, 1], [0.85, 0.95, 0.55]);
      const coreGlowMesh = this.mesh('coreGlow', coreGlow);
      const coreRing = G.openCylinder(2.35, 0.14, 20, [1, 1, 1], [0.8, 0.9, 0.5]);
      const coreRingMesh = this.mesh('coreRing', coreRing);
      const coreFloorRing = G.ring(3.8, 3.3, 30, COL.stone, [0, 0, 0]);
      const coreFloorRingMesh = this.mesh('coreFloorRing', coreFloorRing);
      const coreGlowDisc = G.disc(2.1, 24, [1, 1, 1], [0.7, 0.85, 0.4]);
      const coreGlowDiscMesh = this.mesh('coreGlowDisc', coreGlowDisc);

      parts.push({ mesh: coreGlowDiscMesh, additive: true, alpha: 0.3, model: M.compose(0, 0.04, 0, 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: coreFloorRingMesh, model: M.compose(0, 0.06, 0, 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: coreStoneMesh, model: M.compose(0, 0.4, 0, 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: coreTrunkMesh, model: M.compose(0, 1.7, 0, 0, 0, 0, 1, 1, 1) });
      anim.coreCanopy = { mesh: coreCanopyMesh, model: M.compose(0, 3.4, 0, 0, 0, 0, 1, 1, 1) };
      parts.push(anim.coreCanopy);
      anim.coreGlow = { mesh: coreGlowMesh, additive: true, alpha: 0.9, model: M.m4(), idx: parts.length };
      parts.push(anim.coreGlow);
      anim.coreRing1 = { mesh: coreRingMesh, additive: true, alpha: 0.7, model: M.m4(), idx: parts.length };
      parts.push(anim.coreRing1);
      anim.coreRing2 = { mesh: coreRingMesh, additive: true, alpha: 0.5, model: M.m4(), idx: parts.length };
      parts.push(anim.coreRing2);

      // --- cottages ---
      const cottageWall = G.box(2.6, 1.9, 2.2, COL.wood, [0, 0, 0]);
      const cottageWallMesh = this.mesh('cottageWall', cottageWall);
      const roofGeo = G.cylinder(0.5, 1.75, 1.15, 8, COL.straw, [0, 0, 0]);
      const roofMesh = this.mesh('cottageRoof', roofGeo);
      const chimneyGeo = G.box(0.4, 0.9, 0.4, COL.stoneDark, [0, 0, 0]);
      const chimneyMesh = this.mesh('chimney', chimneyGeo);
      const windowGeo = G.box(0.62, 0.5, 0.06, [1, 1, 1], [1, 0.7, 0.3]);
      const windowMesh = this.mesh('cottageWindow', windowGeo);
      const cottageSpots = [
        [-11.5, -13, 0.35], [11.5, -13, -0.5], [-9, 10.5, 0.7],
        [14.5, 12.5, -0.4], [-15, 1.5, 0.2], [15, -2.5, 0.5]
      ];
      for (let i = 0; i < cottageSpots.length; i++) {
        const [cx, cz, ry] = cottageSpots[i];
        const s = 1 + (i % 3) * 0.18;
        parts.push({ mesh: cottageWallMesh, model: M.compose(cx, 0.95 * s, cz, ry, 0, 0, s, s, s) });
        parts.push({ mesh: roofMesh, model: M.compose(cx, 2.48 * s, cz, ry, 0, 0, s, s, s) });
        parts.push({ mesh: chimneyMesh, model: M.compose(cx + 0.8 * s, 2.45 * s, cz - 0.45 * s, ry, 0, 0, s, s, s) });
        const wy = 1.05 * s;
        parts.push({ mesh: windowMesh, model: M.compose(cx + Math.cos(ry) * 1.31 * s, wy, cz + Math.sin(ry) * 1.31 * s, ry, 0, 0, s, s, s), additive: true, alpha: 0.95 });
        parts.push({ mesh: windowMesh, model: M.compose(cx - Math.cos(ry) * 1.31 * s, wy, cz - Math.sin(ry) * 1.31 * s, ry, 0, 0, s, s, s), additive: true, alpha: 0.95 });
      }

      // --- well ---
      const wellRing = G.openCylinder(0.9, 0.7, 12, COL.stone, [0, 0, 0]);
      const wellRingMesh = this.mesh('wellRing', wellRing);
      const wellPost = G.box(0.1, 1.2, 0.1, COL.woodDark, [0, 0, 0]);
      const wellPostMesh = this.mesh('wellPost', wellPost);
      const wellRoof = G.box(1.1, 0.08, 1.1, COL.straw, [0, 0, 0]);
      const wellRoofMesh = this.mesh('wellRoof', wellRoof);
      const wellSpot = [-3.8, 4.8];
      parts.push({ mesh: wellRingMesh, model: M.compose(wellSpot[0], 0.35, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellPostMesh, model: M.compose(wellSpot[0] - 0.45, 0.6, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellPostMesh, model: M.compose(wellSpot[0] + 0.45, 0.6, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellRoofMesh, model: M.compose(wellSpot[0], 1.24, wellSpot[1], 0, 0, 0, 1, 1, 1) });

      // --- haystacks & barrels ---
      const hayGeo = G.cylinder(0.75, 0.85, 1.15, 8, [0.75, 0.62, 0.28], [0, 0, 0]);
      const hayMesh = this.mesh('hay', hayGeo);
      const barrelGeo = G.cylinder(0.3, 0.3, 0.55, 8, COL.wood, [0, 0, 0]);
      const barrelMesh = this.mesh('barrel', barrelGeo);
      const haySpots = [[4.2, -5.5, 0.3], [-5.8, -3.5, -0.5], [4.5, 12.5, 0.8], [-4.6, -6.4, -0.2]];
      const barrelSpots = [[-7, 6.5, 0], [7.2, -7, 0.6], [-6.5, -7.2, -0.6], [6.8, 11.5, 0.3]];
      for (let i = 0; i < haySpots.length; i++) {
        const [hx, hz, ry] = haySpots[i];
        parts.push({ mesh: hayMesh, model: M.compose(hx, 0.58, hz, ry, 0, 0, 1, 1, 1) });
      }
      for (let i = 0; i < barrelSpots.length; i++) {
        const [bx, bz, ry] = barrelSpots[i];
        parts.push({ mesh: barrelMesh, model: M.compose(bx, 0.28, bz, ry, 0, 0, 1, 1, 1) });
      }

      return { parts, anim, floorTex: groundTex };
    }

    buildGate(x, z, name) {
      const parts = [];
      const lights = [];
      const pillarGeo = G.box(0.5, 3.2, 0.5, COL.woodDark, [0, 0, 0]);
      const pillarMesh = this.mesh('gatePillar' + name, pillarGeo);
      const beamGeo = G.box(4.4, 0.45, 0.7, COL.wood, [0, 0, 0]);
      const beamMesh = this.mesh('gateBeam' + name, beamGeo);
      const torchGeo = G.cylinder(0.05, 0.06, 0.5, 5, COL.woodDark, [0, 0, 0]);
      const torchMesh = this.mesh('gateTorch' + name, torchGeo);
      const flameGeo = G.sphere(0.12, 8, [1, 1, 1], [1, 0.55, 0.18]);
      const flameMesh = this.mesh('gateFlame' + name, flameGeo);
      const toward = Math.atan2(-x, -z);
      // beam runs perpendicular to the path direction
      const bx = Math.cos(toward), bz = -Math.sin(toward);
      for (const s of [-1, 1]) {
        const px = x + bx * 1.7;
        const pz = z + bz * 1.7;
        parts.push({ mesh: pillarMesh, model: M.compose(px, 1.6, pz, 0, 0, 0, 1, 1, 1) });
      }
      parts.push({ mesh: beamMesh, model: M.compose(x, 3.25, z, toward, 0, 0, 1, 1, 1) });
      for (const s of [-1, 1]) {
        const tx = x + bx * 1.7;
        const tz = z + bz * 1.7;
        parts.push({ mesh: torchMesh, model: M.compose(tx, 2.65, tz, toward, 0, 0, 1, 1, 1) });
        const f = { mesh: flameMesh, additive: true, alpha: 0.95, model: M.m4(), idx: parts.length };
        parts.push(f);
        lights.push(f);
      }
      return { parts, lights };
    }

    _groundTexture() {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      const ctx = c.getContext('2d');
      const S = 1024 / (C.MAP_HALF * 2);
      const W2 = (v) => (v + C.MAP_HALF) * S;

      // base grass
      const grad = ctx.createRadialGradient(512, 512, 80, 512, 512, 780);
      grad.addColorStop(0, '#2d5124');
      grad.addColorStop(0.55, '#274820');
      grad.addColorStop(1, '#1c3517');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 1024);

      // speckled grass
      for (let i = 0; i < 2600; i++) {
        const gx = Math.random() * 1024, gy = Math.random() * 1024;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(64,104,50,0.5)' : 'rgba(38,72,32,0.45)';
        ctx.fillRect(gx, gy, 2, 2);
      }

      // farmland grid patches
      ctx.strokeStyle = 'rgba(96,86,56,0.4)';
      ctx.lineWidth = 2;
      const fields = [[80, 700, 300, 220], [700, 120, 280, 240], [720, 660, 260, 260]];
      for (const [fx, fy, fw, fh] of fields) {
        ctx.strokeRect(fx, fy, fw, fh);
        for (let gx = fx + 30; gx < fx + fw; gx += 30) {
          ctx.beginPath(); ctx.moveTo(gx, fy); ctx.lineTo(gx, fy + fh); ctx.stroke();
        }
        for (let gy = fy + 30; gy < fy + fh; gy += 30) {
          ctx.beginPath(); ctx.moveTo(fx, gy); ctx.lineTo(fx + fw, gy); ctx.stroke();
        }
      }

      // dirt paths (PATHS)
      for (const key in C.PATHS) {
        const pts = C.PATHS[key];
        ctx.beginPath();
        ctx.moveTo(W2(pts[0][0]), W2(pts[0][1]));
        for (let i = 1; i < pts.length; i++) ctx.lineTo(W2(pts[i][0]), W2(pts[i][1]));
        ctx.strokeStyle = 'rgba(84,64,42,0.95)';
        ctx.lineWidth = 15;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120,94,62,0.55)';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(70,52,34,0.7)';
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // village square stones around core
      ctx.strokeStyle = 'rgba(130,132,136,0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7 + 0.2;
        const sx = 512 + Math.cos(a) * 150, sy = 512 + Math.sin(a) * 150;
        ctx.strokeRect(sx - 18, sy - 12, 36, 24);
      }

      // flowers
      const flowerCols = ['rgba(226,92,92,0.95)', 'rgba(240,200,110,0.95)', 'rgba(226,150,190,0.95)', 'rgba(255,255,255,0.9)'];
      for (let i = 0; i < 220; i++) {
        const fx = Math.random() * 1024, fy = Math.random() * 1024;
        ctx.fillStyle = flowerCols[(Math.random() * flowerCols.length) | 0];
        ctx.fillRect(fx, fy, 3, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(fx + 1, fy + 1, 1.5, 1.5);
      }
      return c;
    }

    /* ================= towers ================= */
    buildTower(typeId) {
      const t = C.TOWERS[typeId];
      const rig = { type: typeId, parts: [], anim: {} };

      if (typeId === 'pulse') {
        // bow tower: wooden watch platform + archer
        const base = this.mesh('pBase', G.cylinder(0.8, 0.9, 0.45, 9, COL.wood, [0, 0, 0]));
        const ring = this.mesh('pRing', G.ring(0.95, 0.78, 18, COL.stone, [0, 0, 0]));
        const platform = this.mesh('pPlatform', G.cylinder(0.76, 0.82, 0.16, 9, COL.wood, [0, 0, 0]));
        const leg = this.mesh('pLeg', G.box(0.12, 0.9, 0.12, COL.woodDark, [0, 0, 0]));
        const rail = this.mesh('pRail', G.box(0.07, 0.34, 0.07, COL.wood, [0, 0, 0]));
        const body = this.mesh('pBody', G.box(0.26, 0.38, 0.22, [0.36, 0.44, 0.24], [0, 0, 0]));
        const head = this.mesh('pHead', G.sphere(0.16, 8, [1, 0.86, 0.64], [0.12, 0.08, 0.04]));
        const bowArm = this.mesh('pBow', G.box(0.58, 0.1, 0.08, COL.woodDark, [0.08, 0.06, 0.03]));
        const bowString = this.mesh('pString', G.box(0.04, 0.52, 0.03, [1, 1, 1], [0.95, 0.85, 0.5]));
        const arrow = this.mesh('pArrow', G.box(0.05, 0.05, 0.75, [1, 1, 1], [0.95, 0.8, 0.4]));
        const lantern = this.mesh('pLantern', G.sphere(0.1, 8, [1, 1, 1], [1, 0.55, 0.18]));
        rig.parts.push({ mesh: base, model: M.m4() });
        rig.parts.push({ mesh: ring, model: M.m4() });
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + Math.PI / 4;
          rig.parts.push({
            mesh: leg,
            model: M.compose(Math.cos(a) * 0.55, 0.72, Math.sin(a) * 0.55, a, 0, 0, 1, 1, 1)
          });
        }
        rig.anim.yaw = { mesh: platform, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.yaw);
        rig.anim.rails = [];
        for (let i = 0; i < 4; i++) {
          const r = { mesh: rail, model: M.m4(), idx: rig.parts.length };
          rig.parts.push(r);
          rig.anim.rails.push(r);
        }
        rig.parts.push({ mesh: body, model: M.m4() });
        rig.parts.push({ mesh: head, model: M.m4() });
        rig.anim.barrels = [];
        for (const s of [-1, 1]) {
          const b = { mesh: bowArm, model: M.m4(), idx: rig.parts.length };
          rig.parts.push(b);
          rig.anim.barrels.push(b);
        }
        rig.parts.push({ mesh: bowString, model: M.m4() });
        rig.anim.arrow = { mesh: arrow, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.arrow);
        rig.anim.core = { mesh: head, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.core);
        rig.anim.lantern = { mesh: lantern, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.95 };
        rig.parts.push(rig.anim.lantern);
      } else if (typeId === 'ion') {
        // arcana tower: stone keep + floating crystal
        const base = this.mesh('iBase', G.cylinder(1.0, 1.15, 0.55, 9, COL.stone, [0, 0, 0]));
        const ring = this.mesh('iRing', G.ring(1.05, 0.86, 18, [1, 1, 1], [0.55, 0.35, 0.95]));
        const body = this.mesh('iBody', G.cylinder(0.7, 0.85, 1.75, 8, COL.stone, [0, 0, 0]));
        const cap = this.mesh('iCap', G.cylinder(0.92, 0.72, 0.3, 8, COL.stoneDark, [0, 0, 0]));
        const crystal = this.mesh('iCrystal', G.cylinder(0.16, 0.16, 0.85, 6, [1, 1, 1], [0.62, 0.4, 1]));
        const tip = this.mesh('iTip', G.sphere(0.2, 8, [1, 1, 1], [0.75, 0.55, 1]));
        const rune = this.mesh('iRune', G.openCylinder(0.64, 0.1, 12, [1, 1, 1], [0.62, 0.4, 1]));
        rig.parts.push({ mesh: base, model: M.m4() });
        rig.parts.push({ mesh: ring, model: M.m4(), additive: true, alpha: 0.9 });
        rig.parts.push({ mesh: body, model: M.m4() });
        rig.parts.push({ mesh: cap, model: M.m4() });
        rig.anim.yaw = { mesh: crystal, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.yaw);
        rig.anim.barrel = { mesh: tip, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.barrel);
        rig.anim.muzzle = { mesh: crystal, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.muzzle);
        rig.anim.coils = [];
        for (let i = 0; i < 2; i++) {
          const c = { mesh: rune, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.7 };
          rig.parts.push(c);
          rig.anim.coils.push(c);
        }
        rig.anim.core = { mesh: crystal, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.95 };
        rig.parts.push(rig.anim.core);
      } else {
        // ballista: stone base + wooden crossbow
        const base = this.mesh('hBase', G.cylinder(1.05, 1.2, 0.6, 9, COL.stone, [0, 0, 0]));
        const ring = this.mesh('hRing', G.ring(1.1, 0.9, 18, [1, 1, 1], [1, 0.6, 0.2]));
        const frame = this.mesh('hFrame', G.box(0.85, 0.5, 1.55, COL.woodDark, [0, 0, 0]));
        const arm = this.mesh('hArm', G.box(0.7, 0.1, 0.1, COL.wood, [0.08, 0.06, 0.03]));
        const string = this.mesh('hString', G.box(0.04, 0.56, 0.04, [1, 1, 1], [1, 0.78, 0.35]));
        const winch = this.mesh('hWinch', G.cylinder(0.18, 0.18, 0.2, 6, COL.stoneDark, [0, 0, 0]));
        const bolt = this.mesh('hBolt', G.box(0.1, 0.1, 1.6, [1, 1, 1], [1, 0.6, 0.2]));
        rig.parts.push({ mesh: base, model: M.m4() });
        rig.parts.push({ mesh: ring, model: M.m4(), additive: true, alpha: 0.9 });
        rig.anim.yaw = { mesh: frame, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.yaw);
        rig.anim.prongs = [];
        for (const s of [-1, 1]) {
          const p = { mesh: arm, model: M.m4(), idx: rig.parts.length };
          rig.parts.push(p);
          rig.anim.prongs.push(p);
        }
        rig.parts.push({ mesh: string, model: M.m4() });
        rig.anim.orbRing = { mesh: ring, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.8 };
        rig.parts.push(rig.anim.orbRing);
        rig.anim.core = { mesh: winch, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.core);
        rig.anim.bolt = { mesh: bolt, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.bolt);
      }
      return rig;
    }

    /* ================= enemies ================= */
    buildEnemy(typeId) {
      const e = C.ENEMIES[typeId];
      const rig = { type: typeId, parts: [], anim: {}, baseEmissive: 1 };
      const skin = e.color, dark = COL.goblinDark;

      if (typeId === 'drone') {
        // goblin scout: hunched green body, red eyes, club
        const body = this.mesh('eScoutBody', G.cylinder(0.28, 0.34, 0.5, 8, skin, [0, 0, 0]));
        const head = this.mesh('eScoutHead', G.sphere(0.24, 8, skin, [0, 0, 0]));
        const ear = this.mesh('eScoutEar', G.box(0.08, 0.18, 0.05, skin, [0, 0, 0]));
        const arm = this.mesh('eScoutArm', G.box(0.12, 0.12, 0.42, skin, [0, 0, 0]));
        const leg = this.mesh('eScoutLeg', G.box(0.15, 0.28, 0.15, dark, [0, 0, 0]));
        const club = this.mesh('eScoutClub', G.cylinder(0.05, 0.08, 0.72, 6, COL.woodDark, [0, 0, 0]));
        const eye = this.mesh('eScoutEye', G.sphere(0.07, 6, [1, 1, 1], [0.95, 0.25, 0.2]));
        rig.parts.push({ mesh: body, model: M.m4() });
        rig.parts.push({ mesh: head, model: M.m4() });
        rig.parts.push({ mesh: ear, model: M.m4() });
        rig.parts.push({ mesh: ear, model: M.m4() });
        rig.parts.push({ mesh: arm, model: M.m4() });
        rig.parts.push({ mesh: arm, model: M.m4() });
        rig.parts.push({ mesh: leg, model: M.m4() });
        rig.parts.push({ mesh: leg, model: M.m4() });
        rig.anim.club = { mesh: club, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.club);
        rig.anim.eyes = [];
        for (let i = 0; i < 2; i++) {
          const ey = { mesh: eye, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.95 };
          rig.parts.push(ey);
          rig.anim.eyes.push(ey);
        }
      } else if (typeId === 'tank') {
        // goblin brute: big body, wooden shield, maul
        const body = this.mesh('eBruteBody', G.cylinder(0.42, 0.5, 0.72, 8, skin, [0, 0, 0]));
        const head = this.mesh('eBruteHead', G.sphere(0.32, 8, skin, [0, 0, 0]));
        const ear = this.mesh('eBruteEar', G.box(0.1, 0.24, 0.06, skin, [0, 0, 0]));
        const arm = this.mesh('eBruteArm', G.box(0.16, 0.16, 0.55, skin, [0, 0, 0]));
        const leg = this.mesh('eBruteLeg', G.box(0.2, 0.36, 0.2, dark, [0, 0, 0]));
        const shield = this.mesh('eBruteShield', G.cylinder(0.38, 0.42, 0.12, 10, COL.wood, [0, 0, 0]));
        const shieldRing = this.mesh('eBruteShieldRing', G.ring(0.4, 0.26, 12, [1, 1, 1], [0.75, 0.6, 0.2]));
        const maul = this.mesh('eBruteMaul', G.cylinder(0.08, 0.08, 1.15, 6, COL.woodDark, [0, 0, 0]));
        const maulHead = this.mesh('eBruteMaulHead', G.box(0.26, 0.26, 0.26, COL.stoneDark, [0, 0, 0]));
        const eye = this.mesh('eBruteEye', G.sphere(0.09, 6, [1, 1, 1], [0.95, 0.25, 0.2]));
        rig.parts.push({ mesh: body, model: M.m4() });
        rig.parts.push({ mesh: head, model: M.m4() });
        rig.parts.push({ mesh: ear, model: M.m4() });
        rig.parts.push({ mesh: ear, model: M.m4() });
        rig.parts.push({ mesh: arm, model: M.m4() });
        rig.parts.push({ mesh: arm, model: M.m4() });
        rig.parts.push({ mesh: leg, model: M.m4() });
        rig.parts.push({ mesh: leg, model: M.m4() });
        rig.anim.shield = { mesh: shield, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.shield);
        rig.parts.push({ mesh: shieldRing, model: M.m4(), additive: true, alpha: 0.9 });
        rig.anim.maul = { mesh: maul, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.maul);
        rig.parts.push({ mesh: maulHead, model: M.m4() });
        rig.anim.eyes = [];
        for (let i = 0; i < 2; i++) {
          const ey = { mesh: eye, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.95 };
          rig.parts.push(ey);
          rig.anim.eyes.push(ey);
        }
      } else {
        // wolf rider: grey wolf (body along +z) + goblin rider
        const wolfBody = this.mesh('eWolfBody', G.box(0.5, 0.66, 1.45, COL.wolfFur, [0, 0, 0]));
        const wolfHead = this.mesh('eWolfHead', G.box(0.34, 0.34, 0.46, COL.wolfFur, [0, 0, 0]));
        const wolfEar = this.mesh('eWolfEar', G.box(0.08, 0.18, 0.05, COL.wolfFur, [0, 0, 0]));
        const wolfLeg = this.mesh('eWolfLeg', G.box(0.13, 0.42, 0.13, [0.3, 0.33, 0.38], [0, 0, 0]));
        const wolfTail = this.mesh('eWolfTail', G.box(0.08, 0.08, 0.5, [0.3, 0.33, 0.38], [0, 0, 0]));
        const riderBody = this.mesh('eRiderBody', G.box(0.3, 0.36, 0.26, skin, [0, 0, 0]));
        const riderHead = this.mesh('eRiderHead', G.sphere(0.15, 8, skin, [0, 0, 0]));
        const spear = this.mesh('eSpear', G.cylinder(0.04, 0.04, 1.0, 5, COL.woodDark, [0, 0, 0]));
        const spearTip = this.mesh('eSpearTip', G.box(0.05, 0.05, 0.18, [1, 1, 1], [0.9, 0.8, 0.5]));
        const eye = this.mesh('eWolfEye', G.sphere(0.06, 6, [1, 1, 1], [0.95, 0.25, 0.2]));
        rig.parts.push({ mesh: wolfBody, model: M.m4() });
        rig.parts.push({ mesh: wolfHead, model: M.m4() });
        rig.parts.push({ mesh: wolfEar, model: M.m4() });
        rig.parts.push({ mesh: wolfEar, model: M.m4() });
        for (let i = 0; i < 4; i++) rig.parts.push({ mesh: wolfLeg, model: M.m4() });
        rig.parts.push({ mesh: wolfTail, model: M.m4() });
        rig.parts.push({ mesh: riderBody, model: M.m4() });
        rig.parts.push({ mesh: riderHead, model: M.m4() });
        rig.anim.spear = { mesh: spear, model: M.m4(), idx: rig.parts.length };
        rig.parts.push(rig.anim.spear);
        rig.parts.push({ mesh: spearTip, model: M.m4() });
        rig.anim.eyes = [];
        for (let i = 0; i < 2; i++) {
          const ey = { mesh: eye, model: M.m4(), idx: rig.parts.length, additive: true, alpha: 0.95 };
          rig.parts.push(ey);
          rig.anim.eyes.push(ey);
        }
      }
      return rig;
    }

    projectile(type, color) {
      if (type === 'pulse') {
        const mesh = this.mesh('projArrow', G.box(0.07, 0.07, 0.9, [1, 1, 1], color));
        return { mesh, model: M.m4() };
      }
      if (type === 'ion') {
        const mesh = this.mesh('projOrb', G.sphere(0.24, 8, [1, 1, 1], color));
        return { mesh, model: M.m4() };
      }
      const mesh = this.mesh('projBolt', G.box(0.1, 0.1, 1.4, [1, 1, 1], color));
      return { mesh, model: M.m4() };
    }
  }

  global.TD = global.TD || {};
  global.TD.Models = Models;
  if (typeof module !== 'undefined') module.exports = Models;
})(typeof window !== 'undefined' ? window : globalThis);
