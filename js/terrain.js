// Deterministic terrain: tuff valleys around a flat airfield. No rendering code here.
export const SIZE = 24000, SEG = 320, CELL = SIZE / SEG;
export const RUNWAY = { half: 750, width: 30 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1 + 9, y * 2.1) * .27 + noise(x * 4.3, y * 4.3 + 5) * .15 + noise(x * 8.7, y * 8.7) * .08;

export function rawHeight(x, z) {
  const flat = smooth(170, 1700, Math.hypot(x, Math.max(0, Math.abs(z) - 950) * 0.35));
  if (flat === 0) return 0;
  const plateau = smooth(.42, .62, fbm(x / 2600 + 3, z / 2600 + 7)) * 130;
  const hills = fbm(x / 900, z / 900) * 60;
  const cut = smooth(.8, 1, 1 - Math.abs(noise(x / 1300 + 20, z / 1300 + 40) * 2 - 1)) * 55;
  const edge = 1 - smooth(9500, 11800, Math.max(Math.abs(x), Math.abs(z)));
  return Math.max(0, (plateau + hills - cut)) * flat * edge;
}

const N = SEG + 1;
export const grid = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = rawHeight(i * CELL - SIZE / 2, j * CELL - SIZE / 2);

// Samples the same triangles that are drawn, so wheels touch what the pilot sees.
export function height(x, z) {
  const gx = (x + SIZE / 2) / CELL, gz = (z + SIZE / 2) / CELL;
  if (!(gx >= 0 && gz >= 0 && gx < SEG && gz < SEG)) return 0;
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * N + i;
  const a = grid[k], b = grid[k + 1], c = grid[k + N], d = grid[k + N + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const onRunway = (x, z) => Math.abs(x) <= RUNWAY.width / 2 && Math.abs(z) <= RUNWAY.half;
