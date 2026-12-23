// Escalators: the steps a model draws one by one are taken out of it and set in motion; whoever stands on them is carried.
import * as THREE from "three";
import type { Ground } from "./ground";

interface Piece { p: THREE.Vector3[]; n: THREE.Vector3[]; i: ArrayLike<number> }
export const ESCALATOR = /escadas?.{0,3}rolante|esteiras?.{0,3}rolante|escalator|escalera.{0,3}mec|moving.?walk|travelat/i;

/** Tells the steps of an escalator from the rest of it: many pieces of the same size, in a row, evenly spaced. */
export function readSteps<P extends Piece>(parts: P[], loosen: (q: P) => P[]): { steps: P[]; rest: P[]; path: THREE.Vector3[]; side: THREE.Vector3; half: number } | null {
  for (const all of [parts, parts.flatMap(loosen)]) {
    if (all.length < 8 || all.length > 3000) continue;
    const box = all.map((q) => new THREE.Box3().setFromPoints(q.p)), groups: number[][] = [];
    box.forEach((b, i) => { const s = b.getSize(new THREE.Vector3()), long = Math.hypot(s.x, s.z); if (s.y > 0.6 || long < 0.6 || long > 2.1) return; const g = groups.find((l) => { const t = box[l[0]!]!.getSize(new THREE.Vector3()); return Math.abs(t.x - s.x) < 0.04 && Math.abs(t.y - s.y) < 0.06 && Math.abs(t.z - s.z) < 0.04; }); if (g) g.push(i); else groups.push([i]); });
    for (const g of groups.sort((a, b) => b.length - a.length).slice(0, 2)) {
      if (g.length < 8) break;
      const top = (i: number) => { const b = box[i]!; return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2); };
      let a = top(g[0]!), z = a, d = 0; for (let k = 0; k < 2; k++) { a = z; d = 0; for (const i of g) { const t = top(i), e = Math.hypot(t.x - a.x, t.z - a.z); if (e > d) { d = e; z = t; } } } // the two ends
      if (d < 2.5) continue; if (z.y < a.y) [a, z] = [z, a];
      const along = new THREE.Vector3(z.x - a.x, 0, z.z - a.z).normalize(), side = new THREE.Vector3(-along.z, 0, along.x), s = (v: THREE.Vector3) => (v.x - a.x) * along.x + (v.z - a.z) * along.z, row = [...g].sort((i, j) => s(top(i)) - s(top(j))), path = row.map(top);
      if (path.some((p, i) => { const q = path[i + 1]; if (Math.abs((p.x - a.x) * side.x + (p.z - a.z) * side.z) > 0.08) return true; if (!q) return false; const e = s(q) - s(p); return e < 0.22 || e > 0.6 || q.y - p.y < -0.03 || q.y - p.y > 0.4; })) continue;
      let half = 0; for (const v of all[row[row.length >> 1]!]!.p) half = Math.max(half, Math.abs((v.x - a.x) * side.x + (v.z - a.z) * side.z)); if (half < 0.25 || half > 1) continue;
      const mine = new Set(row); return { steps: row.map((i) => all[i]!), rest: all.filter((_, i) => !mine.has(i)), path, side, half };
    }
  }
  return null;
}

const FINE = 8, PACE = 0.5;
export class Escalator {
  /** 1 = goes up, -1 = goes down */ way: 1 | -1 = 1;
  /** steps passed each second */ readonly rate: number; readonly count: number; readonly along: THREE.Vector3; readonly box = new THREE.Box3(); readonly mesh: THREE.InstancedMesh;
  private phase = 0; private readonly line: THREE.Vector3[] = []; private readonly dist: number[] = []; private readonly tread: number; private seen = 0; private stale = true;
  /** `path`: top of each step, from the low end to the high one. `step`: one step, with the middle of its top at the origin. */
  constructor(readonly path: THREE.Vector3[], readonly side: THREE.Vector3, readonly half: number, step: THREE.BufferGeometry, material: THREE.Material, readonly src: string, readonly name: string) {
    const n = (this.count = path.length), a = path[0]!, z = path[n - 1]!; this.along = new THREE.Vector3(z.x - a.x, 0, z.z - a.z).normalize();
    // One place more at each end, a little lower: that is where steps come from and go to, under the landing.
    const P = [a.clone().multiplyScalar(2).sub(path[1]!).setY(a.y - 0.04), ...path, z.clone().multiplyScalar(2).sub(path[n - 2]!).setY(z.y - 0.04)];
    for (let k = 0; k <= n; k++) for (let j = 0; j < FINE; j++) { const l = [P[Math.max(0, k - 1)]!, P[k]!, P[k + 1]!, P[Math.min(n + 1, k + 2)]!], t = j / FINE, h = (q: (v: THREE.Vector3) => number) => { const [w, x, y, v] = l.map(q) as [number, number, number, number]; return x + 0.5 * t * (y - w + t * (2 * w - 5 * x + 4 * y - v + t * (3 * (x - y) + v - w))); }; this.line.push(new THREE.Vector3(h((v) => v.x), h((v) => v.y), h((v) => v.z))); }
    this.line.push(P[n + 1]!.clone()); for (const v of this.line) { this.dist.push(this.s(v.x, v.z)); this.box.expandByPoint(v); } this.box.expandByScalar(half);
    let len = 0; for (let i = 1; i < n; i++) len += path[i]!.distanceTo(path[i - 1]!); this.rate = PACE / (len / (n - 1));
    let t = 0; const at = step.getAttribute("position"); for (let i = 0; i < at.count; i++) t = Math.max(t, Math.abs(at.getX(i) * this.along.x + at.getZ(i) * this.along.z)); this.tread = t;
    this.mesh = new THREE.InstancedMesh(step, material, n + 1); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.draw();
  }
  private s(x: number, z: number) { const a = this.path[0]!; return (x - a.x) * this.along.x + (z - a.z) * this.along.z; }
  /** Place of step number `u` (whole numbers: as drawn in the model). */
  at(u: number, out = new THREE.Vector3()) { const f = Math.max(0, Math.min(this.line.length - 1.001, (u + 1) * FINE)), i = Math.floor(f); return out.lerpVectors(this.line[i]!, this.line[i + 1]!, f - i); }
  /** The opposite: which step a point of the plan is at. */
  u(x: number, z: number) { const s = this.s(x, z), d = this.dist; let a = 0, b = d.length - 1; if (s <= d[0]!) return -1; if (s >= d[b]!) return this.count; while (b - a > 1) { const m = (a + b) >> 1; if (d[m]! <= s) a = m; else b = m; } return (a + (s - d[a]!) / (d[b]! - d[a]!)) / FINE - 1; }
  /** Where the comb plates begin. */
  get first() { return 0.15; } get last() { return this.count - 1.15; }
  /** Feet on the moving steps. */
  holds(x: number, y: number, z: number) {
    const a = this.path[0]!; if (y < this.box.min.y - 0.4 || y > this.box.max.y + 0.4 || Math.abs((x - a.x) * this.side.x + (z - a.z) * this.side.z) > this.half) return false;
    const u = this.u(x, z); return u > this.first && u < this.last && Math.abs(this.at(u, V).y - y) < 0.55;
  }
  /** Height of the step under a point. */
  top(x: number, z: number) { const s = this.s(x, z), u = this.u(x, z); let y = -Infinity; for (let k = Math.floor(u - this.phase) - 1; k <= u + 3; k++) { const q = k + this.phase; if (q < -1 || q > this.count) continue; this.at(q, V); if (Math.abs(this.s(V.x, V.z) - s) <= this.tread) y = Math.max(y, V.y); } return Number.isFinite(y) ? y : this.at(u, V).y; }
  /** How far a point goes with the steps in `dt` seconds, on the plan. */
  carry(x: number, z: number, dt: number, out: THREE.Vector3) { const u = this.u(x, z); this.at(u + this.rate * dt * this.way, out).sub(this.at(u, V)); return out.setY(0); }
  /** On to the next picture. True when the movement is on the screen. */
  tick(dt: number, eye: THREE.Vector3, view: THREE.Frustum, g: Ground, still: boolean): boolean {
    this.phase = (((this.phase + this.rate * dt * this.way) % 1) + 1) % 1; this.stale = true;
    const d = this.box.distanceToPoint(eye), on = d < 40 && view.intersectsBox(this.box); this.mesh.visible = d < 40 || still; /* a mirror may show what is behind */ if (!on) return false;
    this.seen -= dt; if (this.seen < 1) { this.at(Math.random() * (this.count - 1), V); V.y += 0.15; if (d < 1 || g.sees(eye, V)) this.seen = 2; }
    if (this.seen <= 0) return false; this.draw(); return true;
  }
  private draw() { if (!this.stale) return; this.stale = false; for (let k = 0; k <= this.count; k++) { this.at(k - 1 + this.phase, V); this.mesh.setMatrixAt(k, M.makeTranslation(V.x, V.y, V.z)); } this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
const V = new THREE.Vector3(), M = new THREE.Matrix4();

/** Which go up and which go down: what the name says; side by side, traffic keeps to the right; a lonely one goes up. */
export function assignWays(l: Escalator[]) {
  const mate = new Map<Escalator, Escalator>(), low = (e: Escalator) => e.path[0]!, high = (e: Escalator) => e.path[e.count - 1]!;
  for (const e of l) {
    if (mate.has(e)) continue; let best: Escalator | null = null, d = 7;
    for (const o of l) { if (o === e || mate.has(o) || Math.abs(low(o).y - low(e).y) > 0.5 || Math.abs(high(o).y - high(e).y) > 0.5) continue; const m = o.box.getCenter(new THREE.Vector3()).distanceTo(e.box.getCenter(new THREE.Vector3())); if (m < d) { d = m; best = o; } }
    if (best) { mate.set(e, best); mate.set(best, e); }
  }
  for (const e of l) {
    if (/\bdesc|\bdown\b/i.test(e.name)) { e.way = -1; continue; } if (/\bsob|\bsubi|\bup\b/i.test(e.name)) { e.way = 1; continue; }
    const o = mate.get(e); if (!o) { e.way = 1; continue; }
    if (e.along.dot(o.along) > 0.9) e.way = low(e).clone().sub(low(o)).dot(e.side) > 0 ? 1 : -1; else e.way = l.indexOf(e) < l.indexOf(o) ? 1 : -1;
  }
}
