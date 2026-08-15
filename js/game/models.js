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
        const isWest = s.along === 'z' && s.fixed === -H - 0.15;
        const openMin = 1.5 - 3.2, openMax = 1.5 + 3.2; // gate opening on the west side
        for (let p = s.a; p <= s.b; p += 1.1) {
          if (isWest && p > openMin && p < openMax) continue;
          const px = s.along === 'x' ? s.fixed : p;
          const pz = s.along === 'z' ? s.fixed : p;
          parts.push({ mesh: postMesh, model: M.compose(px, 0.5, pz, 0, 0, 0, 1, 1, 1) });
        }
        for (let p = s.a; p < s.b; p += 1.1) {
          const pa = p, pb = p + 1.1;
          if (isWest && ((pa > openMin && pa < openMax) || (pb > openMin && pb < openMax))) continue;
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
      const lanternGeo = G.sphere(0.14, 8, [1, 0.62, 0.28], [1, 0.55, 0.2]);
      const lanternMesh = this.mesh('cornerLantern', lanternGeo);
      anim.pylonLights = [];
      // single gate on the west side
      const gp = C.GATES.WEST;
      const gate = this.buildGate(gp.x, gp.z, 'WEST');
      for (const part of gate.parts) parts.push(part);
      anim.gateLights = [gate.lights];
      // corner watch trees (decorative, on corner tiles)
      const corners = [
        { x: -16.5, z: -16.5 }, { x: 16.5, z: -16.5 },
        { x: 16.5, z: 16.5 }, { x: -16.5, z: 16.5 }
      ];
      corners.forEach((c, i) => {
        parts.push({ mesh: trunkMesh, model: M.compose(c.x, 1.45, c.z, 0, 0, 0, 1, 1, 1) });
        parts.push({ mesh: leafMesh, model: M.compose(c.x, 3.35, c.z, 0, 0, 0, 1, 0.92, 1) });
        const l = { mesh: lanternMesh, additive: true, alpha: 0.85, model: M.m4(), idx: parts.length, seed: i };
        parts.push(l);
        anim.pylonLights.push(l);
      });

      // --- core: great tree ---
      const coreStone = G.cylinder(3.3, 3.7, 0.8, 9, COL.stone, [0, 0, 0]);
      const coreStoneMesh = this.mesh('coreStone', coreStone);
      const coreTrunk = G.cylinder(0.65, 0.95, 2.6, 8, COL.woodDark, [0.02, 0.1, 0.05]);
      const coreTrunkMesh = this.mesh('coreTrunk', coreTrunk);
      const coreCanopy = G.sphere(1.9, 14, COL.leaf, [0.06, 0.25, 0.1]);
      const coreCanopyMesh = this.mesh('coreCanopy', coreCanopy);
      const coreGlow = G.sphere(0.55, 10, [0.9, 0.95, 0.55], [0.85, 0.95, 0.55]);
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
      const cottageWall = G.box(4.4, 2.2, 3.8, COL.wood, [0, 0, 0]);
      const cottageWallMesh = this.mesh('cottageWall', cottageWall);
      const roofGeo = G.cylinder(0.7, 2.6, 1.5, 8, COL.straw, [0, 0, 0]);
      const roofMesh = this.mesh('cottageRoof', roofGeo);
      const chimneyGeo = G.box(0.45, 1.1, 0.45, COL.stoneDark, [0, 0, 0]);
      const chimneyMesh = this.mesh('chimney', chimneyGeo);
      const windowGeo = G.box(0.9, 0.7, 0.08, [1, 0.72, 0.32], [1, 0.7, 0.3]);
      const windowMesh = this.mesh('cottageWindow', windowGeo);
      const cottageSpots = [
        [-12, -12, 0], [12, -12, Math.PI / 2], [-12, 12, Math.PI / 4],
        [15, 12, -Math.PI / 4], [15, -3, Math.PI / 3], [-15, 6, -Math.PI / 6]
      ];
      for (let i = 0; i < cottageSpots.length; i++) {
        const [cx, cz, ry] = cottageSpots[i];
        parts.push({ mesh: cottageWallMesh, model: M.compose(cx, 1.1, cz, ry, 0, 0, 1, 1, 1) });
        parts.push({ mesh: roofMesh, model: M.compose(cx, 2.95, cz, ry, 0, 0, 1, 1, 1) });
        parts.push({ mesh: chimneyMesh, model: M.compose(cx + Math.cos(ry) * 1.15, 3.05, cz + Math.sin(ry) * 1.15, ry, 0, 0, 1, 1, 1) });
        const wy = 1.25;
        const wx = Math.cos(ry), wz = Math.sin(ry);
        parts.push({ mesh: windowMesh, model: M.compose(cx + wx * 2.2, wy, cz + wz * 2.2, ry, 0, 0, 1, 1, 1), additive: true, alpha: 0.9 });
        parts.push({ mesh: windowMesh, model: M.compose(cx - wx * 2.2, wy, cz - wz * 2.2, ry, 0, 0, 1, 1, 1), additive: true, alpha: 0.9 });
      }

      // --- well ---
      const wellRing = G.openCylinder(0.95, 0.72, 12, COL.stone, [0, 0, 0]);
      const wellRingMesh = this.mesh('wellRing', wellRing);
      const wellPost = G.box(0.1, 1.2, 0.1, COL.woodDark, [0, 0, 0]);
      const wellPostMesh = this.mesh('wellPost', wellPost);
      const wellRoof = G.box(1.1, 0.08, 1.1, COL.straw, [0, 0, 0]);
      const wellRoofMesh = this.mesh('wellRoof', wellRoof);
      const wellSpot = [-4.5, 12];
      parts.push({ mesh: wellRingMesh, model: M.compose(wellSpot[0], 0.35, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellPostMesh, model: M.compose(wellSpot[0] - 0.5, 0.6, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellPostMesh, model: M.compose(wellSpot[0] + 0.5, 0.6, wellSpot[1], 0, 0, 0, 1, 1, 1) });
      parts.push({ mesh: wellRoofMesh, model: M.compose(wellSpot[0], 1.3, wellSpot[1], 0, 0, 0, 1, 1, 1) });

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
      const flameGeo = G.sphere(0.12, 8, [1, 0.6, 0.25], [1, 0.55, 0.18]);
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
      const S = 1024 / (C.MAP_HALF * 2);      // world -> texture pixels
      // NOTE: the engine uploads textures with UNPACK_FLIP_Y_WEBGL, which
      // mirrors the canvas vertically. Pre-flip the Z axis so the road ends
      // up exactly where the enemies actually walk.
      const WX = (x) => (x + C.MAP_HALF) * S;
      const WZ = (z) => (C.MAP_HALF - z) * S;

      // --- base grass with soft falloff toward the edges ---
      const grad = ctx.createRadialGradient(512, 512, 80, 512, 512, 780);
      grad.addColorStop(0, '#37612b');
      grad.addColorStop(0.55, '#305626');
      grad.addColorStop(1, '#24451e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 1024);

      // --- checkerboard tiles: subtle tint, grid borders, sparse grass ---
      const n = C.TILE.count;
      const px = 1024 / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const X = i * px, Y = j * px;
          const v = ((i * 7 + j * 13) % 5) - 2;
          ctx.fillStyle = `rgba(255,255,255,${(0.018 + v * 0.012).toFixed(3)})`;
          ctx.fillRect(X, Y, px, px);
          ctx.strokeStyle = 'rgba(14,24,12,0.5)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(X + 1, Y + 1, px - 2, px - 2);
          ctx.strokeStyle = 'rgba(74,112,55,0.4)';
          ctx.lineWidth = 2;
          for (let k = 0; k < 2; k++) {
            const gx = X + 10 + ((i * 31 + j * 17 + k * 53) % (px - 24));
            const gy = Y + 12 + ((i * 19 + j * 41 + k * 29) % (px - 24));
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + 3, gy - 5);
            ctx.stroke();
          }
        }
      }

      // --- stone plaza rings around the great tree ---
      ctx.save();
      ctx.translate(512, 512);
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.arc(0, 0, 148 - r * 40, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(106,108,116,0.35)';
        ctx.lineWidth = 10;
        ctx.stroke();
      }
      ctx.restore();

      // --- connected goblin road: one continuous rounded stroke per path ---
      for (const key in C.PATHS) {
        const pts = C.PATHS[key];
        // extend the first leg outward so the road runs off the map edge
        const ext = [];
        const [gx0, gz0] = pts[0];
        const [gx1, gz1] = pts[1];
        const len = Math.hypot(gx1 - gx0, gz1 - gz0) || 1;
        ext.push([gx0 - (gx1 - gx0) / len * 8, gz0 - (gz1 - gz0) / len * 8]);
        for (const p of pts) ext.push(p);

        const road = new Path2D();
        road.moveTo(WX(ext[0][0]), WZ(ext[0][1]));
        for (let i = 1; i < ext.length; i++) road.lineTo(WX(ext[i][0]), WZ(ext[i][1]));

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#4a3522';   // packed-earth edge
        ctx.lineWidth = 94;
        ctx.stroke(road);
        ctx.strokeStyle = '#7a6244';   // main dirt
        ctx.lineWidth = 72;
        ctx.stroke(road);
        ctx.strokeStyle = '#8b7050';   // worn center
        ctx.lineWidth = 44;
        ctx.stroke(road);
        ctx.restore();

        // scattered pebbles along the road
        ctx.fillStyle = 'rgba(58,42,26,0.5)';
        for (let i = 0; i < ext.length - 1; i++) {
          const [ax, az] = ext[i], [bx, bz] = ext[i + 1];
          const segLen = Math.hypot(bx - ax, bz - az);
          const cnt = Math.max(2, Math.floor(segLen * 1.6));
          for (let k = 0; k < cnt; k++) {
            const t = (k + 0.5) / cnt;
            const off = (Math.random() - 0.5) * 1.6;
            const pxx = M.lerp(WX(ax), WX(bx), t) + off * 20;
            const pzz = M.lerp(WZ(az), WZ(bz), t) + (Math.random() - 0.5) * 20;
            ctx.fillRect(pxx, pzz, 2.5, 2.5);
          }
        }
      }

      // --- subtle overall vignette ---
      const vg = ctx.createRadialGradient(512, 512, 120, 512, 512, 820);
      vg.addColorStop(0, 'rgba(255,255,255,0)');
      vg.addColorStop(1, 'rgba(6,10,5,0.34)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, 1024, 1024);
      return c;
    }

    /* ================= towers ================= */
    buildTower(typeId) {
      const t = C.TOWERS[typeId];
      const rig = { type: typeId, parts: [], anim: {} };

      if (typeId === 'pulse') {
        // bow tower: small wooden stand + compact archer (chess-piece scale)
        const base = this.mesh('pBase', G.cylinder(0.4, 0.48, 0.28, 8, COL.wood, [0, 0, 0]));
        const ring = this.mesh('pRing', G.ring(0.52, 0.42, 16, COL.stone, [0, 0, 0]));
        const platform = this.mesh('pPlatform', G.cylinder(0.38, 0.42, 0.09, 8, COL.wood, [0, 0, 0]));
        const leg = this.mesh('pLeg', G.box(0.06, 0.5, 0.06, COL.woodDark, [0, 0, 0]));
        const rail = this.mesh('pRail', G.box(0.04, 0.18, 0.04, COL.wood, [0, 0, 0]));
        const body = this.mesh('pBody', G.box(0.14, 0.2, 0.12, [0.36, 0.44, 0.24], [0, 0, 0]));
        const head = this.mesh('pHead', G.sphere(0.09, 8, [1, 0.86, 0.64], [0.1, 0.06, 0.03]));
        const bowArm = this.mesh('pBow', G.box(0.32, 0.055, 0.045, COL.woodDark, [0.08, 0.06, 0.03]));
        const bowString = this.mesh('pString', G.box(0.025, 0.28, 0.02, [1, 1, 1], [0.85, 0.75, 0.45]));
        const arrow = this.mesh('pArrow', G.box(0.03, 0.03, 0.42, [1, 1, 1], [0.9, 0.78, 0.4]));
        const lantern = this.mesh('pLantern', G.sphere(0.055, 6, [1, 1, 1], [1, 0.55, 0.18]));
        rig.parts.push({ mesh: base, model: M.m4() });
        rig.parts.push({ mesh: ring, model: M.m4() });
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + Math.PI / 4;
          rig.parts.push({
            mesh: leg,
            model: M.compose(Math.cos(a) * 0.3, 0.4, Math.sin(a) * 0.3, a, 0, 0, 1, 1, 1)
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
        // arcana tower: little stone keep + coloured floating crystal
        const base = this.mesh('iBase', G.cylinder(0.48, 0.55, 0.3, 8, COL.stone, [0, 0, 0]));
        const ring = this.mesh('iRing', G.ring(0.55, 0.45, 16, [1, 1, 1], [0.55, 0.35, 0.95]));
        const body = this.mesh('iBody', G.cylinder(0.34, 0.42, 0.9, 7, COL.stone, [0, 0, 0]));
        const cap = this.mesh('iCap', G.cylinder(0.45, 0.34, 0.16, 7, COL.stoneDark, [0, 0, 0]));
        const crystal = this.mesh('iCrystal', G.cylinder(0.09, 0.09, 0.42, 6, [0.58, 0.4, 1], [0.62, 0.4, 1]));
        const tip = this.mesh('iTip', G.sphere(0.11, 8, [0.68, 0.5, 1], [0.62, 0.4, 1]));
        const rune = this.mesh('iRune', G.openCylinder(0.34, 0.06, 10, [1, 1, 1], [0.62, 0.4, 1]));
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
        // ballista: compact stone base + wooden crossbow
        const base = this.mesh('hBase', G.cylinder(0.5, 0.58, 0.32, 8, COL.stone, [0, 0, 0]));
        const ring = this.mesh('hRing', G.ring(0.58, 0.48, 16, [1, 1, 1], [1, 0.6, 0.2]));
        const frame = this.mesh('hFrame', G.box(0.44, 0.26, 0.82, COL.woodDark, [0, 0, 0]));
        const arm = this.mesh('hArm', G.box(0.36, 0.055, 0.055, COL.wood, [0.08, 0.06, 0.03]));
        const string = this.mesh('hString', G.box(0.025, 0.3, 0.025, [1, 1, 1], [1, 0.78, 0.35]));
        const winch = this.mesh('hWinch', G.cylinder(0.09, 0.09, 0.1, 6, COL.stoneDark, [0, 0, 0]));
        const bolt = this.mesh('hBolt', G.box(0.055, 0.055, 0.85, [1, 0.6, 0.2], [1, 0.6, 0.2]));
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
      // Placeholder: one colored cube per enemy type + a small glowing "eye"
      // cube on the front face so movement direction stays readable.
      const dims = {
        drone: { size: 0.75, eye: [1, 0.32, 0.26], eyeEmis: [0.95, 0.22, 0.18] },
        tank: { size: 1.05, eye: [1, 0.62, 0.22], eyeEmis: [0.95, 0.52, 0.16] },
        agile: { size: 0.9, eye: [1, 0.3, 0.28], eyeEmis: [0.95, 0.22, 0.18] }
      }[typeId] || { size: 0.8, eye: [1, 0.32, 0.26], eyeEmis: [0.95, 0.22, 0.18] };

      const rig = { type: typeId, parts: [], anim: {}, baseEmissive: 1, bodySize: dims.size };
      const body = {
        mesh: this.mesh('cubeBody' + typeId,
          G.box(dims.size, dims.size, dims.size, e.color, [0, 0, 0])),
        model: M.m4()
      };
      const eye = {
        mesh: this.mesh('cubeEye' + typeId,
          G.box(dims.size * 0.28, dims.size * 0.22, 0.08, dims.eye, dims.eyeEmis)),
        model: M.m4()
      };
      rig.parts.push(body, eye);
      rig.anim.body = body;
      rig.anim.eye = eye;
      return rig;
    }

    projectile(type, color) {
      if (type === 'pulse') {
        const mesh = this.mesh('projArrow', G.box(0.04, 0.04, 0.6, [1, 1, 1], color));
        return { mesh, model: M.m4() };
      }
      if (type === 'ion') {
        const mesh = this.mesh('projOrb', G.sphere(0.16, 8, [1, 1, 1], color));
        return { mesh, model: M.m4() };
      }
      const mesh = this.mesh('projBolt', G.box(0.06, 0.06, 1.0, [1, 1, 1], color));
      return { mesh, model: M.m4() };
    }
  }

  global.TD = global.TD || {};
  global.TD.Models = Models;
  if (typeof module !== 'undefined') module.exports = Models;
})(typeof window !== 'undefined' ? window : globalThis);
