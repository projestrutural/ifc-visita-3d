// Other buildings of the same model: each stands on its own level, so the plan of a storey draws them where people walk in them,
// and somebody sent there lands on their floor.
import * as THREE from "three";
import type { World } from "./world";

const S = 1, TOL = 0.35, FAR = 130, key = (i: number, j: number) => i * 65536 + j;
interface Sheet { y: number; low: number; high: number; /** each square metre with its own height */ cells: Map<number, number>; doors: number }
export interface Levels { /** height of the floor that the plan shows at a place */ at(x: number, z: number): number; /** lowest and highest shown */ low: number; high: number }

const kept = new WeakMap<World, Promise<Sheet[]>>();
/** The model changed. */
export const forget = (w: World) => void kept.delete(w);
/** Every stretch of floor that can be walked without a step up, from the slabs and floors of the model. */
function sheets(w: World, alive: () => boolean): Promise<Sheet[]> {
  let p = kept.get(w); if (!p) kept.set(w, (p = (async () => {
    const at = new Map<number, number[]>(); let t = performance.now();
    const put = (i: number, j: number, y: number) => { const k = key(i, j), l = at.get(k); if (!l) at.set(k, [y]); else if (!l.some((q) => Math.abs(q - y) < 0.12)) l.push(y); };
    for (const b of w.blocks) {
      if (b.kind !== "floor" && b.kind !== "archConcrete" && b.kind !== "concrete") continue; const P = (b.geometry.getAttribute("position") as THREE.BufferAttribute).array, N = (b.geometry.getAttribute("normal") as THREE.BufferAttribute).array, I = b.geometry.index!.array;
      for (let n = 0; n < I.length; n += 3) {
        const a = I[n]! * 3, c = I[n + 1]! * 3, d = I[n + 2]! * 3; if (N[a + 1]! < 0.7) continue; const ax = P[a]!, az = P[a + 2]!, cx = P[c]!, cz = P[c + 2]!, dx = P[d]!, dz = P[d + 2]!, y = (P[a + 1]! + P[c + 1]! + P[d + 1]!) / 3, area = (cx - ax) * (dz - az) - (cz - az) * (dx - ax); if (Math.abs(area) < 0.02) continue;
        const i0 = Math.ceil(Math.min(ax, cx, dx) / S), i1 = Math.floor(Math.max(ax, cx, dx) / S), j0 = Math.ceil(Math.min(az, cz, dz) / S), j1 = Math.floor(Math.max(az, cz, dz) / S);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = i * S, z = j * S, u = ((cx - ax) * (z - az) - (cz - az) * (x - ax)) / area, v = ((dx - cx) * (z - cz) - (dz - cz) * (x - cx)) / area; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) put(i, j, y); }
        if ((n & 8191) === 0 && performance.now() - t > 10) { await new Promise((ok) => setTimeout(ok)); if (!alive()) return []; t = performance.now(); }
      }
    }
    const out: Sheet[] = [], seen = new Set<string>();
    for (const [k0, l0] of at) for (const y0 of l0) {
      const id = `${k0}:${y0}`; if (seen.has(id)) continue; seen.add(id); const s: Sheet = { y: 0, low: y0, high: y0, cells: new Map(), doors: 0 }, q: [number, number][] = [[k0, y0]];
      while (q.length) { const [k, y] = q.pop()!; s.cells.set(k, y); s.y += y; s.low = Math.min(s.low, y); s.high = Math.max(s.high, y); for (const o of [65536, -65536, 1, -1, 131072, -131072, 2, -2]) for (const v of at.get(k + o) ?? []) { if (Math.abs(v - y) > TOL) continue; const e = `${k + o}:${v}`; if (!seen.has(e)) { seen.add(e); q.push([k + o, v]); } } }
      s.y /= s.cells.size; if (s.cells.size >= 6 && s.high - s.low < 2.5) out.push(s);
    }
    for (const d of w.doors) { const i = Math.round(d.center.x / S), j = Math.round(d.center.z / S); for (const s of out) { if (d.base < s.low - 0.5 || d.base > s.high + 0.5) continue; if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => s.cells.has(key(i + a!, j + b!)))) s.doors++; } }
    return out;
  })())); return p;
}

/** The floor shown at each place when the storey at height `y` is drawn: that storey, and beside it the buildings that have none at that height. */
export async function levels(w: World, y: number, alive: () => boolean): Promise<Levels> {
  const all = await sheets(w, alive), here = new Map<number, number>(), box = new THREE.Box2(), v = new THREE.Vector2(); let low = y, high = y;
  const cell = (k: number): [number, number] => { const j = ((k % 65536) + 98304) % 65536 - 32768; return [(k - j) / 65536, j]; };
  const real = new Set<number>(), take = (s: Sheet) => {
    for (const [k, h] of s.cells) if (!real.has(k) || Math.abs(h - y) < Math.abs(here.get(k)! - y)) { here.set(k, h); real.add(k); } low = Math.min(low, s.low); high = Math.max(high, s.high);
    for (let r = 1; r <= 2; r++) for (const [k, h] of s.cells) { const [i, j] = cell(k); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const q = key(i + a, j + b); if (!here.has(q)) here.set(q, h); } } // the walls around
  };
  const own = all.filter((s) => s.low < y + TOL && s.high > y - TOL); for (const s of own) { take(s); for (const k of s.cells.keys()) box.expandByPoint(v.fromArray(cell(k))); }
  // Closest in height first; what lies over or under something already shown is another floor of that building.
  const rest = all.filter((s) => !own.includes(s) && s.doors > 0 && s.cells.size > 12).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y) || b.cells.size - a.cells.size);
  for (const s of rest) { let n = 0, near = Infinity; for (const k of s.cells.keys()) { if (here.has(k)) n++; near = Math.min(near, box.isEmpty() ? 0 : box.distanceToPoint(v.fromArray(cell(k)))); } if (n < s.cells.size * 0.15 && near < FAR) take(s); }
  return { low, high, at: (x, z) => here.get(key(Math.round(x / S), Math.round(z / S))) ?? y };
}
