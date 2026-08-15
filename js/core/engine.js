/* TD.Engine — dependency-free WebGL mini renderer.
   Supports: flat-shaded lit meshes, emissive/neon materials, additive glow
   particles, textured floors, line overlays, soft blob shadows. */
(function (global) {
  'use strict';

  const M = global.TD.Math;

  const LIT_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute vec3 aEmissive;
    attribute vec2 aUV;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    uniform mat4 uNormalMat;
    varying vec3 vColor;
    varying vec3 vEmissive;
    varying vec2 vUV;
    varying vec3 vWorldNormal;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      gl_Position = uMVP * vec4(aPos, 1.0);
      vWorldNormal = mat3(uNormalMat) * aNormal;
      vColor = aColor;
      vEmissive = aEmissive;
      vUV = aUV;
    }`;

  const LIT_FS = `
    precision mediump float;
    uniform vec3 uLightDir;
    uniform float uAmbient;
    uniform float uEmissiveMul;
    uniform float uColorMul;
    uniform float uAlpha;
    uniform sampler2D uTex;
    uniform float uUseTex;
    uniform float uTexAlpha;
    varying vec3 vColor;
    varying vec3 vEmissive;
    varying vec2 vUV;
    varying vec3 vWorldNormal;
    void main() {
      vec3 n = normalize(vWorldNormal);
      float diff = max(dot(n, uLightDir), 0.0);
      vec3 base = vColor * uColorMul;
      float alpha = uAlpha;
      if (uUseTex > 0.5) {
        vec4 t = texture2D(uTex, vUV);
        base *= t.rgb;
        if (uTexAlpha > 0.5) alpha *= t.a;
      }
      vec3 col = base * (uAmbient + (1.0 - uAmbient) * diff) + vEmissive * uEmissiveMul;
      gl_FragColor = vec4(col, alpha);
    }`;

  const LINE_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    uniform mat4 uMVP;
    varying vec3 vColor;
    void main() {
      gl_Position = uMVP * vec4(aPos, 1.0);
      vColor = aColor;
    }`;

  const LINE_FS = `
    precision mediump float;
    uniform float uAlpha;
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, uAlpha);
    }`;

  const PART_VS = `
    attribute vec2 aCorner;
    attribute vec2 aUV;
    attribute vec3 aCenter;
    attribute vec4 aColor;
    attribute float aSize;
    uniform mat4 uProjView;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    varying vec2 vUV;
    varying vec4 vColor;
    void main() {
      vec3 pos = aCenter + (uCamRight * aCorner.x + uCamUp * aCorner.y) * aSize;
      gl_Position = uProjView * vec4(pos, 1.0);
      vUV = aUV;
      vColor = aColor;
    }`;

  const PART_FS = `
    precision mediump float;
    uniform sampler2D uTex;
    varying vec2 vUV;
    varying vec4 vColor;
    void main() {
      vec4 t = texture2D(uTex, vUV);
      gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
    }`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error('Shader error: ' + gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Link error: ' + gl.getProgramInfoLog(p));
    }
    return p;
  }

  /* ---------------- geometry builders ---------------- */

  // A Geo is {v:[], n:[], c:[], e:[], uv:[], idx:[]}
  function freshGeo() {
    return { v: [], n: [], c: [], e: [], uv: [], idx: [] };
  }

  function addQuad(g, p0, p1, p2, p3, normal, mat, emis) {
    const base = g.v.length / 3;
    g.v.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    for (let i = 0; i < 4; i++) {
      g.n.push(normal[0], normal[1], normal[2]);
      g.c.push(mat[0], mat[1], mat[2]);
      g.e.push(emis[0], emis[1], emis[2]);
      g.uv.push(0, 0);
    }
    g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Generic box with per-face materials. mat per face index 0..5 (+X,-X,+Y,-Y,+Z,-Z)
  function box(w, h, d, mats, emissive) {
    const g = freshGeo();
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const em = emissive || [0, 0, 0];
    const faces = [
      { p: [[hw, -hh, -hd], [hw, -hh, hd], [hw, hh, hd], [hw, hh, -hd]], n: [1, 0, 0] },
      { p: [[-hw, -hh, hd], [-hw, -hh, -hd], [-hw, hh, -hd], [-hw, hh, hd]], n: [-1, 0, 0] },
      { p: [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]], n: [0, 1, 0] },
      { p: [[-hw, -hh, hd], [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd]], n: [0, -1, 0] },
      { p: [[hw, -hh, hd], [-hw, -hh, hd], [-hw, hh, hd], [hw, hh, hd]], n: [0, 0, 1] },
      { p: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd]], n: [0, 0, -1] }
    ];
    for (let i = 0; i < 6; i++) {
      const m = Array.isArray(mats) ? (mats[i] || mats[0]) : mats;
      addQuad(g, faces[i].p[0], faces[i].p[1], faces[i].p[2], faces[i].p[3], faces[i].n, m, em);
    }
    return g;
  }

  function cylinder(rTop, rBot, h, segs, mat, emissive, opts) {
    const g = freshGeo();
    const em = emissive || [0, 0, 0];
    const closedTop = !opts || opts.closedTop !== false;
    const closedBot = !opts || opts.closedBot !== false;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0), z0 = Math.sin(a0);
      const x1 = Math.cos(a1), z1 = Math.sin(a1);
      const n = [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)];
      addQuad(g,
        [x0 * rTop, h / 2, z0 * rTop], [x1 * rTop, h / 2, z1 * rTop],
        [x1 * rBot, -h / 2, z1 * rBot], [x0 * rBot, -h / 2, z0 * rBot],
        n, mat, em);
    }
    if (closedTop) {
      const base = g.v.length / 3;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        g.v.push(0, h / 2, 0, Math.cos(a0) * rTop, h / 2, Math.sin(a0) * rTop, Math.cos(a1) * rTop, h / 2, Math.sin(a1) * rTop);
        for (let k = 0; k < 3; k++) {
          g.n.push(0, 1, 0);
          g.c.push(mat[0], mat[1], mat[2]);
          g.e.push(em[0], em[1], em[2]);
          g.uv.push(0, 0);
        }
        g.idx.push(base + i * 3, base + i * 3 + 1, base + i * 3 + 2);
      }
    }
    if (closedBot) {
      const base = g.v.length / 3;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        g.v.push(0, -h / 2, 0, Math.cos(a1) * rBot, -h / 2, Math.sin(a1) * rBot, Math.cos(a0) * rBot, -h / 2, Math.sin(a0) * rBot);
        for (let k = 0; k < 3; k++) {
          g.n.push(0, -1, 0);
          g.c.push(mat[0], mat[1], mat[2]);
          g.e.push(em[0], em[1], em[2]);
          g.uv.push(0, 0);
        }
        g.idx.push(base + i * 3, base + i * 3 + 1, base + i * 3 + 2);
      }
    }
    return g;
  }

  // Cylinder that is open at both ends (for energy rings / coils)
  function openCylinder(r, h, segs, mat, emissive) {
    return cylinder(r, r, h, segs, mat, emissive, { closedTop: false, closedBot: false });
  }

  function sphere(r, segs, mat, emissive) {
    const g = freshGeo();
    const em = emissive || [0, 0, 0];
    const lat = Math.max(6, Math.floor(segs / 2));
    for (let i = 0; i < lat; i++) {
      const phi0 = (i / lat) * Math.PI - Math.PI / 2;
      const phi1 = ((i + 1) / lat) * Math.PI - Math.PI / 2;
      for (let j = 0; j < segs; j++) {
        const th0 = (j / segs) * Math.PI * 2;
        const th1 = ((j + 1) / segs) * Math.PI * 2;
        const p0 = [Math.cos(phi0) * Math.cos(th0) * r, Math.sin(phi0) * r, Math.cos(phi0) * Math.sin(th0) * r];
        const p1 = [Math.cos(phi0) * Math.cos(th1) * r, Math.sin(phi0) * r, Math.cos(phi0) * Math.sin(th1) * r];
        const p2 = [Math.cos(phi1) * Math.cos(th1) * r, Math.sin(phi1) * r, Math.cos(phi1) * Math.sin(th1) * r];
        const p3 = [Math.cos(phi1) * Math.cos(th0) * r, Math.sin(phi1) * r, Math.cos(phi1) * Math.sin(th0) * r];
        const n0 = M.v3norm({ x: p0[0], y: p0[1], z: p0[2] });
        addQuad(g, p0, p1, p2, p3, [n0.x, n0.y, n0.z], mat, em);
      }
    }
    return g;
  }

  // Flat ring (range circles / shockwaves), faces up.
  function ringGeo(rOut, rIn, segs, mat, emissive) {
    const g = freshGeo();
    const em = emissive || [0, 0, 0];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const base = g.v.length / 3;
      g.v.push(Math.cos(a0) * rOut, 0, Math.sin(a0) * rOut);
      g.v.push(Math.cos(a1) * rOut, 0, Math.sin(a1) * rOut);
      g.v.push(Math.cos(a1) * rIn, 0, Math.sin(a1) * rIn);
      g.v.push(Math.cos(a0) * rIn, 0, Math.sin(a0) * rIn);
      for (let k = 0; k < 4; k++) {
        g.n.push(0, 1, 0);
        g.c.push(mat[0], mat[1], mat[2]);
        g.e.push(em[0], em[1], em[2]);
        g.uv.push(0, 0);
      }
      g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return g;
  }

  function disc(r, segs, mat, emissive) {
    return ringGeo(r, 0, segs, mat, emissive);
  }

  // flat quad on XZ plane, optionally textured with uv spanning full tile
  function plane(w, d, mat, emissive) {
    const g = freshGeo();
    const em = emissive || [0, 0, 0];
    const base = g.v.length / 3;
    const hw = w / 2, hd = d / 2;
    g.v.push(-hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, hd);
    g.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) {
      g.n.push(0, 1, 0);
      g.c.push(mat[0], mat[1], mat[2]);
      g.e.push(em[0], em[1], em[2]);
    }
    g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return g;
  }

  // low-poly diamond / tetrahedron for agile drones
  function diamond(rTop, rBot, h, segs, mat, emissive) {
    const g = freshGeo();
    const em = emissive || [0, 0, 0];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0), z0 = Math.sin(a0);
      const x1 = Math.cos(a1), z1 = Math.sin(a1);
      const n = [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)];
      addQuad(g, [x0 * rTop, h / 2, z0 * rTop], [x1 * rTop, h / 2, z1 * rTop],
        [x1 * rBot, 0, z1 * rBot], [x0 * rBot, 0, z0 * rBot], n, mat, em);
    }
    // bottom cone to tip
    const base = g.v.length / 3;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      g.v.push(0, -h / 2, 0, Math.cos(a1) * rBot, 0, Math.sin(a1) * rBot, Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot);
      const n = [Math.cos((a0 + a1) / 2), 0.6, Math.sin((a0 + a1) / 2)];
      for (let k = 0; k < 3; k++) {
        g.n.push(n[0], n[1], n[2]);
        g.c.push(mat[0], mat[1], mat[2]);
        g.e.push(em[0], em[1], em[2]);
        g.uv.push(0, 0);
      }
      g.idx.push(base + i * 3, base + i * 3 + 1, base + i * 3 + 2);
    }
    return g;
  }

  /* ---------------- Engine ---------------- */

  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl', {
        antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      }) || canvas.getContext('experimental-webgl');
      if (!gl) throw new Error('WebGL not supported');
      this.gl = gl;

      this.litProg = program(gl, LIT_VS, LIT_FS);
      this.lineProg = program(gl, LINE_VS, LINE_FS);
      this.partProg = program(gl, PART_VS, PART_FS);

      this.litU = this._uniforms(this.litProg);
      this.lineU = this._uniforms(this.lineProg);
      this.partU = this._uniforms(this.partProg);

      this.litAttribs = this._attribs(this.litProg, ['aPos', 'aNormal', 'aColor', 'aEmissive', 'aUV']);
      this.lineAttribs = this._attribs(this.lineProg, ['aPos', 'aColor']);
      this.partAttribs = this._attribs(this.partProg, ['aCorner', 'aUV', 'aCenter', 'aColor', 'aSize']);

      this.geoms = new Map();
      this.textures = new Map();
      this.proj = M.m4();
      this.view = M.m4();
      this.projView = M.m4();
      this.camRight = { x: 1, y: 0, z: 0 };
      this.camUp = { x: 0, y: 1, z: 0 };
      this.lightDir = M.v3norm({ x: 0.45, y: 0.85, z: 0.5 });
      this.ambient = 0.42;

      // dynamic particle buffers
      this._pBuf = gl.createBuffer();
      this._pCount = 0;
      this._lBuf = gl.createBuffer();
      this._lCount = 0;
      if (typeof document !== 'undefined') this._makeGlowTextures();
    }

    _makeGlowTextures() {
      const d = document;
      const soft = d.createElement('canvas');
      soft.width = soft.height = 128;
      let c = soft.getContext('2d');
      let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      this.texSoft = this.makeTexture(soft, false);

      const sharp = d.createElement('canvas');
      sharp.width = sharp.height = 64;
      c = sharp.getContext('2d');
      g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.8, 'rgba(255,255,255,0.08)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      this.texSharp = this.makeTexture(sharp, false);

      const shadow = d.createElement('canvas');
      shadow.width = shadow.height = 128;
      c = shadow.getContext('2d');
      g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,0.9)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      this.texShadow = this.makeTexture(shadow, false);
    }

    _uniforms(p) {
      const gl = this.gl;
      const u = {};
      const names = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < names; i++) {
        const info = gl.getActiveUniform(p, i);
        u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name);
      }
      return u;
    }

    _attribs(p, names) {
      const gl = this.gl;
      const a = {};
      for (const n of names) a[n] = gl.getAttribLocation(p, n);
      return a;
    }

    makeTexture(src, repeat, wrapMode) {
      const gl = this.gl;
      if (typeof src === 'string') {
        const img = new Image();
        img.src = src;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array([255, 255, 255, 255]));
        img.onload = () => {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          this._texParams(tex, repeat);
        };
        this.textures.set(src, tex);
        return tex;
      }
      // canvas
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this._texParams(tex, repeat, wrapMode);
      this.textures.set(src, tex);
      return tex;
    }

    _texParams(tex, repeat, wrapMode) {
      const gl = this.gl;
      const wrap = wrapMode || (repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }

    getGeom(key, builder) {
      if (!this.geoms.has(key)) this.geoms.set(key, builder());
      return this.geoms.get(key);
    }

    makeMesh(geo) {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = 14 * 4; // pos(3) normal(3) color(3) emissive(3) uv(2)
      const data = new Float32Array(geo.v.length / 3 * 14);
      for (let i = 0; i < geo.v.length / 3; i++) {
        data[i * 14] = geo.v[i * 3];
        data[i * 14 + 1] = geo.v[i * 3 + 1];
        data[i * 14 + 2] = geo.v[i * 3 + 2];
        data[i * 14 + 3] = geo.n[i * 3];
        data[i * 14 + 4] = geo.n[i * 3 + 1];
        data[i * 14 + 5] = geo.n[i * 3 + 2];
        data[i * 14 + 6] = geo.c[i * 3];
        data[i * 14 + 7] = geo.c[i * 3 + 1];
        data[i * 14 + 8] = geo.c[i * 3 + 2];
        data[i * 14 + 9] = geo.e[i * 3];
        data[i * 14 + 10] = geo.e[i * 3 + 1];
        data[i * 14 + 11] = geo.e[i * 3 + 2];
        data[i * 14 + 12] = geo.uv[i * 2];
        data[i * 14 + 13] = geo.uv[i * 2 + 1];
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const idx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geo.idx), gl.STATIC_DRAW);
      return { buf, idx, count: geo.idx.length, stride };
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      this.canvas.width = Math.max(2, Math.floor(w * dpr));
      this.canvas.height = Math.max(2, Math.floor(h * dpr));
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    setCamera(eye, target, fovy, aspect) {
      this.proj = M.m4perspective(fovy, aspect, 0.1, 400);
      this.view = M.m4lookAt(eye, target, { x: 0, y: 1, z: 0 });
      this.projView = M.m4mul(this.proj, this.view);
      // camera basis for billboards
      const f = M.v3norm(M.v3sub(target, eye));
      const right = M.v3norm(M.v3cross(f, { x: 0, y: 1, z: 0 }));
      const up = M.v3cross(right, f);
      this.camRight = right;
      this.camUp = up;
      this.eye = eye;
      this.target = target;
    }

    begin() {
      const gl = this.gl;
      gl.disable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      this._frames = 0;
    }

    _bindLit(mesh, tex) {
      const gl = this.gl;
      gl.useProgram(this.litProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      const A = this.litAttribs;
      gl.enableVertexAttribArray(A.aPos);
      gl.vertexAttribPointer(A.aPos, 3, gl.FLOAT, false, mesh.stride, 0);
      gl.enableVertexAttribArray(A.aNormal);
      gl.vertexAttribPointer(A.aNormal, 3, gl.FLOAT, false, mesh.stride, 12);
      gl.enableVertexAttribArray(A.aColor);
      gl.vertexAttribPointer(A.aColor, 3, gl.FLOAT, false, mesh.stride, 24);
      gl.enableVertexAttribArray(A.aEmissive);
      gl.vertexAttribPointer(A.aEmissive, 3, gl.FLOAT, false, mesh.stride, 36);
      gl.enableVertexAttribArray(A.aUV);
      gl.vertexAttribPointer(A.aUV, 2, gl.FLOAT, false, mesh.stride, 48);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(this.litU.uTex, 0);
        gl.uniform1f(this.litU.uUseTex, 1);
      } else {
        gl.uniform1f(this.litU.uUseTex, 0);
      }
    }

    drawLit(mesh, model, opts) {
      const gl = this.gl;
      opts = opts || {};
      const additive = !!opts.additive;
      gl.depthMask(!additive);
      if (additive) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      this._bindLit(mesh, opts.texture);
      const mvp = M.m4mul(this.projView, model);
      const normalMat = M.m4invert(model);
      gl.uniformMatrix4fv(this.litU.uMVP, false, mvp);
      gl.uniformMatrix4fv(this.litU.uModel, false, model);
      gl.uniformMatrix4fv(this.litU.uNormalMat, false, normalMat);
      gl.uniform3fv(this.litU.uLightDir, [this.lightDir.x, this.lightDir.y, this.lightDir.z]);
      gl.uniform1f(this.litU.uAmbient, opts.ambient === undefined ? this.ambient : opts.ambient);
      gl.uniform1f(this.litU.uEmissiveMul, opts.emissiveMul === undefined ? 1 : opts.emissiveMul);
      gl.uniform1f(this.litU.uColorMul, opts.colorMul === undefined ? 1 : opts.colorMul);
      gl.uniform1f(this.litU.uAlpha, opts.alpha === undefined ? 1 : opts.alpha);
      gl.uniform1f(this.litU.uTexAlpha, opts.texAlpha ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }

    // line overlay (gl.LINES), takes {pos:[x,y,z...], color:[r,g,b...]} arrays
    drawLines(pos, color, alpha, additive) {
      const gl = this.gl;
      const n = pos.length / 3;
      if (!n) return;
      gl.useProgram(this.lineProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._lBuf);
      const inter = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        inter[i * 6] = pos[i * 3];
        inter[i * 6 + 1] = pos[i * 3 + 1];
        inter[i * 6 + 2] = pos[i * 3 + 2];
        inter[i * 6 + 3] = color[i * 3];
        inter[i * 6 + 4] = color[i * 3 + 1];
        inter[i * 6 + 5] = color[i * 3 + 2];
      }
      gl.bufferData(gl.ARRAY_BUFFER, inter, gl.DYNAMIC_DRAW);
      const A = this.lineAttribs;
      gl.enableVertexAttribArray(A.aPos);
      gl.vertexAttribPointer(A.aPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(A.aColor);
      gl.vertexAttribPointer(A.aColor, 3, gl.FLOAT, false, 24, 12);
      gl.depthMask(false);
      if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(this.lineU.uMVP, false, this.projView);
      gl.uniform1f(this.lineU.uAlpha, alpha === undefined ? 1 : alpha);
      gl.drawArrays(gl.LINES, 0, n);
    }

    // particles: array of {center:[x,y,z], size, color:[r,g,b,a], tex, spin}
    // tex: 0 = soft glow (additive), 1 = sharp glow (additive), 2 = shadow blob (normal)
    drawParticles(parts) {
      const gl = this.gl;
      if (!parts.length) return;
      const GROUPS = [[], [], []];
      for (const p of parts) {
        const t = p.tex === undefined ? 0 : p.tex;
        if (GROUPS[t]) GROUPS[t].push(p);
      }
      gl.useProgram(this.partProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._pBuf);
      const A = this.partAttribs;
      gl.enableVertexAttribArray(A.aCorner);
      gl.vertexAttribPointer(A.aCorner, 2, gl.FLOAT, false, 48, 0);
      gl.enableVertexAttribArray(A.aUV);
      gl.vertexAttribPointer(A.aUV, 2, gl.FLOAT, false, 48, 8);
      gl.enableVertexAttribArray(A.aCenter);
      gl.vertexAttribPointer(A.aCenter, 3, gl.FLOAT, false, 48, 16);
      gl.enableVertexAttribArray(A.aColor);
      gl.vertexAttribPointer(A.aColor, 4, gl.FLOAT, false, 48, 28);
      gl.enableVertexAttribArray(A.aSize);
      gl.vertexAttribPointer(A.aSize, 1, gl.FLOAT, false, 48, 44);

      gl.uniformMatrix4fv(this.partU.uProjView, false, this.projView);
      gl.uniform3f(this.partU.uCamRight, this.camRight.x, this.camRight.y, this.camRight.z);
      gl.uniform3f(this.partU.uCamUp, this.camUp.x, this.camUp.y, this.camUp.z);
      gl.depthMask(false);

      const texes = [this.texSoft, this.texSharp, this.texShadow];
      for (let g = 0; g < 3; g++) {
        const group = GROUPS[g];
        if (!group || !group.length) continue;
        const n = group.length;
        const data = new Float32Array(n * 48);
        for (let i = 0; i < n; i++) {
          const p = group[i];
          const corners = [-1, -1, 1, -1, 1, 1, -1, 1];
          const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
          for (let k = 0; k < 4; k++) {
            const o = i * 48 + k * 12;
            data[o] = corners[k * 2];
            data[o + 1] = corners[k * 2 + 1];
            data[o + 2] = uvs[k * 2];
            data[o + 3] = uvs[k * 2 + 1];
            data[o + 4] = p.center[0];
            data[o + 5] = p.center[1];
            data[o + 6] = p.center[2];
            data[o + 7] = p.color[0];
            data[o + 8] = p.color[1];
            data[o + 9] = p.color[2];
            data[o + 10] = p.color[3];
            data[o + 11] = p.size;
          }
        }
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texes[g]);
        gl.uniform1i(this.partU.uTex, 0);
        if (g === 2) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        else gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.drawArrays(gl.TRIANGLE_FAN, 0, n * 4);
      }
      gl.depthMask(true);
    }
  }

  global.TD = global.TD || {};
  global.TD.Engine = Engine;
  global.TD.Geo = {
    box, cylinder, openCylinder, sphere, ring: ringGeo, ringGeo, disc, plane, diamond
  };

  if (typeof module !== 'undefined') {
    module.exports = { Engine, Geo: global.TD.Geo };
  }
})(typeof window !== 'undefined' ? window : globalThis);
