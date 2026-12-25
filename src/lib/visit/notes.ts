// Sketches and measures seen and made during the visit. They are drawn after the picture is finished, over it, so that
// shadows, mirrors and tones do not touch them; one that a wall covers stays out of sight.
import * as THREE from "three";
import type { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { sketchPath, type Basis, type P3, type Sketch } from "../sketch";
import { clickable, insidePoly, pickInside } from "../sketch-pick";
import { buildSketchObjects } from "../sketch-render";
import type { Ground } from "./ground";
import type { Spot } from "./measures";
import type { Block } from "./world";

export interface Tap extends Spot { basis: Basis }
/** What the panel asks for while a tool is in hand. */
export interface Pen { color: string; /** the outline closes on the first point */ loop?: boolean; onSpot: (t: Tap) => void }
interface Mark { sk: Sketch; group: THREE.Group; pts: THREE.Vector3[]; tags: { s: THREE.Sprite; w: number; h: number; /** width in letters' heights */ em: number }[]; seen: number; box: THREE.Sphere }

export class Notes {
  private readonly scene = new THREE.Scene(); private readonly ink = new THREE.Group(); private marks: Mark[] = []; private readonly tex = new Map<string, THREE.Texture>();
  private pen: Pen | null = null; private spots: THREE.Vector3[] = []; private hover: THREE.Vector3 | null = null; private selected: string | null = null; private turn = 0; private asked = 0;
  /** A sketch touched with no tool in hand. */ onPick: ((id: string) => void) | null = null;
  constructor(private readonly o: { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; origin: THREE.Vector3; ground: () => Ground | null; xray: () => boolean; far: () => boolean; redraw: () => void }) { this.scene.add(this.ink); }
  get busy() { return !!this.pen; }
  private own: Sketch[] = []; private extra: Sketch[] = [];
  /** Shown by the guided tour for a moment; they belong to nobody. */
  lend(l: Sketch[]) { if (!l.length && !this.extra.length) return; this.extra = l; this.show(this.own, this.selected); }
  /** The list to draw, in metres from the shared origin. */
  show(own: Sketch[], selected: string | null) {
    this.own = own; const list = [...own, ...this.extra]; this.selected = selected; for (const m of this.marks) this.drop(m); const used = new Set<string>(), r = this.o.renderer.domElement, before = new Map(this.marks.map((m) => [m.sk.id, m.seen]));
    this.marks = list.map((sk) => {
      const { group, tags, keys } = this.make(sk, selected, r.clientWidth, r.clientHeight); for (const k of keys) used.add(k);
      const pts = sketchPath(sk).map((p) => new THREE.Vector3(...p).add(this.o.origin)); this.scene.add(group); return { sk, group, pts, tags, seen: before.get(sk.id) ?? 0, box: new THREE.Sphere().setFromPoints(pts) };
    });
    for (const [k, t] of this.tex) if (!used.has(k)) { t.dispose(); this.tex.delete(k); }
    this.o.redraw();
  }
  private make(sk: Sketch, selected: string | null, w: number, h: number) {
    const group = new THREE.Group(); group.position.copy(this.o.origin); const keys = buildSketchObjects(group, [sk], selected, this.tex, w, h, this.o.redraw);
    const tags: Mark["tags"] = []; group.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) m.toneMapped = false; const s = x as THREE.Sprite; if (s.isSprite && s.material.sizeAttenuation) tags.push({ s, w: s.scale.x, h: s.scale.y, em: (s.userData["em"] as number) || 8 }); }); return { group, tags, keys };
  }
  /** Those on the screen now. */
  get seen(): Sketch[] { return this.marks.filter((m) => m.group.visible).map((m) => m.sk); }
  /** These ones over nothing, as they were seen from a view: `size` = screen where it was, `W` × `H` = picture wanted. */
  async paint(l: Sketch[], v: { p: THREE.Vector3; yaw: number; pitch: number; fov: number; aspect: number }, high: number, W: number, H: number): Promise<HTMLCanvasElement> {
    await Promise.all(l.map(async (sk) => { if (sk.kind !== "image" || !sk.image) return; const k = `${sk.id}:${sk.image.length}`; if ((this.tex.get(k)?.image as HTMLImageElement | undefined)?.width) return; const t = await new THREE.TextureLoader().loadAsync(sk.image).catch(() => null); if (t) { t.colorSpace = THREE.SRGBColorSpace; this.tex.set(k, t); } }));
    const c = new THREE.PerspectiveCamera(v.fov, v.aspect, 0.05, 3000), scene = new THREE.Scene(), size = new THREE.Vector2(high * v.aspect, high), r = this.o.renderer; c.position.copy(v.p); c.rotation.set(v.pitch, v.yaw, 0, "YXZ"); c.updateMatrixWorld();
    const made = l.map((sk) => ({ sk, ...this.make(sk, null, size.x, size.y) })); for (const m of made) { scene.add(m.group); this.fit(m, c, size); }
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), was = r.getRenderTarget(), colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), shadow = r.shadowMap.needsUpdate, px = new Uint8Array(W * H * 4); r.shadowMap.needsUpdate = false;
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, c); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(was); r.setClearColor(colour, alpha); r.shadowMap.needsUpdate = shadow; rt.dispose();
    for (const m of made) this.drop(m); // linear, upside down and multiplied by the alpha: put right
    const el = document.createElement("canvas"); el.width = W; el.height = H; const g = el.getContext("2d")!, out = g.createImageData(W, H), d = out.data, lut = Uint8Array.from({ length: 256 }, (_, i) => { const x = i / 255; return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)); });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, q = px[a + 3]!; if (!q) continue; for (let k = 0; k < 3; k++) d[b + k] = lut[Math.min(255, Math.round((px[a + k]! * 255) / q))]!; d[b + 3] = q; }
    g.putImageData(out, 0, 0); return el;
  }
  private drop(m: Pick<Mark, "group">) { m.group.removeFromParent(); m.group.traverse((x) => { const o = x as THREE.Mesh & THREE.Sprite; if (!o.isSprite) o.geometry?.dispose(); const mt = o.material as (THREE.MeshBasicMaterial & THREE.SpriteMaterial) | undefined; if (mt?.map && !o.userData["keepMap"]) mt.map.dispose(); mt?.dispose(); }); }
  /** Takes a tool (null puts it down). */
  hold(pen: Pen | null) { this.pen = pen; this.spots = []; this.hover = null; this.trace(); }
  /** Points already placed, from the shared origin. */
  place(spots: THREE.Vector3[]) { this.spots = spots.map((p) => p.clone().add(this.o.origin)); this.hover = null; this.trace(); }
  /** A click or tap. True when it was used. */
  tap(e: { clientX: number; clientY: number }): boolean {
    if (this.pen) { const t = this.at(e); if (t) this.pen.onSpot(t); return true; }
    const id = this.pick(e); if (!id || !this.onPick) return false; this.onPick(id); return true;
  }
  /** The mouse goes by with a tool in hand: shows where the point would fall. */
  aim(e: { clientX: number; clientY: number }) {
    if (!this.pen) return; const now = performance.now(); if (now - this.asked < 40) return; this.asked = now; const t = this.at(e); this.hover = t ? t.p.add(this.o.origin) : null; this.trace();
  }
  /** Two points that fall together on the screen. */
  near(a: THREE.Vector3, b: THREE.Vector3) { const r = this.o.renderer.domElement, s = [a, b].map((p) => { const v = p.clone().add(this.o.origin).project(this.o.camera); return [((v.x + 1) / 2) * r.clientWidth, ((1 - v.y) / 2) * r.clientHeight] as const; }); return Math.hypot(s[0]![0] - s[1]![0], s[0]![1] - s[1]![1]) < 16; }
  /** Point of the model under the pointer, with its face and owner. Close to a corner of the model, the corner itself. */
  at(e: { clientX: number; clientY: number }): Tap | null {
    const g = this.o.ground(); if (!g) return null; const c = this.o.camera, r = this.o.renderer.domElement.getBoundingClientRect(); c.updateMatrixWorld();
    const eye = c.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(c).sub(eye).normalize(), far = this.o.far() ? 2000 : 150;
    const inside = new Set<Block["kind"]>(["concrete", "steel", "mep"]), all = g.every.filter((b) => !b.barrier), hit = (this.o.xray() ? g.probe(eye, dir, far, all.filter((b) => inside.has(b.kind))) : null) ?? g.probe(eye, dir, far, all), m = c.matrixWorld.elements, basis: Basis = { right: [m[0]!, m[1]!, m[2]!], up: [m[4]!, m[5]!, m[6]!] };
    if (!hit) return null;
    let p = hit.point, best = 13; for (const v of hit.corners) { const q = v.clone().project(c), d = Math.hypot(((q.x + 1) / 2) * r.width + r.left - e.clientX, ((1 - q.y) / 2) * r.height + r.top - e.clientY); if (d < best) { best = d; p = v; } }
    const n = hit.normal.clone(); if (n.dot(dir) > 0) n.negate(); return { p: p.clone().sub(this.o.origin), n, basis, ...(hit.src ? { src: hit.src } : {}) };
  }
  private pick(e: { clientX: number; clientY: number }): string | null {
    const r = this.o.renderer.domElement.getBoundingClientRect(), scr = (p: THREE.Vector3) => { const v = V.copy(p).project(this.o.camera); return v.z > 1 ? null : ([((v.x + 1) / 2) * r.width + r.left, ((1 - v.y) / 2) * r.height + r.top] as const); }; let best: { id: string; d: number } | null = null;
    for (const { sk, pts, group, tags } of this.marks) {
      if (!group.visible || !clickable(sk, true)) continue; const s = pts.map(scr);
      if (pickInside(sk) && s.every(Boolean) && insidePoly(s as (readonly [number, number])[], e.clientX, e.clientY) && (!best || best.d > 0)) best = { id: sk.id, d: 0 };
      for (const t of tags) { const q = scr(t.s.getWorldPosition(new THREE.Vector3())), k = (t.s.scale.x / (2 * Math.tan((this.o.camera.fov * Math.PI) / 360) * t.s.getWorldPosition(new THREE.Vector3()).distanceTo(this.o.camera.position))) * r.height; if (q && Math.abs(e.clientX - q[0]) < k / 2 && Math.abs(e.clientY - q[1]) < (k * t.s.scale.y) / t.s.scale.x / 2) best = { id: sk.id, d: 0 }; }
      for (let i = 0; i < s.length; i++) { const a = s[i], b = s[i + 1] ?? a; if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / L)) : 0; let d = Math.hypot(e.clientX - (a[0] + t * dx), e.clientY - (a[1] + t * dy)); if (sk.kind === "text" && e.clientX >= a[0] && e.clientX <= a[0] + 160 && e.clientY <= a[1] && e.clientY >= a[1] - 40) d = 0; if (d < 12 && (!best || d < best.d)) best = { id: sk.id, d }; }
    }
    return best?.id ?? null;
  }
  /** Points placed and the way to the pointer. */
  private trace() {
    for (const c of [...this.ink.children]) { c.removeFromParent(); (c as THREE.Mesh).geometry?.dispose(); ((c as THREE.Mesh).material as THREE.Material).dispose(); }
    if (this.pen) {
      const col = this.pen.color, all = this.hover ? [...this.spots, this.hover] : this.spots;
      all.forEach((p, i) => { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: i < this.spots.length ? col : "#ffffff", depthTest: false, toneMapped: false })); s.position.copy(p); s.userData["dot"] = i < this.spots.length ? 0.0055 : 0.004; s.renderOrder = 21; this.ink.add(s); });
      if (all.length > 1) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.pen.loop && all.length > 2 ? [...all, all[0]!] : all), new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, toneMapped: false })); l.renderOrder = 20; this.ink.add(l); }
    }
    this.o.redraw();
  }
  /** Which ones the visitor sees from here. A few are looked at each time. */
  tick(moving: boolean) {
    const g = this.o.ground(), eye = this.o.camera.position, n = this.marks.length; if (!g || !n) return; let changed = false; const free = this.o.xray() || this.o.far(), reach = this.o.far() ? 400 : 60;
    for (let k = 0; k < Math.min(n, moving ? 6 : 2); k++) {
      const m = this.marks[this.turn++ % n]!, away = Math.max(0, m.box.center.distanceTo(eye) - m.box.radius);
      let see = away < reach; if (see && !free && m.sk.id !== this.selected) { see = away < 0.3; for (let i = 0; !see && i < 5; i++) { V.copy(i ? m.pts[Math.floor(((i - 1) * m.pts.length) / 4)]! : m.box.center); see = g.sees(eye, V.lerp(eye, Math.min(0.5, 0.05 / Math.max(0.1, V.distanceTo(eye))))); } }
      if (see !== m.group.visible) { m.group.visible = see; changed = true; }
    }
    if (changed) this.o.redraw();
  }
  draw() {
    if (!this.marks.length && !this.ink.children.length) return; const r = this.o.renderer, c = this.o.camera, size = r.getSize(new THREE.Vector2());
    for (const m of this.marks) if (m.group.visible) this.fit(m, c, size);
    this.print(this.scene, c);
  }
  /** Labels keep a readable size on the screen, and lines their width. */
  private fit(m: Pick<Mark, "tags" | "group">, c: THREE.PerspectiveCamera, size: THREE.Vector2) { const eye = c.position; { for (const t of m.tags) { const d = V.copy(t.s.position).add(this.o.origin).distanceTo(eye), one = (2 * Math.tan((c.fov * Math.PI) / 360) * d) / size.y, k = (t.em * one * Math.max(13, Math.min(18, (t.w / t.em) / one))) / t.w; t.s.scale.set(t.w * k, t.h * k, 1); } m.group.traverse((x) => { const mt = (x as THREE.Mesh).material as LineMaterial | undefined; if (mt?.isLineMaterial) mt.resolution.copy(size); }); } }
  private print(scene: THREE.Scene, c: THREE.PerspectiveCamera) {
    const r = this.o.renderer, eye = c.position; for (const x of this.ink.children) { const k = x.userData["dot"] as number | undefined; if (k) x.scale.setScalar(Math.max(0.006, k * x.position.distanceTo(eye))); }
    const auto = r.autoClear, target = r.getRenderTarget(), shadow = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false; r.setRenderTarget(null); r.render(scene, c); r.setRenderTarget(target); r.autoClear = auto; r.shadowMap.needsUpdate = shadow;
  }
  /** For the tests. */
  get tally() { return this.marks.map((m) => ({ id: m.sk.id, kind: m.sk.kind, seen: m.group.visible })); }
  dispose() { this.hold(null); for (const m of this.marks) this.drop(m); this.marks = []; for (const t of this.tex.values()) t.dispose(); this.tex.clear(); }
}
const V = new THREE.Vector3();
export type { P3 };
