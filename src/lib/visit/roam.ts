// The guided tour with no end. It opens in third person, with some people about, and a walk from where the visitor is (with a little of the outside, when a way out is near), trying some of
// what the tour can do; only then the view from the air and the section box. From there on: walks the rooms of a floor, changes floor (stairs, lift, across the plan), goes up to the roof, flies round the
// building and comes back, until the visitor takes over. On the way it shows what the tour can do: sun, finishes, people, third person, X-ray,
// measures and comments. Whatever it changed goes back to how it was when it ends.
import * as THREE from "three";
import type { Sketch } from "../sketch";
import { newSketchId } from "../sketch";
import type { Amount } from "./crowd";
import { CEILINGS, DOORS, FLOORS, WALLS } from "./finishes";
import { f2, measure, type Spot } from "./measures";
import { PEOPLE } from "./people";
import type { VisitUi } from "./visit";

/** What the director needs from the visit. */
export interface Stage {
  readonly ui: VisitUi; readonly touch: boolean; readonly storeys: readonly { name: string; y: number; roof?: boolean }[]; worth(i: number): boolean; hereAt(): number;
  /** rooms of the floor where the visitor is; false = nowhere to go */ walkFrom(floors: number, /** the opening walk */ first?: boolean): Promise<boolean>; /** under the open sky */ outdoors(): boolean;
  storey(i: number): Promise<void>; /** crosses the plan to somewhere else of a floor */ wander(i: number): Promise<boolean>; overfly(): Promise<void>; /** while flying: a low and close turn, along the façades */ low(): void; /** while flying: the section box, for this many seconds; 0 = away with it */ section(on: boolean): number; /** what the section shows now */ cutting(): string; /** keeps the view of now among the automatic pictures */ picture(): void; people(a: Amount): Promise<boolean>; person(id: string): Promise<boolean>; behind(on: boolean): void;
  hour(h: number): void; paint(s: "floor" | "wall" | "ceiling" | "door", k: string): void; around(m: "none" | "blocks" | "photo", keep?: boolean): void;
  /** what lies in a direction, from the eyes or from another point */ probe(dir: THREE.Vector3, from?: THREE.Vector3): Spot | null; eye(): THREE.Vector3; facing(): { ahead: THREE.Vector3; right: THREE.Vector3 }; /** sketches of the tour, never saved */ props(l: Sketch[]): void; say(t: string): void; spin(dt: number): void;
}
type Trick = "sun" | "crowd" | "wall" | "floor" | "ceiling" | "door" | "who" | "measure" | "comment";
const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!, shuffle = <T,>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j]!, l[i]!]; } return l; };
type Part = "walk" | "go" | "fly" | "front" | "cut" | "roof";
const OPENING: Part[] = ["walk", "fly", "cut"], ROUND: Part[] = ["go", "walk", "front", "go", "walk", "roof", "go", "walk", "fly", "cut", "go", "walk"], AIR = new Set<Part>(["fly", "front", "cut"]);
const partOf = (n: number) => OPENING[n] ?? ROUND[(n - OPENING.length) % ROUND.length]!;
const clock = (h: number) => `${Math.floor(h)}h${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;

export class Roam {
  /** the director itself is giving an order: it does not end the tour */ own = false; private over = false;
  private readonly was: VisitUi; /** what it changed, and to what: a later choice of the visitor stays */ private readonly touched = new Map<string, unknown>(); private deck: Trick[] = []; private step = 0; private walks = 0; private left = 0; private stay: "fly" | "front" | "cut" | "roof" | null = null; private readonly seen = new Map<number, number>(); private sunTo: number | null = null; private sunDue = 0; private sunAt = -1; private thirdLeft = 0; private failed = 0; private dealt = false; private hush = 0; private shot = 0;
  constructor(private readonly v: Stage) { this.was = { ...v.ui }; }
  /** The order comes from here, and not from the visitor. */
  act<T>(f: () => T): T { this.own = true; try { return f(); } finally { this.own = false; } }
  private note(t: string, s = 7) { this.v.say(t); this.hush = s; }

  /** The rooms of this part were seen: on to something else. */
  async next(): Promise<void> {
    if (this.over) return; this.v.props([]); const S = this.v.storeys, roof = S.findIndex((s) => s.roof), first = this.step === 0; if (first) this.begin(); const plan = partOf(this.step++);
    if (this.failed > 8) return; // nowhere to go in this model: stays looking around
    if (plan === "walk") {
      const h = this.v.hereAt(); this.seen.set(h, (this.seen.get(h) ?? 0) + 1); const ok = await this.act(() => (first ? this.v.walkFrom(0, true) : this.v.walkFrom(this.walks++ % 2))); if (this.over) return;
      if (ok) { this.failed = 0; return; } this.failed++;
    } else if (plan === "go") {
      const h = this.v.hereAt(), l = S.map((_, i) => i).filter((i) => this.v.worth(i)), to = l.filter((i) => i !== h).sort((a, b) => (this.seen.get(a) ?? 0) - (this.seen.get(b) ?? 0) || Math.random() - 0.5)[0] ?? h;
      this.note(to === h ? "Mudando de lugar" : `Indo para ${S[to]?.name ?? "outro pavimento"}`); if (!await this.act(() => this.v.wander(to)) && to !== h && !this.over) await this.act(() => this.v.storey(to));
    } else if (plan === "roof" && roof >= 0) {
      await this.act(() => this.v.storey(roof)); if (this.over) return; this.stay = "roof"; this.left = 14; if (!this.sun("Na cobertura · ")) this.note("Na cobertura"); return;
    } else if (plan === "fly" || plan === "front" || plan === "cut") {
      const c = this.v.ui.city; if (c.place && c.mode === "none") { const m = c.key ? "photo" : "blocks"; this.touched.set("city", m); this.v.around(m, false); }
      if (this.thirdLeft < Infinity) this.back(); if (this.v.ui.mode !== "fly") await this.act(() => this.v.overfly()); if (this.over) return; if (this.v.ui.mode === "fly") {
        this.shot = 9; if (plan === "front") { this.act(() => this.v.low()); this.stay = "front"; this.left = 26; this.note("Vistas externas", 8); return; }
        if (plan === "cut") { this.left = this.act(() => this.v.section(true)); if (this.left) { this.stay = "cut"; return; } }
        this.stay = "fly"; this.left = 24; if (!this.sun("Vista panorâmica · ")) this.note("Vista panorâmica"); return; }
    }
    if (!this.over) return this.next();
  }
  /** Seen from behind, all along, and with some people about, from the very first step. */
  private begin() {
    const u = this.v.ui; if (!u.third) { this.touched.set("third", true); this.act(() => this.v.behind(true)); } this.thirdLeft = Infinity;
    if (u.crowd === "none") { this.touched.set("crowd", "some"); void this.v.people("some"); }
  }
  tick(dt: number) {
    if (this.hush > 0 && (this.hush -= dt) <= 0) this.v.say("");
    if (this.sunTo !== null && (this.sunDue -= dt) <= 0) { this.sunDue = this.v.touch ? 1.2 : 0.2; const h = this.v.ui.hour, d = this.sunTo - h, k = this.v.touch ? 0.9 : 0.16; if (Math.abs(d) <= k) { this.v.hour((this.sunAt = this.sunTo)); this.sunTo = null; } else this.v.hour(h + Math.sign(d) * k); }
    if (!this.stay) return; if (this.stay === "roof") this.v.spin(dt); else if (this.stay === "cut") { const t = this.v.cutting(); if (t !== this.v.ui.roam) this.v.say(t); this.v.picture(); } else if ((this.shot -= dt) < 0) { this.shot = 9; this.v.picture(); }
    if ((this.left -= dt) > 0) return;
    const s = this.stay; this.stay = null; if (s === "cut") { this.v.say(""); this.act(() => this.v.section(false)); } void (async () => { if (s !== "roof" && !AIR.has(partOf(this.step))) await this.act(() => this.v.overfly()); if (!this.over) await this.next(); })();
  }
  /** Standing in a room, looking around. */
  room() {
    this.v.props([]); if (this.thirdLeft > 0 && --this.thirdLeft === 0) this.back();
    if (this.v.outdoors()) { for (const t of shuffle<Trick>(this.v.ui.crowd === "none" ? ["sun", "crowd", "who"] : ["sun", "who"])) if (this.show(t)) return; return; } // finishes and measures are for the rooms
    if (!this.deck.length && !this.dealt) { this.dealt = true; this.deck = [...shuffle<Trick>(["ceiling", "door", "who", "sun"]), ...shuffle<Trick>(["measure", "comment", pick(["wall", "floor"])])]; } // the first rooms show the most telling ones
    if (!this.deck.length) this.deck = shuffle<Trick>(["sun", "crowd", "wall", "floor", "ceiling", "door", "who", "measure", "comment", "measure"]);
    for (let n = this.deck.length; n-- > 0;) if (this.show(this.deck.pop()!)) return;
  }
  private show(t: Trick): boolean {
    const v = this.v, u = v.ui; if (u.xray) return false;
    if (t === "sun") return this.sun();
    if (t === "crowd") { const l: Amount[] = v.touch ? ["few", "some"] : ["some", "several"], a = pick(l.filter((x) => x !== u.crowd)); this.touched.set("crowd", a); void v.people(a); this.note(u.crowd === "none" ? "Chegam as pessoas" : "Mudando o movimento"); return true; }
    if (t === "wall" || t === "floor" || t === "ceiling" || t === "door") {
      if (u.skin[t as keyof typeof u.skin]) return false; // a photographed texture chosen by somebody stays
      const all = { wall: WALLS, floor: FLOORS, ceiling: CEILINGS, door: DOORS }[t] as Record<string, { label: string }>, now = t === "door" ? u.leaf : u[t], k = pick(Object.keys(all).filter((x) => x !== now));
      this.touched.set(t, k); v.paint(t, k); this.note(`${{ wall: "Paredes", floor: "Piso", ceiling: "Forro", door: "Portas" }[t]}: ${all[k]!.label}`); return true;
    }
    if (t === "who") { const p = pick(PEOPLE.filter((x) => !x.job && x.id !== u.who)); this.touched.set("who", p.id); if (!u.third) this.thirdLeft = 3; void v.person(p.id); this.note(`Personagem: ${p.label}`); return true; }
    const { ahead, right } = v.facing(), up = new THREE.Vector3(0, 1, 0), top = v.probe(up), low = v.probe(up.clone().negate()), high = top && low ? top.p.y - low.p.y : 0;
    if (t === "comment") { const w = v.probe(ahead); if (!w || !low) return false; const name = v.storeys[v.hereAt()]?.name ?? "", p = w.p.clone().addScaledVector(ahead, -0.05); p.y = low.p.y + 1.9;
      v.props([{ id: newSketchId(), kind: "text", color: "#2f6bff", points: [p.toArray() as [number, number, number]], text: [name, high > 1.8 && high < 9 ? `pé-direito ${f2(high, 2)} m` : ""].filter(Boolean).join(" · "), basis: { right: right.toArray() as [number, number, number], up: [0, 1, 0] }, created: new Date().toISOString() }]); this.note("Comentário no modelo"); return true; }
    // Taken a little ahead, where the visitor sees them, and always from face to face: each end touches what was measured.
    const e = v.eye(), clear = v.probe(ahead)?.p.distanceTo(e) ?? 14, l: Sketch[] = [];
    const across = (from: THREE.Vector3, dir: THREE.Vector3, min: number, max: number): Sketch | null => {
      const a = v.probe(dir, from); if (!a?.n) return null; const n = a.n.clone().multiplyScalar(a.n.dot(dir) > 0 ? -1 : 1); if (n.dot(dir) > -0.7) return null; // too slanted
      const A = v.probe(n.clone().negate(), from), B = v.probe(n, from); if (!A?.n || !B?.n || Math.abs(A.n.dot(n)) < 0.99 || Math.abs(B.n.dot(n)) < 0.99) return null; // square to both faces
      const d = A.p.distanceTo(B.p); return d > min && d < max ? measure("dist", [A, B]) : null;
    };
    const down = up.clone().negate(), at = (d: number) => e.clone().addScaledVector(ahead, d);
    for (const d of [2.2, 1.7, 1.2]) if (clear > d + 0.3) { const m = across(at(d), right, 0.8, 14); if (m) { l.push(m); break; } }
    for (const d of [2.6, 2, 1.5]) if (clear > d + 0.3) { const m = across(at(d), down, 1.8, 9); if (m) { l.push(m); break; } }
    if (!l.length) return false; v.props(l); this.note("Medidas do ambiente"); return true;
  }
  private sun(where = ""): boolean { const { rise, set } = this.v.ui.day, h = this.v.ui.hour, to = pick([rise + 1, 10.5, 13, set - 1, set + 0.2].filter((x) => Math.abs(x - h) > 1.5 && x > 4 && x < 21)); if (!to) return false; this.touched.set("hour", null); this.sunTo = Math.round(to * 10) / 10; this.note(`${where}Sol das ${clock(this.sunTo)}`); return true; }
  /** Back into the visitor's own eyes. */
  private back() { this.thirdLeft = 0; if ((this.touched.has("who") || this.touched.has("third")) && this.v.ui.third && !this.was.third) this.act(() => this.v.behind(false)); this.touched.delete("third"); }
  end() {
    if (this.over) return; this.over = true; const v = this.v, w = this.was, t = this.touched; v.props([]); v.say("");
    const u = v.ui, mine = (k: string, now: unknown) => t.has(k) && t.get(k) === now;
    if (t.has("hour") && (this.sunTo !== null || u.hour === this.sunAt)) v.hour(w.hour); for (const s of ["wall", "floor", "ceiling"] as const) if (mine(s, u[s]) && !u.skin[s]) v.paint(s, w[s]); if (mine("door", u.leaf) && !u.skin.door) v.paint("door", w.leaf);
    if (mine("crowd", u.crowd)) void v.people(w.crowd); if (mine("city", u.city.mode)) v.around(w.city.mode, false); if (mine("who", u.who)) void v.person(w.who).then(() => v.behind(w.third)); else if (mine("third", u.third)) v.behind(w.third);
  }
}
