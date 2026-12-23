// The visitor seen from behind: people with recorded human movement, from the Microsoft Rocketbox library (MIT, Copyright (c) 2020 Microsoft).
// Each person is a file with mesh, skeleton and pictures; the recordings of men and women are two more. Only what is chosen is loaded.
import * as THREE from "three";
import { lasting } from "./finishes";
import { personOf } from "./people";

type Off = Record<string, [number, number, string]>;
interface Body { mats: string[]; groups: [number, number, number][]; bones: { n: string; p: number; t: number[]; q: number[]; s: number[] }[]; off: Off }
type Gait = "idle" | "walk" | "run";
interface Moves { names: string[]; hip: number; clips: Record<string, { fps: number; n: number; d: number[] }>; off: Off }
const ARR = { Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array } as const;
const urls = import.meta.glob("./people/*.bin", { query: "?url", import: "default", eager: true }) as Record<string, string>;
export type PeopleFile = (name: string) => Promise<ArrayBuffer>;
export const fromSite: PeopleFile = async (name) => { const r = await fetch(urls[`./people/${name}`]!); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); };
function unpack<H extends { off: Off }>(raw: ArrayBuffer) {
  const len = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))) as H, base = 4 + len;
  return { h, get: <A>(k: string) => { const [at, n, t] = h.off[k]!; return new ARR[t as keyof typeof ARR](raw, base + at, n) as unknown as A; } };
}

const picture = async (bytes: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = new THREE.Texture(await createImageBitmap(new Blob([bytes], { type: "image/webp" }), { imageOrientation: "flipY", premultiplyAlpha: "none" })); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
/** One look: shape, pictures and skeleton. `make` gives a person of its own that shares all the rest. */
export interface Look { geo: THREE.BufferGeometry; /** the same person in fewer triangles, for a distance */ far: THREE.BufferGeometry; mats: THREE.MeshStandardMaterial[]; bones: string[]; hip: number; make: () => { mesh: THREE.SkinnedMesh; bones: THREE.Bone[] }; dispose: () => void }
export async function lookOf(raw: ArrayBuffer): Promise<Look> {
  const { h, get } = unpack<Body>(raw);
  const mats = await Promise.all(h.mats.map(async (name, i) => {
    const [map, normalMap] = await Promise.all([picture(get<Uint8Array<ArrayBuffer>>(`c${i}`), true), h.off[`n${i}`] ? picture(get<Uint8Array<ArrayBuffer>>(`n${i}`), false) : null]);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: name === "helmet" ? 0.34 : name === "head" ? 0.62 : 0.86 });
    if (name === "opacity") { m.alphaTest = 0.22; m.roughness = 1; m.envMapIntensity = 0.5; m.side = THREE.DoubleSide; } // hair, lashes, collars
    return m;
  }));
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(get<Float32Array>("pos"), 3)); geo.setAttribute("normal", new THREE.BufferAttribute(get<Int8Array>("nor"), 3, true)); geo.setAttribute("uv", new THREE.BufferAttribute(get<Float32Array>("uv"), 2));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(get<Uint8Array>("si"), 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(get<Uint8Array>("sw"), 4, true)); geo.setIndex(new THREE.BufferAttribute(get<Uint16Array>("index"), 1)); for (const x of h.groups) geo.addGroup(...x);
  const inv = get<Float32Array>("inv");
  const far = coarse(geo, 4.2);
  return {
    geo, far, mats, bones: h.bones.map((b) => b.n), hip: h.bones[0]!.t[1]!,
    make: () => {
      const bones = h.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; }); h.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p]!.add(bones[i]!); });
      const mesh = new THREE.SkinnedMesh(geo, mats); mesh.add(bones[0]!); mesh.bind(new THREE.Skeleton(bones, bones.map((_, i) => new THREE.Matrix4().fromArray(inv, i * 16))), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.receiveShadow = true;
      return { mesh, bones };
    },
    dispose: () => { geo.dispose(); far.dispose(); for (const m of mats) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } },
  };
}
/** Points closer than `cell` go to one place and move with the same bones; triangles left without area are dropped. Pictures stay where they were. */
function coarse(geo: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const P = geo.getAttribute("position"), B = geo.getAttribute("skinIndex"), W = geo.getAttribute("skinWeight"), I = geo.index!.array, n = P.count, out = new THREE.BufferGeometry(), idx: number[] = [], at = new Map<string, number>(), lead = new Uint32Array(n);
  const pos = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), S = B.array, V = W.array;
  for (let v = 0; v < n; v++) {
    const c = P.getY(v) > 148 ? 0.9 : cell, hand = Math.abs(P.getX(v)) > 55 ? cell * 0.6 : c, k = `${Math.round(P.getX(v) / hand)},${Math.round(P.getY(v) / hand)},${Math.round(P.getZ(v) / hand)},${P.getY(v) < 85 ? Math.sign(P.getX(v)) : 0}`; let r = at.get(k); if (r === undefined) at.set(k, (r = v)); lead[v] = r;
    pos.set([P.getX(r), P.getY(r), P.getZ(r)], v * 3); for (let j = 0; j < 4; j++) { si[v * 4 + j] = S[r * 4 + j]!; sw[v * 4 + j] = V[r * 4 + j]!; }
  }
  for (const g of geo.groups) { const first = idx.length; for (let i = g.start; i < g.start + g.count; i += 3) { const a = I[i]!, b = I[i + 1]!, c = I[i + 2]!; if (lead[a] !== lead[b] && lead[b] !== lead[c] && lead[a] !== lead[c]) idx.push(a, b, c); } out.addGroup(first, idx.length - first, g.materialIndex); }
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, true)); out.setAttribute("normal", geo.getAttribute("normal")); out.setAttribute("uv", geo.getAttribute("uv")); out.setIndex(idx); return out;
}
/** Recorded movements fitted to a look. `pace` = metres per second of those that move forward. */
export function movesOf(raw: ArrayBuffer, look: Look): Map<string, { clip: THREE.AnimationClip; pace: number }> {
  const mv = unpack<Moves>(raw), names = mv.h.names, nb = names.length, has = new Set(look.bones), tall = look.hip / mv.h.hip, out = new Map<string, { clip: THREE.AnimationClip; pace: number }>();
  for (const [k, c] of Object.entries(mv.h.clips)) {
    const q = mv.get<Int16Array>(`q_${k}`), t = mv.get<Float32Array>(`t_${k}`), times = Float32Array.from({ length: c.n }, (_, i) => i / c.fps);
    const pos = Float32Array.from(t, (x, i) => (i % 3 === 1 ? x * tall : x - t[i % 3]! - (c.d[i % 3]! * Math.floor(i / 3)) / (c.n - 1))); // walks on the spot
    const tracks: THREE.KeyframeTrack[] = [new THREE.VectorKeyframeTrack(`${look.bones[0]!}.position`, times, pos)];
    for (let b = 0; b < nb; b++) { if (!has.has(names[b]!)) continue; const val = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) for (let j = 0; j < 4; j++) val[i * 4 + j] = q[(i * nb + b) * 4 + j]! / 32767; tracks.push(new THREE.QuaternionKeyframeTrack(`${names[b]!}.quaternion`, times, val)); }
    out.set(k, { clip: new THREE.AnimationClip(k, (c.n - 1) / c.fps, tracks), pace: (Math.hypot(...c.d) * SCALE) / ((c.n - 1) / c.fps) });
  }
  return out;
}
/** Centimetres of the library to metres. */
export const SCALE = 0.0096;
/** Soft contact shadow: the sun's own shadows are only redrawn from time to time. */
export function contact(): THREE.Mesh {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d", { willReadFrequently: true })!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,.5)"); gr.addColorStop(0.55, "rgba(0,0,0,.22)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lasting(g), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); disc.position.y = 0.012; disc.userData["noAO"] = true; return disc;
}

export class Avatar {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group(); private mixer: THREE.AnimationMixer | null = null; private acts: Record<"idle" | "walk" | "run", THREE.AnimationAction> | null = null; private pace = { walk: 2, run: 3 };
  private head: THREE.Bone | null = null; private look = 0;
  private readonly disc: THREE.Mesh; private v = 0; private heading: number | null = null; private readonly at = new THREE.Vector3(1e9, 0, 0); private dead = false;
  private mesh: THREE.SkinnedMesh | null = null; private want = ""; /** who is on screen */ who = ""; private readonly moves = new Map<string, Promise<ArrayBuffer>>();

  constructor(private readonly ready_: () => void, private readonly file: PeopleFile = fromSite) {
    this.body.scale.setScalar(SCALE); this.body.rotation.y = Math.PI; this.root.add(this.body); // centimetres, facing the other way; 1.76 m with the helmet
    this.disc = contact(); this.root.add(this.disc);
    this.root.visible = false;
  }

  /** Changes the person; the one before stays until the new one is ready. False when it could not be loaded. */
  async wear(id: string): Promise<boolean> {
    if (this.want === id) return true;
    const p = personOf(id); this.want = p.id;
    try {
      let m = this.moves.get(p.moves); if (!m) { this.moves.set(p.moves, (m = this.file(`moves_${p.moves}.bin`))); m.catch(() => this.moves.delete(p.moves)); }
      const [body, moves] = await Promise.all([this.file(`${p.id}.bin`), m]); if (this.dead || this.want !== p.id) return true;
      await this.build(p.id, body, moves); return true;
    } catch (e) { console.warn("person", e); if (this.want === p.id) this.want = this.who; return false; }
  }

  private async build(id: string, body: ArrayBuffer, moves: ArrayBuffer) {
    const look = await lookOf(body); if (this.dead || this.want !== id) { look.dispose(); return; }
    this.strip(); this.look_ = look;
    const { mesh, bones } = look.make(), mv = movesOf(moves, look); this.mesh = mesh; this.body.add(mesh); this.mixer = new THREE.AnimationMixer(mesh);
    const act = (k: Gait) => { const m = mv.get(k)!; if (k !== "idle") this.pace[k] = m.pace; const a = this.mixer!.clipAction(m.clip); a.play(); a.setEffectiveWeight(k === "idle" ? 1 : 0); return a; };
    this.acts = { idle: act("idle"), walk: act("walk"), run: act("run") }; this.head = bones.find((b) => b.name === "Bip01_Head") ?? null; this.who = id; this.ready_();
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
  /** Carried along by an escalator: that much of the way is not walked. */
  drift(d: THREE.Vector3) { this.at.x += d.x; this.at.z += d.z; }
  get ready() { return !!this.acts; }
  private look_: Look | null = null;
  private strip() { const m = this.mesh; if (!m) return; this.mixer?.stopAllAction(); this.mixer = null; this.acts = null; this.head = null; this.mesh = null; m.removeFromParent(); m.skeleton.dispose(); this.look_?.dispose(); this.look_ = null; }
  dispose() { this.dead = true; this.strip(); this.disc.geometry.dispose(); const m = this.disc.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.root.removeFromParent(); }
}
