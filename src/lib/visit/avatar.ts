// The visitor seen from behind: people with recorded human movement, from the Microsoft Rocketbox library (MIT, Copyright (c) 2020 Microsoft).
// Each person is a file with mesh, skeleton and pictures; the recordings of men and women are two more. Only what is chosen is loaded.
import * as THREE from "three";
import { personOf } from "./people";

type Off = Record<string, [number, number, string]>;
interface Body { mats: string[]; groups: [number, number, number][]; bones: { n: string; p: number; t: number[]; q: number[]; s: number[] }[]; off: Off }
type Gait = "idle" | "walk" | "run";
interface Moves { names: string[]; hip: number; clips: Record<Gait, { fps: number; n: number; d: number[] }>; off: Off }
const ARR = { Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array } as const;
const urls = import.meta.glob("./people/*.bin", { query: "?url", import: "default", eager: true }) as Record<string, string>;
export type PeopleFile = (name: string) => Promise<ArrayBuffer>;
const fromSite: PeopleFile = async (name) => { const r = await fetch(urls[`./people/${name}`]!); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); };
function unpack<H extends { off: Off }>(raw: ArrayBuffer) {
  const len = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))) as H, base = 4 + len;
  return { h, get: <A>(k: string) => { const [at, n, t] = h.off[k]!; return new ARR[t as keyof typeof ARR](raw, base + at, n) as unknown as A; } };
}

export class Avatar {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group(); private mixer: THREE.AnimationMixer | null = null; private acts: Record<"idle" | "walk" | "run", THREE.AnimationAction> | null = null; private pace = { walk: 2, run: 3 };
  private head: THREE.Bone | null = null; private look = 0;
  private readonly disc: THREE.Mesh; private v = 0; private heading: number | null = null; private readonly at = new THREE.Vector3(1e9, 0, 0); private dead = false;
  private mesh: THREE.SkinnedMesh | null = null; private want = ""; /** who is on screen */ who = ""; private readonly moves = new Map<string, Promise<ArrayBuffer>>();

  constructor(private readonly ready_: () => void, private readonly file: PeopleFile = fromSite) {
    this.body.scale.setScalar(0.0096); this.body.rotation.y = Math.PI; this.root.add(this.body); // centimetres, facing the other way; 1.76 m with the helmet
    const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d")!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,.5)"); gr.addColorStop(0.55, "rgba(0,0,0,.22)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    // Soft contact shadow: the sun's own shadows are only redrawn from time to time.
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); this.disc.position.y = 0.012; this.disc.userData["noAO"] = true; this.root.add(this.disc);
    this.root.visible = false;
  }

  /** Changes the person; the one before stays until the new one is ready. False when it could not be loaded. */
  async wear(id: string): Promise<boolean> {
    if (this.want === id) return true;
    const p = personOf(id); this.want = p.id;
    try {
      let m = this.moves.get(p.moves); if (!m) { this.moves.set(p.moves, (m = this.file(`moves_${p.moves}.bin`))); m.catch(() => this.moves.delete(p.moves)); }
      const [body, moves] = await Promise.all([this.file(`${p.id}.bin`), m]); if (this.dead || this.want !== p.id) return true;
      await this.build(p.id, unpack<Body>(body), unpack<Moves>(moves)); return true;
    } catch (e) { console.warn("person", e); if (this.want === p.id) this.want = this.who; return false; }
  }

  private async build(id: string, { h, get }: { h: Body; get: <A>(k: string) => A }, mv: { h: Moves; get: <A>(k: string) => A }) {
    const pic = async (k: string, srgb: boolean) => { const t = new THREE.Texture(await createImageBitmap(new Blob([get<Uint8Array<ArrayBuffer>>(k)], { type: "image/webp" }), { imageOrientation: "flipY", premultiplyAlpha: "none" })); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const mats = await Promise.all(h.mats.map(async (name, i) => {
      const [map, normalMap] = await Promise.all([pic(`c${i}`, true), h.off[`n${i}`] ? pic(`n${i}`, false) : null]);
      const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: name === "helmet" ? 0.34 : name === "head" ? 0.62 : 0.86 });
      if (name === "opacity") { m.alphaTest = 0.22; m.roughness = 1; m.envMapIntensity = 0.5; m.side = THREE.DoubleSide; } // hair, lashes, collars
      return m;
    }));
    if (this.dead || this.want !== id) { for (const m of mats) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } return; }
    this.strip();
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(get<Float32Array>("pos"), 3)); geo.setAttribute("normal", new THREE.BufferAttribute(get<Int8Array>("nor"), 3, true)); geo.setAttribute("uv", new THREE.BufferAttribute(get<Float32Array>("uv"), 2));
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(get<Uint8Array>("si"), 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(get<Uint8Array>("sw"), 4, true)); geo.setIndex(new THREE.BufferAttribute(get<Uint16Array>("index"), 1)); for (const x of h.groups) geo.addGroup(...x);
    const bones = h.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; }); h.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p]!.add(bones[i]!); });
    const inv = get<Float32Array>("inv"), skeleton = new THREE.Skeleton(bones, bones.map((_, i) => new THREE.Matrix4().fromArray(inv, i * 16)));
    const mesh = new THREE.SkinnedMesh(geo, mats); this.mesh = mesh;
    mesh.add(bones[0]!); mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.receiveShadow = true; this.body.add(mesh);
    this.mixer = new THREE.AnimationMixer(mesh);
    const at = mv.h.names.map((n) => bones.findIndex((b) => b.name === n)), tall = h.bones[0]!.t[1]! / mv.h.hip;
    const clip = (k: Gait) => {
      const c = mv.h.clips[k], q = mv.get<Int16Array>(`q_${k}`), t = mv.get<Float32Array>(`t_${k}`), times = Float32Array.from({ length: c.n }, (_, i) => i / c.fps), nb = mv.h.names.length;
      const pos = Float32Array.from(t, (x, i) => (i % 3 === 1 ? x * tall : x - t[i % 3]! - (c.d[i % 3]! * Math.floor(i / 3)) / (c.n - 1))); // walks on the spot
      const tracks: THREE.KeyframeTrack[] = [new THREE.VectorKeyframeTrack(`${bones[0]!.name}.position`, times, pos)];
      for (let b = 0; b < nb; b++) { if (at[b]! < 0) continue; const val = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) for (let j = 0; j < 4; j++) val[i * 4 + j] = q[(i * nb + b) * 4 + j]! / 32767; tracks.push(new THREE.QuaternionKeyframeTrack(`${mv.h.names[b]!}.quaternion`, times, val)); }
      if (k !== "idle") this.pace[k] = (Math.hypot(...c.d) * 0.0096) / ((c.n - 1) / c.fps);
      const a = this.mixer!.clipAction(new THREE.AnimationClip(k, (c.n - 1) / c.fps, tracks)); a.play(); a.setEffectiveWeight(k === "idle" ? 1 : 0); return a;
    };
    this.acts = { idle: clip("idle"), walk: clip("walk"), run: clip("run") }; this.head = bones.find((b) => b.name === "Bip01_Head") ?? null; this.who = id; this.ready_();
  }

  /** `p` = feet, `yaw` = where the view points. Returns true while something still moves. */
  pose(p: THREE.Vector3, yaw: number, dt: number): boolean {
    const dx = p.x - this.at.x, dz = p.z - this.at.z, d = Math.hypot(dx, dz), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); this.at.copy(p);
    if (this.heading === null || d > 1.5) { this.heading = yaw; this.v = 0; }
    const v = dt > 0 && d < 1.5 ? Math.min(d / dt, 6) : 0; this.v += (v - this.v) * (1 - Math.exp(-9 * dt));
    let back = 1;
    if (v > 0.15) { // faces where it goes; stepping back it keeps facing the way of the view
      let to = Math.atan2(-dx, -dz); if (Math.abs(wrap(to - yaw)) > 2) { to = wrap(to + Math.PI); back = -1; }
      this.heading += wrap(to - this.heading) * (1 - Math.exp(-9 * dt));
    }
    this.root.position.copy(p); this.root.rotation.y = this.heading;
    if (!this.mixer || !this.acts) return false;
    const go = Math.min(1, this.v / 0.8), run = Math.max(0, Math.min(1, (this.v - 2.5) / 1)), { idle, walk, run: fast } = this.acts;
    idle.setEffectiveWeight(1 - go); walk.setEffectiveWeight(go * (1 - run)); fast.setEffectiveWeight(go * run);
    // Both gaits keep the same foot forward while they blend, at the pace of the ground covered.
    const cycle = walk.getClip().duration / (this.v / this.pace.walk || 1e-6) * (1 - run) + run * fast.getClip().duration / (this.v / this.pace.run || 1e-6), rate = go > 0.01 ? back / Math.max(0.35, cycle) : 0;
    walk.setEffectiveTimeScale(rate * walk.getClip().duration); fast.setEffectiveTimeScale(rate * fast.getClip().duration);
    this.mixer.update(dt);
    const side = Math.max(-1, Math.min(1, wrap(yaw - this.heading))); this.look += (side * 0.75 - this.look) * (1 - Math.exp(-6 * dt)); // looks where the view points
    if (this.head) this.head.rotateX(this.look);
    return go > 0.01;
  }
  get ready() { return !!this.acts; }
  private strip() {
    const m = this.mesh; if (!m) return; this.mixer?.stopAllAction(); this.mixer = null; this.acts = null; this.head = null; this.mesh = null; m.removeFromParent(); m.geometry.dispose(); m.skeleton.dispose();
    for (const t of m.material as unknown as THREE.MeshStandardMaterial[]) { t.map?.dispose(); t.normalMap?.dispose(); t.dispose(); }
  }
  dispose() { this.dead = true; this.strip(); this.disc.geometry.dispose(); const m = this.disc.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.root.removeFromParent(); }
}
