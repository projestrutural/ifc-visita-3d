// The other people of the same share link, walking in the same visit: a person with a name over the head, so that nobody takes them
// for one of the inhabitants. Positions arrive a few times a second and are walked through between one and the next.
import * as THREE from "three";
import { Avatar, type PeopleFile } from "./avatar";
import type { Posed } from "./moments";
import type { Guest, GuestPose } from "./tour-link";

const COLOURS = ["#1c7ed6", "#d6336c", "#2b8a3e", "#ae3ec9", "#d9480f", "#0c8599", "#5f3dc4", "#a61e4d"];
/** Colour of somebody, the same on every screen. */
export const colourOf = (uid: string) => COLOURS[[...uid].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLOURS.length]!;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface One { info: Guest; body: Avatar; /** where it is, from and to */ p: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; yaw: number; ya: number; yb: number; t: number; dur: number; last: number; on: boolean; /** seat height */ h: number | null; k: number; tag: HTMLDivElement; far: HTMLSpanElement; talk: HTMLDivElement; hush: number; seen: boolean; look: number }

export class Guests {
  private readonly all = new Map<string, One>(); private readonly board = document.createElement("div"); private readonly v = new THREE.Vector3(); private readonly eye = new THREE.Vector3();
  constructor(private readonly o: { scene: THREE.Scene; host: HTMLElement; origin: THREE.Vector3; file?: PeopleFile; changed: () => void; sees: (a: THREE.Vector3, b: THREE.Vector3) => boolean }) { this.board.className = "v-tags"; this.board.setAttribute("aria-hidden", "true"); o.host.append(this.board); }

  set(list: Guest[]) {
    for (const [uid, g] of this.all) if (!list.some((x) => x.uid === uid)) { g.body.dispose(); g.tag.remove(); this.all.delete(uid); this.o.changed(); }
    for (const x of list) {
      let g = this.all.get(x.uid);
      if (!g) {
        const el = (t: "div" | "span", c: string) => { const e = document.createElement(t); e.className = c; return e; }, tag = el("div", "v-tag") as HTMLDivElement, name = el("span", "v-tag-name"), far = el("span", "v-tag-far"), talk = el("div", "v-tag-talk") as HTMLDivElement, pill = el("div", "v-tag-pill");
        pill.append(name, far); pill.style.background = colourOf(x.uid); talk.hidden = true; tag.append(talk, pill); tag.hidden = true; this.board.append(tag);
        const body = new Avatar(this.o.changed, this.o.file); this.o.scene.add(body.root);
        const z = () => new THREE.Vector3(); this.all.set(x.uid, (g = { info: x, body, p: z(), a: z(), b: z(), yaw: 0, ya: 0, yb: 0, t: 1, dur: 1, last: 0, on: false, h: null, k: 0, tag, far, talk, hush: 0, seen: true, look: 0 }));
      }
      g.info = x; g.tag.querySelector(".v-tag-name")!.textContent = x.nome; void g.body.wear(x.who);
    }
  }
  /** Where somebody is now; null when not walking (in the aerial flight, or watching the presenter). */
  pose(uid: string, s: GuestPose | null) {
    const g = this.all.get(uid); if (!g) return; const now = performance.now(), gap = (now - g.last) / 1000; g.last = now; this.o.changed();
    if (!s || !s.every((n) => typeof n === "number" && Number.isFinite(n))) { g.on = false; return; }
    const o = this.o.origin, to = new THREE.Vector3(s[0] + o.x, s[2] + o.y, -s[1] + o.z), first = !g.on || to.distanceTo(g.p) > 8;
    g.on = true; g.h = s[4] ?? null; g.b.copy(to); g.yb = s[3]; g.a.copy(first ? to : g.p); g.ya = first ? s[3] : g.yaw; g.t = 0; g.dur = Math.max(0.12, Math.min(gap * 1.1, 2.2, first ? 0.12 : to.distanceTo(g.p) / 1.1 + 0.15));
    if (first) { g.p.copy(to); g.yaw = s[3]; }
  }
  say(uid: string, text: string) { const g = this.all.get(uid); if (!g) return; g.talk.textContent = text.length > 140 ? `${text.slice(0, 139)}…` : text; g.talk.hidden = false; g.hush = performance.now() + 4000 + Math.min(6000, text.length * 60); this.o.changed(); }

  /** True while somebody in sight moves. `me` = head of the visitor. */
  tick(dt: number, camera: THREE.PerspectiveCamera, me: THREE.Vector3, w: number, h: number, hide: boolean): boolean {
    let moving = false; const now = performance.now(); camera.getWorldPosition(this.eye);
    for (const g of this.all.values()) {
      if (g.t < 1) { g.t = Math.min(1, g.t + dt / g.dur); g.p.lerpVectors(g.a, g.b, g.t); g.yaw = g.ya + wrap(g.yb - g.ya) * g.t; moving = true; }
      const k = g.h !== null ? 1 : 0; if (g.k !== k) { g.k = k ? Math.min(1, g.k + dt / 1.1) : Math.max(0, g.k - dt / 0.8); moving = true; }
      if (g.hush && now > g.hush) { g.hush = 0; g.talk.hidden = true; }
      // Two people on the same spot (following the presenter, or just landed there) would see the inside of a head.
      const top = g.k * (g.k * (3 - 2 * g.k)), y = g.p.y + 1.62 - top * 0.42, d = Math.hypot(g.p.x - this.eye.x, g.p.z - this.eye.z), inside = (d < 0.45 && Math.abs(y - this.eye.y) < 0.9) || (Math.hypot(g.p.x - me.x, g.p.z - me.z) < 0.35 && Math.abs(y - me.y) < 0.9), on = g.on && !inside && !hide;
      if (on || g.body.root.visible) { g.body.sit(top, g.yaw, g.h ?? 0.46); if (g.body.pose(g.p, g.yaw, dt)) moving = true; }
      if (g.body.root.visible !== (on && d < 90)) { g.body.root.visible = on && d < 90; moving = true; }
      this.v.set(g.p.x, y + 0.42, g.p.z); const far = this.v.distanceTo(this.eye);
      if (now - g.look > 250) { g.look = now; g.seen = far < 90 && this.o.sees(this.eye, this.v.setY(y)); this.v.setY(y + 0.42); }
      this.v.project(camera); const shown = on && this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.1; if (g.tag.hidden === shown) g.tag.hidden = !shown;
      if (!shown) continue;
      const t = `translate(${(((this.v.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - this.v.y) / 2) * h).toFixed(1)}px)`; if (g.tag.style.transform !== t) g.tag.style.transform = t;
      g.tag.classList.toggle("behind", !g.seen); const m = !g.seen || far > 12 ? ` ${Math.round(far)} m` : ""; if (g.far.textContent !== m) g.far.textContent = m;
    }
    return moving;
  }
  casters(): THREE.Object3D[] { const l: THREE.Object3D[] = []; for (const g of this.all.values()) if (g.body.root.visible) { g.body.root.updateMatrixWorld(true); g.body.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) l.push(o); }); } return l; }
  /** Those in the picture now, for a photograph. */
  posed(): Posed[] { return [...this.all.values()].flatMap((g) => g.body.posed() ?? []); }
  contact(k: number) { for (const g of this.all.values()) g.body.contact(k); }
  /** Seated ones, for the screens in front of them. */
  sitting() { return [...this.all.values()].filter((g) => g.on && g.k > 0.8).map((g) => ({ p: g.p })); }
  /** Somebody at a door: it opens for them here too. */
  at(c: THREE.Vector3, base: number, r: number): THREE.Vector3 | null { for (const g of this.all.values()) if (g.on && Math.abs(g.p.y - base) < 0.8 && Math.hypot(g.p.x - c.x, g.p.z - c.z) < r) return g.p; return null; }
  where() { return [...this.all.values()].filter((g) => g.on).map((g) => ({ uid: g.info.uid, nome: g.info.nome, p: g.p, yaw: g.yaw })); }
  dispose() { this.set([]); this.board.remove(); }
}
