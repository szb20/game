/* TD.Game — core simulation: economy, waves, towers, enemies, projectiles,
   particles. Fully DOM-free so it can be smoke-tested in Node. */
(function (global) {
  'use strict';

  const M = global.TD.Math;
  const C = global.TD.Config;

  let UID = 1;

  class Game {
    constructor() {
      this.reset();
      this.sfx = () => {};
      this.toast = () => {};
      this.onStats = null;
    }

    reset() {
      this.state = 'title';
      this.time = 0;
      this.speed = 1;
      this.paused = false;
      this.gold = C.START_GOLD;
      this.goldEarned = 0;
      this.coreHP = C.CORE_MAX_HP;
      this.waveIndex = -1;
      this.countdown = 0;
      this.waveNumber = 0;
      this.towers = [];
      this.enemies = [];
      this.projectiles = [];
      this.particles = [];
      this.rings = [];
      this.floats = [];
      this.shake = 0;
      this.kills = { drone: 0, tank: 0, agile: 0 };
      this.towersBuilt = 0;
      this.upgradesDone = 0;
      this.totalShots = 0;
      this.hitSfxCd = 0;
      this.spawnIndex = 0;
      this.spawnTimer = 0;
      this.waveClearedCount = 0;
      this.selectedPad = -1;
    }

    /* ---------------- lifecycle ---------------- */
    startGame() {
      this.reset();
      this.state = 'countdown';
      this.waveIndex = 0;
      this.waveNumber = 1;
      this.countdown = C.COUNTDOWN;
      this.sfx('waveAlarm');
    }

    skipCountdown() {
      if (this.state === 'countdown') {
        this.countdown = 0;
        this._beginWave();
      }
    }

    toggleSpeed() {
      this.speed = this.speed === 1 ? 2 : 1;
      return this.speed;
    }

    _beginWave() {
      this.state = 'wave';
      const w = C.WAVES[this.waveIndex];
      this.spawnIndex = 0;
      this.spawnTimer = 0.8;
      this.sfx('waveAlarm');
      this.toast('warning', `第 ${w.n} 波哥布林来袭！`);
      this.addRing(C.CORE_POS.x, C.CORE_POS.z, 1, 0.8, [1, 0.3, 0.3]);
    }

    _endWave() {
      const w = C.WAVES[this.waveIndex];
      const bonus = w.bonus;
      this.gold += bonus;
      this.goldEarned += bonus;
      this.waveClearedCount++;
      this.addFloat(0, 3.2, 0, `波次奖励 +${bonus}`, [0.3, 1, 0.6]);
      this.sfx('upgrade');
      if (this.waveIndex + 1 >= C.WAVES.length) {
        this.state = 'victory';
        this.sfx('victory');
        this.addRing(0, 0, 2, 2.2, [0.25, 0.9, 1]);
      } else {
        this.waveIndex++;
        this.waveNumber = this.waveIndex + 1;
        this.state = 'countdown';
        this.countdown = C.COUNTDOWN;
        this.toast('info', `第 ${this.waveNumber} 波哥布林将在 ${Math.ceil(this.countdown)} 秒后抵达`);
      }
    }

    _defeat() {
      if (this.state === 'defeat' || this.state === 'victory') return;
      this.state = 'defeat';
      this.sfx('defeat');
      this.addRing(0, 0, 2, 3, [1, 0.2, 0.2]);
    }

    /* ---------------- building ---------------- */
    towerAt(x, z, r) {
      const rr = r === undefined ? 1.5 : r;
      let best = null, bd = rr * rr;
      for (const t of this.towers) {
        const d2 = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
        if (d2 < bd) { bd = d2; best = t; }
      }
      return best;
    }

    canAfford(cost) { return this.gold >= cost; }

    _pathDist(x, z) {
      let best = 1e9;
      for (const key in C.PATHS) {
        const pts = C.PATHS[key];
        for (let i = 0; i < pts.length - 1; i++) {
          const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
          const dx = x1 - x0, dz = z1 - z0;
          const len2 = dx * dx + dz * dz;
          let t = len2 ? ((x - x0) * dx + (z - z0) * dz) / len2 : 0;
          t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t));
          if (d < best) best = d;
        }
      }
      return best;
    }

    snapToGrid(v) {
      const half = (C.TILE.count - 1) * C.TILE.size / 2;
      const i = Math.round((v + half) / C.TILE.size);
      return -half + i * C.TILE.size;
    }

    canBuildAt(x, z) {
      const B = C.BUILD;
      const gx = this.snapToGrid(x), gz = this.snapToGrid(z);
      if (Math.abs(gx) > B.maxCoord || Math.abs(gz) > B.maxCoord) return false;
      if (this._pathDist(gx, gz) < B.minPathDist) return false;
      if (Math.hypot(gx - C.CORE_POS.x, gz - C.CORE_POS.z) < B.minCoreDist) return false;
      for (const occ of C.OCCUPIED) {
        if (Math.abs(gx - occ[0]) < 1.5 && Math.abs(gz - occ[1]) < 1.5) return false;
      }
      for (const t of this.towers) {
        if (Math.hypot(gx - t.x, gz - t.z) < B.minTowerDist) return false;
      }
      return true;
    }

    tryBuild(x, z, typeId) {
      if (this.state !== 'wave' && this.state !== 'countdown') return false;
      const t = C.TOWERS[typeId];
      if (!t) return false;
      const gx = this.snapToGrid(x), gz = this.snapToGrid(z);
      if (!this.canBuildAt(gx, gz)) return false;
      if (this.gold < t.cost) {
        this.toast('error', `金币不足：${t.name} 需要 ${t.cost}`);
        this.sfx('denied');
        return false;
      }
      this.gold -= t.cost;
      this.towersBuilt++;
      const tower = {
        id: UID++,
        type: typeId,
        level: 1,
        cooldown: 0,
        yaw: Math.PI,
        targetYaw: 0,
        recoil: 0,
        corePulse: 0,
        builtTime: this.time,
        x: gx, z: gz
      };
      this.towers.push(tower);
      this.sfx('build');
      this.addRing(tower.x, tower.z, 1, 0.7, C.TOWERS[typeId].glow);
      this.spawnBurst(tower.x, 1.2, tower.z, C.TOWERS[typeId].glow, 8, 0.35);
      return true;
    }

    tryUpgrade(tower) {
      const t = tower || null;
      if (!t) return false;
      const def = C.TOWERS[t.type];
      if (t.level >= def.maxLevel) return false;
      const cost = this.upgradeCost(t);
      if (this.gold < cost) {
        this.toast('error', `金币不足：升级需要 ${cost}`);
        this.sfx('denied');
        return false;
      }
      this.gold -= cost;
      t.level++;
      this.upgradesDone++;
      this.sfx('upgrade');
      this.addRing(t.x, t.z, 1, 0.9, def.glow);
      this.spawnBurst(t.x, 1.8, t.z, def.glow, 10, 0.5);
      this.addFloat(t.x, 3.4, t.z, `升级 Lv.${t.level}`, def.glow);
      return true;
    }

    upgradeCost(tower) {
      if (!tower) return 0;
      return C.TOWERS[tower.type].upgradeCost;
    }

    towerStats(tower) {
      const def = C.TOWERS[tower.type];
      const l = tower.level - 1;
      return {
        damage: def.damage * (1 + def.levelUp.damage * l),
        range: def.range * (1 + def.levelUp.range * l),
        rate: def.rate * (1 + def.levelUp.rate * l),
        splash: def.splash,
        pierce: def.pierce
      };
    }

    /* ---------------- update ---------------- */
    update(dt) {
      if (this.paused) return;
      dt *= this.speed;
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 1.4);
      this.hitSfxCd = Math.max(0, this.hitSfxCd - dt);

      if (this.state === 'countdown') {
        this.countdown -= dt;
        if (this.countdown <= 0) {
          this.countdown = 0;
          this._beginWave();
        }
      }

      if (this.state === 'wave') this._updateWave(dt);
      if (this.state === 'wave' || this.state === 'countdown' ||
          this.state === 'victory' || this.state === 'defeat') {
        this._updateTowers(dt);
        this._updateProjectiles(dt);
      }
      this._updateEnemies(dt);
      this._updateEffects(dt);
    }

    _updateWave(dt) {
      const w = C.WAVES[this.waveIndex];
      if (this.spawnIndex < w.spawns.length) {
        this.spawnTimer -= dt;
        while (this.spawnTimer <= 0 && this.spawnIndex < w.spawns.length) {
          const s = w.spawns[this.spawnIndex++];
          this.spawnEnemy(s.type, s.gate);
          this.spawnTimer += w.interval;
        }
      } else if (!this.enemies.some((e) => e.state === 'alive')) {
        this._endWave();
      }
    }

    _updateTowers(dt) {
      for (const t of this.towers) {
        const def = C.TOWERS[t.type];
        const stats = this.towerStats(t);
        t.cooldown -= dt;
        t.recoil = Math.max(0, t.recoil - dt * 3);
        t.corePulse = Math.max(0, t.corePulse - dt * 4);

        const target = this._acquireTarget(t, stats.range);
        if (target) {
          const dx = target.x - t.x, dz = target.z - t.z;
          t.targetYaw = Math.atan2(dx, dz);
        }
        // shortest-arc yaw lerp
        let dy = t.targetYaw - t.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        t.yaw += dy * Math.min(1, dt * 12);

        if (target && t.cooldown <= 0) {
          t.cooldown = 1 / stats.rate;
          this._fire(t, target, stats, def);
        }
      }
    }

    _acquireTarget(tower, range) {
      let best = null, bestProg = -1;
      const r2 = range * range;
      for (const e of this.enemies) {
        if (e.state !== 'alive') continue;
        const d2 = M.dist2(tower.x, tower.z, e.x, e.z);
        if (d2 > r2) continue;
        const prog = e.seg + e.t;
        if (prog > bestProg) { bestProg = prog; best = e; }
      }
      return best;
    }

    _fire(tower, target, stats, def) {
      const sx = tower.x, sz = tower.z;
      const sy = def.id === 'phase' ? 1.5 : 1.15;
      const ang = tower.yaw;
      const px = sx + Math.sin(ang) * 1.0;
      const pz = sz + Math.cos(ang) * 1.0;
      this.projectiles.push({
        id: UID++,
        type: def.id,
        x: px, y: sy, z: pz,
        target,
        speed: def.projSpeed,
        damage: stats.damage,
        splash: stats.splash,
        pierce: stats.pierce,
        hitSet: new Set(),
        color: def.glow,
        life: 3,
        prevX: px, prevY: sy, prevZ: pz
      });
      tower.recoil = 1;
      tower.corePulse = 1;
      this.totalShots++;
      // muzzle flash particles
      const flash = def.glow;
      this.particles.push({
        center: [px, sy, pz], vel: [0, 0, 0],
        size: 0.28, sizeEnd: 0.08, color: flash, alpha: 0.9,
        life: 0.09, maxLife: 0.09, tex: 0
      });
      this.sfx(def.id + 'Shot');
    }

    _updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.projectiles.splice(i, 1);
          continue;
        }
        let tx, ty, tz;
        if (p.target && p.target.state === 'alive') {
          tx = p.target.x; ty = p.target.y; tz = p.target.z;
        } else {
          tx = p.x; ty = p.y; tz = p.z; // explode in place
          p.life = 0;
        }
        const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z;
        const dist = Math.hypot(dx, dy, dz);
        const step = p.speed * dt;
        if (dist <= Math.max(step, 0.28)) {
          p.x = tx; p.y = ty; p.z = tz;
          const survived = this._projectileHit(p);
          if (!survived) this.projectiles.splice(i, 1);
          continue;
        }
        p.prevX = p.x; p.prevY = p.y; p.prevZ = p.z;
        p.x += dx / dist * step;
        p.y += dy / dist * step;
        p.z += dz / dist * step;
        // subtle trail particles (no jitter, short-lived)
        if (Math.random() < 0.3) {
          this.particles.push({
            center: [p.x, p.y, p.z], vel: [0, 0, 0],
            size: 0.14, sizeEnd: 0.02, color: p.color, alpha: 0.45,
            life: 0.14, maxLife: 0.14, tex: 0
          });
        }
      }
    }

    _projectileHit(p) {
      const hit = p.target && p.target.state === 'alive' ? p.target : null;
      if (hit) {
        this._damageEnemy(hit, p.damage, p.color);
        p.hitSet.add(hit.id);
      }
      if (p.splash > 0) {
        const r2 = p.splash * p.splash;
        for (const e of this.enemies) {
          if (e.state !== 'alive' || p.hitSet.has(e.id)) continue;
          if (M.dist2(p.x, p.z, e.x, e.z) <= r2) {
            this._damageEnemy(e, p.damage * 0.6, p.color);
            p.hitSet.add(e.id);
          }
        }
      }
      if (p.pierce > 0) {
        const next = this._nextPierceTarget(p, p.hitSet);
        if (next) {
          p.target = next;
          p.pierce--;
          p.life = 3;
          this.spawnBurst(p.x, p.y, p.z, p.color, 3, 0.2);
          return true;
        }
      }
      // impact fx
      this.spawnBurst(p.x, p.y, p.z, p.color, 5, 0.28);
      this.addRing(p.x, p.z, 0.5, 0.28, p.color);
      return false;
    }

    _nextPierceTarget(p, hitSet) {
      let best = null, bestDist = 1e9;
      for (const e of this.enemies) {
        if (e.state !== 'alive' || hitSet.has(e.id)) continue;
        const d = M.dist(p.x, p.z, e.x, e.z);
        if (d < 2.4 && d < bestDist) { bestDist = d; best = e; }
      }
      return best;
    }

    _updateEnemies(dt) {
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.state !== 'alive') {
          this.enemies.splice(i, 1);
          continue;
        }
        e.flash = Math.max(0, e.flash - dt);
        e.wob += dt * e.wobSpeed;
        let spd = e.speed * dt;
        while (spd > 0 && e.state === 'alive') {
          const seg = C.PATHS[e.gate];
          if (e.seg >= seg.length - 1) {
            // reached core
            this._enemyReachedCore(e);
            break;
          }
          const [x0, z0] = seg[e.seg];
          const [x1, z1] = seg[e.seg + 1];
          const dx = x1 - x0, dz = z1 - z0;
          const len = Math.hypot(dx, dz);
          const remaining = (1 - e.t) * len;
          if (spd >= remaining) {
            spd -= remaining;
            e.seg++;
            e.t = 0;
          } else {
            e.t += spd / len;
            spd = 0;
          }
        }
        if (e.state !== 'alive') {
          this.enemies.splice(i, 1);
          continue;
        }
        const pos = this._enemyPos(e);
        e.x = pos.x; e.z = pos.z; e.y = pos.y;
        e.heading = pos.heading;
      }
    }

    _enemyPos(e) {
      const seg = C.PATHS[e.gate];
      const [x0, z0] = seg[e.seg];
      const [x1, z1] = seg[Math.min(e.seg + 1, seg.length - 1)];
      const t = Math.min(e.t, 1);
      const x = M.lerp(x0, x1, t);
      const z = M.lerp(z0, z1, t);
      const heading = Math.atan2(x1 - x0, z1 - z0);
      return { x, z, y: e.hoverY, heading };
    }

    spawnEnemy(type, gate) {
      const def = C.ENEMIES[type];
      const scale = C.WAVE_SCALE(this.waveNumber);
      const hp = def.hp * scale.hp;
      const speed = def.speed * scale.speed * M.rand(0.94, 1.04);
      const [sx, sz] = C.PATHS[gate][0];
      const enemy = {
        id: UID++,
        type, gate,
        seg: 0, t: 0,
        x: sx, z: sz,
        y: type === 'tank' ? 0.525 : (type === 'drone' ? 0.375 : 0.45),
        hoverY: type === 'tank' ? 0.525 : (type === 'drone' ? 0.375 : 0.45),
        heading: 0,
        hp, maxHp: hp,
        speed,
        gold: Math.round(def.gold * scale.gold),
        radius: def.radius,
        coreDamage: def.coreDamage,
        state: 'alive',
        flash: 0,
        wob: Math.random() * 10,
        wobSpeed: type === 'agile' ? 7 : 2.5,
        spawnT: 0
      };
      this.enemies.push(enemy);
      this.addRing(sx, sz, 0.8, 0.55, def.glow);
      this.spawnBurst(sx, enemy.y, sz, def.glow, 5, 0.3);
      return enemy;
    }

    _damageEnemy(e, dmg, color) {
      if (e.state !== 'alive') return;
      e.hp -= dmg;
      e.flash = 0.14;
      // small hit spark
      this.particles.push({
        center: [e.x, e.y + 0.4, e.z], vel: [0, 0.6, 0],
        size: 0.2, sizeEnd: 0.04, color, alpha: 0.9,
        life: 0.1, maxLife: 0.1, tex: 0
      });
      if (this.hitSfxCd <= 0) {
        this.sfx('hit');
        this.hitSfxCd = 0.07;
      }
      if (e.hp <= 0) this._killEnemy(e);
    }

    _killEnemy(e) {
      if (e.state !== 'alive') return;
      e.state = 'dead';
      const def = C.ENEMIES[e.type];
      this.gold += e.gold;
      this.goldEarned += e.gold;
      this.kills[e.type]++;
      this.addFloat(e.x, e.y + 1.2, e.z, `+${e.gold}`, [0.3, 1, 0.6]);
      this.spawnBurst(e.x, e.y, e.z, def.glow, e.type === 'tank' ? 14 : 8, e.type === 'tank' ? 1.4 : 0.8);
      this.addRing(e.x, e.z, 0.8, e.type === 'tank' ? 0.9 : 0.5, def.glow);
      this.sfx('explosion', e.type === 'tank');
    }

    _enemyReachedCore(e) {
      e.state = 'dead';
      this.coreHP -= e.coreDamage;
      this.shake = Math.max(this.shake, 0.45);
      this.addFloat(0, 3.8, 0, `-${e.coreDamage} 村庄受袭`, [1, 0.3, 0.35]);
      this.addRing(0, 0, 2, 1.0, [1, 0.25, 0.3]);
      this.sfx('coreHit');
      this.toast('error', `村庄遭到冲击，损失 ${e.coreDamage} 生机值！`);
      if (this.coreHP <= 0) {
        this.coreHP = 0;
        this._defeat();
      }
    }

    /* ---------------- effects ---------------- */
    spawnBurst(x, y, z, color, count, power) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const b = (Math.random() - 0.5) * Math.PI;
        const sp = M.rand(0.5, 2.6) * power;
        this.particles.push({
          center: [x, y, z],
          vel: [Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 0.8, Math.sin(a) * Math.cos(b) * sp],
          size: M.rand(0.12, 0.4) * (1 + power),
          sizeEnd: 0.03,
          color,
          alpha: 1,
          life: M.rand(0.25, 0.7),
          maxLife: 0.7,
          tex: Math.random() < 0.75 ? 0 : 1
        });
      }
    }

    addRing(x, z, r0, life, color) {
      this.rings.push({ x, z, r: r0, life, maxLife: life, color });
    }

    addFloat(x, y, z, text, color) {
      this.floats.push({ x, y, z, text, color, life: 1.4, maxLife: 1.4 });
    }

    _updateEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.center[0] += p.vel[0] * dt;
        p.center[1] += p.vel[1] * dt;
        p.center[2] += p.vel[2] * dt;
        p.vel[1] -= 1.6 * dt;
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) { this.rings.splice(i, 1); continue; }
        const k = 1 - r.life / r.maxLife;
        r.r = r.r + 7 * dt;
        r.alpha = Math.max(0, r.life / r.maxLife);
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.life -= dt;
        f.y += dt * 0.9;
        if (f.life <= 0) this.floats.splice(i, 1);
      }
    }

    /* ---------------- stats / helpers ---------------- */
    enemiesRemaining() {
      const w = C.WAVES[this.waveIndex];
      const spawned = this.waveIndex >= 0 && w ? w.spawns.length : 0;
      const leftToSpawn = spawned - this.spawnIndex;
      return this.enemies.length + Math.max(0, leftToSpawn);
    }

    waveDef() { return this.waveIndex >= 0 ? C.WAVES[this.waveIndex] : null; }

    getStats() {
      return {
        wavesCleared: this.waveClearedCount,
        kills: this.kills.drone + this.kills.tank + this.kills.agile,
        goldEarned: this.goldEarned,
        towersBuilt: this.towersBuilt,
        upgradesDone: this.upgradesDone,
        totalShots: this.totalShots,
        coreHP: this.coreHP,
        coreMaxHP: C.CORE_MAX_HP
      };
    }
  }

  global.TD = global.TD || {};
  global.TD.Game = Game;
  if (typeof module !== 'undefined') module.exports = Game;
})(typeof window !== 'undefined' ? window : globalThis);
