// The section box of the guided tour, seen from the air: first a level cut comes down through the storeys, one at a time, as open plans;
// then an upright cut goes into the building and shows it in section. Amber lines draw the box, as in IFC Merger.
import * as THREE from "three";
import type { World } from "./world";

export const NONE = 1e9;
interface Key { t: number; /** height of the level cut */ top: number; /** how far the upright cut has gone in, 0 to 1 */ side: number; say: string }
const ease = (k: number) => k * k * (3 - 2 * k), UNIT = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
export class Section {
  readonly root = new THREE.Group(); private readonly keys: Key[] = []; private t = 0; /** seconds it takes */ readonly dur: number; say = "";
  private readonly u: THREE.Vector3; private readonly lo = [1e9, 1e9, 1e9]; private readonly hi = [-1e9, -1e9, -1e9]; private readonly line = new THREE.LineSegments(UNIT, new THREE.LineBasicMaterial({ color: "#f59e0b", transparent: true, depthTest: false, opacity: 0.9 })); private n: THREE.Vector3 | null = null; private axis = 0; private sign = 1;
  /** `uT` and `uS` of the finishes; `body` = main building; `face` = where the camera will be when the upright cut goes in. */
  constructor(w: World, body: THREE.Box3, private readonly uT: { value: number }, private readonly uS: { value: THREE.Vector4 }, floors: { name: string; y: number }[], private readonly face: () => THREE.Vector3) {
    const a = w.bearing, u = (this.u = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))), v = new THREE.Vector3(-u.z, 0, u.x), q = new THREE.Vector3(), room = body.clone().expandByScalar(1.5);
    for (const b of w.blocks) {
      if (b.barrier || b.kind === "site" || b.kind === "mep" || !b.box.intersectsBox(room)) continue; const p = b.geometry.getAttribute("position"), s = Math.max(1, Math.floor(p.count / 400));
      for (let i = 0; i < p.count; i += s) { q.fromBufferAttribute(p as THREE.BufferAttribute, i); if (!room.containsPoint(q)) continue; for (const [k, x] of [q.dot(u), q.y, q.dot(v)].entries()) { if (x < this.lo[k]!) this.lo[k] = x; if (x > this.hi[k]!) this.hi[k] = x; } }
    }
    this.lo[1] = Math.max(this.lo[1]!, w.groundY); const full = this.hi[1]! + 0.3, l = floors.filter((f) => f.y > w.groundY - 0.8 && f.y + 1.5 < full).sort((x, y) => y.y - x.y), step = Math.max(1, Math.ceil(l.length / 4)), pick = l.filter((_, i) => i % step === 0 || i === l.length - 1);
    let t = 1.8; this.keys.push({ t: 0, top: full, side: 0, say: "Caixa de corte" }, { t, top: full, side: 0, say: "Caixa de corte" });
    for (const f of pick) { t += 2.6; this.keys.push({ t, top: f.y + 1.6, side: 0, say: `Caixa de corte · ${f.name}` }); t += 3.4; this.keys.push({ t, top: f.y + 1.6, side: 0, say: `Caixa de corte · ${f.name}` }); }
    t += 2.4; this.keys.push({ t, top: full, side: 0, say: "Caixa de corte · corte vertical" }); t += 5; this.keys.push({ t, top: full, side: 1, say: "Caixa de corte · corte vertical" }); t += 6; this.keys.push({ t, top: full, side: 1, say: "Caixa de corte · corte vertical" }); t += 2.6; this.keys.push({ t, top: full, side: 0, say: "Caixa de corte" }); t += 0.6; this.keys.push({ t, top: full, side: 0, say: "Caixa de corte" });
    this.dur = t; this.line.renderOrder = 9; this.line.userData["noAO"] = true; this.root.add(this.line); this.line.rotation.y = -a; this.tick(0);
  }
  /** A level cut that is standing still: a good picture. Its height, or null. */
  get still(): number | null { const i = this.keys.findIndex((k) => k.t > this.t), a = this.keys[i - 1], b = this.keys[i]; return a && b && a.top === b.top && a.side === 0 && b.side === 0 && this.uT.value < NONE && this.t - a.t > 1.2 ? this.uT.value : null; }
  tick(dt: number) {
    this.t += dt; let i = this.keys.findIndex((k) => k.t > this.t); if (i < 0) i = this.keys.length - 1; const a = this.keys[Math.max(0, i - 1)]!, b = this.keys[i]!, k = ease(Math.min(1, Math.max(0, (this.t - a.t) / Math.max(1e-3, b.t - a.t)))), top = a.top + (b.top - a.top) * k, side = a.side + (b.side - a.side) * k, full = this.hi[1]! + 0.3; this.say = b.say;
    this.uT.value = top >= full - 1e-3 ? NONE : top; const lo = [this.lo[0]! - 0.3, this.lo[1]!, this.lo[2]! - 0.3], hi = [this.hi[0]! + 0.3, top, this.hi[2]! + 0.3];
    if (side > 0) {
      if (!this.n) { const f = this.face(), v = new THREE.Vector3(-this.u.z, 0, this.u.x), c = this.root.localToWorld(new THREE.Vector3()), d = f.sub(c), mid = this.u.clone().multiplyScalar((lo[0]! + hi[0]!) / 2).addScaledVector(v, (lo[2]! + hi[2]!) / 2); d.sub(mid).setY(0).normalize(); const x = d.dot(this.u), z = d.dot(v); this.axis = Math.abs(x) > Math.abs(z) ? 0 : 2; this.sign = Math.sign(this.axis ? z : x) || 1; this.n = (this.axis ? v : this.u).clone().multiplyScalar(this.sign); }
      const j = this.axis, w = hi[j]! - lo[j]!, cut = side * w * 0.5; if (this.sign > 0) hi[j] = hi[j]! - cut; else lo[j] = lo[j]! + cut; this.uS.value.set(this.n.x, this.lo[1]! + 0.12, this.n.z, this.sign > 0 ? hi[j]! : -lo[j]!);
    } else { this.uS.value.set(0, 0, 0, NONE); this.n = null; }
    const v = new THREE.Vector3(-this.u.z, 0, this.u.x); this.line.scale.set(hi[0]! - lo[0]!, Math.max(0.01, hi[1]! - lo[1]!), hi[2]! - lo[2]!); this.line.position.copy(this.u).multiplyScalar((lo[0]! + hi[0]!) / 2).addScaledVector(v, (lo[2]! + hi[2]!) / 2).setY((lo[1]! + hi[1]!) / 2);
  }
  dispose() { this.uT.value = NONE; this.uS.value.set(0, 0, 0, NONE); this.root.removeFromParent(); (this.line.material as THREE.Material).dispose(); }
}
