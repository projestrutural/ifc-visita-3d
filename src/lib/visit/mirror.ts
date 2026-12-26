// Mirrors: a picture of what stands in front is taken from behind the glass each time the scene is drawn, and the sun that hits them is sent back.
import * as THREE from "three";
import type { Ground } from "./ground";
import type { Block, World } from "./world";

/** What the mirror material reads: the picture, where it was taken from, and the plane it belongs to. */
export const looking = { mOn: { value: 0 }, mMap: { value: null as THREE.Texture | null }, mAt: { value: new THREE.Matrix4() }, mPlane: { value: new THREE.Vector4(0, 1, 0, 0) } };

interface Pane { n: THREE.Vector3; /** n·p = d */ d: number; area: number; box: THREE.Box3; tris: number[]; seen: number }
const FAR = 400, CODE = 700; // the reflected sun stands 400 m behind the glass

/** The sent-back sun must not light what is behind the glass: its plane travels in two numbers that a sun has no use for (reach and decay). */
export function teachSpot() {
  const c = THREE.ShaderChunk as unknown as Record<string, string>, was = "light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );"; if (!c["lights_pars_begin"]!.includes(was)) return;
  c["lights_pars_begin"] = c["lights_pars_begin"]!.replace(was, `if ( spotLight.distance >= ${CODE}.0 ) { float th = spotLight.distance - ${CODE}.0; vec3 pn = ( viewMatrix * vec4( sin( th ) * cos( spotLight.decay ), cos( th ), sin( th ) * sin( spotLight.decay ), 0.0 ) ).xyz; light.color *= step( 0.03, dot( geometryPosition - ( spotLight.position - spotLight.direction * ${FAR}.0 ), pn ) ); } else ${was}`);
}

export class Mirror {
  private readonly panes: Pane[]; private readonly shot: THREE.WebGLRenderTarget; private readonly eye = new THREE.PerspectiveCamera(); /** same view without the cut at the glass: for the tiles of the city */ readonly wide = new THREE.PerspectiveCamera(); readonly view = new THREE.Frustum();
  private pane: Pane | null = null; private turn = 0; private readonly spot: THREE.SpotLight | null = null; private lit = ""; private sunny = 0;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly world: World, private readonly ground: Ground, private readonly phone: boolean) {
    this.panes = panesOf(world.blocks.filter((b) => b.kind === "mirror"), ground); this.shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 0 : 4 });
    if (!phone && (this.panes[0]?.area ?? 0) > 6) { const s = (this.spot = new THREE.SpotLight(0xffffff, 0, CODE + 1, 0.1, 0, 1)); s.castShadow = true; s.shadow.autoUpdate = false; s.shadow.mapSize.setScalar(2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.04; scene.add(s, s.target); }
  }
  get any() { return this.panes.length > 0; }
  /** Metres from the glass in use to a point in front of it; null when no mirror is in sight. */
  away(p: THREE.Vector3) { return this.pane ? this.pane.box.distanceToPoint(p) : null; }
  /** Finds the mirror in sight and puts the eye behind it. */
  aim(camera: THREE.PerspectiveCamera, view: THREE.Frustum, dt: number): boolean {
    const c = camera.position; let best: Pane | null = null, score = 0;
    for (const p of this.panes) {
      const h = p.n.dot(c) - p.d; if (h < 0.05 || !view.intersectsBox(p.box)) { p.seen = Math.min(p.seen, 0.3); continue; }
      p.seen -= dt; if (p.seen < 0.7) for (let k = 0; k < 3; k++) { spotOn(p, A).addScaledVector(p.n, 0.06); if (this.ground.sees(c, A)) { p.seen = 2.5; break; } }
      const s = p.seen > 0 ? p.area / Math.max(1, p.box.distanceToPoint(c)) ** 2 : 0; if (s > score) { score = s; best = p; }
    }
    this.pane = best; if (!best) { looking.mOn.value = 0; return false; }
    const { n, d } = best, e = this.eye, flip = (v: THREE.Vector3) => v.addScaledVector(n, -2 * (n.dot(v) - d)), turn = (v: THREE.Vector3) => v.reflect(n);
    e.position.copy(c); flip(e.position); camera.getWorldDirection(A); turn(A); e.up.set(0, 1, 0).applyQuaternion(camera.quaternion); turn(e.up); e.lookAt(A.add(e.position)); e.far = camera.far; e.near = camera.near; e.updateMatrixWorld();
    e.projectionMatrix.copy(camera.projectionMatrix); e.projectionMatrix.elements[8]! *= -1; e.projectionMatrixInverse.copy(e.projectionMatrix).invert(); const w = this.wide; w.position.copy(e.position); w.quaternion.copy(e.quaternion); w.fov = camera.fov; w.aspect = camera.aspect; w.near = camera.near; w.far = camera.far; w.updateProjectionMatrix(); w.updateMatrixWorld();
    this.view.setFromProjectionMatrix(M.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse)); return true;
  }
  /** The eye of the last picture. */
  private readonly was = { p: null as Pane | null, at: new THREE.Vector3(), q: new THREE.Quaternion() };
  /** Part of the screen that the glass takes, −1 to 1: only that is drawn. */
  private patch(p: Pane): [number, number, number, number] {
    const e = this.eye, b = p.box, v = new THREE.Vector4(); let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z, 1).applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix); if (v.w < 0.05) return [-1, 1, -1, 1]; const x = v.x / v.w, y = v.y / v.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const side = (a: number, b: number): [number, number] => { a = Math.max(-1, a - 0.03); b = Math.min(1, b + 0.03); return b - a < 0.04 ? [-1, 1] : [a, b]; }; return [...side(x0, x1), ...side(y0, y1)];
  }
  /** Takes the picture. `level`: 2 = best. `add`: only seen in the mirror (the visitor). While the visitor moves it is taken in every frame, or the reflection would trail behind the glass;
   *  slower computers draw it smaller meanwhile, and sharp again when he stops. */
  take(level: number, add: THREE.Object3D | null) {
    const p = this.pane; if (!p) return; const r = this.renderer, e = this.eye, w = this.was, still = !!looking.mOn.value && w.p === p && w.at.distanceToSquared(e.position) < 1e-8 && Math.abs(w.q.dot(e.quaternion)) > 1 - 1e-9;
    if (level < 2 && still && this.turn++ % 2) return; // only people move: every other picture
    w.p = p; w.at.copy(e.position); w.q.copy(e.quaternion); const [x0, x1, y0, y1] = this.patch(p), part = level === 2 || still ? 1 : level === 1 ? 0.75 : 0.6;
    const size = r.getDrawingBufferSize(new THREE.Vector2()), k = level === 2 ? 0.85 : 0.75, W = Math.max(4, Math.round(size.x * k)), H = Math.max(4, Math.round(size.y * k)); if (this.shot.width !== W || this.shot.height !== H) this.shot.setSize(W, H);
    const vw = Math.max(4, Math.min(W, Math.ceil((W * part * (x1 - x0)) / 2))), vh = Math.max(4, Math.min(H, Math.ceil((H * part * (y1 - y0)) / 2))), sx = vw / W / 2, sy = vh / H / 2; this.shot.viewport.set(0, 0, vw, vh); this.shot.scissor.set(0, 0, vw, vh); this.shot.scissorTest = true;
    const cx = 2 / (x1 - x0), cy = 2 / (y1 - y0); e.projectionMatrix.premultiply(M.set(cx, 0, 0, (-cx * (x0 + x1)) / 2, 0, cy, 0, (-cy * (y0 + y1)) / 2, 0, 0, 1, 0, 0, 0, 0, 1));
    looking.mAt.value.set(sx, 0, 0, sx, 0, sy, 0, sy, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse); looking.mPlane.value.set(p.n.x, p.n.y, p.n.z, -p.d); looking.mMap.value = this.shot.texture;
    // Nothing between that eye and the glass is drawn (Lengyel's oblique near plane).
    const plane = new THREE.Plane(p.n.clone(), -p.d - 0.03).applyMatrix4(e.matrixWorldInverse), c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), m = e.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + m[8]!) / m[0]!, (Math.sign(c.y) + m[9]!) / m[5]!, -1, (1 + m[10]!) / m[14]!);
    c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const back: [THREE.Object3D, boolean][] = [], put = (o: THREE.Object3D, on: boolean) => { if (o.visible !== on) { back.push([o, o.visible]); o.visible = on; } };
    for (const b of this.world.blocks) { if (b.kind === "mirror") put(b.mesh, false); else if (!b.barrier && !b.tiny && (b.kind === "frame" || b.kind === "glass" || b.kind === "rail") && front(b.box, p) > 0.1) put(b.mesh, true); if (part < 1 && !r.shadowMap.needsUpdate && b.mesh.visible && b.box.getSize(A).length() < 0.02 * b.box.distanceToPoint(e.position)) put(b.mesh, false); } // hidden because walls cover them from the visitor, not from the mirror
    if (add) put(add, true); const was = r.getRenderTarget(), clear = r.autoClear; r.autoClear = true; r.setRenderTarget(this.shot); r.render(this.scene, e); r.setRenderTarget(was); r.autoClear = clear; for (const [o, on] of back) o.visible = on; looking.mOn.value = 1;
  }
  /** The patch of sun thrown on the ground and on what stands in front. Worked out once for each position of the sun. */
  shine(sun: THREE.Vector3, light: THREE.DirectionalLight) {
    const s = this.spot, p = this.panes.find((x) => x.n.dot(sun) > 0.04 && x.area > 6) ?? this.panes[0]; if (!s || !p) return; s.color.copy(light.color); const key = sun.toArray().map((v) => v.toFixed(3)).join(), dot = sun.dot(p.n), on = dot > 0.04;
    s.intensity = on ? light.intensity * 0.85 : 0; if (key === this.lit) return; this.lit = key; if (!on) return;
    const c = p.box.getCenter(new THREE.Vector3()), R = p.box.getSize(A).length() / 2 + 0.5, go = sun.clone().negate().addScaledVector(p.n, 2 * dot);
    s.position.copy(c).addScaledVector(go, -FAR); s.target.position.copy(c); s.angle = Math.atan(R / FAR); s.distance = CODE + Math.acos(Math.max(-1, Math.min(1, p.n.y))); s.decay = Math.atan2(p.n.z, p.n.x); if (s.decay <= 0) s.decay += Math.PI * 2; s.shadow.camera.near = Math.max(1, FAR - R * 1.6); s.updateMatrixWorld(); s.target.updateMatrixWorld();
    // Cast by a screen on the glass, open where a piece of mirror gets the sun, and by what stands wholly in front.
    const screen = new THREE.Mesh(this.screen(p, c, sun, R), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); screen.castShadow = true; screen.frustumCulled = false; this.scene.add(screen); screen.updateMatrixWorld();
    const mine = new Map(this.world.blocks.map((b) => [b.mesh as THREE.Object3D, b])), off: THREE.Object3D[] = []; this.scene.traverse((o) => { if (!(o as THREE.Mesh).isMesh || !o.castShadow || o === screen) return; const b = mine.get(o); if (!b || front(b.box, p, true) < 0) { off.push(o); o.castShadow = false; } });
    const r = this.renderer, need = r.shadowMap.needsUpdate, far = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02), dirs: THREE.DirectionalLight[] = []; far.position.set(0, 9000, 0); far.updateMatrixWorld(); this.scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) { dirs.push(o as THREE.DirectionalLight); (o as THREE.DirectionalLight).shadow.autoUpdate = false; } });
    const tiny = new THREE.WebGLRenderTarget(1, 1), was = r.getRenderTarget(); s.shadow.needsUpdate = true; r.shadowMap.needsUpdate = true; r.setRenderTarget(tiny); r.render(this.scene, far); r.setRenderTarget(was); tiny.dispose();
    r.shadowMap.needsUpdate = need; for (const d of dirs) d.shadow.autoUpdate = true; for (const o of off) o.castShadow = true; screen.removeFromParent(); screen.geometry.dispose(); screen.material.dispose();
  }
  private screen(p: Pane, c: THREE.Vector3, sun: THREE.Vector3, R: number): THREE.BufferGeometry {
    const u = Math.abs(p.n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(p.n.z, 0, -p.n.x).normalize(), v = p.n.clone().cross(u).normalize(), T: number[] = [], P = p.tris; for (let i = 0; i < P.length; i += 3) { A.set(P[i]! - c.x, P[i + 1]! - c.y, P[i + 2]! - c.z); T.push(A.dot(u), A.dot(v)); }
    const lines = (k: 0 | 1) => { for (let step = 0.01; ; step *= 2) { const l = [...new Set(T.filter((_, i) => i % 2 === k).map((x) => Math.round(x / step)))].sort((a, b) => a - b).map((x) => x * step); if (l.length <= 160) return l; } }, U = lines(0), V = lines(1), nu = U.length - 1, nv = V.length - 1, open = new Uint8Array(nu * nv), at = (l: number[], x: number) => { let a = 0, b = l.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (l[m]! <= x) a = m; else b = m; } return a; };
    for (let i = 0; i < T.length; i += 6) { const [ax, ay, bx, by, cx, cy] = T.slice(i, i + 6) as [number, number, number, number, number, number], side = (px: number, py: number, qx: number, qy: number, x: number, y: number) => (qx - px) * (y - py) - (qy - py) * (x - px); for (let a = at(U, Math.min(ax, bx, cx)); a < nu && U[a]! < Math.max(ax, bx, cx); a++) for (let b = at(V, Math.min(ay, by, cy)); b < nv && V[b]! < Math.max(ay, by, cy); b++) { const x = (U[a]! + U[a + 1]!) / 2, y = (V[b]! + V[b + 1]!) / 2, e = side(ax, ay, bx, by, x, y), f = side(bx, by, cx, cy, x, y), g = side(cx, cy, ax, ay, x, y); if ((e >= 0 && f >= 0 && g >= 0) || (e <= 0 && f <= 0 && g <= 0)) open[b * nu + a] = 1; } }
    const pos: number[] = [], quad = (x0: number, y0: number, x1: number, y1: number) => { const k = (x: number, y: number) => { A.copy(c).addScaledVector(u, x).addScaledVector(v, y); pos.push(A.x, A.y, A.z); }; k(x0, y0); k(x1, y0); k(x1, y1); k(x0, y0); k(x1, y1); k(x0, y1); }; let rays = 0;
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const i = b * nu + a, big = (U[a + 1]! - U[a]!) * (V[b + 1]! - V[b]!) > 0.02;
      if (open[i] && big && rays < 1500) { rays++; const o = c.clone().addScaledVector(u, (U[a]! + U[a + 1]!) / 2).addScaledVector(v, (V[b]! + V[b + 1]!) / 2).addScaledVector(p.n, 0.12); if (!this.ground.sees(o, o.clone().addScaledVector(sun, 250))) open[i] = 0; }
      if (!open[i]) quad(U[a]!, V[b]!, U[a + 1]!, V[b + 1]!);
    }
    this.sunny = open.reduce((s, o, i) => s + (o ? (U[(i % nu) + 1]! - U[i % nu]!) * (V[Math.floor(i / nu) + 1]! - V[Math.floor(i / nu)]!) : 0), 0);
    const W = R * 40, x0 = U[0]!, x1 = U[nu]!, y0 = V[0]!, y1 = V[nv]!; quad(-W, -W, W, y0); quad(-W, y1, W, W); quad(-W, y0, x0, y1); quad(x1, y0, W, y1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  /** For the tests. */
  get tally() { return { panes: this.panes.map((p) => ({ n: p.n.toArray().map((x) => +x.toFixed(2)), area: Math.round(p.area) })), on: looking.mOn.value, sun: this.spot?.intensity ?? null, sunny: Math.round(this.sunny) }; }
  dispose() { looking.mOn.value = 0; looking.mMap.value = null; this.shot.dispose(); if (this.spot) { this.spot.target.removeFromParent(); this.spot.removeFromParent(); this.spot.dispose(); } }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
/** Farthest a box reaches in front of the glass, or its rearmost point. */
const front = (b: THREE.Box3, p: Pane, rear = false) => { const pick = (n: number, lo: number, hi: number) => ((n > 0) !== rear ? hi : lo); return p.n.x * pick(p.n.x, b.min.x, b.max.x) + p.n.y * pick(p.n.y, b.min.y, b.max.y) + p.n.z * pick(p.n.z, b.min.z, b.max.z) - p.d; };
const spotOn = (p: Pane, out: THREE.Vector3) => { const i = Math.floor(Math.random() * (p.tris.length / 9)) * 9, T = p.tris; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const at = (k: number) => T[i + k]! + (T[i + 3 + k]! - T[i + k]!) * u + (T[i + 6 + k]! - T[i + k]!) * v; return out.set(at(0), at(1), at(2)); };

/** Pieces close together on the same plane make one mirror. Both faces of the glass count, unless one of them is against a wall. */
function panesOf(blocks: Block[], g: Ground): Pane[] {
  const l: Pane[] = [];
  for (const b of blocks) {
    const P = b.geometry.getAttribute("position"), N = b.geometry.getAttribute("normal"), I = b.geometry.index!.array;
    for (let i = 0; i < I.length; i += 3) {
      A.fromBufferAttribute(P, I[i]!); B.fromBufferAttribute(P, I[i + 1]!); C.fromBufferAttribute(P, I[i + 2]!); const n = B.clone().sub(A).cross(M3.copy(C).sub(A)), area = n.length() / 2; if (area < 0.01) continue; n.divideScalar(area * 2); if (n.x * N.getX(I[i]!) + n.y * N.getY(I[i]!) + n.z * N.getZ(I[i]!) < 0) n.negate();
      const d = n.dot(A); let p = l.find((x) => x.n.dot(n) > 0.9999 && Math.abs(x.d - d) < 0.04 && (x.box.distanceToPoint(A) < 1.5 || x.box.distanceToPoint(B) < 1.5 || x.box.distanceToPoint(C) < 1.5)); if (!p) l.push((p = { n, d, area: 0, box: new THREE.Box3(), tris: [], seen: 0 }));
      p.area += area; for (const v of [A, B, C]) { p.box.expandByPoint(v); p.tris.push(v.x, v.y, v.z); }
    }
  }
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const p = l[i]!, q = l[j]!; if (p.n.dot(q.n) > 0.9999 && Math.abs(p.d - q.d) < 0.04 && near(p.box, q.box) < 1.5) { p.area += q.area; p.box.union(q.box); for (const v of q.tris) p.tris.push(v); l.splice(j, 1); j = i; } } // pieces that came in any order
  const big = l.filter((p) => p.area > 0.12).sort((a, b) => b.area - a.area).slice(0, 1500), rays = big.length > 120 ? 4 : 12, out: Pane[] = [], room = (p: Pane) => { let s = 0; for (let k = 0; k < rays; k++) s += (12 / rays) * (g.cast(spotOn(p, new THREE.Vector3()).addScaledVector(p.n, 0.15), p.n, 40)?.distance ?? 40); return s; };
  for (const p of big) { if (out.includes(p)) continue; const o = big.find((q) => q !== p && q.n.dot(p.n) < -0.9999 && Math.abs(q.d + p.d) < 0.2 && q.box.intersectsBox(p.box.clone().expandByScalar(0.2))); if (!o || room(p) >= Math.min(18, room(o))) out.push(p); }
  return out;
}
const M3 = new THREE.Vector3();
const near = (a: THREE.Box3, b: THREE.Box3) => Math.hypot(Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x), Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y), Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z));
