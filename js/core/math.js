/* TD.Math — minimal vec3 / mat4 helpers (column-major, WebGL style). */
(function (global) {
  'use strict';

  const M = {};

  M.clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  M.lerp = (a, b, t) => a + (b - a) * t;
  M.smoothstep = (t) => t * t * (3 - 2 * t);
  M.rand = (a, b) => a + Math.random() * (b - a);
  M.randInt = (a, b) => Math.floor(M.rand(a, b + 1));
  M.dist2 = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    return dx * dx + dz * dz;
  };
  M.dist = (ax, az, bx, bz) => Math.sqrt(M.dist2(ax, az, bx, bz));

  /* ---------- vec3 helpers ---------- */
  M.v3 = (x, y, z) => ({ x: x || 0, y: y || 0, z: z || 0 });
  M.v3add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  M.v3sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  M.v3scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
  M.v3len = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  M.v3norm = (a) => {
    const l = M.v3len(a) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  };
  M.v3cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  });
  M.v3dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  M.v3lerp = (a, b, t) => ({
    x: M.lerp(a.x, b.x, t),
    y: M.lerp(a.y, b.y, t),
    z: M.lerp(a.z, b.z, t)
  });

  /* ---------- mat4 (column-major) ---------- */
  const IDENT = [
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ];

  M.m4 = () => IDENT.slice();

  M.m4mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b0 + a[r + 4] * b1 + a[r + 8] * b2 + a[r + 12] * b3;
      }
    }
    return o;
  };

  M.m4translate = (m, x, y, z) => {
    const o = m.slice();
    o[12] = m[0] * x + m[4] * y + m[8] * z + m[12];
    o[13] = m[1] * x + m[5] * y + m[9] * z + m[13];
    o[14] = m[2] * x + m[6] * y + m[10] * z + m[14];
    o[15] = m[3] * x + m[7] * y + m[11] * z + m[15];
    return o;
  };

  M.m4scale = (m, x, y, z) => {
    const o = m.slice();
    o[0] *= x; o[1] *= x; o[2] *= x; o[3] *= x;
    o[4] *= y; o[5] *= y; o[6] *= y; o[7] *= y;
    o[8] *= z; o[9] *= z; o[10] *= z; o[11] *= z;
    return o;
  };

  M.m4rotX = (m, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7];
    const o = m.slice();
    o[4] = m4 * c + m[8] * s;
    o[5] = m5 * c + m[9] * s;
    o[6] = m6 * c + m[10] * s;
    o[7] = m7 * c + m[11] * s;
    o[8] = m4 * -s + m[8] * c;
    o[9] = m5 * -s + m[9] * c;
    o[10] = m6 * -s + m[10] * c;
    o[11] = m7 * -s + m[11] * c;
    return o;
  };

  M.m4rotY = (m, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
    const o = m.slice();
    o[0] = m0 * c + m[8] * -s;
    o[1] = m1 * c + m[9] * -s;
    o[2] = m2 * c + m[10] * -s;
    o[3] = m3 * c + m[11] * -s;
    o[8] = m0 * s + m[8] * c;
    o[9] = m1 * s + m[9] * c;
    o[10] = m2 * s + m[10] * c;
    o[11] = m3 * s + m[11] * c;
    return o;
  };

  M.m4rotZ = (m, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
    const o = m.slice();
    o[0] = m0 * c + m[4] * s;
    o[1] = m1 * c + m[5] * s;
    o[2] = m2 * c + m[6] * s;
    o[3] = m3 * c + m[7] * s;
    o[4] = m0 * -s + m[4] * c;
    o[5] = m1 * -s + m[5] * c;
    o[6] = m2 * -s + m[6] * c;
    o[7] = m3 * -s + m[7] * c;
    return o;
  };

  // T * Rz * Rx * Ry * S in that order (yaw, then pitch, then roll).
  // NOTE: the translation is applied in WORLD space after the rotation/scale
  // block, so a rotated/scaled model stays exactly at (x, y, z).
  M.compose = (x, y, z, ry, rx, rz, sx, sy, sz) => {
    let m = M.m4();
    m = M.m4scale(m, sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    m = M.m4rotY(m, ry);
    m = M.m4rotX(m, rx);
    m = M.m4rotZ(m, rz);
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  };

  M.m4perspective = (fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  };

  // eye, target, up -> view matrix (inverse camera transform)
  M.m4lookAt = (eye, target, up) => {
    const z = M.v3norm(M.v3sub(eye, target));
    const x = M.v3norm(M.v3cross(up, z));
    const y = M.v3cross(z, x);
    return new Float32Array([
      x.x, y.x, z.x, 0,
      x.y, y.y, z.y, 0,
      x.z, y.z, z.z, 0,
      -(x.x * eye.x + x.y * eye.y + x.z * eye.z),
      -(y.x * eye.x + y.y * eye.y + y.z * eye.z),
      -(z.x * eye.x + z.y * eye.y + z.z * eye.z),
      1
    ]);
  };

  M.m4invert = (m) => {
    const o = new Float32Array(16);
    const a = m;
    const inv = new Float32Array(16);
    inv[0] = a[5] * a[10] * a[15] - a[5] * a[11] * a[14] - a[9] * a[6] * a[15] +
      a[9] * a[7] * a[14] + a[13] * a[6] * a[11] - a[13] * a[7] * a[10];
    inv[4] = -a[4] * a[10] * a[15] + a[4] * a[11] * a[14] + a[8] * a[6] * a[15] -
      a[8] * a[7] * a[14] - a[12] * a[6] * a[11] + a[12] * a[7] * a[10];
    inv[8] = a[4] * a[9] * a[15] - a[4] * a[11] * a[13] - a[8] * a[5] * a[15] +
      a[8] * a[7] * a[13] + a[12] * a[5] * a[11] - a[12] * a[7] * a[9];
    inv[12] = -a[4] * a[9] * a[14] + a[4] * a[10] * a[13] + a[8] * a[5] * a[14] -
      a[8] * a[6] * a[13] - a[12] * a[5] * a[10] + a[12] * a[6] * a[9];
    inv[1] = -a[1] * a[10] * a[15] + a[1] * a[11] * a[14] + a[9] * a[2] * a[15] -
      a[9] * a[3] * a[14] - a[13] * a[2] * a[11] + a[13] * a[3] * a[10];
    inv[5] = a[0] * a[10] * a[15] - a[0] * a[11] * a[14] - a[8] * a[2] * a[15] +
      a[8] * a[3] * a[14] + a[12] * a[2] * a[11] - a[12] * a[3] * a[10];
    inv[9] = -a[0] * a[9] * a[15] + a[0] * a[11] * a[13] + a[8] * a[1] * a[15] -
      a[8] * a[3] * a[13] - a[12] * a[1] * a[11] + a[12] * a[3] * a[9];
    inv[13] = a[0] * a[9] * a[14] - a[0] * a[10] * a[13] - a[8] * a[1] * a[14] +
      a[8] * a[3] * a[13] + a[12] * a[1] * a[10] - a[12] * a[3] * a[9];
    inv[2] = a[1] * a[6] * a[15] - a[1] * a[7] * a[14] - a[5] * a[2] * a[15] +
      a[5] * a[3] * a[14] + a[13] * a[2] * a[7] - a[13] * a[3] * a[6];
    inv[6] = -a[0] * a[6] * a[15] + a[0] * a[7] * a[14] + a[4] * a[2] * a[15] -
      a[4] * a[3] * a[14] - a[12] * a[2] * a[7] + a[12] * a[3] * a[6];
    inv[10] = a[0] * a[5] * a[15] - a[0] * a[7] * a[13] - a[4] * a[1] * a[15] +
      a[4] * a[3] * a[13] + a[12] * a[1] * a[7] - a[12] * a[3] * a[5];
    inv[14] = -a[0] * a[5] * a[14] + a[0] * a[6] * a[13] + a[4] * a[1] * a[14] -
      a[4] * a[2] * a[13] - a[12] * a[1] * a[6] + a[12] * a[2] * a[5];
    inv[3] = -a[1] * a[6] * a[11] + a[1] * a[7] * a[10] + a[5] * a[2] * a[11] -
      a[5] * a[3] * a[10] - a[9] * a[2] * a[7] + a[9] * a[3] * a[6];
    inv[7] = a[0] * a[6] * a[11] - a[0] * a[7] * a[10] - a[4] * a[2] * a[11] +
      a[4] * a[3] * a[10] + a[8] * a[2] * a[7] - a[8] * a[3] * a[6];
    inv[11] = -a[0] * a[5] * a[11] + a[0] * a[7] * a[9] + a[4] * a[1] * a[11] -
      a[4] * a[3] * a[9] - a[8] * a[1] * a[7] + a[8] * a[3] * a[5];
    inv[15] = a[0] * a[5] * a[10] - a[0] * a[6] * a[9] - a[4] * a[1] * a[10] +
      a[4] * a[2] * a[9] + a[8] * a[1] * a[6] - a[8] * a[2] * a[5];
    let det = a[0] * inv[0] + a[1] * inv[4] + a[2] * inv[8] + a[3] * inv[12];
    if (!det) return IDENT.slice();
    det = 1 / det;
    for (let i = 0; i < 16; i++) o[i] = inv[i] * det;
    return o;
  };

  // Transform a point by a mat4 (homogeneous divide).
  M.m4transform = (m, p) => {
    const w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
    return {
      x: (m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12]) / w,
      y: (m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13]) / w,
      z: (m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14]) / w
    };
  };

  global.TD = global.TD || {};
  global.TD.Math = M;
  if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
