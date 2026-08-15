/* TD.UI — DOM HUD controller: screens, panels, projections, toasts. */
(function (global) {
  'use strict';

  const M = global.TD.Math;
  const C = global.TD.Config;

  class UI {
    constructor(engine, game) {
      this.engine = engine;
      this.game = game;
      this.onStart = null;

      this.$ = (id) => document.getElementById(id);
      this.el = {
        hud: this.$('hud'),
        waveNum: this.$('wave-num'),
        waveEnemies: this.$('wave-enemies'),
        waveTimer: this.$('wave-timer'),
        corePct: this.$('core-pct'),
        coreBar: this.$('core-bar'),
        coreFill: this.$('core-bar-fill'),
        gold: this.$('gold-value'),
        hint: this.$('hint-text'),
        btnSpeed: this.$('btn-speed'),
        btnMute: this.$('btn-mute'),
        countdown: this.$('countdown-overlay'),
        countdownNum: this.$('countdown-num'),
        countdownLabel: this.$('countdown-label'),
        buildPanel: this.$('build-panel'),
        buildPadName: this.$('build-pad-name'),
        buildBody: this.$('build-body'),
        toasts: this.$('toasts'),
        hpLayer: this.$('hp-layer'),
        floatLayer: this.$('float-layer'),
        title: this.$('title-screen'),
        endScreen: this.$('end-screen'),
        endBadge: this.$('end-badge'),
        endTitle: this.$('end-title'),
        endStats: this.$('end-stats'),
        btnStart: this.$('btn-start'),
        btnRestart: this.$('btn-restart'),
        btnSkip: this.$('btn-skip'),
        btnCloseBuild: this.$('btn-close-build')
      };

      this.hpPool = [];
      this.floatPool = [];
      this.toastTimers = [];
      this.selectedPad = -1;
      this.selectedSpot = null;
      this.selectedTower = null;
      this.hoverTile = null;
      this.icons = {};

      this._bindEvents();
      this._makeIcons();
      this._buildHpPool(48);
      this._buildFloatPool(24);
    }

    /* ---------------- setup ---------------- */
    _bindEvents() {
      const g = this.game;
      g.sfx = (name, big) => {
        const a = global.TD.audio;
        if (a && a[name]) a[name](big);
      };
      g.toast = (type, msg) => this.toast(type, msg);

      this.el.btnStart.addEventListener('click', () => {
        global.TD.audio.init();
        global.TD.audio.resume();
        global.TD.audio.uiClick();
        if (this.onStart) this.onStart();
      });
      this.el.btnRestart.addEventListener('click', () => {
        global.TD.audio.uiClick();
        if (this.onStart) this.onStart();
      });
      this.el.btnSkip.addEventListener('click', () => {
        global.TD.audio.uiClick();
        g.skipCountdown();
      });
      this.el.btnCloseBuild.addEventListener('click', () => this.closePanel());

      this.el.btnSpeed.addEventListener('click', () => {
        const sp = g.toggleSpeed();
        this.el.btnSpeed.textContent = '速度 ×' + sp;
        global.TD.audio.uiClick();
      });
      this.el.btnMute.addEventListener('click', () => {
        const a = global.TD.audio;
        a.setMuted(!a.muted);
        this.el.btnMute.textContent = a.muted ? '音效 关' : '音效 开';
        if (!a.muted) a.uiClick();
      });

      document.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (e.code === 'Space') {
          e.preventDefault();
          if (g.state === 'countdown') { g.skipCountdown(); global.TD.audio.uiClick(); }
        } else if (e.key === 'Escape') {
          this.closePanel();
        } else if (e.key === 's' || e.key === 'S') {
          this.el.btnSpeed.click();
        } else if (e.key === 'm' || e.key === 'M') {
          this.el.btnMute.click();
        } else if (e.key === '1' || e.key === '2' || e.key === '3') {
          const types = ['pulse', 'ion', 'phase'];
          if (this.selectedSpot && !g.towerAt(this.selectedSpot.x, this.selectedSpot.z, 1.2)) {
            if (g.tryBuild(this.selectedSpot.x, this.selectedSpot.z, types[e.key - 1])) {
              this.closePanel();
            }
          }
        }
      });

      const canvas = this.engine.canvas;
      canvas.addEventListener('mousedown', (e) => this._onCanvasClick(e));
      canvas.addEventListener('mousemove', (e) => this._onCanvasMove(e));
    }

    _makeIcons() {
      const draw = (id, color, fn) => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0a1420';
        ctx.fillRect(0, 0, 64, 64);
        const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        g.addColorStop(0, 'rgba(255,255,255,0.10)');
        g.addColorStop(1, 'rgba(0,0,0,0.5)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        fn(ctx, color);
        this.icons[id] = c;
      };
      draw('pulse', '#e8c15a', (ctx, col) => {
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(32, 32, 17, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillRect(20, 24, 7, 16); ctx.fillRect(37, 24, 7, 16);
      });
      draw('ion', '#9a5bff', (ctx, col) => {
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(32, 32, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(32, 32, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(32, 32, 4, 0, Math.PI * 2); ctx.fill();
      });
      draw('phase', '#ff8c1a', (ctx, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + i * Math.PI * 2 / 3;
          const x0 = 32 + Math.cos(a) * 12, y0 = 32 + Math.sin(a) * 12;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(32, 32, 8, 0, Math.PI * 2); ctx.stroke();
      });
    }

    _buildHpPool(n) {
      for (let i = 0; i < n; i++) {
        const d = document.createElement('div');
        d.className = 'hp-bar hidden';
        d.innerHTML = '<i></i>';
        this.el.hpLayer.appendChild(d);
        this.hpPool.push(d);
      }
    }

    _buildFloatPool(n) {
      for (let i = 0; i < n; i++) {
        const d = document.createElement('div');
        d.className = 'float-text hidden';
        this.el.floatLayer.appendChild(d);
        this.floatPool.push(d);
      }
    }

    /* ---------------- projection ---------------- */
    project(p) {
      const clip = M.m4transform(this.engine.projView, p);
      if (clip.z > 1 || clip.z < -1) return null;
      const cw = this.engine.canvas.clientWidth;
      const ch = this.engine.canvas.clientHeight;
      return {
        x: (clip.x * 0.5 + 0.5) * cw,
        y: (1 - (clip.y * 0.5 + 0.5)) * ch,
        depth: clip.z
      };
    }

    /* ---------------- screens ---------------- */
    showTitle() {
      this.el.title.classList.remove('hidden');
      this.el.hud.classList.add('hidden');
      this.el.endScreen.classList.add('hidden');
      this.closePanel();
    }

    showBattle() {
      this.el.title.classList.add('hidden');
      this.el.endScreen.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.closePanel();
      this.el.hint.textContent = '点击草地格建造防御工事，守护村庄';
    }

    showEnd(victory, stats) {
      this.el.endScreen.classList.remove('hidden');
      this.el.endScreen.classList.toggle('victory', victory);
      this.el.endScreen.classList.toggle('defeat', !victory);
      this.el.endBadge.classList.remove('hidden');
      this.el.endBadge.textContent = victory ? '// 村庄得救' : '// 村庄沦陷';
      this.el.endTitle.textContent = victory ? '绿潮退去，村庄安宁' : '哥布林攻破了村庄……';
      const rows = [
        ['已坚守波次', stats.wavesCleared + ' / 5'],
        ['击退哥布林', stats.kills],
        ['累计金币', stats.goldEarned],
        ['建造工事', stats.towersBuilt],
        ['升级次数', stats.upgradesDone],
        ['总射击数', stats.totalShots],
        ['村庄生机剩余', stats.coreHP + ' / ' + stats.coreMaxHP]
      ];
      this.el.endStats.innerHTML = rows.map(([k, v]) =>
        `<div><span>${k}</span><b>${v}</b></div>`).join('');
      this.closePanel();
    }

    /* ---------------- build panel ---------------- */
    selectSpot(x, z) {
      this.selectedSpot = { x, z };
      this.selectedTower = null;
      this.game.selectedPad = -1;
      this.el.buildPanel.classList.remove('hidden');
      this.el.buildPadName.textContent = `建造点 (${x.toFixed(1)}, ${z.toFixed(1)})`;
      this.el.buildBody.innerHTML = '';
      for (const id of ['pulse', 'ion', 'phase']) {
        this.el.buildBody.appendChild(this._buildCard(id));
      }
      global.TD.audio.uiClick();
    }

    selectTower(t) {
      this.selectedSpot = null;
      this.selectedTower = t;
      this.game.selectedPad = -1;
      this.el.buildPanel.classList.remove('hidden');
      this.el.buildPadName.textContent = `${C.TOWERS[t.type].name} · Lv.${t.level}`;
      this.el.buildBody.innerHTML = '';
      this.el.buildBody.appendChild(this._upgradeCard(t));
      global.TD.audio.uiClick();
    }

    _buildCard(id) {
      const t = C.TOWERS[id];
      const can = this.game.canAfford(t.cost);
      const card = document.createElement('div');
      card.className = 'tower-card' + (can ? '' : ' disabled');
      const dmg = Math.round(t.damage);
      const range = t.range.toFixed(1);
      const rate = t.rate.toFixed(1);
      const extra = t.splash > 0 ? `· 范围 ${t.splash.toFixed(1)}` : (t.pierce > 0 ? `· 贯穿 ${t.pierce} 目标` : '');
      card.innerHTML = `
        <div class="tc-top">
          <canvas width="64" height="64"></canvas>
          <div>
            <h3>${t.name}</h3>
            <div class="tc-en">${t.en}</div>
          </div>
        </div>
        <div class="tc-stats">伤害 <b>${dmg}</b> · 射程 <b>${range}</b> · 射速 <b>${rate}/s</b>${extra}</div>
        <div class="tc-desc">${t.desc}</div>
        <div class="tc-cost">建造花费 <span class="${can ? '' : 'insufficient'}">${t.cost} 金币</span></div>
        <button class="tc-btn" ${can ? '' : 'disabled'}>建 造</button>
      `;
      card.querySelector('canvas').getContext('2d').drawImage(this.icons[id], 0, 0, 64, 64);
      const btn = card.querySelector('.tc-btn');
      btn.addEventListener('click', () => {
        if (this.selectedSpot && this.game.tryBuild(this.selectedSpot.x, this.selectedSpot.z, id)) {
          this.closePanel();
        }
      });
      return card;
    }

    _upgradeCard(tower) {
      const def = C.TOWERS[tower.type];
      const cur = this.game.towerStats(tower);
      const nextLv = Math.min(tower.level + 1, def.maxLevel);
      const next = this.game.towerStats({ type: tower.type, level: nextLv });
      const maxed = tower.level >= def.maxLevel;
      const cost = this.game.upgradeCost(tower.padIndex);
      const can = !maxed && this.game.canAfford(cost);
      const card = document.createElement('div');
      card.className = 'upgrade-card';
      let lvHtml = '';
      for (let i = 1; i <= def.maxLevel; i++) {
        lvHtml += `<div class="lv ${i === tower.level ? 'active' : ''}">LV ${i}</div>`;
      }
      const glow = `rgb(${(def.glow[0] * 255) | 0},${(def.glow[1] * 255) | 0},${(def.glow[2] * 255) | 0})`;
      card.innerHTML = `
        <h3 style="color:${glow}">${def.name} <span style="color:#6f9db0;font-size:11px">${def.en}</span></h3>
        <div class="lv-row">${lvHtml}</div>
        <div class="u-stats">
          伤害 <b>${Math.round(cur.damage)}</b> → <b style="color:${can ? '#3dffa0' : '#6f9db0'}">${Math.round(next.damage)}</b><br>
          射程 <b>${cur.range.toFixed(1)}</b> → <b style="color:${can ? '#3dffa0' : '#6f9db0'}">${next.range.toFixed(1)}</b><br>
          射速 <b>${cur.rate.toFixed(1)}/s</b> → <b style="color:${can ? '#3dffa0' : '#6f9db0'}">${next.rate.toFixed(1)}/s</b>
        </div>
        <div class="u-cost">${maxed ? '已提升至最高级别' : `升级花费 <span class="${can ? '' : 'insufficient'}">${cost} 金币</span>`}</div>
        <button class="tc-btn" ${can ? '' : 'disabled'}>升 级</button>
      `;
      card.querySelector('.tc-btn').addEventListener('click', () => {
        if (this.selectedTower && this.game.tryUpgrade(this.selectedTower)) {
          const t = this.game.towerAt(this.selectedTower.x, this.selectedTower.z, 1.5);
          if (t) this.selectTower(t); // refresh panel
        }
      });
      return card;
    }

    closePanel() {
      this.el.buildPanel.classList.add('hidden');
      this.selectedPad = -1;
      this.selectedSpot = null;
      this.selectedTower = null;
      this.game.selectedPad = -1;
    }

    _unproject(mx, my) {
      const inv = M.m4invert(this.engine.projView);
      const cw = this.engine.canvas.clientWidth, ch = this.engine.canvas.clientHeight;
      const ndcX = (mx / Math.max(1, cw)) * 2 - 1;
      const ndcY = 1 - (my / Math.max(1, ch)) * 2;
      const p0 = M.m4transform(inv, { x: ndcX, y: ndcY, z: -1 });
      const p1 = M.m4transform(inv, { x: ndcX, y: ndcY, z: 1 });
      const dy = p1.y - p0.y;
      if (Math.abs(dy) < 1e-6) return null;
      const t = (0 - p0.y) / dy;
      return { x: p0.x + (p1.x - p0.x) * t, z: p0.z + (p1.z - p0.z) * t };
    }

    _tileReason(gx, gz) {
      const B = C.BUILD;
      if (Math.abs(gx) > B.maxCoord || Math.abs(gz) > B.maxCoord) return '超出了村庄范围';
      if (this.game._pathDist(gx, gz) < B.minPathDist) return '这是哥布林的道路，不能建造';
      if (Math.hypot(gx - C.CORE_POS.x, gz - C.CORE_POS.z) < B.minCoreDist) return '离村庄圣树太近';
      if (C.OCCUPIED.some((o) => Math.abs(gx - o[0]) < 1.5 && Math.abs(gz - o[1]) < 1.5)) return '这里已经有建筑了';
      return '这里无法建造';
    }

    /* ---------------- canvas picking ---------------- */
    _onCanvasClick(e) {
      if (this.game.state !== 'wave' && this.game.state !== 'countdown') return;
      const rect = this.engine.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      // 1. tower hit test (screen space)
      let hitTower = null, best = 1e9;
      for (const t of this.game.towers) {
        const p = this.project({ x: t.x, y: 1.2, z: t.z });
        if (!p) continue;
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < 54 && d < best) { best = d; hitTower = t; }
      }
      if (hitTower) { this.selectTower(hitTower); return; }
      // 2. ground pick -> snap to build grid
      const w = this._unproject(mx, my);
      if (!w) { this.closePanel(); return; }
      const gx = this.game.snapToGrid(w.x);
      const gz = this.game.snapToGrid(w.z);
      if (this.game.canBuildAt(gx, gz)) {
        this.selectSpot(gx, gz);
        return;
      }
      this.closePanel();
      const nearTower = this.game.towerAt(gx, gz, 1.2);
      if (!nearTower) {
        this.toast('warning', this._tileReason(gx, gz));
      }
    }

    _onCanvasMove(e) {
      // hover hint: tower / buildable ground
      if (this.game.state !== 'wave' && this.game.state !== 'countdown') {
        this.hoverTile = null;
        return;
      }
      const rect = this.engine.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      for (const t of this.game.towers) {
        const p = this.project({ x: t.x, y: 1.2, z: t.z });
        if (!p) continue;
        if (Math.hypot(p.x - mx, p.y - my) < 46) {
          this.hoverTile = null;
          this.el.hint.textContent = `${C.TOWERS[t.type].name} Lv.${t.level} — 点击升级`;
          return;
        }
      }
      const w = this._unproject(mx, my);
      if (!w) { this.hoverTile = null; return; }
      const gx = this.game.snapToGrid(w.x);
      const gz = this.game.snapToGrid(w.z);
      const ok = this.game.canBuildAt(gx, gz);
      this.hoverTile = { x: gx, z: gz, ok };
      if (ok) {
        this.el.hint.textContent = `(${gx.toFixed(1)}, ${gz.toFixed(1)}) — 点击建造防御工事`;
      } else {
        this.el.hint.textContent = this._tileReason(gx, gz);
      }
    }

    /* ---------------- toasts ---------------- */
    toast(type, msg) {
      const d = document.createElement('div');
      d.className = 'toast ' + type;
      d.textContent = msg;
      this.el.toasts.appendChild(d);
      const timer = setTimeout(() => {
        if (d.parentNode) d.parentNode.removeChild(d);
        const i = this.toastTimers.indexOf(timer);
        if (i >= 0) this.toastTimers.splice(i, 1);
      }, 3100);
      this.toastTimers.push(timer);
      if (this.toastTimers.length > 5) {
        const old = this.toastTimers.shift();
        clearTimeout(old);
        if (this.el.toasts.firstChild) this.el.toasts.removeChild(this.el.toasts.firstChild);
      }
    }

    /* ---------------- per-frame ---------------- */
    frame() {
      const g = this.game;

      // HUD
      this.el.gold.textContent = Math.floor(g.gold);
      const pct = Math.max(0, g.coreHP / C.CORE_MAX_HP * 100);
      this.el.corePct.textContent = Math.floor(pct) + '%';
      this.el.coreFill.style.width = pct + '%';
      this.el.coreFill.classList.toggle('danger', pct <= 30);
      this.el.waveNum.textContent =
        (g.waveIndex >= 0 ? String(g.waveNumber).padStart(2, '0') : '--') + '/05';
      this.el.waveEnemies.textContent = g.enemiesRemaining();
      if (g.state === 'countdown') {
        this.el.waveTimer.textContent = Math.ceil(g.countdown) + 's';
      } else if (g.state === 'wave') {
        this.el.waveTimer.textContent = '进攻中';
      } else {
        this.el.waveTimer.textContent = '--';
      }

      // countdown overlay
      if (g.state === 'countdown' && g.waveNumber > 0) {
        const n = Math.max(1, Math.ceil(g.countdown));
        this.el.countdown.classList.remove('hidden');
        this.el.countdownNum.textContent = n;
        this.el.countdownLabel.textContent =
          g.waveNumber === 1 ? '第一波哥布林逼近中' : `第 ${g.waveNumber} 波哥布林逼近中`;
        if (n !== this._lastCount) {
          this._lastCount = n;
          global.TD.audio.beep();
        }
      } else {
        this.el.countdown.classList.add('hidden');
        this._lastCount = -1;
      }

      // HP bars
      let hpi = 0;
      for (const e of g.enemies) {
        if (e.state !== 'alive') continue;
        if (e.hp >= e.maxHp) continue;
        if (hpi >= this.hpPool.length) break;
        const p = this.project({ x: e.x, y: e.y + 0.9, z: e.z });
        if (!p) continue;
        const bar = this.hpPool[hpi++];
        bar.classList.remove('hidden');
        bar.style.left = p.x + 'px';
        bar.style.top = p.y + 'px';
        bar.querySelector('i').style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
      }
      for (; hpi < this.hpPool.length; hpi++) this.hpPool[hpi].classList.add('hidden');

      // floating texts
      let fi = 0;
      for (const f of g.floats) {
        if (fi >= this.floatPool.length) break;
        const p = this.project({ x: f.x, y: f.y, z: f.z });
        if (!p) continue;
        const d = this.floatPool[fi++];
        d.classList.remove('hidden');
        d.style.left = p.x + 'px';
        d.style.top = p.y + 'px';
        d.style.color = `rgb(${(f.color[0] * 255) | 0},${(f.color[1] * 255) | 0},${(f.color[2] * 255) | 0})`;
        d.style.opacity = Math.max(0, f.life / f.maxLife);
        d.textContent = f.text;
      }
      for (; fi < this.floatPool.length; fi++) this.floatPool[fi].classList.add('hidden');
    }
  }

  global.TD = global.TD || {};
  global.TD.UI = UI;
  if (typeof module !== 'undefined') module.exports = UI;
})(typeof window !== 'undefined' ? window : globalThis);
