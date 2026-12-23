// Balloon-tour gates: a left-hand circuit that ends on final approach.
import { height } from './terrain.js';
const PATH = [[0, -2000], [-300, -3100], [-1150, -4000], [-2350, -4250], [-3450, -3600], [-3950, -2450],
  [-3950, -1150], [-3750, 150], [-3300, 1400], [-2700, 2600], [-1900, 3550], [-850, 3900], [-120, 3200], [0, 2000]];
export const GATE_RADIUS = 34;

export function makeGates() {
  const g = PATH.map(([x, z]) => {
    let top = 0;
    for (let a = 0; a < 8; a++) for (const r of [0, 90, 200]) top = Math.max(top, height(x + Math.cos(a * .785) * r, z + Math.sin(a * .785) * r));
    return { x, z, y: top + 85 };
  });
  g[0].y = 130; g[g.length - 1].y = 75;
  // Keep every leg flyable: at most 7% climb and 7% descent.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < g.length - 1; i++) g[i].y = Math.max(g[i].y, g[i - 1].y - Math.hypot(g[i].x - g[i - 1].x, g[i].z - g[i - 1].z) * .07);
    for (let i = g.length - 2; i > 0; i--) g[i].y = Math.max(g[i].y, g[i + 1].y - Math.hypot(g[i].x - g[i + 1].x, g[i].z - g[i + 1].z) * .07);
  }
  return g.map((p, i) => {
    const a = g[Math.max(0, i - 1)], b = g[Math.min(g.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    if (i === 0 || i === g.length - 1) { dx = 0; dz = -1; }
    const l = Math.hypot(dx, dz);
    return { ...p, dx: dx / l, dz: dz / l };
  });
}
// Did the segment a->b cross the gate disc?
export function passed(g, a, b) {
  const da = (a.x - g.x) * g.dx + (a.z - g.z) * g.dz, db = (b.x - g.x) * g.dx + (b.z - g.z) * g.dz;
  if (!(da < 0 && db >= 0)) return false;
  const t = da / (da - db);
  return Math.hypot(a.x + (b.x - a.x) * t - g.x, a.y + (b.y - a.y) * t - g.y, a.z + (b.z - a.z) * t - g.z) < GATE_RADIUS;
}
