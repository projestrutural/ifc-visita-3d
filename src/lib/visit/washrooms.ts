// Washrooms: where they are, told by their fixtures, and whom each one is for. Of two next to each other, one is for men and one for women.
import * as THREE from "three";
import type { Ground } from "./ground";
import type { Door, World } from "./world";

export interface Fixture { p: THREE.Vector3; urinal: boolean }
export interface Washroom { /** squares of half a metre */ cells: Set<string>; y: number; c: THREE.Vector3; urinal: boolean; fixtures: number; /** m, f, or whoever is in first */ sex: "m" | "f" | null; paired: boolean }
/** A toilet bowl or a urinal, by its name; what goes with them is left out. */
export function fixtureOf(n: string): "bowl" | "urinal" | null {
  if (/^\s*(gen\s*[,-]\s*)?(v[áa]lvula|assento|tampa|barra|ducha|torneira|sif[ãa]o|dispenser|papel|parafuso|anel)/.test(n) || /porta.?papel|papeleira/.test(n)) return null;
  return /mict[óo]rio|\burinal/.test(n) ? "urinal" : /\bbacia (sanit|com|conv|p)|vaso sanit|\bprivada\b|\btoilet\b|water closet/.test(n) ? "bowl" : null;
}
const S = 0.5, REACH = 7, key = (x: number, z: number) => `${Math.round(x / S)},${Math.round(z / S)}`;

export class Washrooms {
  readonly list: Washroom[] = []; private readonly done = new Set<Fixture>();
  constructor(private readonly world: World, private readonly ground: Ground) {
    for (const f of world.fixtures) { let b = 7, y = f.p.y; for (const d of world.doors) { const h = f.p.y - d.base, r = Math.hypot(d.center.x - f.p.x, d.center.z - f.p.z); if (h > -0.4 && h < 1 && r < b) { b = r; y = d.base; } } f.p.y = y; } // urinals hang on the wall: the floor is that of the closest door
  }
  at(p: { x: number; y: number; z: number }): Washroom | null { const k = key(p.x, p.z); return this.list.find((w) => Math.abs(w.y - p.y) < 1 && w.cells.has(k)) ?? null; }
  /** Finds those around a point. Each is worked out once. */
  async around(at: THREE.Vector3, radius: number, alive: () => boolean) {
    const near = this.world.fixtures.filter((f) => !this.done.has(f) && Math.abs(f.p.y - at.y) < 1.2 && Math.hypot(f.p.x - at.x, f.p.z - at.z) < radius); if (!near.length) return;
    let t = performance.now();
    for (const f of near) {
      if (this.done.has(f)) continue; this.done.add(f); const w: Washroom = { cells: new Set(), y: f.p.y, c: f.p.clone(), urinal: f.urinal, fixtures: 1, sex: null, paired: false }, eyes = [f.p]; let basin = false;
      const look = (p: THREE.Vector3) => {
        this.sweep(p, w.cells); for (const o of this.world.fixtures) if (!this.done.has(o) && Math.abs(o.p.y - w.y) < 0.6 && this.inside(w, o.p)) { this.done.add(o); w.fixtures++; if (o.urinal) w.urinal = true; w.c.add(o.p); if (eyes.length < 7 && eyes.every((e) => e.distanceTo(o.p) > 2)) eyes.push(o.p); }
        for (const b of this.world.seats) if (b.kind === "basin" && Math.abs(b.p.y - w.y) < 1.4 && this.inside(w, b.p)) basin = true;
      };
      for (let i = 0; i < eyes.length; i++) { look(eyes[i]!); if (performance.now() - t > 12) { await new Promise((ok) => setTimeout(ok)); if (!alive()) { this.done.delete(f); return; } t = performance.now(); } }
      w.c.multiplyScalar(1 / w.fixtures);
      // A closed cubicle: the washbasins are on the other side of its door.
      if (!basin) for (const d of this.doors(f.p, 2.6)) {
        const s = Math.sign((f.p.x - d.center.x) * d.normal.x + (f.p.z - d.center.z) * d.normal.z) || 1, o = d.center.clone().addScaledVector(d.normal, -s * 0.6).setY(w.y), other = this.at(o);
        if (other) { for (const c of w.cells) other.cells.add(c); other.fixtures += w.fixtures; other.urinal ||= w.urinal; w.fixtures = 0; break; }
        if (this.world.seats.some((b) => b.kind === "basin" && Math.abs(b.p.y - w.y) < 1.4 && Math.hypot(b.p.x - o.x, b.p.z - o.z) < 3 && this.clear(o, b.p))) { look(o); break; }
      }
      if (w.fixtures) this.list.push(w);
    }
    this.assign();
  }
  private inside(w: Washroom, p: THREE.Vector3) { for (const [a, b] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) if (w.cells.has(key(p.x + a!, p.z + b!))) return true; return false; }
  private doors(p: THREE.Vector3, r: number): Door[] { return this.world.doors.filter((d) => Math.abs(d.base - p.y) < 0.7 && Math.hypot(d.center.x - p.x, d.center.z - p.z) < r + d.width / 2).sort((a, b) => a.center.distanceTo(p) - b.center.distanceTo(p)); }
  /** Over the partitions of the cubicles, but not over a wall nor through the door of a room. */
  private clear(a: THREE.Vector3, b: { x: number; z: number }, doors = this.doors(a, REACH)): boolean {
    for (const d of doors) { if ((d.tall ?? 2.1) < 2 || d.closet) continue; const m = (a.x - d.center.x) * d.normal.x + (a.z - d.center.z) * d.normal.z, n = (b.x - d.center.x) * d.normal.x + (b.z - d.center.z) * d.normal.z; if (m * n >= 0) continue; const k = m / (m - n), u = (a.x + (b.x - a.x) * k - d.center.x) * d.along.x + (a.z + (b.z - a.z) * k - d.center.z) * d.along.z; if (Math.abs(u) < d.width / 2 + 0.05) return false; }
    return this.ground.sees(A.set(a.x, this.high, a.z), B.set(b.x, this.high, b.z));
  }
  private high = 0;
  private sweep(p: THREE.Vector3, cells: Set<string>) {
    const roof = this.ground.cast(A.set(p.x, p.y + 1.3, p.z), UP, 3)?.distance ?? 3; this.high = p.y + Math.max(1.95, Math.min(2.25, 1.3 + roof - 0.1)); const doors = this.doors(p, REACH), i0 = Math.round(p.x / S), j0 = Math.round(p.z / S), R = Math.round(REACH / S);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (i * i + j * j > R * R) continue; const x = (i0 + i) * S, z = (j0 + j) * S, k = key(x, z); if (!cells.has(k) && this.clear(p, { x, z }, doors)) cells.add(k); }
  }
  private assign() {
    const l = this.list; for (const w of l) { if (w.sex) continue; const says = this.doors(w.c, 7).filter((d) => this.inside(w, d.center.clone().addScaledVector(d.normal, 0.5)) || this.inside(w, d.center.clone().addScaledVector(d.normal, -0.5))).map((d) => d.name).join(" "); w.sex = /mascul|\bmasc\b|homens/i.test(says) ? "m" : /femin|\bfem\b|mulheres/i.test(says) ? "f" : w.urinal ? "m" : null; }
    const pairs: { a: Washroom; b: Washroom; d: number }[] = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i]!, b = l[j]!, d = Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z); if (Math.abs(a.y - b.y) < 1 && d < 16) pairs.push({ a, b, d: d + 4 * Math.abs(Math.log2(a.cells.size / b.cells.size)) }); }
    for (const { a, b } of pairs.sort((p, q) => p.d - q.d)) {
      if (a.paired || b.paired || (a.sex && a.sex === b.sex)) continue;
      if (!a.sex && !b.sex) a.sex = a.c.x + a.c.z * 0.37 < b.c.x + b.c.z * 0.37 ? "m" : "f"; if (a.sex) b.sex ??= a.sex === "m" ? "f" : "m"; else a.sex = b.sex === "m" ? "f" : "m"; a.paired = b.paired = true;
    }
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
