// The visit as one file for Unreal Engine: shapes, finishes, sun and where the visitor stands, already in Unreal's axes (X forward, Y right, Z up, cm).
// "IFCT", format (uint32), length of the header (uint32), header in JSON, and then the numbers and pictures the header points at (offsets from the
// end of the header, always multiples of 4). Read by unreal/Source/TourVirtual/TourCena.cpp; change both together.
import * as THREE from "three";

export interface SceneParts { root: THREE.Object3D; skip: Set<THREE.Object3D>; feet: THREE.Vector3; yaw: number; /** towards the sun */ sun: THREE.Vector3; night: boolean }
export interface CenaMaterial { nome: string; /** linear */ cor: [number, number, number]; aspereza: number; metal: number; opacidade: number; /** multiplies the colour of the points */ pontos: boolean; /** picture (JPEG) */ foto: [number, number] | null }
export interface CenaMalha { m: number; v: number; i: number; /** offsets: position (float32 × 3), normal (int8 × 4), picture (float32 × 2), colour (uint8 × 4, linear, 0 = none), index (uint32) */ p: number; n: number; t: number; c: number; x: number; /** stops feet */ firme: boolean }
export interface CenaHeader { formato: 1; titulo: string; pes: [number, number, number]; /** degrees, Unreal's yaw */ giro: number; /** direction the light travels */ luz: [number, number, number]; noite: boolean; materiais: CenaMaterial[]; malhas: CenaMalha[] }

/** Unreal runs in the browser with 4 GB at most, the engine included. */
const MOST = 420e6, PHOTO = 1024;
export async function picture(t: THREE.Texture): Promise<Uint8Array | null> {
  const im = t.image as (CanvasImageSource & { width: number; height: number; data?: ArrayLike<number> }) | null; if (!im?.width) return null;
  const k = Math.min(1, PHOTO / Math.max(im.width, im.height)), c = new OffscreenCanvas(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k))), g = c.getContext("2d")!;
  if (im.data) { const d = new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), full = new OffscreenCanvas(im.width, im.height); full.getContext("2d")!.putImageData(d, 0, 0); g.drawImage(full, 0, 0, c.width, c.height); }
  else g.drawImage(im, 0, 0, c.width, c.height);
  return new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.88 })).arrayBuffer());
}
/** `left` = pieces that did not fit. */
export async function packScene(s: SceneParts, titulo: string, most = MOST): Promise<{ blob: Blob; header: CenaHeader; left: number }> {
  const data: BlobPart[] = []; let at = 0;
  const put = (a: Uint8Array | Float32Array | Uint32Array | Int8Array) => { const from = at, pad = (4 - (a.byteLength % 4)) % 4; data.push(a as BlobPart); if (pad) data.push(new Uint8Array(pad)); at += a.byteLength + pad; return from; };
  const materiais: CenaMaterial[] = [], malhas: CenaMalha[] = [], known = new Map<THREE.Material, { n: number; map: THREE.Texture | null }>(), photos = new Map<THREE.Texture, [number, number] | null>();
  const materialOf = async (m: THREE.MeshStandardMaterial) => {
    const k = known.get(m); if (k) return k; let foto: [number, number] | null = null;
    if (m.map) { if (!photos.has(m.map)) { const b = await picture(m.map).catch(() => null); photos.set(m.map, b && [put(b), b.byteLength]); } foto = photos.get(m.map) ?? null; }
    const r = { n: materiais.length, map: foto ? m.map : null }; known.set(m, r);
    materiais.push({ nome: m.name || m.type, cor: (m.color ?? new THREE.Color(1, 1, 1)).toArray() as [number, number, number], aspereza: m.roughness ?? 0.8, metal: m.metalness ?? 0, opacidade: m.transparent ? m.opacity : 1, pontos: !!m.vertexColors, foto }); return r;
  };
  s.root.updateMatrixWorld(true); const list: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => { if (s.skip.has(o)) return; const m = o as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute("position")?.count) list.push(m); o.children.forEach(walk); }; walk(s.root); // blocks out of sight are switched off by the visit and still count
  // The largest first: if the scene does not fit, what is missing are the small pieces.
  const reach = (m: THREE.Mesh) => { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.getSize(new THREE.Vector3()).length(); };
  const sized = new Map(list.map((m) => [m, reach(m)])); list.sort((a, b) => sized.get(b)! - sized.get(a)!);
  let left = 0; const v = new THREE.Vector3(), N = new THREE.Matrix3();
  for (const o of list) {
    const g = o.geometry, P = g.getAttribute("position"), n = P.count, ni = g.index ? g.index.count : n; if (at + n * 28 + ni * 4 > most) { left++; continue; }
    const mat = await materialOf((Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial), Q = g.getAttribute("normal"), T = g.getAttribute("uv"), C = materiais[mat.n]!.pontos ? g.getAttribute("color") : undefined;
    const p = new Float32Array(n * 3), q = new Int8Array(n * 4), t = new Float32Array(n * 2), c = C && new Uint8Array(n * 4); N.getNormalMatrix(o.matrixWorld);
    const rep = mat.map?.repeat, off = mat.map?.offset;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); p[i * 3] = -v.z * 100; p[i * 3 + 1] = v.x * 100; p[i * 3 + 2] = v.y * 100;
      if (Q) { v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); q[i * 4] = Math.round(-v.z * 127); q[i * 4 + 1] = Math.round(v.x * 127); q[i * 4 + 2] = Math.round(v.y * 127); } else q[i * 4 + 2] = 127;
      if (T) { t[i * 2] = T.getX(i) * (rep?.x ?? 1) + (off?.x ?? 0); t[i * 2 + 1] = -(T.getY(i) * (rep?.y ?? 1) + (off?.y ?? 0)); } // pictures begin at the top there
      if (C && c) { c[i * 4] = Math.round(C.getX(i) * 255); c[i * 4 + 1] = Math.round(C.getY(i) * 255); c[i * 4 + 2] = Math.round(C.getZ(i) * 255); c[i * 4 + 3] = 255; }
    }
    const x = new Uint32Array(ni); if (g.index) x.set(g.index.array as ArrayLike<number> as Uint32Array); else for (let i = 0; i < ni; i++) x[i] = i;
    malhas.push({ m: mat.n, v: n, i: ni, p: put(p), n: put(q), t: put(t), c: c ? put(c) : 0, x: put(x), firme: sized.get(o)! > 0.25 });
    if (malhas.length % 60 === 0) await new Promise((ok) => setTimeout(ok, 0));
  }
  const header: CenaHeader = { formato: 1, titulo, pes: [-s.feet.z * 100, s.feet.x * 100, s.feet.y * 100], giro: (-s.yaw * 180) / Math.PI, luz: [s.sun.z, -s.sun.x, -s.sun.y], noite: s.night, materiais, malhas };
  const j = new TextEncoder().encode(JSON.stringify(header)), h = new Uint8Array(Math.ceil(j.length / 4) * 4).fill(32); h.set(j);
  return { blob: new Blob([new Uint8Array([73, 70, 67, 84]), new Uint32Array([1, h.length]), h, ...data], { type: "application/octet-stream" }), header, left };
}
