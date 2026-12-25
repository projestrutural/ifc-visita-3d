// "Voo aéreo": the camera goes slowly round the building, as a drone would, with the city around when it is on.
// Neighbours never come between the camera and the building: where one would, the camera flies higher, smoothly and in advance.
import * as THREE from "three";
import type { World } from "./world";

export interface OrbitUi { /** camera height over the ground, m */ height: number; /** distance to the middle of the building, m */ dist: number; /** seconds for one turn */ turn: number; paused: boolean; min: number; max: number; top: number }
const BINS = 60, STEP = (Math.PI * 2) / BINS;
export class Orbit {
  readonly ui: OrbitUi; private a: number; private lift = 0; private climb = 0; private wait = 0; private h: number; private d: number; private pace = 0;
  private readonly c: THREE.Vector3; private readonly tall: number; private readonly ground: number;
  /** Height the camera needs at each bearing for the building to be seen; null = not looked at yet. */
  private need: number[] = new Array<number>(BINS).fill(0); private readonly seen = [new Array<number>(BINS).fill(0), new Array<number>(BINS).fill(0)]; private next = 0; private odd = false; private due = 0;
  constructor(w: World, body: THREE.Box3, from: number, private readonly top: (x: number, z: number) => number | null) {
    this.c = body.getCenter(new THREE.Vector3()); this.ground = w.groundY; const s = body.getSize(new THREE.Vector3()), R = Math.hypot(s.x, s.z) / 2; this.tall = Math.max(4, body.max.y - w.groundY);
    const min = Math.ceil(R + 8), dist = Math.round(Math.max(45, R * 2.1 + 12, this.tall * 1.7)), height = Math.round(Math.max(18, this.tall * 0.85 + dist * 0.35));
    this.ui = { height, dist, turn: 80, paused: false, min, max: Math.max(300, Math.round(dist * 4)), top: Math.max(200, Math.round(height * 4)) }; this.h = height; this.d = dist; this.a = from;
  }
  set(p: Partial<Pick<OrbitUi, "height" | "dist" | "turn" | "paused">>) { if (p.dist !== undefined && p.dist !== this.ui.dist) this.due = 0; Object.assign(this.ui, p); this.ui.dist = Math.min(this.ui.max, Math.max(this.ui.min, this.ui.dist)); this.ui.height = Math.min(this.ui.top, Math.max(3, this.ui.height)); }
  /** The guided tour flies closer than a visitor would choose: distance that just fits the building. */
  close() { this.ui.min = Math.min(this.ui.min, Math.ceil((this.ui.min - 8) * 1.2 + 4)); return this.ui.min; }
  get high() { return this.tall; }
  /** By hand: turns round the building and goes up or down; the flight goes on a moment later. */
  drag(dx: number, dy: number) { this.a += dx; this.set({ height: this.ui.height + dy }); this.wait = 1.6; this.pace = 0; }
  private readonly at = (a: number, d: number) => [this.c.x + Math.cos(a) * d, this.c.z + Math.sin(a) * d] as const;
  /** Looks one bearing at a time, those just ahead first. */
  private look(now: number) {
    if (now < this.due) return; this.due = now + 60; const i = (Math.floor(this.a / STEP) + this.next) % BINS, k = ((i % BINS) + BINS) % BINS; if (!this.next) this.odd = !this.odd; this.next = (this.next + 1) % 16;
    const d = this.ui.dist, yt = this.ground + this.tall * 0.55; let n = 0;
    const odd = this.odd; for (const t of odd ? [0, 0.08, 0.19, 0.3, 0.41, 0.52, 0.63] : [0, 0.13, 0.25, 0.36, 0.47, 0.58]) { const [x, z] = this.at((k + (odd ? 0.75 : 0.25)) * STEP, d * (1 - t)), y = this.top(x, z); if (y !== null) n = Math.max(n, t ? (y + 3 - yt * t) / (1 - t) : y + 7); }
    n = n ? Math.min(n - this.ground, this.ui.height + d * 1.3) : 0; this.seen[odd ? 1 : 0]![k] = n; this.need[k] = Math.max(this.seen[0]![k]!, this.seen[1]![k]!);
  }
  /** Moves on and gives the place of the camera and what it looks at. False in `moving`: nothing changed. */
  tick(dt: number, now: number): { p: THREE.Vector3; to: THREE.Vector3; moving: boolean } {
    this.look(now); if (this.wait > 0) this.wait -= dt; const go = this.ui.paused || this.wait > 0 ? 0 : 1; this.pace += (go - this.pace) * (1 - Math.exp(-dt * 1.6)); if (!go && this.pace < 0.003) this.pace = 0;
    const turned = (this.pace * dt * Math.PI * 2) / this.ui.turn; this.a += turned; const f = 1 - Math.exp(-dt * 2.2), h0 = this.h, d0 = this.d, l0 = this.lift; this.h += (this.ui.height - this.h) * f; this.d += (this.ui.dist - this.d) * f;
    const b = Math.floor(this.a / STEP), slope = this.d * 0.09 + 1; let want = 0; for (let k = -4; k <= 14; k++) want = Math.max(want, this.need[(((b + k) % BINS) + BINS) % BINS]! - this.h - Math.max(0, k > 0 ? k - 2 : -1 - k) * slope);
    const v = (want - this.lift) * 0.9, top = (slope * BINS * 1.4) / this.ui.turn; this.climb += (Math.max(-top * 0.8, Math.min(top, v)) - this.climb) * (1 - Math.exp(-dt * 2)); if (this.pace || Math.abs(this.ui.height - this.h) + Math.abs(this.ui.dist - this.d) > 0.05) this.lift = Math.max(0, this.lift + this.climb * dt);
    if (Math.abs(this.lift - want) < 0.02 && Math.abs(this.climb) < 0.05) { this.lift = want; this.climb = 0; }
    const [x, z] = this.at(this.a, this.d), p = new THREE.Vector3(x, this.ground + this.h + this.lift, z), to = new THREE.Vector3(this.c.x, this.ground + this.tall * 0.45, this.c.z);
    return { p, to, moving: turned > 0 || this.wait > 0 || Math.abs(this.h - h0) + Math.abs(this.d - d0) + Math.abs(this.lift - l0) > 1e-3 };
  }
}
