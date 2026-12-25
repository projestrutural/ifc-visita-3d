// Visit mode: what the visitor stands on and bumps into, and where the guided tour can go.
import * as THREE from "three";
import { MeshBVH, type ExtendedTriangle } from "three-mesh-bvh";
import type { Kind } from "./finishes";
import type { Block, Door, World } from "./world";
import type { Escalator } from "./escalators";

export const EYE = 1.6, STEP = 0.4, RADIUS = 0.22, TOP = 1.72;
const DOWN = new THREE.Vector3(0, -1, 0);
const LOOSE = new Set<Kind>(["furniture", "ceramic", "rail", "generic"]);

export class Ground {
  private solid: Block[];
  every: Block[];
  private readonly trees = new Map<Block, MeshBVH>();
  private readonly ray = new THREE.Ray();
  private readonly hit = new THREE.Vector3();
  constructor(private readonly world: World) { this.every = this.solid = world.blocks.filter((b) => b.solid); }
  /** Models were added to the world: what is already prepared stays. */
  grow() { this.every = this.solid = this.world.blocks.filter((b) => b.solid); this.tiles.clear(); this.near.clear(); this.opaque = null; const here = new Set(this.world.blocks); for (const b of [...this.trees.keys()]) if (!here.has(b)) this.trees.delete(b); }
  /** With the X-ray on, furniture is out of sight and out of the way. */
  /** X-ray walking: nothing stops the visitor, who keeps to the floor. */
  ghost = false;
  furniture(on: boolean) { this.solid = on ? this.every : this.every.filter((b) => b.kind !== "furniture" && b.kind !== "ceramic"); }
  /** Solid blocks around a point of the plan, remembered by squares of 4 m: short looks do not need the whole building. */
  private around(x: number, z: number): Block[] {
    if (this.tilesOf !== this.solid) { this.tiles.clear(); this.tilesOf = this.solid; }
    const i = Math.floor(x / 4), j = Math.floor(z / 4), k = i * 65536 + j; let l = this.tiles.get(k);
    if (!l) this.tiles.set(k, (l = this.solid.filter((b) => b.box.max.x > i * 4 - 0.8 && b.box.min.x < i * 4 + 4.8 && b.box.max.z > j * 4 - 0.8 && b.box.min.z < j * 4 + 4.8)));
    return l;
  }
  private readonly tiles = new Map<number, Block[]>(); private tilesOf: Block[] | null = null;

  /** Search tree of a block, made the first time the visitor gets near it. */
  private tree(b: Block) { let t = this.trees.get(b); if (!t) { t = new MeshBVH(b.geometry, { indirect: true }); this.trees.set(b, t); } return t; }

  /** Prepares the nearest unprepared block, so nothing has to be prepared in the middle of a step. */
  warm(p: THREE.Vector3, reach: number): boolean {
    let best: Block | null = null, d = reach;
    for (const b of this.solid) if (!this.trees.has(b)) { const q = b.box.distanceToPoint(p); if (q < d) { d = q; best = b; } }
    if (best) this.tree(best);
    return !!best;
  }

  /** First floor along a ray, through walls and everything else. */
  floorAlong(origin: THREE.Vector3, dir: THREE.Vector3, far: number) { return this.cast(origin, dir, far, this.solid.filter((b) => b.kind === "floor" || b.kind === "site")); }

  cast(origin: THREE.Vector3, dir: THREE.Vector3, far: number, among = this.solid): { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null {
    this.ray.set(origin, dir);
    let best: { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null = null;
    for (const b of among) {
      const inside = b.box.containsPoint(origin);
      if (!inside && (!this.ray.intersectBox(b.box, this.hit) || this.hit.distanceTo(origin) > (best?.distance ?? far))) continue;
      const h = this.tree(b).raycastFirst(this.ray, THREE.DoubleSide, 0, best?.distance ?? far);
      if (h && h.distance <= (best?.distance ?? far)) best = { point: h.point.clone(), normal: h.face!.normal.clone(), distance: h.distance };
    }
    return best;
  }

  /** What stands under the pointer: point, face, its corners and the model it comes from. */
  probe(origin: THREE.Vector3, dir: THREE.Vector3, far: number, among: Block[]): { point: THREE.Vector3; normal: THREE.Vector3; corners: THREE.Vector3[]; src?: string } | null {
    this.ray.set(origin, dir); let best: { d: number; b: Block; f: { a: number; b: number; c: number; normal: THREE.Vector3 }; p: THREE.Vector3 } | null = null;
    for (const b of among) { if (!b.box.containsPoint(origin) && (!this.ray.intersectBox(b.box, this.hit) || this.hit.distanceTo(origin) > (best?.d ?? far))) continue; const h = this.tree(b).raycastFirst(this.ray, THREE.DoubleSide, 0, best?.d ?? far); if (h?.face && h.distance <= (best?.d ?? far)) best = { d: h.distance, b, f: h.face, p: h.point.clone() }; }
    if (!best) return null; const at = best.b.geometry.getAttribute("position"), { a, b, c } = best.f; return { point: best.p, normal: best.f.normal.clone(), corners: [a, b, c].map((i) => new THREE.Vector3().fromBufferAttribute(at, i)), ...(best.b.src ? { src: best.b.src } : {}) };
  }
  /** Streets around the site, when the city is on. */
  outside: ((x: number, z: number) => number | null) | null = null;
  /** Height of the floor under (x, z), looking from a step above the feet down to `drop` below them. */
  height(x: number, y: number, z: number, drop: number): number | null {
    let best: number | null = null;
    const o = new THREE.Vector3(), near = this.around(x, z);
    for (const [dx, dz] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]] as const) {
      const h = this.cast(o.set(x + dx, y + STEP, z + dz), DOWN, STEP + drop, near);
      if (h && Math.abs(h.normal.y) > 0.5 && (best === null || h.point.y > best)) best = h.point.y;
      if (best !== null && dx === 0 && dz === 0 && Math.abs(best - y) < 0.03) break; // flat floor: one ray is enough
    }
    // Outside the building the lawn holds the visitor, unless there is a basement below.
    const out = best === null ? this.outside?.(x, z) : null; if (Number.isNaN(out)) return null; // a neighbour's wall
    const g = (out ?? this.world.groundY) - 0.02;
    if (best === null && y >= g - 0.6 && g <= y + STEP && g >= y - drop && !this.cast(o.set(x, y + STEP, z), DOWN, 200)) best = g;
    return best;
  }

  /** Pushes a standing person out of walls; the push is only sideways. Returns how far it had to push. */
  resolve(p: THREE.Vector3, r = RADIUS, soft = this.atDoor(p)): number {
    const seg = new THREE.Line3(), bb = new THREE.Box3(), tp = new THREE.Vector3(), cp = new THREE.Vector3();
    const x0 = p.x, z0 = p.z;
    for (let it = 0; it < 4; it++) {
      seg.start.set(p.x, p.y + STEP + r, p.z); seg.end.set(p.x, p.y + TOP - r, p.z);
      bb.makeEmpty(); bb.expandByPoint(seg.start); bb.expandByPoint(seg.end); bb.expandByScalar(r);
      let moved = false;
      for (const b of this.around(p.x, p.z)) {
        if ((soft && LOOSE.has(b.kind)) || !b.box.intersectsBox(bb)) continue;
        this.tree(b).shapecast({
          intersectsBounds: (box: THREE.Box3) => box.intersectsBox(bb),
          intersectsTriangle: (tri: ExtendedTriangle) => {
            const d = tri.closestPointToSegment(seg, tp, cp);
            if (d >= r - 1e-4) return false;
            let dx = cp.x - tp.x, dz = cp.z - tp.z, h = Math.hypot(dx, dz);
            if (h < 1e-5) { const n = tri.getNormal(new THREE.Vector3()); dx = n.x; dz = n.z; h = Math.hypot(dx, dz); if (h < 0.2) return false; }
            const push = r - d; dx = (dx / h) * push; dz = (dz / h) * push;
            p.x += dx; p.z += dz; seg.start.x += dx; seg.end.x += dx; seg.start.z += dz; seg.end.z += dz; bb.translate(new THREE.Vector3(dx, 0, dz)); moved = true;
            return false;
          },
        });
      }
      if (!moved) break;
    }
    return Math.hypot(p.x - x0, p.z - z0);
  }
  free(x: number, y: number, z: number, r = RADIUS, soft?: boolean) { const p = new THREE.Vector3(x, y, z); return this.resolve(p, r, soft ?? this.atDoor(p)) < 0.02; }
  /** In front of a door, on either side. What models leave there (handrails, chairs, bins) does not stop anyone. */
  private atDoor(p: THREE.Vector3): boolean {
    const k = Math.floor(p.x / 4) * 65536 + Math.floor(p.z / 4); let l = this.near.get(k);
    if (!l) this.near.set(k, (l = this.world.doors.filter((d) => d.leaves.length && !d.lift && Math.abs(d.center.x - (Math.floor(p.x / 4) * 4 + 2)) < 5 && Math.abs(d.center.z - (Math.floor(p.z / 4) * 4 + 2)) < 5)));
    return l.some((d) => { if (Math.abs(p.y - d.base) > 0.7) return false; const x = p.x - d.center.x, z = p.z - d.center.z; return Math.abs(x * d.normal.x + z * d.normal.z) < 1.25 && Math.abs(x * d.along.x + z * d.along.z) < d.width / 2 + 0.15; });
  }
  private readonly near = new Map<number, Door[]>();

  /** Corridor around someone heading along `yaw`: parallel walls on both sides, clearly longer than wide. Its middle line, or null. */
  corridor(feet: THREE.Vector3, yaw: number): { p: THREE.Vector3; d: THREE.Vector3; width: number } | null {
    const o = feet.clone().setY(feet.y + 1.5), go = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), side = new THREE.Vector3(-go.z, 0, go.x), MAX = 3.6;
    const first = this.cast(o, side, MAX) ?? this.cast(o, side.clone().negate(), MAX);
    if (!first || Math.abs(first.normal.y) > 0.2) return null;
    const n = first.normal.clone().setY(0).normalize(), d = new THREE.Vector3(-n.z, 0, n.x); if (d.dot(go) < 0) d.negate();
    if (d.dot(go) < 0.86) return null; // more than 30° off: crossing it, not walking along it
    let a = 0, b = 0, hits = 0;
    for (const k of [0, 0.9, -0.6]) { // the same walls a little ahead and behind
      const q = o.clone().addScaledVector(d, k), l = this.cast(q, n, MAX), m = this.cast(q, n.clone().negate(), MAX);
      if (!l || !m || Math.abs(l.normal.dot(n)) < 0.97 || Math.abs(m.normal.dot(n)) < 0.97) continue;
      if (hits && Math.abs(l.distance + m.distance - (a + b) / hits) > 0.25) continue;
      a += l.distance; b += m.distance; hits++;
    }
    if (hits < 2) return null;
    a /= hits; b /= hits; const width = a + b;
    if (width < 0.8 || width > 4.2) return null;
    const p = feet.clone().addScaledVector(n, (a - b) / 2), e = p.clone().setY(o.y), run = (this.cast(e, d, 14)?.distance ?? 14) + (this.cast(e, d.clone().negate(), 14)?.distance ?? 14);
    return run > Math.max(4, width * 2.2) ? { p, d, width } : null;
  }

  /** One small step of a walk; slides along walls and refuses to walk off an edge (balcony without rail, open shaft). */
  step(p: THREE.Vector3, dx: number, dz: number): boolean {
    const soft = this.atDoor(p) || !this.free(p.x, p.y, p.z, RADIUS * 0.7, false); // already among furniture: it lets go
    const tryIt = (ax: number, az: number) => {
      const q = p.clone(); q.x += ax; q.z += az;
      if (this.ghost) { const g = this.height(q.x, q.y, q.z, 0.9); if (g === null) return false; p.set(q.x, g, q.z); return true; }
      this.resolve(q, RADIUS, soft);
      if (Math.hypot(q.x - p.x, q.z - p.z) < 1e-4 || !this.free(q.x, q.y, q.z, RADIUS * 0.85, soft)) return false;
      const g = this.height(q.x, q.y, q.z, 0.9) ?? this.stride(p, q);
      if (g === null) return false;
      p.set(q.x, g, q.z);
      return true;
    };
    return tryIt(dx, dz) || (dx !== 0 && tryIt(dx, 0)) || (dz !== 0 && tryIt(0, dz));
  }
  private opaque: Block[] | null = null;
  /** Nothing but glass, frames and furniture between two points. Closed doors do not count as walls: they may open any moment. */
  sees(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const all = (this.opaque ??= this.every.filter((x) => ["wall", "floor", "ceiling", "archConcrete", "concrete", "roof", "sheet", "clay", "site", "mirror"].includes(x.kind)));
    const d = this.line.subVectors(b, a), len = d.length(); if (len < 0.05) return true; this.ray.set(a, d.divideScalar(len));
    for (const x of all) { if (!x.box.containsPoint(a) && (!this.ray.intersectBox(x.box, this.hit) || this.hit.distanceTo(a) > len)) continue; if (this.tree(x).raycastFirst(this.ray, THREE.DoubleSide, 0, len - 0.03)) return false; }
    return true;
  }
  private readonly line = new THREE.Vector3();
  /** Walls or glass nearly all around: a room, and not a porch, a passage under a slab or a yard. */
  inside(p: THREE.Vector3): boolean {
    let n = 0; const o = new THREE.Vector3(p.x, p.y + 1.3, p.z), d = new THREE.Vector3();
    for (let k = 0; k < 12; k++) if (this.cast(o, d.set(Math.cos(k * 0.5236 + 0.1), 0, Math.sin(k * 0.5236 + 0.1)), 35)) n++; else if (k - n >= 3) return false;
    return n >= 9;
  }
  /** The moving steps at a place, if any. */
  belt(x: number, y: number, z: number): Escalator | null { for (const e of this.world.belts) if (e.holds(x, y, z)) return e; return null; }
  /** Way up or down a stair (or a ramp) from the floor of `plan` to the level `target`: the foot, as a square of the plan, and the points from there to the landing. */
  async climb(plan: Plan, start: number, target: number, alive: () => boolean, work = 4, rest = 12): Promise<{ foot: number; path: THREE.Vector3[] } | null> {
    const y0 = plan.level, up = target > y0 ? 1 : -1, C = plan.size / 2, dist = plan.reach(start), o = plan.origin;
    interface Node { i: number; j: number; y: number; cost: number; from: Node | null; foot: number; skip?: boolean }
    const best = new Map<string, number>(), key = (i: number, j: number, y: number) => `${i},${j},${Math.round(y / 0.5)}`, heap: Node[][] = [], put = (n: Node) => { const k = key(n.i, n.j, n.y), b = best.get(k); if (b !== undefined && b <= n.cost) return; best.set(k, n.cost); (heap[Math.floor(n.cost)] ??= []).push(n); };
    plan.cells.forEach((c, k) => { const d = (c.y - y0) * up; if (d > 0.24 && d <= 0.61 && Number.isFinite(dist[k]!) && (this.belt(c.x, c.y, c.z)?.way ?? up) === up) put({ i: c.i * 2, j: c.j * 2, y: c.y, cost: dist[k]! * 0.6, from: null, foot: k }); });
    const roomy = new Map<string, boolean>(); let t = performance.now(), n = 0;
    for (let d = 0; d < heap.length && n < 60000; d++) for (let q = 0; q < (heap[d]?.length ?? 0); q++) {
      const c = heap[d]![q]!; if (best.get(key(c.i, c.j, c.y))! < c.cost - 1e-9) continue; n++;
      const X = o.x + c.i * C, Z = o.z + c.j * C;
      if (Math.abs(c.y - target) < 0.3) { let flat = 0; for (let a = 0; a < 8; a++) { const x = X + Math.cos(a * 0.785) * 0.6, z = Z + Math.sin(a * 0.785) * 0.6, h = this.height(x, c.y, z, 0.3); if (h !== null && Math.abs(h - c.y) < 0.06 && this.free(x, h, z, 0.2)) flat++; } if (flat >= 5) { // off the stair, on the floor
        const l: Node[] = []; for (let k: Node | null = c; k; k = k.from) l.unshift(k);
        const pts = l.map((k, i) => { const w = Math.min(4, i, l.length - 1 - i); let x = 0, z = 0; for (let e = -w; e <= w; e++) { x += l[i + e]!.i; z += l[i + e]!.j; } x = o.x + (x / (2 * w + 1)) * C; z = o.z + (z / (2 * w + 1)) * C; const h = this.height(x, k.y, z, 0.3); return h !== null && this.free(x, h, z, 0.18) ? new THREE.Vector3(x, h, z) : new THREE.Vector3(o.x + k.i * C, k.y, o.z + k.j * C); });
        return { foot: c.foot, path: pts };
      } }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const len = Math.hypot(a, b);
        for (let m = 1; m * len * C < 0.95; m++) { // more than one square only over a gap without floor
          const x = X + a * m * C, z = Z + b * m * C, h = this.height(x, c.y, z, STEP); if (h === null) continue;
          if (m > 1 && len > 1) break;
          const e = (h - y0) * up; if (Math.abs(h - c.y) > 0.4 || e < 0.12 || e > (target - y0) * up + 0.35 || !this.free(x, h, z, 0.2)) break;
          const on = this.belt(x, h, z); if (on && on.way !== up) break; // never against the escalator
          const i = c.i + a * m, j = c.j + b * m, k = key(i, j, h); let r = roomy.get(k); if (r === undefined) roomy.set(k, (r = this.free(x, h, z, 0.42)));
          put({ i, j, y: h, cost: c.cost + len * m * (on ? 0.6 : r ? 1 : 2.5) * (m > 1 ? 2 : 1), from: c, foot: c.foot }); break;
        }
      }
      if (performance.now() - t > work) { await new Promise((ok) => setTimeout(ok, rest)); if (!alive()) return null; t = performance.now(); }
    }
    return null;
  }
  /** No floor at `q`: a gap that a long stride covers (a missing last step, a joint between slab and stair)? Then the height to cross it at. */
  private stride(p: THREE.Vector3, q: THREE.Vector3): number | null {
    const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < 1e-5) return null;
    for (let d = 0.1; d <= 0.95; d += 0.085) {
      const x = q.x + (dx / l) * d, z = q.z + (dz / l) * d, h = this.height(x, q.y, z, 0.42); if (h === null) continue;
      if (Math.abs(h - q.y) > 0.42 || !this.free(x, h, z, RADIUS * 0.7)) return null;
      return q.y + (h - q.y) * Math.min(1, l / (l + d));
    }
    return null;
  }
  /** Something overhead within 12 m: indoors. */
  covered(p: THREE.Vector3) { return !!this.cast(new THREE.Vector3(p.x, p.y + 1.2, p.z), new THREE.Vector3(0, 1, 0), 12, this.around(p.x, p.z)); }

  /** Floor reachable on foot from `from`, on the same storey and under a roof; made in slices so the page keeps answering. */
  async plan(from: THREE.Vector3, alive: () => boolean, /** milliseconds of work between pauses, and the pause: gentle while the visitor is walking */ work = 10, rest = 0, /** only this far from the start */ radius = Infinity, /** metres in the open, from the building */ yard = 8): Promise<Plan | null> {
    const size = this.world.archBox.getSize(new THREE.Vector3()), C = size.x * size.z > 2500 ? 0.36 : 0.25, plan = new Plan(C, from);
    // Rooms are explored first; what lies outside waits, and only a little of it is looked at.
    const spots = new Map<string, 0 | 1 | 2>(), kind = (x: number, y: number, z: number) => { const k = `${Math.round(x)},${Math.round(z)}`; let v = spots.get(k); if (v === undefined) { const p = new THREE.Vector3(x, y, z); spots.set(k, (v = !this.covered(p) ? 0 : this.inside(p) ? 2 : 1)); } return v; }; // open sky, under a cover, indoors
    const sky = new Map<number, number>(), reach = Math.round(yard / C); // steps taken in the open: the tour never strays far from the building
    let queue = [plan.add(0, 0, from.y, kind(from.x, from.y, from.z) === 2)], later: number[] = [], out = 0, t = performance.now();
    while ((queue.length || later.length) && plan.cells.length < 90000) {
      if (!queue.length) { if (out > 9000) break; queue = later; later = []; }
      const next: number[] = [];
      for (const i of queue) {
        const c = plan.cells[i]!;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ni = c.i + di, nj = c.j + dj;
          if (plan.seen.has(Plan.key(ni, nj))) continue;
          plan.seen.add(Plan.key(ni, nj));
          if (Math.hypot(ni, nj) * C > radius) continue;
          const x = from.x + ni * C, z = from.z + nj * C, y = this.height(x, c.y, z, STEP);
          if (y === null || Math.abs(y - from.y) > 0.6 || (radius < Infinity && Math.abs(y - c.y) > 0.21) /* people of the building do not climb on the furniture */ || !this.free(x, y, z, 0.2)) continue;
          const what = kind(x, y, z), open = what === 2 ? 0 : (sky.get(i) ?? 0) + (what ? 0 : 1); if (open > reach) continue;
          const room = what === 2, k = plan.add(ni, nj, y, room); if (room) next.push(k); else { sky.set(k, open); later.push(k); out++; }
        }
        if (performance.now() - t > work) { await new Promise((ok) => setTimeout(ok, rest)); if (!alive()) return null; t = performance.now(); }
      }
      queue = next;
    }
    plan.measure();
    return plan;
  }
}

export interface Cell { i: number; j: number; x: number; y: number; z: number; room: number; /** indoors */ in: boolean }
/** Outside, the walks keep this close to the building (metres). */
const NEAR = 4.5;
/** Walkable squares of one storey: finds the middle of the rooms and comfortable routes between them. */
export class Plan {
  /** Squares that people of the building go round when they can: where the leaf of a door stands open. */ readonly dear = new Set<number>();
  readonly cells: Cell[] = []; readonly seen = new Set<string>(); private readonly at = new Map<string, number>();
  static key(i: number, j: number) { return `${i},${j}`; }
  private readonly o: THREE.Vector3;
  constructor(readonly size: number, o: THREE.Vector3) { this.o = o.clone(); }
  get level() { return this.o.y; }
  get origin() { return this.o; }
  /** Cost of the way from `k` to every square. */
  reach(k: number) { return this.flood(k).dist; }
  add(i: number, j: number, y: number, inside = true) { const k = this.cells.push({ i, j, x: this.o.x + i * this.size, y, z: this.o.z + j * this.size, room: 0, in: inside }) - 1; this.at.set(Plan.key(i, j), k); this.seen.add(Plan.key(i, j)); return k; }
  private near(k: number, diag = false) { const c = this.cells[k]!, r: number[] = []; for (const [a, b] of diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = this.at.get(Plan.key(c.i + a!, c.j + b!)); if (x !== undefined) r.push(x); } return r; }
  /** `room` = distance (in squares) to the nearest obstacle. */
  measure() {
    let q: number[] = []; this.cells.forEach((c, k) => { if (this.near(k, true).length < 8) { c.room = 1; q.push(k); } });
    while (q.length) { const n: number[] = []; for (const k of q) for (const x of this.near(k)) if (!this.cells[x]!.room) { this.cells[x]!.room = this.cells[k]!.room + 1; n.push(x); } q = n; }
  }
  private clear(a: Cell, b: Cell, room = 1) { const n = Math.ceil(Math.hypot(a.i - b.i, a.j - b.j) * 2); for (let k = 0; k <= n; k++) { const x = this.at.get(Plan.key(Math.round(a.i + ((b.i - a.i) * k) / n), Math.round(a.j + ((b.j - a.j) * k) / n))); if (x === undefined || this.cells[x]!.room < room || this.dear.has(x)) return false; } return true; }
  /** Metres from each square to the nearest one inside the building, across whatever is between them. */
  private gap: Float32Array | null = null;
  private away(): Float32Array {
    if (this.gap?.length === this.cells.length) return this.gap; let a = Infinity, b = Infinity, A = -Infinity, B = -Infinity; for (const c of this.cells) { a = Math.min(a, c.i); A = Math.max(A, c.i); b = Math.min(b, c.j); B = Math.max(B, c.j); }
    const w = A - a + 1, h = B - b + 1, d = new Float32Array(w * h).fill(1e6), see = (k: number, x: number, y: number, s: number) => { if (x >= 0 && y >= 0 && x < w && y < h) d[k] = Math.min(d[k]!, d[y * w + x]! + s); }; for (const c of this.cells) if (c.in) d[(c.j - b) * w + c.i - a] = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; see(k, x - 1, y, 1); see(k, x, y - 1, 1); see(k, x - 1, y - 1, 1.41); see(k, x + 1, y - 1, 1.41); }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; see(k, x + 1, y, 1); see(k, x, y + 1, 1); see(k, x + 1, y + 1, 1.41); see(k, x - 1, y + 1, 1.41); }
    return (this.gap = Float32Array.from(this.cells, (c) => d[(c.j - b) * w + c.i - a]! * this.size));
  }
  /** Outside, but next to the building. */
  beside(k: number) { const m = this.away()[k]!; return !this.cells[k]!.in && m >= 1.5 && m <= NEAR; }
  /** Where the building is, seen from a spot outside: the middle of its nearest part. Null when it is not around. */
  home(p: THREE.Vector3, reach = 16): THREE.Vector3 | null {
    let x = 0, z = 0, w = 0; for (const c of this.cells) { if (!c.in) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > reach || d < 0.5) continue; const k = 1 / (d * d); x += c.x * k; z += c.z * k; w += k; }
    return w ? new THREE.Vector3(x / w, p.y, z / w) : null;
  }
  /** Costs prefer the middle of the way. Returns distances and where each square was reached from. */
  private flood(from: number) {
    const dist = new Float64Array(this.cells.length).fill(Infinity), prev = new Int32Array(this.cells.length).fill(-1), buckets: number[][] = [[from]], away = this.away(); dist[from] = 0;
    for (let d = 0; d < buckets.length; d++) for (const k of buckets[d] ?? []) {
      if (Math.floor(dist[k]!) !== d) continue;
      for (const x of this.near(k, true)) {
        const a = this.cells[k]!, b = this.cells[x]!, nd = dist[k]! + Math.hypot(a.i - b.i, a.j - b.j) * (1 + 14 / b.room ** 1.5) * (b.in ? 1 : away[x]! > NEAR ? 20 : 4); // strongly prefers the middle, and the inside; outside, close to the building
        if (nd < dist[x]! - 1e-9) { dist[x] = nd; prev[x] = k; (buckets[Math.floor(nd)] ??= []).push(x); }
      }
    }
    return { dist, prev };
  }
  /** Middle of each room, biggest first; two stops are never in sight of each other and close. */
  stops(max: number): number[] {
    let open = 0;
    const order = this.cells.map((_, k) => k).filter((k) => this.cells[k]!.room >= 3).sort((a, b) => Number(this.cells[b]!.in) - Number(this.cells[a]!.in) || this.cells[b]!.room - this.cells[a]!.room), out: number[] = [];
    for (const k of order) {
      const c = this.cells[k]!; if (!c.in && (open >= 2 || out.length >= 3)) continue; // places outside only complete a very short tour
      if (out.every((o) => { const q = this.cells[o]!, d = Math.hypot(c.x - q.x, c.z - q.z); return d > 2 && !(d < 7 && this.clear(c, q)); })) { out.push(k); if (!c.in) open++; }
      if (out.length >= max) break;
    }
    return out;
  }
  /** Square closest to a point, no farther than `reach`; -1 when there is none. */
  square(x: number, z: number, reach: number) { const i = (x - this.o.x) / this.size, j = (z - this.o.z) / this.size, r = Math.ceil(reach / this.size); let b = -1, d = (reach / this.size) ** 2 + 1e-6; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const I = Math.round(i) + a, J = Math.round(j) + c, e = (I - i) ** 2 + (J - j) ** 2; if (e >= d) continue; const k = this.at.get(Plan.key(I, J)); if (k !== undefined) { d = e; b = k; } } return b; }
  nearest(p: THREE.Vector3) { let b = 0, d = Infinity; this.cells.forEach((c, k) => { const e = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; if (e < d) { d = e; b = k; } }); return b; }
  /** One look outside: the spot some 5 m from a way out that costs the least detour, preferably not back at the entrance where the visit began. `after` = the stop it follows. */
  private async outing(order: number[], start: number, rest: number): Promise<{ after: number; k: number } | null> {
    const far = new Int32Array(this.cells.length).fill(-1); let q: number[] = [];
    this.cells.forEach((c, k) => { if (c.in) { far[k] = 0; q.push(k); } }); if (!q.length) return null;
    while (q.length) { const n: number[] = []; for (const k of q) for (const x of this.near(k)) if (far[x]! < 0) { far[x] = far[k]! + 1; n.push(x); } q = n; }
    const o = this.cells[start]!, fit = this.cells.map((_, k) => k).filter((k) => { const m = far[k]! * this.size; return !this.cells[k]!.in && m >= 4 && m <= 6.5 && this.cells[k]!.room * this.size >= 1; }); if (!fit.length) return null;
    let best: { after: number; k: number } | null = null, cost = Infinity;
    for (const [i, s] of order.slice(0, -1).entries()) { await new Promise((ok) => setTimeout(ok, rest)); const { dist } = this.flood(s); for (const k of fit) { const c = this.cells[k]!, d = dist[k]! + (Math.hypot(c.x - o.x, c.z - o.z) < 15 ? 60 : 0); if (d < cost) { cost = d; best = { after: i, k }; } } }
    return best;
  }
  /** A short walk along the outside, when a way out is at hand (or the visitor is already out): the square where it ends, seen from under the open sky. Null when the nearest way out is farther than `near`. */
  stroll(from: THREE.Vector3, open: (c: Cell) => boolean, near = 12): number | null {
    const start = this.nearest(from), ring = (from: number, go: (k: number) => boolean, max: number, hit?: (k: number) => boolean) => { const d = new Map([[from, 0]]); let q = [from]; for (let n = 1; q.length && n * this.size <= max; n++) { const w: number[] = []; for (const k of q) for (const x of this.near(k)) { if (d.has(x) || !go(x)) continue; d.set(x, n); if (hit?.(x)) return { d, x }; w.push(x); } q = w; } return { d, x: -1 }; };
    const way = this.cells[start]!.in ? ring(start, () => true, near, (k) => !this.cells[k]!.in && this.cells[k]!.room * this.size >= 0.5).x : start; if (way < 0) return null;
    const away = this.away(), fit = [...ring(way, (k) => !this.cells[k]!.in && away[k]! <= NEAR, 14).d].filter(([k, n]) => n * this.size >= 4 && away[k]! >= 2 && this.cells[k]!.room * this.size >= 0.75).sort((a, b) => b[1] - a[1]); // the farthest one: a real walk along the building, and not a step out of the door
    for (let i = 0; i < fit.length; i += Math.max(1, Math.floor(fit.length / 60))) if (open(this.cells[fit[i]![0]]!)) return fit[i]![0];
    return null;
  }
  /** A walk through all the rooms, always to the nearest one left, with a short look outside. Each leg is a list of points. */
  async tour(from: THREE.Vector3, max = 12, outside = true, rest = 0): Promise<{ legs: THREE.Vector3[][]; end: number }> {
    const pause = () => new Promise((ok) => setTimeout(ok, rest));
    const start = this.nearest(from), left = new Set(this.stops(max)), order: number[] = [], legs: THREE.Vector3[][] = []; let cur = start;
    while (left.size) {
      await pause(); const { dist } = this.flood(cur); let best = -1;
      for (const k of left) if (best < 0 || dist[k]! < dist[best]!) best = k;
      left.delete(best); if (Number.isFinite(dist[best]!)) order.push((cur = best));
    }
    if (outside && order.length > 2 && order.every((k) => this.cells[k]!.in)) { const o = await this.outing(order, start, rest); if (o) order.splice(o.after + 1, 0, o.k); }
    cur = start;
    for (const best of order) { await pause(); const l = this.path(cur, best); if (l.length > 1) legs.push(l); cur = best; }
    return { legs, end: cur };
  }
  /** Same as `path`, for people of the building: looks only where it has to. Null when it is too far. */
  quick(from: number, to: number, max = 14000): THREE.Vector3[] | null {
    const g = new Map<number, number>([[from, 0]]), prev = new Map<number, number>(), T = this.cells[to]!, heap: [number, number][] = [], est = (k: number) => { const c = this.cells[k]!; return Math.hypot(c.i - T.i, c.j - T.j); };
    const push = (f: number, k: number) => { let i = heap.push([f, k]) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p]![0] <= f) break; heap[i] = heap[p]!; i = p; } heap[i] = [f, k]; };
    const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++; if (heap[c]![0] >= last[0]) break; heap[i] = heap[c]!; i = c; } heap[i] = last; } return top; };
    push(est(from), from); const done = new Set<number>();
    while (heap.length && done.size < max) {
      const [, k] = pop(); if (done.has(k)) continue; done.add(k); if (k === to) { const l: number[] = []; for (let x: number | undefined = k; x !== undefined; x = prev.get(x)) l.unshift(x); return this.smooth(l); }
      for (const x of this.near(k, true)) { if (done.has(x)) continue; const a = this.cells[k]!, b = this.cells[x]!, d = g.get(k)! + Math.hypot(a.i - b.i, a.j - b.j) * (1 + 3 / b.room ** 1.5) * (b.in ? 1 : 2.5) * (this.dear.has(x) ? 6 : 1); if (d < (g.get(x) ?? Infinity)) { g.set(x, d); prev.set(x, k); push(d + est(x), x); } }
    }
    return null;
  }
  /** The way between two squares, down the middle of rooms and corridors. */
  path(cur: number, best: number): THREE.Vector3[] {
      const { dist, prev } = this.flood(cur); if (!Number.isFinite(dist[best]!)) return [];
      const path: number[] = []; for (let k = best; k >= 0; k = prev[k]!) path.unshift(k);
      return this.smooth(path);
  }
  private smooth(path: number[]): THREE.Vector3[] {
      // Rounded off along the way, without leaving the middle: corridors are walked down their centre line.
      const at = path.map((k) => this.cells[k]!), pts = at.map((c, i) => {
        const w = Math.min(5, i, at.length - 1 - i); let x = 0, z = 0; for (let k = -w; k <= w; k++) { x += at[i + k]!.x; z += at[i + k]!.z; }
        x /= 2 * w + 1; z /= 2 * w + 1; const q = this.at.get(Plan.key(Math.round((x - this.o.x) / this.size), Math.round((z - this.o.z) / this.size)));
        return q === undefined ? new THREE.Vector3(c.x, c.y, c.z) : new THREE.Vector3(x, this.cells[q]!.y, z);
      });
      return path.length > 2 ? straighten(pts, 0.1) : [];
  }
}

/** Drops the points that a straight line already passes within `tol` metres of. */
function straighten(p: THREE.Vector3[], tol: number): THREE.Vector3[] {
  if (p.length < 3) return p;
  const a = p[0]!, b = p[p.length - 1]!, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const q = p[i]!, d = l < 1e-6 ? Math.hypot(q.x - a.x, q.z - a.z) : Math.abs(dx * (q.z - a.z) - dz * (q.x - a.x)) / l; if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...straighten(p.slice(0, at + 1), tol).slice(0, -1), ...straighten(p.slice(at), tol)];
}
