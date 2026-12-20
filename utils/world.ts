import * as T from "three";
let seed = 128;
export const rand = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const { sin, cos, abs, pow, max, min } = Math;
const grid = new Float32Array(256 * 256).map(() => rand());
function noise(x: number, z: number) {
  let i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    w = z - j;
  u *= u * (3 - 2 * u);
  w *= w * (3 - 2 * w);
  const f = (a: number, b: number) => grid[(a & 255) + 256 * (b & 255)];
  return (
    (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - w) +
    (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * w
  );
}
function fb(x: number, z: number) {
  return (
    noise(x, z) +
    0.49 * noise(x * 2.3, z * 2.3) +
    0.23 * noise(x * 5, z * 5) +
    0.12 * noise(x * 11, z * 11) +
    0.06 * noise(x * 23, z * 23) -
    0.95
  );
}
export function ground(x: number, z: number) {
  return max(
    0.32 +
      z * 0.235 -
      x * 0.155 +
      max(0, -x - 2) * 0.34 +
      fb(x * 0.18, z * 0.18) * 0.65,
    -4 + fb(x * 0.08, z * 0.08) * 2,
    (x - 15) * 0.7 - abs(z + 36) * 0.23 + fb(x * 0.1, z * 0.1) * 3,
    (-x - 12) * 0.63 - abs(z + 29) * 0.18 + fb(x * 0.12, z * 0.12) * 3,
    (-z - 85) * 0.32 + fb(x * 0.1, z * 0.1) * 3,
  );
}
export function texture() {
  const s = 512,
    bytes = new Uint8Array(s * s * 4);
  for (let j = 0; j < s; j++)
    for (let i = 0; i < s; i++) {
      let h = 0,
        a = 0.49,
        r = 0;
      for (let n = 4; n <= 512; n *= 2) {
        let x = (i * n) / s,
          y = (j * n) / s;
        const q = (u: number, v: number) => noise(u, v);
        let k = q(x, y);
        if (x > n - 1)
          k += (q(0, y) - q(n, y)) * (x - n + 1) ** 2 * (3 - 2 * (x - n + 1));
        if (y > n - 1)
          k += (q(x, 0) - q(x, n)) * (y - n + 1) ** 2 * (3 - 2 * (y - n + 1));
        h += k * a;
        r += abs(k - 0.5) * 2 * a;
        a *= 0.55;
      }
      bytes.set(
        [
          min(255, h * 237),
          min(255, r * 237),
          rand() * 255,
          noise(i / 8, j / 8) * 255,
        ],
        (j * s + i) * 4,
      );
    }
  const t = new T.DataTexture(bytes, s, s);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
export const blocks: number[][] = [];
export function build(scene: T.Scene, mat: T.Material) {
  seed = 331;
  blocks.length = 0;
  let pos: number[] = [],
    col: number[] = [],
    idx: number[] = [];
  function vert(x: number, y: number, z: number, type: number, shade: number) {
    pos.push(x, y, z);
    col.push(type, shade, rand());
  }
  function flush() {
    if (!pos.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("info", new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    scene.add(new T.Mesh(g, mat));
    pos = [];
    col = [];
    idx = [];
  }
  function plane(w: number, h: number, fn: (u: number, v: number) => void) {
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        let n = pos.length / 3;
        fn(i / w, j / h);
        if (i < w && j < h)
          idx.push(n, n + w + 1, n + 1, n + 1, n + w + 1, n + w + 2);
      }
  }
  plane(240, 240, (u, v) => {
    let x = (u - 0.5) * 144,
      z = v * 144 - 114;
    vert(x, ground(x, z), z, 0, 1);
  });
  flush();
  for (let l = 0; l < 3; l++) {
    plane(350, 70, (u, v) => {
      let a = (u - 0.5) * 4.6,
        d = 115 + l * 76 + (1 - v) * 78;
      let peak = 21 + 15 * sin(a * 6 + l * 4) + 9 * cos(a * 14 - l) + l * 23;
      let h = peak + fb(a * 8, l) * 27 + fb(a * 35, l) * 10;
      let x = sin(a) * d,
        z = -cos(a) * d;
      let y =
        (1 - v) * (h + fb(a * 22 + v * 2, v * 4 + l) * 24) +
        fb(x * 0.07, z * 0.07) * 8 -
        4;
      vert(x, y, z, 4, 1);
    });
    flush();
  }
  function rock(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = rand() * 5,
  ) {
    let res = w > 3 ? 10 : w > 1 ? 7 : w > 0.3 ? 4 : w > 0.112 ? 2 : 1;
    let dark = 0.68 + rand() * 0.46,
      tilt = rand() * 0.48 - 0.24,
      lean = rand() * 0.38 - 0.19;
    let phase = rand() * 54;
    if (w > 0.48) blocks.push([x, z, w, h + y, d, rot]);
    for (let side = 0; side < 6; side++)
      plane(res, res, (u, v) => {
        let a = u * 2 - 1,
          b = v * 2 - 1;
        let [i, j, k] = [
          [a, 1, b],
          [a, -1, -b],
          [1, b, a],
          [-1, b, -a],
          [a, -b, 1],
          [a, b, -1],
        ][side];
        let scale = pow(pow(abs(i), 5) + pow(abs(j), 5) + pow(abs(k), 5), -0.2);
        let f = fb(
          i * 2.7 + k * 1.3 + phase + j * 0.44,
          j * 2.1 + phase - k * 0.56,
        );
        scale *=
          1 +
          0.27 * f +
          0.11 * fb(i * 7 + k * 4 + phase, j * 4 + k) +
          0.04 * sin(j * 15 + phase + i * 4);
        let X = (i * scale + j * lean) * w,
          Z = k * d * scale;
        vert(
          x + X * cos(rot) - Z * sin(rot),
          y + (j * scale + i * tilt) * h,
          z + X * sin(rot) + Z * cos(rot),
          1,
          dark * (0.95 + f * 0.22),
        );
      });
  }
  for (let side of [-1, 1])
    for (let i = 0; i < 45; i++) {
      let z = -15 - rand() * 64,
        x = side * (16 + rand() * 13 + abs(z + 37) * 0.28),
        h =
          (side === 1 ? 13 : 11) *
          max(0.24, 1 - abs(z + 38) / 38) *
          (0.45 + rand() * 0.76);
      rock(
        x,
        h * 0.38 - 2,
        z,
        2 + rand() * 6,
        h * 0.66 + 2,
        3 + rand() * 4,
        rand() * 0.9 - 0.45,
      );
      if (i % 10 === 9) flush();
    }
  for (let i = 0; i < 140; i++) {
    let x = (rand() < 0.5 ? -1 : 1) * (10 + rand() * 12),
      z = -10 - rand() * 52,
      s = 0.4 + rand() ** 2 * 3.2;
    rock(x, max(-1.4, ground(x, z)) - 0.6, z, s, s * (0.55 + rand()), s * 0.84);
  }
  flush();
  for (let [x, z, w, h, d] of [
    [3.55, -5.3, 1.42, 1.06, 1.1],
    [2.18, -5.1, 0.54, 0.46, 0.46],
    [4.7, -6.6, 0.84, 0.64, 0.75],
    [-3.5, -6, 1.57, 1.35, 1.28],
    [-5, -6.6, 1.8, 1.85, 1.55],
    [-2, -5, 0.54, 0.42, 0.45],
    [-1, -7.7, 0.48, 0.36, 0.52],
    [6, -15, 1.4, 1.22, 1.3],
    [4.5, -14, 0.56, 0.39, 0.6],
    [-8, -17, 3.6, 3.55, 3],
  ])
    rock(x, -h * 0.37, z, w, h, d);
  flush();
  for (let i = 0; i < 4600; i++) {
    let x = rand() * 25 - 12,
      z = rand() * 18 - 14,
      y = ground(x, z),
      s = 0.025 + rand() ** 5 * 0.165;
    if (y > -2.4 && y < 1.4)
      rock(x, y, z, s, s * (0.35 + rand() * 0.47), s * 0.77);
  }
  flush();
  function tree(x: number, y: number, z: number, h: number) {
    let shade = 0.52 + rand() * 0.7;
    let close = z > -46 && abs(x) < 29;
    let n = close ? 85 : 26;
    for (let i = 0; i < 5; i++) {
      let a = i * 1.257,
        b = a + 1.257,
        r = h * 0.023,
        k = pos.length / 3;
      vert(x + r * cos(a), y - 0.35, z + r * sin(a), 3, 0.4);
      vert(x + r * cos(b), y - 0.35, z + r * sin(b), 3, 0.4);
      vert(x, y + h, z, 3, 0.4);
      idx.push(k, k + 1, k + 2);
    }
    for (let i = 0; i < n; i++) {
      let a = i * 2.4 + rand() * 0.58,
        t = 0.14 + (0.86 * i) / n,
        r = h * (1.1 - t) * (0.072 + rand() * 0.205),
        Y = y + h * t,
        X = x + r * cos(a),
        Z = z + r * sin(a),
        k = pos.length / 3;
      let c = shade * (0.54 + t * 0.6);
      vert(x, Y + h * 0.076, z, 2, c);
      vert(
        X - r * 0.34 * sin(a),
        Y - h * 0.052,
        Z + r * 0.34 * cos(a),
        2,
        c * 0.78,
      );
      vert(X, Y + 0.02 * h, Z, 2, c * 1.35);
      vert(X + r * 0.33 * sin(a), Y - 0.063 * h, Z - r * 0.33 * cos(a), 2, c);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      if (close) {
        vert(X, Y + h * 0.044, Z, 2, c * 1.3);
        idx.push(k + 1, k + 3, k + 4);
      }
    }
  }
  for (let i = 0; i < 780; i++) {
    let x = rand() * 115 - 57,
      z = -rand() * 100 - 5,
      y = ground(x, z);
    if (y > 0.15 && y < 17) tree(x, y - 0.24, z, 2 + rand() * 7);
    if (i % 100 === 0) flush();
  }
  for (let [x, z, w, y] of blocks)
    if (w > 3 && y > 4)
      for (let j = 0; j < 4; j++)
        tree(
          x + (rand() - 0.5) * w * 1.45,
          y - 1.65,
          z + rand() * 2,
          3 + rand() * 5,
        );
  flush();
  for (let i = 0; i < 12000; i++) {
    let x = rand() * 22 - 15,
      z = rand() * 22 - 16,
      y = ground(x, z);
    if (y < 0.21 || noise(x * 0.85, z * 0.85) < 0.29) continue;
    let h = 0.12 + rand() * 0.36;
    for (let j = 0; j < 7; j++) {
      let a = rand() * 6.28,
        X = x + rand() * 0.22,
        Z = z + rand() * 0.22,
        Y = ground(X, Z) - 0.045,
        k = pos.length / 3,
        w = 0.009 + rand() * 0.017,
        c = 0.72 + rand() * 0.48;
      vert(X - w, Y, Z - w * sin(a), 5, 0.25);
      vert(X + w, Y, Z + w * sin(a), 5, 0.32);
      vert(
        X + h * 0.42 * cos(a),
        Y + h * (0.52 + rand() * 0.77),
        Z + h * 0.47 * sin(a),
        5,
        c,
      );
      idx.push(k, k + 1, k + 2);
    }
  }
  flush();
}
