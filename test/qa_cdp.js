/* Headless Edge + CDP visual/console QA.
   Usage: node test/qa_cdp.js [title|demo]
   Verifies the page loads without JS/GL errors, the game simulation runs,
   and takes screenshots that are statistically analyzed (dark base + neon). */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const ROOT = path.resolve(__dirname, '..');
const URL = (qs) => 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/') + (qs || '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTargets() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${PORT}/json/list`, (r) => {
          let d = '';
          r.on('data', (c) => (d += c));
          r.on('end', () => resolve(d));
        }).on('error', reject);
      });
      const list = JSON.parse(res);
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('CDP endpoint not reachable');
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        this.errors.push('EXCEPTION: ' + (d.exception ? d.exception.description : d.text));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.errors.push('CONSOLE.ERROR: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        this.errors.push('LOG.ERROR: ' + msg.params.entry.text);
      }
    };
  }

  async send(method, params) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }

  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('EVAL: ' + r.exceptionDetails.text);
    return r.result ? r.result.value : undefined;
  }
}

/* ---------- PNG decode (RGB/RGBA, 8-bit, all filters) ---------- */
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png');
  let pos = 8, w = 0, h = 0, bitDepth = 0, colorType = 0, idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : (colorType === 2 ? 3 : (colorType === 0 ? 1 : 4));
  const stride = w * channels;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.from(line);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = cur[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pred = pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
        v = (v + pred) & 255;
      }
      cur[x] = v;
    }
    for (let x = 0; x < stride; x++) {
      const ch = x % channels;
      const v = cur[x];
      if (channels === 1) {
        out[(y * w + Math.floor(x / channels)) * 4 + 0] = v;
        out[(y * w + Math.floor(x / channels)) * 4 + 1] = v;
        out[(y * w + Math.floor(x / channels)) * 4 + 2] = v;
        out[(y * w + Math.floor(x / channels)) * 4 + 3] = 255;
      } else if (ch < 4) {
        out[(y * w + Math.floor(x / channels)) * 4 + ch] = v;
      }
      if (channels === 3 && ch === 2) out[(y * w + Math.floor(x / channels)) * 4 + 3] = 255;
    }
    prev = cur;
  }
  return { w, h, data: out };
}

function analyze(pngPath, label) {
  const png = decodePNG(fs.readFileSync(pngPath));
  const { w, h, data } = png;
  let sum = 0, dark = 0, bright = 0;
  let cyan = 0, magenta = 0, orange = 0, red = 0, green = 0, warm = 0;
  let centerSum = 0, centerN = 0, hudSum = 0, hudN = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const o = (y * w + x) * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const lum = (r + g + b) / 3;
      sum += lum;
      if (lum < 0.08 * 255) dark++;
      if (lum > 0.55 * 255) bright++;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const delta = max - min;
      if (delta > 35) {
        let hue = 0;
        if (max === r) hue = ((g - b) / delta) % 6;
        else if (max === g) hue = (b - r) / delta + 2;
        else hue = (r - g) / delta + 4;
        hue = (hue * 60 + 360) % 360;
        if (hue >= 150 && hue <= 215) cyan++;
        else if (hue >= 270 && hue <= 335) magenta++;
        else if (hue >= 10 && hue <= 55) orange++;
        else if (hue >= 335 || hue <= 15) red++;
        else if (hue >= 80 && hue <= 150) green++;
      }
      if (Math.abs(x - w / 2) < w * 0.12 && Math.abs(y - h / 2) < h * 0.18) {
        centerSum += lum; centerN++;
      }
      if (x < w * 0.3 && y < h * 0.16) { hudSum += lum; hudN++; }
    }
  }
  const n = (w / 2) * (h / 2);
  console.log(`[${label}] ${pngPath}`);
  console.log(`  size=${w}x${h} meanLum=${(sum / n).toFixed(1)} dark%=${(dark / n * 100).toFixed(1)} bright%=${(bright / n * 100).toFixed(1)}`);
  console.log(`  neon: cyan=${(cyan / n * 100).toFixed(2)}% magenta=${(magenta / n * 100).toFixed(2)}% orange=${(orange / n * 100).toFixed(2)}% red=${(red / n * 100).toFixed(2)}% green=${(green / n * 100).toFixed(2)}%`);
  console.log(`  centerLum=${(centerSum / centerN).toFixed(1)} hudLum=${(hudSum / hudN).toFixed(1)}`);
  return { mean: sum / n };
}

async function main() {
  const mode = process.argv[2] || 'demo';
  const userData = fs.mkdtempSync(path.join(require('os').tmpdir(), 'edge-qa-'));
  const edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`,
    '--window-size=1600,1000', '--hide-scrollbars', '--force-device-scale-factor=1',
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    const target = await getTargets();
    const cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    const shots = [];

    // ---- title ----
    await cdp.send('Page.navigate', { url: URL('') });
    await sleep(5000);
    const titleOk = await cdp.eval(`!!window.__engine && !!document.querySelector('#title-screen') && !document.querySelector('#title-screen').classList.contains('hidden')`);
    const glErrTitle = await cdp.eval(`window.__engine ? window.__engine.gl.getError() : -1`);
    await cdp.send('Page.captureScreenshot', { format: 'png' }).then((r) => {
      const f = path.join(ROOT, '_qa_title.png');
      fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
      shots.push(f);
    });

    // ---- demo battle ----
    await cdp.send('Page.navigate', { url: URL('?demo=1') });
    await sleep(2000);
    const state = await cdp.eval(`JSON.stringify({
      state: window.__game.state,
      wave: window.__game.waveNumber,
      gold: Math.floor(window.__game.gold),
      towers: window.__game.towers.length,
      shots: window.__game.totalShots,
      kills: window.__game.kills,
      enemies: window.__game.enemies.length,
      alive: window.__game.enemies.filter(e => e.state === 'alive').length,
      coreHP: window.__game.coreHP,
      glError: window.__engine.gl.getError(),
      canvas: [window.__engine.canvas.width, window.__engine.canvas.height],
      webgl: !!window.__engine.gl
    })`);
    console.log('[demo] state:', state);
    const s = JSON.parse(state);
    if (!s.webgl) throw new Error('WebGL context missing');
    if (s.glError !== 0) throw new Error('GL error ' + s.glError);
    if (s.state !== 'wave') throw new Error('expected wave state, got ' + s.state);

    // wait for combat to develop
    await sleep(13000);
    const combat = await cdp.eval(`JSON.stringify({
      shots: window.__game.totalShots,
      kills: window.__game.kills,
      alive: window.__game.enemies.filter(e => e.state === 'alive').length,
      projectiles: window.__game.projectiles.length,
      particles: window.__game.particles.length,
      rings: window.__game.rings.length,
      state: window.__game.state,
      coreHP: window.__game.coreHP,
      glError: window.__engine.gl.getError()
    })`);
    console.log('[demo] combat:', combat);
    const c = JSON.parse(combat);
    if (c.shots === 0) throw new Error('no shots fired — combat broken');
    if (c.glError !== 0) throw new Error('GL error during combat ' + c.glError);
    if (c.alive === 0 && c.kills.drone + c.kills.tank + c.kills.agile === 0) throw new Error('no enemies present');

    await cdp.send('Page.captureScreenshot', { format: 'png' }).then((r) => {
      const f = path.join(ROOT, '_qa_demo.png');
      fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
      shots.push(f);
    });

    // ---- reports ----
    if (mode === 'title') {
      console.log('[title] rendered:', titleOk, 'glErr:', glErrTitle);
      analyze(shots[0], 'title');
    } else {
      analyze(shots[1], 'demo');
    }

    if (cdp.errors.length) {
      console.log('PAGE ERRORS:');
      for (const e of cdp.errors.slice(0, 20)) console.log('  ' + e);
      process.exitCode = 2;
    } else {
      console.log('No page JS/GL errors.');
    }
  } finally {
    edge.kill();
  }
}

main().catch((e) => {
  console.error('QA failed:', e.message);
  process.exitCode = 1;
});
