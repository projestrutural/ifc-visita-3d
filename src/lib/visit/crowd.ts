// People of the building: they walk about, talk, sit, work at the computers and wash their hands.
// Only the surroundings of the visitor are lived in. Everyone there is followed in a few numbers; a body is lent to those who may be seen.
import type { Posed } from "./moments";
import * as THREE from "three";
import { Washrooms, type Washroom } from "./washrooms";
import { DYES, contact, fromSite, lookOf, movesOf, SCALE, type Look, type PeopleFile } from "./avatar";
import { PEOPLE } from "./people";
import type { Ground, Plan } from "./ground";
import type { Door, Seat, World } from "./world";
import type { Escalator } from "./escalators";
import { drape, lying, mattress, sheet, type Bed } from "./beds";

export type Amount = "none" | "few" | "some" | "several" | "many";
/** `area` = square metres of floor for each person. `bodies` = how many are drawn at once, on a computer and on a phone. */
export const AMOUNTS: Record<Amount, { label: string; area: number; top: number; least: number; bodies: [number, number]; /** share of the chairs taken in a room that has many */ full: number; /** share of the beds with a patient */ ill: number }> = {
  none: { label: "Nenhuma", area: Infinity, top: 0, least: 0, bodies: [0, 0], full: 0, ill: 0 }, few: { label: "Poucas", area: 130, top: 14, least: 3, bodies: [10, 5], full: 0.25, ill: 0.3 }, some: { label: "Algumas", area: 60, top: 45, least: 6, bodies: [24, 11], full: 0.45, ill: 0.45 },
  several: { label: "Várias", area: 32, top: 85, least: 10, bodies: [34, 16], full: 0.65, ill: 0.6 }, many: { label: "Muitas", area: 17, top: 140, least: 16, bodies: [46, 22], full: 0.85, ill: 0.75 },
};
type Clip = "idle" | "walk" | "sit" | "rest" | "desk" | "read" | "sittalk" | "talk" | "listen" | "phone" | "wait" | "wash";
interface Place { kind: "desk" | "seat" | "basin"; /** where the person stays */ p: THREE.Vector3; yaw: number; /** square of the plan next to it */ cell: number; by: Human | null; seat: Seat; /** seats that keep company: someone here talks to someone there */ mates: Place[]; /** chairs of the same room */ room: Place[]; /** no way to it: whoever sits here stays */ fixed?: true; /** the washroom it is in */ wc?: Washroom | null }
interface Human {
  who: number; /** colour of the clothes, chosen for `dyed` */ dye?: number; dyed?: number; tall: number; p: THREE.Vector3; yaw: number; clip: Clip; v: number; pace: number;
  /** seconds left in what is being done */ left: number; path: THREE.Vector3[] | null; at: number; aside: number; place: Place | null; seated: boolean; goal: Place | null; /** after the walk */ then: Clip; thenYaw: number | null; mate: Human | null; say: number; /** getting in or out of a chair */ slide: { a: THREE.Vector3; b: THREE.Vector3; yaw0: number; yaw1: number; t: number; dur: number; out: boolean } | null;
  /** heading for an escalator */ belt: Escalator | null; /** on one: walking onto it, carried, walking off, or waiting on a floor that is not the visitor's */ ride: { e: Escalator; u: number; step: "on" | "go" | "off" | "stay"; to: THREE.Vector3 } | null;
  /** a patient: the bed, the sheet over the body and how it lies */ bed?: { bed: Bed; sheet: THREE.Mesh; /** the sheet already lies on this look */ on: number; q: THREE.Quaternion; rise: number; bend: number };
  /** in the picture, as far as is known; `miss`: looks in a row that hit a wall; `ghost`: came into view with no body free, and stays out until it leaves the view again; `go`: leaves the visit as soon as nobody sees it */ view: boolean; miss: number; ghost: boolean; go?: true;
  body: Body | null; seen: number; looked: number; d: number; held: number; /** seconds waiting at a door */ wait: number; glance: number;
}
interface Body { who: number; root: THREE.Group; mesh: THREE.SkinnedMesh; mixer: THREE.AnimationMixer; acts: Map<string, { a: THREE.AnimationAction; pace: number; w: number }>; head: THREE.Bone | null; look: number; busy: Human | null; due: number; fresh: boolean }

/** From this many chairs on, a room is a place where people gather. */
const GATHER = 8;
/** looks in a row that must hit a wall before somebody counts as hidden */
const MISSES = 7;
/** Which way the back bends forward. */
const FLEX = 1;
const U = new THREE.Vector3(), W = new THREE.Vector3();
const RADIUS = 42, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (k: number, dt: number) => 1 - Math.exp(-k * dt), ease = (k: number) => k * k * (3 - 2 * k), rand = (a: number, b: number) => a + Math.random() * (b - a), any = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]!;
const face = (d: THREE.Vector3) => Math.atan2(-d.x, -d.z);

/** Width of a leaf that turns on its hinge; 0 for doors that slide, roll or lift. */
const turning = (d: Door) => (d.leaves.length && d.leaves.every((l) => !l.slide && !l.whole && !l.flap && !l.roll) ? d.width / d.leaves.length : 0);
/** Whether somebody at `p` stands where the leaves pass on their way. `side`: the one they open to. */
function swept(d: Door, p: THREE.Vector3, side: number, pad = 0.24): boolean {
  const w = turning(d); if (!w || Math.abs(p.y - d.base) > 1) return false;
  return d.leaves.some((l) => { const x = p.x - l.group.position.x, z = p.z - l.group.position.z, a = (x * d.along.x + z * d.along.z) * l.sign, n = (x * d.normal.x + z * d.normal.z) * side; return a > -pad && n > -pad * 0.5 && Math.hypot(a, n) < w + pad; });
}

export class Crowd {
  readonly root = new THREE.Group();
  amount: Amount = "none"; /** the surroundings are being worked out */ busy = false;
  private people: Human[] = []; private patients: Human[] = []; private places: Place[] = []; private plan: Plan | null = null; private readonly centre = new THREE.Vector3(1e9, 0, 0); private open: number[] = []; private near: Door[] = []; private barred: Door[] = [];
  private looks = new Map<number, Look & { moves: ReturnType<typeof movesOf> }>(); private cast: number[] = []; private readonly bodies: Body[] = [];
  private job = 0; private dead = false; private queue = 0; private turn = 0; private round = 0; private asked = 0;
  private readonly disc = contact(); private readonly frustum = new THREE.Frustum(); private readonly pv = new THREE.Matrix4(); private readonly ball = new THREE.Sphere(new THREE.Vector3(), 1.1);
  constructor(private readonly world: World, private readonly ground: Ground, private readonly phone: boolean, private readonly changed: () => void, private readonly file: PeopleFile = fromSite) { this.disc.scale.setScalar(1 / 0.95); }

  /** False when the figures could not be loaded. */
  async set(amount: Amount, feet: THREE.Vector3): Promise<boolean> {
    if (amount === this.amount) return true; const was = this.amount; this.amount = amount;
    if (amount === "none") { this.empty(); this.changed(); return true; }
    this.busy = true; this.changed();
    try { await this.load(amount); } catch { if (this.amount === amount) { this.amount = was; this.busy = false; this.changed(); } return false; }
    if (this.dead || this.amount !== amount) return true;
    if (this.plan) { this.fill(false); this.busy = false; this.changed(); } else await this.settle(feet);
    return true;
  }
  /** Models came or went: the surroundings are worked out again. */
  reset() { this.empty(); }
  private empty() { this.job++; for (const h of this.people) this.free(h); this.people = []; for (const h of this.patients) this.discharge(h); this.patients = []; this.places = []; this.plan = null; this.open = []; this.busy = false; this.centre.x = 1e9; for (const d of this.world.doors) d.guest = undefined; }
  private discharge(h: Human) { this.free(h); h.bed!.sheet.geometry.dispose(); h.bed!.sheet.removeFromParent(); }
  /** Patients in some of the beds of this floor; the same beds every time. */
  private admit() {
    const y = this.plan?.level; if (y === undefined) return; const share = AMOUNTS[this.amount].ill, chance = (b: Bed) => { const x = Math.sin(b.p.x * 12.99 + b.p.z * 78.23 + b.p.y * 3.1) * 43758.55; return x - Math.floor(x); };
    const beds = this.world.beds.filter((b) => Math.abs(b.p.y - y) < 0.8 && Math.hypot(b.p.x - this.centre.x, b.p.z - this.centre.z) < RADIUS && chance(b) < share), up = new THREE.Vector3(0, 1, 0);
    this.patients = this.patients.filter((h) => beds.includes(h.bed!.bed) || (this.discharge(h), false));
    for (const b of beds) {
      if (this.patients.some((h) => h.bed!.bed === b)) continue; const o = b.p.clone().setY(b.p.y + lying(b, 1.7).y + 0.06); if (this.ground.cast(o, up, 0.5)) continue; // something lies on it, or another bed hangs above
      if (!b.sure) { const wall = (s: number) => this.ground.cast(o.clone().setY(b.p.y + 1.25).addScaledVector(b.to, s * (b.len / 2 - 0.2)), b.to.clone().multiplyScalar(s), 1.2)?.distance ?? 9; if (wall(-1) < wall(1) - 0.05) { b.to.negate(); b.top.reverse(); } b.sure = true; }
      const who = this.patientLook(); if (who === undefined) return; const h = this.human(); h.who = who; h.seated = true; h.clip = "idle"; h.left = Infinity; h.tall = Math.min(1, (b.len + 0.02) / 1.76);
      const tall = 1.74 * h.tall, at = lying(b, tall), z = up.clone().negate(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(b.to, z), b.to, z)), cover = sheet(b, tall); h.p.copy(b.p).addScaledVector(b.to, at.foot - b.len / 2).setY(b.p.y + at.y + 0.115); h.yaw = 0;
      cover.position.copy(b.p); cover.rotation.y = face(b.to); cover.visible = false; this.root.add(cover); h.bed = { bed: b, sheet: cover, on: -1, q, rise: at.rise, bend: at.hinge - at.foot }; this.patients.push(h);
    }
  }
  /** Patients are never staff. */
  private patientLook(): number | undefined { const l = this.cast.filter((w) => this.looks.has(w) && !PEOPLE[w]!.job && !this.barredLook(w) && !PEOPLE[w]!.id.startsWith("terno")), n = (w: number) => this.patients.filter((h) => h.who === w).length + Math.random() * 0.9; return l.map((w) => [w, n(w)] as const).sort((a, b) => a[1] - b[1])[0]?.[0]; }
  private rooms: Place[][] = [];
  /** The character of the visitor: nobody else looks like that, unless it is the uniform of a job. */
  private me = -1;
  as(id: string) {
    const k = PEOPLE.findIndex((p) => p.id === id); if (k === this.me) return; this.me = k; if (this.amount === "none") return;
    const change = () => { for (const h of this.people) if (this.barredLook(h.who)) { const w = this.pickLook(h.place ?? h.goal); if (this.barredLook(w)) continue; if (h.body) { h.body.busy = null; h.body.root.visible = false; h.body = null; } h.who = w; } for (const h of this.patients) if (this.barredLook(h.who)) { const w = this.patientLook(); if (w === undefined) continue; if (h.body) { h.body.busy = null; h.body.root.visible = false; h.body = null; } h.who = w; } this.changed(); };
    change(); void this.load(this.amount).then(() => { if (!this.dead) change(); }).catch(() => undefined);
  }
  /** Uniforms sit at a desk or in a chair of its own; rows and groups of chairs are for the public. */
  private rooms_: Washrooms | null = null; private get wc() { return (this.rooms_ ??= new Washrooms(this.world, this.ground)); }
  /** Men and women have washrooms of their own; where there is a single one, those inside are all alike. */
  private admits(w: number, x: Place | null) { const r = x?.wc; if (!r) return true; const g = PEOPLE[w]!.moves; return r.sex ? r.sex === g : !this.people.some((h) => (h.place ?? h.goal)?.wc === r && PEOPLE[h.who]!.moves !== g); }
  private suits(w: number, x: Place | null) { return this.admits(w, x) && this.fits(w, x); }
  private fits(w: number, x: Place | null) { return !PEOPLE[w]!.job || !x || x.kind !== "seat" || (x.room.length < 4 && !x.mates.some((m) => m.p.distanceTo(x.p) < 0.95)); }
  private barredLook(w: number) { return w === this.me && !PEOPLE[w]!.job; }
  /** The least seen so far; the ones dressed for a job may come up twice as often. */
  private pickLook(at: Place | null = null) {
    const any_ = this.cast.filter((w) => this.looks.has(w)), let_ = any_.filter((w) => this.admits(w, at)), some = let_.length ? let_ : any_, fit = some.filter((w) => this.suits(w, at)), all = fit.length ? fit : some, have = all.filter((w) => !this.barredLook(w)), l = have.length ? have : all, n = new Map(l.map((w) => [w, (this.people.filter((h) => h.who === w && !(h.place ?? h.goal) === !at).length + Math.random() + (at && this.people.some((h) => h.who === w && h.place && h.place.p.distanceTo(at.p) < 3.2) ? 2 : 0) /* no twins side by side */ + (at && at.room.length > 3 ? at.room.reduce((s, x) => s + (x.by && x.by.who === w ? 0.7 : 0), 0) : 0) /* few of each in a room */) / (PEOPLE[w]!.job ? 2 : 1)]));
    return l.sort((a, b) => n.get(a)! - n.get(b)!)[0]!;
  }
  private free(h: Human) { if (h.body) { h.body.busy = null; h.body.root.visible = false; h.body = null; } if (h.place) h.place.by = null; if (h.goal) h.goal.by = null; h.place = h.goal = null; if (h.mate) h.mate.mate = null; h.mate = null; }

  private async load(amount: Amount) {
    const care = this.world.care > 2, want = Math.min(this.phone ? 15 : 24, Math.max(this.phone ? 8 : 10, AMOUNTS[amount].bodies[this.phone ? 1 : 0]));
    if (!this.cast.length) {
      const id = (l: string[]) => l.map((x) => PEOPLE.findIndex((p) => p.id === x)).sort(() => Math.random() - 0.5);
      const mixed = (p: string) => { const l = (g: string) => id(PEOPLE.filter((x) => x.id.startsWith(p) && x.moves === g).map((x) => x.id)), m = l("m"), f = l("f"); return m.flatMap((x, i) => (f[i] === undefined ? [x] : [x, f[i]!])).concat(f.slice(m.length)); }; // men and women, others at every visit
      const staff = id(["medico_m", "medico_f", "medico_m2", "enfermeira_f", "cirurgiao_m", "cirurgiao_m2", "socorrista_m", "socorrista_f"]), casual = mixed("casual_"), suit = id(["terno_m", "terno_f"]);
      this.cast = care ? staff.flatMap((x, i) => [casual[i * 2], x, casual[i * 2 + 1]]).filter((x) => x !== undefined).concat(casual.slice(16), suit) : casual.slice(0, 2).concat(suit[0]!, casual.slice(2, 8), suit[1]!, casual.slice(8));
    }
    const files = new Map<string, Promise<ArrayBuffer>>(), get = (f: string) => { let p = files.get(f); if (!p) files.set(f, (p = this.file(f).then((r) => { if (!r) throw new Error(f); return r; }))); return p; };
    const next = this.cast.filter((w) => !this.barredLook(w)).slice(0, want).filter((w) => !this.looks.has(w));
    for (let i = 0; i < next.length; i += 3) await Promise.all(next.slice(i, i + 3).map(async (w) => { const x = PEOPLE[w]!, [b, m, n] = await Promise.all([get(`${x.id}.bin`), get(`moves_${x.moves}.bin`), get(`npc_${x.moves}.bin`)]); if (this.dead) return; const look = await lookOf(b); this.looks.set(w, { ...look, moves: new Map([...movesOf(m, look), ...movesOf(n, look)]) }); }));
  }

  /** Works out the floor around the visitor and brings its people in. Those already there go on with what they were doing. */
  private async settle(feet: THREE.Vector3, landed = performance.now() - this.leapt < 1500) {
    const job = ++this.job, alive = () => !this.dead && this.job === job; this.busy = true; this.centre.copy(feet); this.changed();
    const start = feet.clone(), floor = this.world.storeys.reduce((b, s) => (Math.abs(s.y - feet.y) < Math.abs(b - feet.y) ? s.y : b), 1e9);
    if (feet.y - floor > 0.1 && feet.y - floor < 0.9) for (let k = 0; k < 24; k++) { const r = 0.5 + (k >> 3) * 0.6, x = feet.x + Math.cos(k * 0.785) * r, z = feet.z + Math.sin(k * 0.785) * r, h = this.ground.height(x, floor + 0.05, z, 0.2); if (h !== null && this.ground.free(x, h, z)) { start.set(x, h, z); break; } } // the visitor stands on a low piece of furniture
    const was = this.plan?.level, jump = was === undefined || this.plan!.square(feet.x, feet.z, 1.5) < 0 || Math.abs(was - feet.y) > 1.2 || Math.hypot(feet.x - this.spot.x, feet.z - this.spot.z) > RADIUS, first = !this.people.length || jump; this.spot.copy(feet); let plan = await this.ground.plan(start, alive, first ? 7 : 4, first ? 6 : 12, RADIUS); if (!alive()) return;
    // On top of a chair or of a table only a few squares are found: the floor around is looked for.
    if (!plan || plan.cells.length * plan.size ** 2 < 14) for (let k = 0, left = 5; k < 48 && left; k++) { const r = 0.6 + (k >> 3) * 0.7, x = feet.x + Math.cos(k * 0.785 + (k >> 3) * 0.4) * r, z = feet.z + Math.sin(k * 0.785 + (k >> 3) * 0.4) * r, h = this.ground.height(x, feet.y - 0.15, z, 1); if (h === null || !this.ground.free(x, h, z)) continue; left--; const other = await this.ground.plan(new THREE.Vector3(x, h, z), alive, first ? 7 : 4, first ? 6 : 12, RADIUS); if (!alive()) return; if (other && other.cells.length > (plan?.cells.length ?? 0)) plan = other; if (plan && plan.cells.length * plan.size ** 2 > 40) break; } this.busy = false; if (!plan) return this.changed();
    const w = this.world, y = plan.level, close = (p: THREE.Vector3) => Math.abs(p.y - y) < 0.8 && Math.hypot(p.x - feet.x, p.z - feet.z) < RADIUS; this.plan = plan;
    this.near = w.doors.filter((d) => d.leaves.length && !d.lift && !d.closet && Math.abs(d.base - y) < 0.7 && Math.hypot(d.center.x - feet.x, d.center.z - feet.z) < RADIUS + 3); this.barred = w.doors.filter((d) => (d.lift || (d.closet && !d.flap)) && Math.abs(d.base - y) < 0.7 && Math.hypot(d.center.x - feet.x, d.center.z - feet.z) < RADIUS + 3);
    const doorway = this.near.filter((d) => turning(d)), at = new THREE.Vector3(); plan.dear.clear();
    for (const d of doorway) for (const [k, c] of plan.cells.entries()) { if (Math.abs(c.x - d.center.x) > 2.5 || Math.abs(c.z - d.center.z) > 2.5 || Math.abs((c.x - d.center.x) * d.along.x + (c.z - d.center.z) * d.along.z) < 0.22) continue; at.set(c.x, c.y, c.z); if (d.swing ? swept(d, at, d.swing) : swept(d, at, 1) || swept(d, at, -1)) plan.dear.add(k); }
    await this.wc.around(feet, RADIUS + 14, alive); if (!alive()) return;
    this.open = plan.cells.flatMap((c, k) => ((c.in || (k % 4 === 0 && plan.beside(k))) /* a few also outside, next to the building */ && c.room >= 2 && !this.wc.at(c) /* nobody waits or talks in a washroom */ && !doorway.some((d) => Math.abs(c.x - d.center.x) < 3 && Math.abs(c.z - d.center.z) < 3 && (swept(d, at.set(c.x, c.y, c.z), 1) || swept(d, at, -1))) ? [k] : [])); // nobody stops where a door opens
    // Furniture in use. One person works at each computer: the one whose chair is closest and turned to it.
    const old = new Map(this.places.map((x) => [x.seat, x])), pcs = w.computers.filter((c) => Math.abs(c.p.y - y - 0.9) < 0.7 && Math.hypot(c.p.x - feet.x, c.p.z - feet.z) < RADIUS), list: Place[] = [];
    for (const s of w.seats) {
      if (!close(s.p) || (s.kind === "seat" && (s.height < 0.32 || s.height > 0.6))) continue;
      const cell = plan.square(s.p.x + (s.front?.x ?? 0) * 0.35, s.p.z + (s.front?.z ?? 0) * 0.35, s.kind === "basin" ? 0.8 : 1.15); if (cell < 0) continue; const c = plan.cells[cell]!;
      const pc = s.kind === "seat" ? pcs.reduce<{ p: THREE.Vector3; d: number } | null>((b, q) => { const d = Math.hypot(q.p.x - s.p.x, q.p.z - s.p.z); return d < (b?.d ?? 1.25) ? { p: q.p, d } : b; }, null) : null, to = pc ? new THREE.Vector3(pc.p.x - s.p.x, 0, pc.p.z - s.p.z).normalize() : null;
      const f = s.front ?? to ?? new THREE.Vector3(c.x - s.p.x, 0, c.z - s.p.z); if (f.lengthSq() < 1e-6) continue; const d = f.clone().normalize();
      if (s.kind === "basin") { const b = new THREE.Vector3(s.p.x - c.x, 0, s.p.z - c.z); if (b.lengthSq() < 0.02) continue; list.push({ kind: "basin", p: new THREE.Vector3(c.x, c.y, c.z), yaw: face(b), cell, by: null, seat: s, mates: [], room: [] }); continue; }
      list.push({ kind: to && to.dot(d) > 0.45 ? "desk" : "seat", p: new THREE.Vector3(s.p.x, (Math.abs(s.p.y - c.y) < 0.5 ? s.p.y : c.y) + Math.max(-0.05, Math.min(0.1, s.height - 0.46)), s.p.z).addScaledVector(d, -0.03), yaw: face(d), cell, by: null, seat: s, mates: [], room: [] });
    }
    // Rows of a theatre go up in steps that nobody climbs here: the chairs next to those reached are taken too, by people who stay.
    const got = new Set(list.map((x) => x.seat)), rest = w.seats.filter((s) => s.kind === "seat" && s.front && !got.has(s) && s.height >= 0.32 && s.height <= 0.6 && Math.abs(s.p.y - y) < 7 && Math.hypot(s.p.x - feet.x, s.p.z - feet.z) < RADIUS); let left = rest.length ? new Set(rest) : null;
    for (let i = 0; left && i < list.length; i++) { const q = list[i]!; if (q.kind === "basin" || !left.size) continue; for (const s of left) { const dx = s.p.x - q.seat.p.x, dz = s.p.z - q.seat.p.z, dy = Math.abs(s.p.y - q.seat.p.y); if (dx * dx + dz * dz > 2.6 || dy > 0.75 || (dy < 0.05 && dx * dx + dz * dz > 0.9 && (dx * dx + dz * dz > 1.7 || !this.ground.sees(U.copy(q.seat.p).setY(q.seat.p.y + 1.2), W.copy(s.p).setY(s.p.y + 1.2)))) || q.seat.front!?.dot(s.front!) < 0.6) continue; left.delete(s); const d = s.front!.clone().normalize(); list.push({ kind: "seat", p: new THREE.Vector3(s.p.x, s.p.y + Math.max(-0.05, Math.min(0.1, s.height - 0.46)), s.p.z).addScaledVector(d, -0.03), yaw: face(d), cell: q.cell, by: null, seat: s, mates: [], room: [], fixed: true }); } }
    left = null;
    for (const q of pcs) { const l = list.filter((x) => x.kind === "desk" && Math.hypot(x.p.x - q.p.x, x.p.z - q.p.z) < 1.25).sort((a, b) => a.p.distanceTo(q.p) - b.p.distanceTo(q.p)); for (const x of l.slice(1)) x.kind = "seat"; }
    const ahead = (a: Place, b: Place) => (b.p.x - a.p.x) * -Math.sin(a.yaw) + (b.p.z - a.p.z) * -Math.cos(a.yaw);
    for (const x of list) x.wc = this.wc.at(x.seat.kind === "basin" ? x.p : plan.cells[x.cell]!); const sits = list.filter((x) => x.kind !== "basin"); for (const a of sits) a.mates = a.wc ? [] : sits.filter((b) => { if (b.wc) return false; const d = a.p.distanceTo(b.p); return b !== a && d < 2.3 && (d < 0.95 ? Math.cos(a.yaw - b.yaw) > 0.5 : ahead(a, b) > 0.4 && ahead(b, a) > 0.4); });
    this.places = list; this.rooms = []; if (this.taken_) { const x = list.find((q) => q.seat === this.taken_); if (x) x.by = this.visitor; }
    for (const a of sits) if (!a.room.length) { // chairs a step from each other, with no wall between
      const room = [a]; a.room = room; for (let i = 0; i < room.length; i++) { const q = room[i]!; for (const b of sits) if (!b.room.length && q.p.distanceTo(b.p) < 2.6 && (q.p.distanceTo(b.p) < 1 || this.ground.sees(U.copy(q.p).setY(q.p.y + 1.1), W.copy(b.p).setY(b.p.y + 1.1)))) { b.room = room; room.push(b); } }
      if (room.length >= GATHER) this.rooms.push(room);
    }
    const by = (e: Escalator, end: 1 | -1) => { const p = this.mouth(e, end); return close(p) && plan.square(p.x, p.z, 0.8) >= 0; };
    this.off = w.belts.filter((e) => by(e, -1)); this.in = w.belts.filter((e) => by(e, 1));
    // Who is still around keeps going from the same place.
    const stay: Human[] = [];
    for (const h of this.people) {
      if (h.ride) { stay.push(h); continue; }
      const seat = h.place?.seat, k = plan.square(h.p.x, h.p.z, 1.3), n = seat && list.find((x) => x.seat === seat);
      if ((!n?.fixed && (k < 0 || Math.abs(plan.cells[k]!.y - h.p.y) > 0.7)) || (seat && !n)) { if (this.watched(h)) { h.go = true; stay.push(h); } else this.free(h); continue; }
      if (h.goal) { h.goal.by = null; const g = h.goal.seat; h.goal = list.find((x) => x.seat === g && !x.by) ?? null; if (h.goal) h.goal.by = h; else if (h.path) { h.then = "wait"; h.thenYaw = null; } }
      if (n) { h.place = n; n.by = h; } stay.push(h);
    }
    old.clear(); this.people = stay; this.fill(!landed && was !== undefined); this.changed();
  }
  /** On the screen now: whoever is there neither vanishes nor changes. */
  private watched(h: Human) { return this.root.visible && !!h.body && h.view; }
  /** Brings the number of people to what was asked. `later`: the visitor is walking about, so nobody comes up in sight. */
  private fill(later: boolean) {
    this.admit(); const plan = this.plan; if (!plan || (!this.open.length && !this.places.length)) return; const A = AMOUNTS[this.amount], area = plan.cells.reduce((n, c) => n + (c.in ? 1 : 0), 0) * plan.size ** 2, base = Math.min(A.top, Math.max(Math.min(A.least, Math.ceil(area / 6)), Math.round(area / A.area))), far = new Map(this.rooms.map((r) => [r, Math.min(...r.map((x) => x.p.distanceTo(this.spot)))])); this.rooms.sort((a, b) => far.get(a)! - far.get(b)!);
    let left = A.top * 0.7; const quota = this.rooms.map((r, i) => { const n = Math.min(Math.round(r.length * A.full), Math.max(0, Math.round(left * (i ? 0.6 : 0.85)))); left -= n; return n; }), /* the rooms close to the visitor come first */ gather = quota.reduce((n, q) => n + q, 0),
      want = Math.min(A.top, base + gather) + this.people.filter((h) => h.ride || h.go).length;
    if (!later) for (const e of new Set([...this.off, ...this.in])) for (let u = rand(1, 5); u < e.last; u += rand(1.6, 5) * Math.max(1, A.area / 40)) this.mount(e, u);
    // Too few where the visitor goes: those who sit far away and out of sight make room for them.
    if (later) { let lack = this.rooms.reduce((n, r, i) => n + (far.get(r)! < 14 ? Math.max(0, quota[i]! - r.filter((x) => x.by).length) : 0), 0) - Math.max(0, want - this.people.length); for (const h of [...this.people].sort((a, b) => b.d - a.d)) { if (lack <= 0 || h.d < 16) break; if (!h.place || h.ride || h.go || this.watched(h) || (h.place.room.length >= GATHER && far.get(h.place.room)! < 14)) continue; this.free(h); this.people.splice(this.people.indexOf(h), 1); lack--; } }
    for (let extra = this.people.length - want; extra > 0; extra--) { const l = this.people.filter((h) => !h.go), i = l.findIndex((h) => !this.watched(h)), h = l[Math.max(0, i)]; if (!h) break; if (later && i < 0) h.go = true; else { this.free(h); this.people.splice(this.people.indexOf(h), 1); } }
    const seen = (p: THREE.Vector3) => later && [1.55, 0.9, 1.2].some((y) => this.ground.sees(this.eye, U.copy(p).setY(p.y + y))), seats = this.places.filter((x) => !x.by && x.kind !== "basin").sort(() => Math.random() - 0.5), desks = seats.filter((x) => x.kind === "desk"), others = seats.filter((x) => x.kind === "seat");
    let sat = this.people.filter((h) => h.place).length; const chairs = Math.min(want * 0.85, gather + Math.min(base * 0.65, Math.max(0, seats.length + sat - gather) * 0.7)); // some always walk about
    // First the rooms with many chairs, each up to its share.
    const first = this.rooms.flatMap((r, i) => r.filter((x) => !x.by).sort(() => Math.random() - 0.5).slice(0, Math.max(0, quota[i]! - r.filter((x) => x.by).length))).reverse(); // taken from the end: the closest room is the first
    for (let guard = 0; this.people.length < want && guard < want * 8; guard++) {
      const h = this.human();
      if (sat < chairs && (first.length || desks.length || others.length)) {
        const mate = this.people.length && Math.random() < 0.5 ? any(this.people).place?.mates.find((m) => !m.by) : undefined, x = first.pop() ?? mate ?? (desks.length && (Math.random() < 0.6 || !others.length) ? desks.pop()! : others.pop() ?? desks.pop()!);
        if (!x || x.by || seen(x.p)) continue; h.who = this.pickLook(x); if (!this.admits(h.who, x)) continue; x.by = h; h.place = x; h.p.copy(x.p); h.yaw = x.yaw; h.seated = true; sat++; this.rest(h); h.left *= Math.random(); this.people.push(h); continue;
      }
      if (Math.random() < 0.09) { const x = any(this.places.filter((q) => q.kind === "basin" && !q.by && q.wc)); if (x && !seen(x.p) && !this.people.some((q) => q.p.distanceTo(x.p) < 0.8)) { h.who = this.pickLook(x); if (this.admits(h.who, x)) { x.by = h; h.place = x; h.p.copy(x.p); h.yaw = x.yaw; this.rest(h); this.people.push(h); continue; } } }
      if (!this.open.length) continue; const c = plan.cells[any(this.open)]!; h.p.set(c.x, c.y, c.z); if (seen(h.p) || this.people.some((q) => q.p.distanceTo(h.p) < 0.8)) continue; h.left = rand(0, 6); h.clip = any<Clip>(["wait", "phone", "idle"]); this.people.push(h);
      if (this.people.length < want && Math.random() < 0.4) { const o = this.human(), a = Math.random() * 6.28; o.p.set(c.x + Math.cos(a) * 0.95, c.y, c.z + Math.sin(a) * 0.95); const at = plan.square(o.p.x, o.p.z, 0.3); if (at >= 0 && !this.wc.at(o.p) && !plan.dear.has(at) && !seen(o.p)) { this.people.push(o); this.chat(h, o); } }
    }
  }
  private human(): Human {
    return { who: this.pickLook(), tall: rand(0.96, 1.035), p: new THREE.Vector3(), yaw: Math.random() * 6.28, clip: "wait", v: 0, pace: rand(1, 1.3), left: rand(4, 12), path: null, at: 0, aside: 0, place: null, seated: false, goal: null, then: "wait", thenYaw: null, mate: null, say: 0, slide: null, belt: null, ride: null, body: null, view: false, miss: 9, ghost: false, seen: 0, looked: Math.random() * 0.3, d: 0, wait: 0, held: 0, glance: 0 };
  }

  // ---- what they do --------------------------------------------------------------------------------------------
  private chat(a: Human, b: Human) { a.mate = b; b.mate = a; a.left = b.left = rand(18, 45); a.clip = "talk"; b.clip = "listen"; a.say = b.say = rand(4, 9); a.yaw = a.path ? a.yaw : face(b.p.clone().sub(a.p)); b.yaw = face(a.p.clone().sub(b.p)); }
  /** Sitting down, or arriving at the basin. */
  private rest(h: Human) {
    const x = h.place!; h.say = rand(3, 8);
    if (x.kind === "basin") { h.clip = "wash"; h.left = rand(7, 13); return; }
    h.clip = x.kind === "desk" ? "desk" : Math.random() < 0.5 ? "sit" : "rest"; h.left = x.kind === "desk" ? rand(90, 280) : rand(60, 200) * (x.room.length >= GATHER ? 1.8 : 1);
  }
  /** Floor in front of an escalator: -1 = where people get on, 1 = where they get off. */
  private mouth(e: Escalator, end: 1 | -1, d = 1.3) { const high = end === e.way; return (high ? e.path[e.count - 1]! : e.path[0]!).clone().addScaledVector(e.along, high ? d : -d); }
  private off: Escalator[] = []; private in: Escalator[] = []; private next = 3;
  /** Someone already on the way. */
  private mount(e: Escalator, u: number) { const h = this.human(); h.ride = { e, u, step: "go", to: this.mouth(e, 1, 1.7) }; h.clip = "idle"; h.yaw = face(e.along) + (e.way > 0 ? 0 : Math.PI); this.people.push(h); this.travel(h, 0); }
  /** On an escalator, from one floor to the other. */
  private travel(h: Human, dt: number) {
    const r = h.ride!, e = r.e, start = e.way > 0 ? e.first : e.last, right = 0.12 * e.way, plan = this.plan!;
    const walk = (x: number, z: number, y: number) => { const dx = x - h.p.x, dz = z - h.p.z, d = Math.hypot(dx, dz), go = Math.min(d, 0.95 * dt); h.v += (0.95 - h.v) * damp(6, dt); if (d > 1e-4) { h.p.x += (dx / d) * go; h.p.z += (dz / d) * go; if (d > 0.1) h.yaw += wrap(Math.atan2(-dx, -dz) - h.yaw) * damp(6, dt); } h.p.y += (y - h.p.y) * damp(12, dt); return d - go < 0.03; };
    if (r.step === "on") {
      const p = e.at(start).addScaledVector(e.side, right), d = Math.hypot(p.x - h.p.x, p.z - h.p.z);
      if (d < 0.6 && this.people.some((o) => o !== h && o.ride?.e === e && o.ride.step === "go" && Math.abs(o.ride.u - start) < 1.5)) { h.v *= 1 - damp(9, dt); return; } // one step apart from who went before
      if (walk(p.x, p.z, p.y)) { r.step = "go"; r.u = start; }
    } else if (r.step === "go") {
      r.u += e.rate * dt * e.way; h.v *= 1 - damp(9, dt); if (h.v < 0.03) h.v = 0; e.at(r.u, h.p).addScaledVector(e.side, right); h.p.y = e.top(h.p.x, h.p.z); h.yaw += wrap(face(e.along) + (e.way > 0 ? 0 : Math.PI) - h.yaw) * damp(5, dt);
      if (e.way > 0 ? r.u > e.last : r.u < e.first) r.step = "off";
    } else if (r.step === "off") { if (walk(r.to.x, r.to.z, e.path[e.way > 0 ? e.count - 1 : 0]!.y)) { r.step = "stay"; h.clip = any<Clip>(["wait", "phone"]); h.left = 0; } }
    if (r.step === "stay") { h.v *= 1 - damp(9, dt); const k = plan.square(h.p.x, h.p.z, 1.3); if (k >= 0 && Math.abs(plan.cells[k]!.y - h.p.y) < 0.6) { h.ride = null; h.left = 0; } }
  }
  /** People come from the other floors, and those who went there are let go once out of sight. */
  private flow(dt: number) {
    this.people = this.people.filter((h) => { if (h.go ? this.watched(h) : h.ride?.step !== "stay" || this.watched(h) || h.d < 5) return true; this.free(h); return false; });
    if ((this.next -= dt) > 0 || !this.in.length) return; const A = AMOUNTS[this.amount]; this.next = rand(3, 8) * Math.max(0.6, A.area / 40);
    const e = any(this.in), u = e.way > 0 ? e.first : e.last, p = e.at(u); p.y += 1.2; if (this.people.filter((h) => h.ride?.e === e).length > 5 || this.people.some((h) => h.ride?.e === e && Math.abs(h.ride.u - u) < 2) || (p.distanceTo(this.eye) < 32 && this.ground.sees(this.eye, p))) return; this.mount(e, u);
  }
  private decide(h: Human) {
    if (h.place) { if (h.place.fixed) { h.left = rand(60, 200); return; } this.leave(h); return; }
    const plan = this.plan!, r = Math.random(), idle = (k: Place["kind"], far: number) => this.places.filter((x) => x.kind === k && !x.by && !x.fixed && this.suits(h.who, x) && Math.hypot(x.p.x - h.p.x, x.p.z - h.p.z) < far);
    if (this.queue <= 0) { h.left = rand(0.2, 1); return; } this.queue--; // one way at a time is worked out
    const kind = r < 0.28 ? "desk" : r < 0.62 ? "seat" : r < 0.7 ? "basin" : null; let l = kind ? idle(kind, 24) : [];
    if (kind && kind !== "basin") { const A = AMOUNTS[this.amount], lack = l.filter((x) => x.room.length >= GATHER && x.room.filter((q) => q.by).length < x.room.length * A.full); if (lack.length && Math.random() < 0.75) l = lack; else if (!l.length) l = idle(kind === "desk" ? "seat" : "desk", 24); }
    if (this.off.length && Math.random() < 0.25) { const e = any(this.off), p = this.mouth(e, -1), k = plan.square(p.x, p.z, 0.8); if (k >= 0 && p.distanceTo(h.p) < 28 && this.people.filter((o) => o.belt === e || (o.ride?.e === e && o.ride.step !== "go")).length < 3 && this.send(h, k)) { h.belt = e; h.then = "idle"; h.thenYaw = null; return; } }
    if (l.length) { const x = any(l); if (this.send(h, x.cell)) { h.goal = x; x.by = h; h.then = "idle"; return; } }
    if (r > 0.8) { // someone standing alone nearby is worth a chat
      const o = this.people.find((q) => q !== h && !q.mate && !q.path && !q.slide && !q.place && !q.goal && q.left > 3 && q.p.distanceTo(h.p) < 14);
      if (o) { const d = h.p.clone().sub(o.p).setY(0).normalize(), k = plan.square(o.p.x + d.x, o.p.z + d.z, 0.5); if (k >= 0 && !plan.dear.has(k) && !this.wc.at(o.p) && !this.wc.at(plan.cells[k]!) && this.send(h, k)) { h.mate = o; o.mate = h; o.left = 60; h.then = "talk"; return; } }
    }
    for (let i = 0; i < 6 && this.open.length; i++) { const k = any(this.open), c = plan.cells[k]!, d = Math.hypot(c.x - h.p.x, c.z - h.p.z); if (d < 4 || d > 22) continue; if (this.send(h, k)) { h.then = any<Clip>(["wait", "wait", "phone", "idle"]); h.thenYaw = null; } break; }
    if (!h.path) h.left = rand(3, 8);
  }
  private send(h: Human, cell: number): boolean {
    const plan = this.plan!, a = plan.square(h.p.x, h.p.z, 1.3); if (a < 0) return false; const path = a === cell ? [h.p.clone(), h.p.clone()] : plan.quick(a, cell, 5000); if (!path || path.length < 2) return false;
    for (let i = 1; i < path.length; i++) for (const d of this.barred) { const s = (p: THREE.Vector3) => (p.x - d.center.x) * d.normal.x + (p.z - d.center.z) * d.normal.z, p = path[i - 1]!, q = path[i]!, m = s(p), n = s(q); if (m * n > 0 || m === n) continue; const t = m / (m - n), u = (p.x + (q.x - p.x) * t - d.center.x) * d.along.x + (p.z + (q.z - p.z) * t - d.center.z) * d.along.z; if (Math.abs(u) < d.width / 2 + 0.1) return false; } // not through a shaft
    if (h.mate) { this.part(h); } h.path = this.through(path, cell); h.at = 0; h.clip = "idle"; return true;
  }
  /** Goes through each door by the middle and straight on until past the end of its leaf, so as not to cut across it. */
  private through(path: THREE.Vector3[], end: number): THREE.Vector3[] {
    const plan = this.plan!, cuts: { d: Door; s: number; i: number; t: number }[] = [];
    for (let i = 1; i < path.length; i++) for (const d of this.near) {
      if (!turning(d)) continue; const p = path[i - 1]!, q = path[i]!, m = (p.x - d.center.x) * d.normal.x + (p.z - d.center.z) * d.normal.z, n = (q.x - d.center.x) * d.normal.x + (q.z - d.center.z) * d.normal.z; if (m * n > 0 || m === n) continue;
      const t = m / (m - n), u = (p.x + (q.x - p.x) * t - d.center.x) * d.along.x + (p.z + (q.z - p.z) * t - d.center.z) * d.along.z; if (Math.abs(u) < d.width / 2 + 0.15) cuts.push({ d, s: Math.sign(n - m), i, t });
    }
    if (!cuts.length || cuts.length > 8) return path; cuts.sort((a, b) => a.i - b.i || a.t - b.t);
    const start = path[0]!, out = [start]; let from = plan.square(start.x, start.z, 1.3), last = start; if (from < 0) return path;
    const spot = (d: Door, s: number) => { const w = turning(d); for (const r of [w + 0.45, w + 0.25, w, 0.7, 0.5]) { const x = d.center.x + d.normal.x * s * r, z = d.center.z + d.normal.z * s * r, k = plan.square(x, z, plan.size * 0.75); if (k >= 0) return { k, p: new THREE.Vector3(x, plan.cells[k]!.y, z) }; } return null; };
    const far = (d: Door, p: THREE.Vector3, s: number) => ((p.x - d.center.x) * d.normal.x + (p.z - d.center.z) * d.normal.z) * s;
    const go = (to: number) => { if (from === to) return true; const l = plan.quick(from, to, 3000); if (!l) return false; out.push(...l.slice(1)); return true; };
    for (const [i, { d, s }] of cuts.entries()) {
      const a = spot(d, -s), b = spot(d, s); if (!a || !b) return path; const near = far(d, last, -s) < far(d, a.p, -s) && Math.abs((last.x - d.center.x) * d.along.x + (last.z - d.center.z) * d.along.z) < d.width / 2 + 0.3; // already at the door
      if (!near) { if (!go(a.k)) return path; if (out.length > 1) out[out.length - 1] = a.p; else out.push(a.p); }
      const rest = path[path.length - 1]!, close = i === cuts.length - 1 && far(d, rest, s) < far(d, b.p, s) && Math.abs((rest.x - d.center.x) * d.along.x + (rest.z - d.center.z) * d.along.z) < d.width / 2 + 0.3; if (close) { out.push(rest); return out; }
      out.push(b.p); last = b.p; from = b.k;
    }
    return go(end) && out.length > 1 ? out : path;
  }
  /** Somebody, other than the one it opens for, is where the leaves of this door pass. */
  inWay(d: Door, but?: THREE.Vector3) { return !!turning(d) && this.near.includes(d) && this.people.some((h) => h.p !== but && !h.seated && swept(d, h.p, d.side)); }
  private part(h: Human) { const m = h.mate; h.mate = null; if (m) { m.mate = null; if (!m.place) { m.clip = "wait"; m.left = Math.min(m.left, rand(1, 6)); } } }
  /** Gets up and stands beside the chair. */
  private leave(h: Human) {
    const x = h.place!, c = this.plan!.cells[x.cell]; if (!c) return; if (h.mate) this.part(h);
    if (x.kind === "basin") { x.by = null; h.place = null; h.clip = "idle"; h.left = 0.2; return; }
    h.slide = { a: h.p.clone(), b: new THREE.Vector3(c.x, c.y, c.z), yaw0: h.yaw, yaw1: h.yaw, t: 0, dur: 1.5, out: true }; h.clip = "idle";
  }

  // ---- every frame ---------------------------------------------------------------------------------------------
  private readonly eye = new THREE.Vector3(); /** what a mirror in sight shows */ glass: THREE.Frustum | null = null;
  /** Moves everybody on. True when something of it is on the screen. `feet`: where the visitor stands. `hide`: nobody is shown now. */
  tick(dt: number, camera: THREE.Camera, feet: THREE.Vector3, hide: boolean, level: number): boolean {
    if (this.last.x < 1e8 && this.last.distanceTo(feet) > 3) { this.leapt = performance.now(); this.asked = Math.min(this.asked, this.leapt - 3900); } this.last.copy(feet);
    this.eye.copy(camera.position); this.root.visible = !hide; if (this.amount === "none") return false;
    if (!hide && (!this.busy || Math.abs(feet.y - this.centre.y) > 1.4) && this.looks.size && (Math.abs(feet.y - (this.plan?.level ?? 1e9)) > 1.4 && Math.abs(feet.y - level) < 0.5 || this.astray(dt, feet) || Math.hypot(feet.x - this.centre.x, feet.z - this.centre.z) > RADIUS * 0.45 && Math.abs(feet.y - (this.plan?.level ?? feet.y)) < 0.7) && performance.now() - this.asked > 4000) { this.asked = performance.now(); void this.settle(feet); }
    if (!this.plan) return false;
    this.queue = this.round++ % 6 === 0 ? 1 : 0;
    for (const d of this.near) d.guest = undefined;
    this.flow(dt); for (const h of this.people) this.live(h, dt, feet, hide); for (const h of this.patients) h.d = h.p.distanceTo(this.eye);
    return !hide && this.show(dt, camera);
  }
  /** where the visitor was the last time */ private readonly spot = new THREE.Vector3(1e9, 0, 0);
  private lost = 0; /** carried to another place at once (map, storeys): there people may already be standing in sight */ private leapt = -1e9; private readonly last = new THREE.Vector3(1e9, 0, 0);
  /** The visitor is on the way through the air to a place: its people are brought before the arrival. */
  expect(at: THREE.Vector3) { if (this.amount === "none" || !this.looks.size) return; this.asked = performance.now(); void this.settle(at, true); }
  /** The visitor stands in a part of this floor that was not reached when it was worked out, such as a room behind a door that does not open. */
  private astray(dt: number, feet: THREE.Vector3) { const p = this.plan; if (!p || Math.abs(feet.y - p.level) > 0.7 || p.square(feet.x, feet.z, 1.5) >= 0) { this.lost = 0; return false; } this.lost += dt; return this.lost > 1.2 && Math.hypot(feet.x - this.centre.x, feet.z - this.centre.z) > 1.5; }
  private live(h: Human, dt: number, feet: THREE.Vector3, hide: boolean) {
    if (h.ride) { h.d = h.p.distanceTo(this.eye); this.travel(h, dt); return; }
    h.v += ((h.path ? h.pace : 0) - h.v) * damp(h.path ? 4 : 9, dt); h.d = h.p.distanceTo(this.eye);
    if (h.slide) {
      const s = h.slide; s.t += dt; const k = Math.min(1, s.t / s.dur), e = ease(k); h.p.lerpVectors(s.a, s.b, e); h.yaw = s.yaw0 + wrap(s.yaw1 - s.yaw0) * Math.min(1, e * 1.4); h.v = 0;
      if (k >= 1) { h.slide = null; if (s.out) { h.place!.by = null; h.place = null; h.seated = false; h.left = rand(0.2, 1); } }
      return;
    }
    if (h.path) { this.stroll(h, dt, feet, hide); return; }
    h.left -= dt; h.say -= dt; if (!h.place && h.left > 0.4 && this.plan!.dear.size && (h.wait -= dt) <= 0) { h.wait = 0.5; const k = this.plan!.square(h.p.x, h.p.z, 0.3); if (k >= 0 && this.plan!.dear.has(k)) h.left = Math.random() * 0.4; } // not in front of a door
    const x = h.place;
    if (x && x.kind !== "basin") { // company at the table or on the next chair
      if (!h.mate && h.say <= 0) { h.say = rand(4, 10); const o = x.mates.map((m) => m.by).find((q) => q && q !== h && q.seated && !q.mate && !q.slide && !q.path); if (o && Math.random() < 0.6) { h.mate = o; o.mate = h; h.clip = "sittalk"; o.clip = "sit"; o.say = h.say; } }
      else if (h.mate && h.say <= 0 && h.clip === "sittalk") { const o = h.mate; if (Math.random() < 0.2) { this.part(h); for (const q of [h, o]) { q.clip = q.place?.kind === "desk" ? "desk" : "sit"; q.say = rand(8, 25); } } else { h.clip = "sit"; o.clip = "sittalk"; h.say = o.say = rand(3, 8); } }
    } else if (h.mate && !h.mate.path) {
      const to = face(h.mate.p.clone().sub(h.p)); h.yaw += wrap(to - h.yaw) * damp(3, dt);
      if (h.say <= 0 && h.clip === "talk") { const o = h.mate; h.clip = "listen"; o.clip = "talk"; h.say = o.say = rand(3, 9); }
    }
    if (h.go) return; if (h.left <= 0) { if (h.mate && !h.place) { const o = h.mate; this.part(h); o.left = rand(0.5, 5); } this.decide(h); }
  }
  /** Along the way: keeps to the right, goes round people, waits for the visitor, opens the doors. */
  private stroll(h: Human, dt: number, feet: THREE.Vector3, hide: boolean) {
    const path = h.path!, plan = this.plan!; let v = h.v; const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw), nx = feet.x - h.p.x, nz = feet.z - h.p.z, fd = Math.hypot(nx, nz);
    if (!hide && fd < 1 && Math.abs(feet.y - h.p.y) < 1 && nx * fx + nz * fz > fd * 0.6 && h.held < 2.5) { v *= Math.max(0, (fd - 0.6) / 0.4); h.held += dt; } else if (fd > 1.4) h.held = 0;
    const q0 = path[h.at]!, q1 = path[Math.min(h.at + 1, path.length - 1)]!, end = path[path.length - 1]!, left = Math.hypot(end.x - h.p.x, end.z - h.p.z); let dx = q1.x - q0.x, dz = q1.z - q0.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let lane = false; // at a door: in the middle of the way, and waiting for the leaf to open
    for (const d of this.near) {
      const rx = h.p.x - d.center.x, rz = h.p.z - d.center.z; if (rx * rx + rz * rz > 6) continue; const w = turning(d); if (!w) continue; const n = rx * d.normal.x + rz * d.normal.z, u = rx * d.along.x + rz * d.along.z, f = dx * d.normal.x + dz * d.normal.z; if (Math.abs(u) > d.width / 2 + 0.35 || Math.abs(n) > w + 0.6 || Math.abs(f) < 0.4) continue; lane = true;
      const side = d.open > 0 ? d.side : d.swing, stop = side * n > 0 ? w + 0.3 : 0.45; if (!hide && f * n < 0 && d.open < 0.85 && Math.abs(n) < stop + 0.25 && Math.abs(n) > 0.2 && h.wait < 5) { h.wait += dt; v = h.v = Math.abs(n) < stop ? 0 : Math.min(h.v, (Math.abs(n) - stop) * 4); }
    }
    if (!lane) h.wait = 0;
    // Where they would be on the line, then the step to the side.
    const k = plan.square(h.p.x, h.p.z, 0.4), room = k < 0 ? 1 : plan.cells[k]!.room * plan.size; let side = room > 0.75 && left > 1.2 ? 0.24 : 0;
    for (const o of this.people) { if (o === h || Math.abs(o.p.x - h.p.x) > 1.6 || Math.abs(o.p.z - h.p.z) > 1.6) continue; const ox = o.p.x - h.p.x, oz = o.p.z - h.p.z, f = ox * dx + oz * dz, s = ox * -dz + oz * dx; if (f > 0 && f < 1.5 && Math.abs(s) < 0.5 && left > 1.2 && room > 0.6) side = Math.min(0.55, room - 0.25) * (s > 0.1 && !o.path ? -1 : 1); }
    if (lane) side = 0; h.aside += (side - h.aside) * damp(lane ? 6 : 2.5, dt);
    const along = Math.max(0, Math.min(l, (h.p.x - q0.x) * dx + (h.p.z - q0.z) * dz)) + v * dt, tx = q0.x + dx * along - dz * h.aside, tz = q0.z + dz * along + dx * h.aside;
    const mx = tx - h.p.x, mz = tz - h.p.z, m = Math.hypot(mx, mz), go = Math.min(m, v * dt * 1.35); if (m > 1e-5) { h.p.x += (mx / m) * go; h.p.z += (mz / m) * go; }
    const y = k < 0 ? q1.y : plan.cells[k]!.y; h.p.y += (y - h.p.y) * damp(10, dt);
    if (v > 0.1) h.yaw += wrap(Math.atan2(-(dx - dz * (side - h.aside) * 0.8), -(dz + dx * (side - h.aside) * 0.8)) - h.yaw) * damp(5, dt);
    h.v = Math.min(h.v, 0.35 + left * 1.2);
    if (along >= l - 0.02 || l < 0.02) h.at++;
    for (const d of this.near) { const rx = h.p.x - d.center.x, rz = h.p.z - d.center.z, n = rx * d.normal.x + rz * d.normal.z, u = rx * d.along.x + rz * d.along.z, toward = (dx * d.normal.x + dz * d.normal.z) * n; if (Math.abs(u) < d.width / 2 + 0.35 && Math.abs(n) < (d.leaves[0]!.roll ? 3 : toward < 0 ? Math.max(1.7, turning(d) + 1.1) : 0.8) && Math.abs(dx * d.normal.x + dz * d.normal.z) > 0.4) d.guest = h.p; }
    if (h.at < path.length - 1) return;
    h.path = null; h.at = 0; h.aside = 0; const g = h.goal; h.goal = null;
    if (g) { h.place = g; if (g.kind === "basin") { h.slide = { a: h.p.clone(), b: g.p.clone(), yaw0: h.yaw, yaw1: g.yaw, t: 0, dur: 0.7, out: false }; } else { h.slide = { a: h.p.clone(), b: g.p.clone(), yaw0: h.yaw, yaw1: g.yaw, t: 0, dur: 1.7, out: false }; h.seated = true; } this.rest(h); }
    else if (h.belt) { h.ride = { e: h.belt, u: 0, step: "on", to: this.mouth(h.belt, 1, 1.7) }; h.belt = null; h.clip = "idle"; }
    else if (h.mate) this.chat(h, h.mate); else { h.clip = h.then; h.left = rand(6, 22); }
  }
  /** Lends the bodies. Nobody comes up or vanishes before the eyes of the visitor: whoever is on the screen keeps the body until out of
   *  view, and one who came into view with no body left waits for the next time. */
  private show(dt: number, camera: THREE.Camera): boolean {
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
    const all = [...this.people, ...this.patients], a = new THREE.Vector3(), due: Human[] = [];
    for (const h of all) {
      a.copy(h.p); if (h.bed) a.addScaledVector(h.bed.bed.to, 0.9); else a.y += 0.9; this.ball.set(a, 1.1);
      const was = h.view || h.miss < MISSES, on = this.frustum.intersectsSphere(this.ball) || !!this.glass?.intersectsSphere(this.ball); h.looked -= dt;
      if (!on) { h.view = h.ghost = false; h.miss = Math.min(h.miss, MISSES); h.looked = -1; continue; }
      h.view = was || h.d < 2; if (h.d < 2) h.miss = 0; else if (h.looked <= 0) due.push(h);
    }
    // Is there a wall in between? The longest unanswered first; several misses in a row, at different heights, say yes, a single hit says no.
    due.sort((x, y) => x.looked - y.looked);
    for (const h of due.slice(0, this.phone ? 8 : 14)) {
      h.looked = h.miss ? 0.1 : 0.45; a.copy(h.p); if (h.bed) a.addScaledVector(h.bed.bed.to, rand(0.2, 1.6)); a.y += h.bed ? 0.25 : h.seated ? rand(0.6, 1.2) : rand(0.5, 1.65); a.x += rand(-0.35, 0.35); a.z += rand(-0.35, 0.35);
      if (this.ground.sees(this.eye, a)) { h.miss = 0; h.view = true; } else if (++h.miss >= MISSES) h.view = false;
    }
    const most = AMOUNTS[this.amount].bodies[this.phone ? 1 : 0], rank = new Map<Human, number>();
    for (const h of all) {
      const near = this.frustum.intersectsSphere(this.ball.set(a.copy(h.p).setY(h.p.y + 0.9), 1.1)) || !!this.glass?.intersectsSphere(this.ball);
      if (!h.view) h.ghost = false; if (h.ghost && !h.body) continue; if (!near && h.d > 25) continue;
      rank.set(h, h.view ? h.d - (h.body ? 1e4 : 0) : near ? 100 + h.d - (h.body ? 3 : 0) : 200 + h.d - (h.body ? 3 : 0));
    }
    const chosen = new Set([...rank.keys()].sort((x, y) => rank.get(x)! - rank.get(y)!).slice(0, most));
    for (const h of all) { if (h.view && !h.body && !chosen.has(h)) h.ghost = true; h.seen = h.view && chosen.has(h) ? 1 : 0; }
    for (const h of this.patients) h.bed!.sheet.visible = chosen.has(h);
    for (const h of all) if (h.body && !chosen.has(h)) { h.body.busy = null; h.body.root.visible = false; h.body = null; }
    let shown = false;
    for (const h of chosen) {
      const b = (h.body ??= this.lend(h)); if (!b) continue;
      b.root.position.copy(h.p); if (h.bed) { b.root.quaternion.copy(h.bed.q); this.ball.center.copy(h.p).addScaledVector(h.bed.bed.to, 0.9); } else { b.root.rotation.set(0, h.yaw, 0); this.ball.center.set(h.p.x, h.p.y + 0.9, h.p.z); }
      const on = h.d - 0 > 0 && Math.hypot(h.p.x - this.eye.x, h.p.z - this.eye.z) > 0.42 && (this.frustum.intersectsSphere(this.ball) || !!this.glass?.intersectsSphere(this.ball)); b.root.visible = on; b.due += dt; if (!on) continue; shown = true; const L = this.looks.get(h.who)!, g = h.d > (b.mesh.geometry === L.far ? 5.5 : 6.5) ? L.far : L.geo; if (b.mesh.geometry !== g) b.mesh.geometry = g;
      if (!b.fresh && b.due < (h.d > 14 ? 0.066 : h.d > 7 ? 0.04 : 0)) continue; this.pose(h, b, b.due); b.due = 0;
    }
    return shown;
  }
  get folk(): readonly { p: THREE.Vector3; seated: boolean }[] { return this.people; }
  /** Everybody in the picture now, as posed, for a photograph calculated elsewhere. */
  posed(): Posed[] {
    if (!this.root.visible) return []; const M = new THREE.Matrix4(), out: Posed[] = [];
    for (const b of this.bodies) {
      if (!b.busy || !b.root.visible) continue; b.root.updateMatrixWorld(true); const s = b.mesh.skeleton, bones = new Float32Array(s.bones.length * 12);
      s.bones.forEach((x, i) => { const e = M.multiplyMatrices(x.matrixWorld, s.boneInverses[i]!).elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) bones[i * 12 + r * 4 + c] = e[c * 4 + r]!; });
      out.push({ who: PEOPLE[b.busy.who]!.id, dye: this.outfit(b.busy), bones });
    }
    return out;
  }
  /** People with the same look wear other colours; a uniform is a uniform. */
  private outfit(h: Human): number {
    if (h.dyed === h.who && h.dye !== undefined) return h.dye; h.dyed = h.who; if (PEOPLE[h.who]!.job) return (h.dye = 0);
    const n = DYES.map((_, k) => k * 0.01 + Math.random() * 0.4 + this.people.reduce((s, o) => s + (o !== h && o.who === h.who && o.dyed === h.who && o.dye === k ? 1 + 2 / (1 + o.p.distanceTo(h.p)) : 0), 0)); return (h.dye = n.indexOf(Math.min(...n)));
  }
  private lend(h: Human): Body | null {
    let b = this.bodies.find((x) => !x.busy && x.who === h.who);
    if (!b) {
      const look = this.looks.get(h.who); if (!look) return null; const { mesh, bones } = look.make(), root = new THREE.Group(), scale = new THREE.Group(), mixer = new THREE.AnimationMixer(mesh), disc = this.disc.clone(); scale.rotation.y = Math.PI; scale.scale.setScalar(SCALE); scale.add(mesh); root.add(scale, disc); this.root.add(root);
      b = { who: h.who, root, mesh, mixer, acts: new Map(), head: bones.find((x) => x.name === "Bip01_Head") ?? null, look: 0, busy: null, due: 0, fresh: true }; this.bodies.push(b);
    }
    b.mesh.material = this.looks.get(h.who)!.dress(this.outfit(h)); b.busy = h; b.fresh = true; b.root.scale.setScalar(h.seated && !h.bed ? 1 : h.tall); b.root.children[1]!.visible = !h.bed; for (const x of b.mesh.skeleton.bones) x.scale.setScalar(1); return b;
  }
  /** On the back, arms along the body, breathing; the back follows the raised end of the bed. */
  private lie(h: Human, b: Body, dt: number) {
    const bone = (n: string) => b.mesh.skeleton.bones.find((x) => x.name === n), chest = bone("Bip01_Spine2") ?? bone("Bip01_Spine1"); h.say += dt;
    if (b.fresh) {
      b.mixer.stopAllAction(); for (const x of b.acts.values()) x.w = 0; const m = this.looks.get(h.who)!.moves.get("idle")!, a = b.mixer.clipAction(m.clip); a.reset().play(); a.setEffectiveWeight(1); b.mixer.setTime(0.5 + (h.pace * 7) % 3); b.mixer.stopAllAction(); a.play(); b.mixer.update(0); b.look = 0;
      const { rise, bend } = h.bed!; if (rise) { const at = new THREE.Vector3(), root = b.root.getWorldPosition(new THREE.Vector3()), l = ["Bip01_Spine", "Bip01_Spine1", "Bip01_Spine2"].map(bone).filter((x) => !!x); b.root.updateMatrixWorld(true); l.map((x) => ({ x, d: Math.abs(x.getWorldPosition(at).sub(root).dot(h.bed!.bed.to) - bend) })).sort((p, q) => p.d - q.d)[0]?.x.rotateZ(rise * FLEX); }
      bone("Bip01_Head")?.rotateX((((h.pace * 13) % 1) - 0.5) * 0.7); b.fresh = false;
      const x = h.bed!; if (x.on !== h.who) { // the sheet falls over the body as it lies
        b.root.updateMatrixWorld(true); const m = b.mesh, shown = m.geometry; m.geometry = this.looks.get(h.who)!.geo; const P = m.geometry.getAttribute("position"), inv = new THREE.Matrix4().makeRotationY(-x.sheet.rotation.y), v = new THREE.Vector3(), pts = new Float32Array(P.count * 3); m.skeleton.update();
        for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(x.bed.p).applyMatrix4(inv); const s = x.bed.len / 2 - v.z; pts[i * 3] = v.x; pts[i * 3 + 1] = s; pts[i * 3 + 2] = v.y - mattress(x.bed, s); }
        x.sheet.geometry.dispose(); x.sheet.geometry = drape(x.bed, 1.74 * h.tall, pts); x.on = h.who; m.geometry = shown;
      }
    }
    chest?.scale.setScalar(1 + 0.012 * Math.sin(h.say * 1.65 + h.pace * 9));
  }
  private pose(h: Human, b: Body, dt: number) {
    if (h.bed) return this.lie(h, b, dt);
    const go = Math.min(1, h.v / 0.7), look = this.looks.get(h.who)!, want: string = h.slide?.out ? "idle" : h.clip;
    const act = (k: string) => { let x = b.acts.get(k); if (!x) { const m = look.moves.get(k); if (!m) return null; x = { a: b.mixer.clipAction(m.clip), pace: m.pace, w: 0 }; b.acts.set(k, x); } return x; };
    act(want); act("walk"); const f = b.fresh ? 1 : damp(h.slide ? 3.2 : 5, dt); let sum = 0;
    for (const [k, x] of b.acts) { const t = k === "walk" ? go : k === want ? 1 - go : 0; x.w += (t - x.w) * f; if (x.w < 0.004 && !t) x.w = 0; sum += x.w; }
    for (const [k, x] of b.acts) { if (!x.w) { if (x.a.isRunning()) x.a.stop(); continue; } if (!x.a.isRunning()) { x.a.play(); x.a.time = Math.random() * x.a.getClip().duration; } x.a.setEffectiveWeight(x.w / sum); if (k === "walk") x.a.setEffectiveTimeScale(Math.max(0.3, h.v) / x.pace); }
    b.mixer.update(b.fresh ? 0 : dt);
    // Those standing or waiting glance at the visitor who comes close.
    const dx = this.eye.x - h.p.x, dz = this.eye.z - h.p.z, d = Math.hypot(dx, dz), side = wrap(Math.atan2(-dx, -dz) - h.yaw); h.glance = d < 2.6 && Math.abs(side) < 1.3 ? h.glance + dt : 0;
    const turn = h.glance > 0 && h.glance < 4 && !h.mate && h.clip !== "desk" ? Math.max(-0.9, Math.min(0.9, side)) * 0.8 : 0; b.look += (turn - b.look) * (b.fresh ? 1 : damp(4, dt)); if (b.head && Math.abs(b.look) > 0.01) b.head.rotateX(b.look); b.fresh = false;
  }
  /** Someone in the way of a step of the visitor. */
  blocks(p: THREE.Vector3, dx: number, dz: number): boolean { return this.root.visible && this.people.some((h) => { if (!h.body || Math.abs(h.p.y - p.y) > 1) return false; const x = h.p.x - p.x, z = h.p.z - p.z, d = Math.hypot(x, z); return d < 0.5 && x * dx + z * dz > 0; }); }
  private taken_: Seat | null = null; private readonly visitor = { seated: false, mate: null, slide: null, path: null } as unknown as Human;
  /** The visitor takes a seat, or leaves it with null. False when somebody is in it. */
  claim(s: Seat | null): boolean { const at = (q: Seat | null) => this.places.find((x) => x.seat === q); if (s) { const x = at(s); if (x?.by && x.by !== this.visitor) return false; } const o = at(this.taken_); if (o?.by === this.visitor) o.by = null; this.taken_ = s; const x = at(s); if (x) x.by = this.visitor; return true; }
  /** Somebody from another screen sat there: here that chair is empty. */
  yield(p: { x: number; y: number; z: number }) { for (const h of this.people) if (h.place && Math.abs(h.p.y - p.y) < 0.6 && Math.hypot(h.p.x - p.x, h.p.z - p.z) < 0.45) { this.free(h); this.people.splice(this.people.indexOf(h), 1); return; } }
  /** Those already in their chairs. */
  sitting() { return this.people.filter((h) => h.place && h.seated && !h.slide); }
  /** Bodies near enough for their shadow in the sun to be seen. */
  casters(far = 30): THREE.Object3D[] { const l: THREE.Object3D[] = []; if (this.root.visible) for (const h of this.people) if (h.body && h.d < far) { h.body.root.updateMatrixWorld(true); l.push(h.body.mesh); } return l; }
  /** How dark the round shadow under the feet is; in the sun the real one does the work. */
  contact(k: number) { (this.disc.material as THREE.MeshBasicMaterial).opacity = k; }
  /** Beds with somebody in them. */
  taken(): Bed[] { return this.patients.map((h) => h.bed!.bed); }
  /** For the tests. */
  get tally() { const n: Record<string, number> = {}; for (const h of this.people) { const k = h.ride ? `ride-${h.ride.step}` : h.path ? "walk" : h.clip; n[k] = (n[k] ?? 0) + 1; } return { people: this.people.length, patients: this.patients.length, bodies: this.people.filter((h) => h.body?.root.visible).length, does: n, places: this.places.reduce<Record<string, number>>((a, p) => ((a[p.kind] = (a[p.kind] ?? 0) + 1), a), {}) }; }
  dispose() { this.dead = true; this.empty(); for (const b of this.bodies) { b.mixer.stopAllAction(); b.mesh.skeleton.dispose(); } for (const l of this.looks.values()) l.dispose(); this.disc.geometry.dispose(); const m = this.disc.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.root.removeFromParent(); }
}
