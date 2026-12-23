// Lifts: landing doors standing one above the other make a shaft; the visit puts a cabin of its own in it.
import * as THREE from "three";
import type { Ground } from "./ground";
import type { Door, World } from "./world";

export interface LiftStop { door: Door; name: string; /** floor of the landing */ y: number }
export interface Lift { stops: LiftStop[]; /** from the landing into the shaft */ into: THREE.Vector3; along: THREE.Vector3; /** centre of the opening on plan */ x: number; z: number; depth: number; left: number; right: number; open: number; tall: number }

export function findLifts(w: World, g: Ground): Lift[] {
  const groups: Door[][] = [];
  for (const d of w.doors) {
    if (!d.lift) continue;
    const q = groups.find((l) => { const o = l[0]!, dx = d.center.x - o.center.x, dz = d.center.z - o.center.z; return Math.abs(d.normal.dot(o.normal)) > 0.9 && Math.abs(dx * o.along.x + dz * o.along.z) < 0.5 && Math.abs(dx * o.normal.x + dz * o.normal.z) < 0.6 && l.every((e) => Math.abs(e.base - d.base) > 1.8); });
    if (q) q.push(d); else groups.push([d]);
  }
  const out: Lift[] = [];
  for (const l of groups) {
    if (l.length < 2) continue;
    l.sort((a, b) => a.base - b.base);
    const o = l[0]!, n = o.normal, a = o.along, at = (d: Door, s: number, away: number, up: number) => d.center.clone().addScaledVector(n, s * away).setY(d.base + up), far = (p: THREE.Vector3, v: THREE.Vector3, max: number) => g.cast(p, v, max)?.distance ?? max;
    // The shaft is the side without a floor, and the narrow one; the landing leads somewhere.
    const shaft = (s: number) => { let k = 0; for (const d of l) { const p = at(d, s, 0.9, 1.1), dir = n.clone().multiplyScalar(s); if (g.height(p.x, d.base + 0.05, p.z, 0.6) === null) k += 3; if (far(p, dir, 4) < 2.6) k++; if (far(p, a, 4) + far(p, a.clone().negate(), 4) < 3.4) k++; } return k; };
    const s = shaft(1) >= shaft(-1) ? 1 : -1, into = n.clone().multiplyScalar(s), side = new THREE.Vector3(into.z, 0, -into.x), back = side.clone().negate(), half = Math.min(o.width / 2 - 0.06, 0.7);
    let depth = 2.1, left = 1.05, right = 1.05;
    for (const d of l) for (const h of [0.5, 1.5]) { const p = at(d, s, 0.4, h), q = at(d, s, 0.8, h); depth = Math.min(depth, far(p, into, 3) + 0.4 - 0.06); right = Math.min(right, far(q, side, 2) - 0.05); left = Math.min(left, far(q, back, 2) - 0.05); }
    depth = Math.max(depth, 1.25); left = Math.max(left, half + 0.04); right = Math.max(right, half + 0.04);
    const stops = l.map((d) => { const p = at(d, -s, 0.9, 0); let name = "", e = Infinity; for (const t of w.storeys) if (Math.abs(t.y - d.base) < e) { e = Math.abs(t.y - d.base); name = t.name; } return { door: d, name: e < 1.5 ? name : `Nível ${(d.base - w.groundY).toFixed(2).replace(".", ",")}`, y: g.height(p.x, d.base + 0.05, p.z, 0.6) ?? d.base }; });
    out.push({ stops, into, along: side, x: o.center.x, z: o.center.z, depth, left, right, open: half, tall: Math.min(2.2, ...l.map((d) => d.tall ?? 2.1)) });
  }
  return out;
}

/** Steel cabin with light, handrail, floor display and doors that follow those of the landing. Its origin is the middle of the sill. */
export class Cabin {
  readonly root = new THREE.Group();
  private readonly doors: THREE.Mesh[] = []; private readonly pen: CanvasRenderingContext2D; private readonly screen: THREE.CanvasTexture; private shown = "";
  constructor(readonly lift: Lift) {
    const l = lift, H = Math.max(2.3, l.tall + 0.15), W = l.left + l.right, mid = (l.right - l.left) / 2, F = 0.2, D = l.depth - F, t = 0.03; // F: from the landing door to the front of the cabin
    const mat = (color: string, metalness: number, roughness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
    const steel = mat("#b9bec2", 0.55, 0.42), dark = mat("#6d7378", 0.6, 0.4), floor = mat("#3a3d41", 0.1, 0.7), white = mat("#f4f4f1", 0, 0.8, { emissive: "#ffffff", emissiveIntensity: 0.28 }), lamp = mat("#ffffff", 0, 1, { emissive: "#fffaf0", emissiveIntensity: 1.6 }), panel = mat("#d9dcde", 0.7, 0.28);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; this.root.add(o); return o; };
    // Local axes: x = along the door, z = into the shaft.
    box(W, 0.04, l.depth + 0.12, mid, -0.018, l.depth / 2 - 0.06, floor); box(W, 0.04, D, mid, H + 0.02, F + D / 2, white);
    box(W, H, t, mid, H / 2, l.depth, steel); box(t, H, D, -l.left, H / 2, F + D / 2, steel); box(t, H, D, l.right, H / 2, F + D / 2, steel);
    for (const [a, b] of [[-l.left, -l.open], [l.open, l.right]] as const) if (b - a > 0.005) box(b - a, H, 0.05, (a + b) / 2, H / 2, F, steel);
    box(l.open * 2, H - l.tall, 0.05, 0, (H + l.tall) / 2, F, steel);
    for (const s of [-1, 1]) box(0.02, l.tall, F, s * (l.open + 0.01), l.tall / 2, F / 2, dark); box(l.open * 2, 0.02, F, 0, l.tall + 0.01, F / 2, dark);
    for (const x of [-0.25, 0.25]) box(0.12, 0.012, D * 0.7, mid + x * W, H - 0.004, F + D / 2, lamp);
    box(W - 0.1, 0.12, 0.012, mid, 0.06, l.depth - 0.02, dark); for (const x of [-l.left, l.right]) box(0.012, 0.12, D - 0.06, x + (x < 0 ? 0.02 : -0.02), 0.06, F + D / 2, dark);
    box(W * 0.8, 1.15, 0.006, mid, 1.5, l.depth - 0.019, mat("#cfd6da", 0.95, 0.06)); // mirror
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, W - 0.16, 12).rotateZ(Math.PI / 2), panel); rail.position.set(mid, 0.9, l.depth - 0.07); this.root.add(rail);
    // Control panel on the right hand of who looks at the door from inside.
    const px = -l.left + 0.022; box(0.012, 1.0, 0.2, px, 1.25, F + 0.28, panel); l.stops.forEach((_, i) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16).rotateZ(Math.PI / 2), lamp); b.position.set(px + 0.01, 0.98 + i * Math.min(0.075, 0.6 / l.stops.length), F + 0.28); this.root.add(b); });
    for (const s of [-1, 1]) { const o = box(l.open, l.tall, 0.022, (s * l.open) / 2, l.tall / 2, F - 0.045, steel); this.doors.push(o); }
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 128; this.pen = cv.getContext("2d", { willReadFrequently: true })!; this.screen = new THREE.CanvasTexture(cv); this.screen.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.11), new THREE.MeshBasicMaterial({ map: this.screen, toneMapped: false })); sc.position.set(0, Math.min(H - 0.07, l.tall + 0.075), F + 0.03); this.root.add(sc);
    this.root.position.set(l.x, 0, l.z); this.root.rotation.y = Math.atan2(l.into.x, l.into.z); this.root.visible = false;
  }
  set(y: number, open: number, text: string, way: -1 | 0 | 1) {
    this.root.position.y = y + 0.004; const o = this.lift.open;
    this.doors.forEach((d, i) => { const s = i ? 1 : -1, w = Math.max(0.03, 1 - open); d.scale.x = w; d.position.x = s * (o - (o * w) / 2); }); // telescopic: they fold beside the opening
    const k = `${text}|${way}`; if (k === this.shown) return; this.shown = k;
    const g = this.pen; g.fillStyle = "#0b0d10"; g.fillRect(0, 0, 512, 128); g.fillStyle = "#ff9a3c"; g.textAlign = "center"; g.textBaseline = "middle";
    let size = 68; do { g.font = `600 ${size}px system-ui, sans-serif`; size -= 4; } while (g.measureText(text).width > (way ? 380 : 480) && size > 24); g.fillText(text, way ? 296 : 256, 68);
    if (way) { g.beginPath(); const u = way > 0; g.moveTo(56, u ? 30 : 98); g.lineTo(92, u ? 90 : 38); g.lineTo(20, u ? 90 : 38); g.closePath(); g.fill(); }
    this.screen.needsUpdate = true;
  }
  dispose() { this.screen.dispose(); this.root.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); this.root.removeFromParent(); }
}
/** Names written by some templates carry a code that means nothing to a visitor. */
export const plain = (name: string) => name.replace(/[_ -]+N[AO]$/i, "").trim() || name;
