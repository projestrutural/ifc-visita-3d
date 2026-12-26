// While somebody visits, the views worth a photograph are kept by themselves: where the camera is, the sun and how the people stand.
// Nothing heavy is kept; the pictures are calculated later, elsewhere (packPhotos).
import * as THREE from "three";
import { room } from "./about-photos";
import type { Extras } from "./tour-link";
import type { Sketch } from "../sketch";
import type { Look } from "./finishes";
import type { Ground } from "./ground";
import type { Lit } from "./screens";

/** One person as posed: one 3 × 4 matrix per bone, already in the scene. */
export interface Posed { who: string; dye: number; bones: Float32Array }
export interface Xray { c: [number, number, number]; r: number; soil?: number }
export interface Moment { id: number; /** the models changed since */ frozen?: Frozen; /** chosen by hand: never replaced */ mine: boolean; /** goes in the request */ chosen: boolean; score: number; p: THREE.Vector3; yaw: number; pitch: number; fov: number; /** width / height of the screen */ aspect: number; /** the visitor is in the picture, in third person */ me?: true; sun: THREE.Vector3; people: Posed[]; /** televisions and computers, as they were */ screens?: Lit[]; /** finishes in use */ look?: Look; /** doors that were not closed: which, how far and to what side */ doors?: [number, number, number][]; /** sketches and measures in sight, and the height of the screen (px) */ notes?: Sketch[]; high?: number; /** while it is packed: shutters as they were */ shapes?: Map<THREE.Object3D, Float32Array>; /** section box, in the axes of the scene */ cut?: { min: [number, number, number]; max: [number, number, number]; /** turned faces: what stays is where n·p + d ≥ 0 */ faces?: [number, number, number, number][] }; /** X-ray on: the ball where the building turns to glass, and the height of the earth seen under the ground */ xray?: Xray; /** small picture for the list */ thumb: string; /** the same view as it was on the screen, larger: goes with the request, to compare */ shot?: Promise<Blob | null> }
export interface Scene { ground: Ground; eye: THREE.Vector3; yaw: number; pitch: number; fov: number; me: boolean; xray?: Xray; look: Look; doors: [number, number, number][]; notes: Sketch[]; high: number; sun: THREE.Vector3; people: readonly { p: THREE.Vector3; seated: boolean }[]; /** chairs */ seats: readonly { p: THREE.Vector3 }[]; posed: () => Posed[]; screens: () => Lit[]; canvas: HTMLCanvasElement }

/** Kept by themselves; the visitor chooses which ones go (at most SEND.auto). */
const KEPT = 60;
/** Besides those, taken by hand with the camera. */
export const EXTRA = 12;
/** Apart by this much (m), or turned this much with another room in front, two views are different pictures. */
const APART = 9;
const V = new THREE.Vector3(), W = new THREE.Vector3();

/** How good a picture this view makes: depth, variety, people at a good distance and openings; nothing in the way. 0 = not worth it. */
export function rate(g: Ground, eye: THREE.Vector3, yaw: number, people: readonly { p: THREE.Vector3; seated: boolean }[], seats: readonly { p: THREE.Vector3 }[]): number {
  const d: number[] = []; let open = 0;
  for (const a of [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72]) for (const h of [-0.12, 0.1]) {
    V.set(-Math.sin(yaw - a), h, -Math.cos(yaw - a)).normalize(); const r = g.cast(eye, V, 45)?.distance ?? 45; if (r >= 45) open++; d.push(Math.min(r, 16));
  }
  const near = d.filter((x) => x < 1.1).length, wall = d.filter((x) => x < 2.3).length, mean = d.reduce((s, x) => s + x, 0) / d.length, mid = Math.min(...d.slice(4, 10)); if (near > 2 || wall > 5 || mid < 2 || mean < 3) return 0;
  const vary = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / d.length), fx = -Math.sin(yaw), fz = -Math.cos(yaw); let folk = 0;
  for (const h of people) {
    const x = h.p.x - eye.x, z = h.p.z - eye.z, t = x * fx + z * fz, s = Math.abs(x * fz - z * fx); if (t < 0.3 || s > t * 1.05 + 0.3 || Math.abs(h.p.y - eye.y + 1.62) > 2) continue;
    if (t < 1.9) return 0; if (t < 15 && folk < 8 && g.sees(eye, W.set(h.p.x, h.p.y + (h.seated ? 0.95 : 1.35), h.p.z))) folk++;
  }
  let chairs = 0; for (const h of seats) { const x = h.p.x - eye.x, z = h.p.z - eye.z, t = x * fx + z * fz; if (chairs < 10 && t > 1.5 && t < 14 && Math.abs(x * fz - z * fx) < t * 0.8 && Math.abs(h.p.y - eye.y + 1.62) < 1 && g.sees(eye, W.set(h.p.x, h.p.y + 0.85, h.p.z))) chairs++; }
  // Furnished rooms say more than an empty yard. Seen from outside, a façade is worth it; an empty lawn is not.
  return Math.max(0, mean * 0.55 + vary * 0.8 + folk * 1.1 + chairs * 0.7 + (open ? 0 : 1.5) - near * 1.5 - wall * 0.8 - (open > 9 ? 8 : open > 5 ? 4 : open > 2 ? 1.5 : 0));
}
/** The scene of views kept before a model came into the visit or left it, already packed: they show what was seen then. */
export interface Frozen { cena: Blob; ids: number[]; legenda: (id: number, o: Extras, name: string) => Promise<Blob | null> }
/** What is on the screen, whole. */
function wide(from: HTMLCanvasElement): Promise<Blob | null> {
  const k = Math.min(1, 1600 / Math.max(from.width, from.height)), c = document.createElement("canvas"); c.width = Math.round(from.width * k); c.height = Math.round(from.height * k);
  c.getContext("2d")!.drawImage(from, 0, 0, c.width, c.height); return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
}
export class Moments {
  list: Moment[] = []; /** somebody signed in and agreed (usePhotos.ts); before that nothing is captured */ on = false; /** and wants views kept by themselves, besides the ones of the camera */ auto = true; /** the person is choosing: the list stays still */ hold = false; private n = 0; private next = 0; onChange: (() => void) | null = null; private gone: { p: THREE.Vector3; yaw: number; xray: boolean; look: string }[] = [];
  /** Views of the models that are in the visit now. */
  get live() { return this.list.filter((m) => !m.frozen); }
  /** The scene of these is kept; from here on the same views, with other models, are other pictures. */
  freeze(f: Frozen) { this.gone = []; this.list = this.list.map((m) => (f.ids.includes(m.id) ? { ...m, frozen: f, people: [], screens: [], shapes: undefined } : m)); this.onChange?.(); }
  private snap(s: Scene, score: number, mine: boolean): Moment {
    const { width, height } = s.canvas, k = 480 / Math.max(width, height), c = document.createElement("canvas"); c.width = Math.round(width * k); c.height = Math.round(height * k); c.getContext("2d")!.drawImage(s.canvas, 0, 0, c.width, c.height);
    return { id: ++this.n, mine, chosen: room(this.list, mine), score, p: s.eye.clone(), yaw: s.yaw, pitch: s.pitch, fov: s.fov, aspect: width / height, ...(s.me ? { me: true as const } : {}), ...(s.xray ? { xray: s.xray } : {}), sun: s.sun.clone(), people: s.posed(), screens: s.screens(), look: s.look, doors: s.doors, ...(s.notes.length ? { notes: s.notes, high: s.high } : {}), thumb: c.toDataURL("image/jpeg", 0.72), shot: wide(s.canvas) };
  }
  /** A view of the building from outside or in section, chosen by the tour itself: kept among the automatic ones, unless there is one like it. */
  view(s: Scene, cut?: Moment["cut"]) {
    if (!this.on || !this.auto || this.hold || this.list.filter((m) => !m.mine).length >= KEPT) return; const turn = (m: Moment) => Math.abs(Math.atan2(Math.sin(m.yaw - s.yaw), Math.cos(m.yaw - s.yaw)));
    if (this.live.some((m) => m.p.distanceTo(s.eye) < 14 && turn(m) < 0.45 && Math.abs((m.cut?.max[1] ?? 1e5) - (cut?.max[1] ?? 1e5)) < 1)) return;
    if (!cut && this.went(s, 14, 0.45)) return;
    const m = this.snap(s, 50, true); m.mine = false; m.chosen = room(this.list, false); if (cut) m.cut = cut; this.list = [...this.list, m]; this.onChange?.();
  }
  /** Called right after a frame was drawn (the thumbnail comes from it). */
  watch(now: number, s: Scene) {
    if (!this.on || !this.auto || this.hold || now < this.next) return; this.next = now + 450; if (Math.abs(s.pitch) > 0.3) return;
    const score = rate(s.ground, s.eye, s.yaw, s.people, s.seats); if (score < 6) return;
    const turn = (m: { yaw: number }) => Math.abs(Math.atan2(Math.sin(m.yaw - s.yaw), Math.cos(m.yaw - s.yaw)));
    if (this.went(s, APART / 2, 0.8)) return;
    let was = false; const like = this.live.filter((m) => !m.xray === !s.xray && m.p.distanceTo(s.eye) < APART && (turn(m) < 1.4 || m.p.distanceTo(s.eye) < 2.5));
    if (like.length) { if (like.some((m) => m.mine || m.score * 1.06 >= score)) return; was = like.some((m) => m.chosen); this.list = this.list.filter((m) => !like.includes(m)); }
    else if (this.list.filter((m) => !m.mine).length >= KEPT) { const low = this.list.filter((m) => !m.mine && !m.chosen).sort((a, b) => a.score - b.score)[0]; if (!low || low.score * 1.1 >= score) return; this.list = this.list.filter((m) => m !== low); }
    const m = this.snap(s, score, false); m.chosen ||= was && room(this.list, false); this.list = [...this.list, m].sort((a, b) => a.id - b.id); this.onChange?.();
  }
  /** The view of now, as it is: taken by hand, it does not use the places of the automatic ones. */
  add(s: Scene, cut?: Moment["cut"]): boolean {
    if (!this.on || this.list.filter((m) => m.mine).length >= EXTRA) return false;
    const m = this.snap(s, 1e9, true); if (cut) m.cut = cut; this.list = [...this.list, m]; this.onChange?.(); return true;
  }
  /** This view, with these finishes, was already sent. */
  private went(s: Scene, far: number, angle: number) { const l = this.gone.filter((m) => m.xray === !!s.xray && m.p.distanceTo(s.eye) < far && Math.abs(Math.atan2(Math.sin(m.yaw - s.yaw), Math.cos(m.yaw - s.yaw))) < angle); return l.length > 0 && l.some((m) => m.look === JSON.stringify(s.look)); }
  /** These went: the list starts again, with only what was kept after the last of them (`until`), and the same views are not kept again by themselves. */
  sent(l: readonly Moment[], until: number) { this.gone.push(...l.filter((m) => !m.frozen).map((m) => ({ p: m.p, yaw: m.yaw, xray: !!m.xray, look: JSON.stringify(m.look) }))); this.list = this.list.filter((m) => m.id > until); this.onChange?.(); }
  clear() { this.gone = []; if (this.list.length) { this.list = []; this.onChange?.(); } }
  choose(id: number, on: boolean) { const m = this.list.find((x) => x.id === id); if (!m || m.chosen === on || (on && !room(this.list, m.mine))) return; this.list = this.list.map((x) => (x === m ? { ...x, chosen: on } : x)); this.onChange?.(); }
  drop(id: number) { this.list = this.list.filter((m) => m.id !== id); this.onChange?.(); }
}
