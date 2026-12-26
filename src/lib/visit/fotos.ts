// The visit in one small file for the computer that calculates the pictures: shapes, finishes, chosen views and posed people.
// gzip of: "IFCF", format (uint32), length of the header (uint32), header (JSON), arrays. Axes and metres as in the visit (Y up).
// Positions: 16 bits inside the box of each mesh, x then y then z, each as the difference to the one before; indices also as differences.
// Read by imagens/render.py in the ifc-merger-fragments repository; change both together.
import * as THREE from "three";
import type { SceneParts } from "./cena";
import { picture } from "./cena";
import type { Look } from "./finishes";
import type { Moment } from "./moments";

export interface PhotoParts extends SceneParts { kinds: Map<THREE.Material, string>; /** name of the finish of each surface */ finishes: Record<string, string>; /** surfaces with a photographed texture, which goes along */ worn: Set<string>; /** leaves of the doors */ leaves: THREE.Object3D[]; doorsAt: (m: Moment) => Map<THREE.Object3D, { at: THREE.Matrix4 | null; open: number }>; lookKey: (m: Moment) => string; dressed: (l: Look[], each: (k: number, names: { kinds: Map<THREE.Material, string>; finishes: Record<string, string>; worn: Set<string> }) => Promise<void>) => Promise<void>; /** main direction of the building (rad) */ bearing: number; /** the ground around it */ more: THREE.Object3D[]; /** latitude, longitude and bearing of a view, when the building is on the map */ where?: (m: Moment) => [number, number, number]; /** name of the storey of a view, null outside */ storeyOf?: (m: Moment) => string | null }
/** Above this the pieces that matter least to these views (small, far away) stay out. */
const PHONE = 110e6, MOST = 220e6;
/** What the server takes (supabase: imagens_mb, 48). */
export const LIMIT = 46e6;
export async function packPhotos(s: PhotoParts, list: Moment[], titulo: string, /** transparent pictures to lay over the finished ones (legenda.ts) */ over: (Blob | null)[] = [], /** views whose picture already exists: the model goes only for the others */ done: boolean[] = [], /** scenes that share one request */ parts = 1, /** 0 to 100 */ onPct: (pct: number) => void = () => undefined): Promise<{ blob: Blob; left: number }> {
  const SENT = LIMIT / parts; let most = (matchMedia("(pointer: coarse)").matches ? PHONE : MOST) / parts;
  for (;;) { const r = await pack(s, list, titulo, most, over, done, onPct); if (r.blob.size <= SENT) return r; if (most < 12e6 / parts) throw new Error("a cena é grande demais"); most = Math.min(most, r.raw) * Math.min(0.85, (SENT / r.blob.size) * 0.92); }
}
async function pack(s: PhotoParts, list: Moment[], titulo: string, MOST: number, over: (Blob | null)[], done: boolean[], onPct: (pct: number) => void): Promise<{ blob: Blob; left: number; raw: number }> {
  const data: BlobPart[] = []; let at = 0;
  const put = (a: Uint8Array | Float32Array | Uint16Array | Int32Array) => { const from = at, pad = (4 - (a.byteLength % 4)) % 4; data.push(a as BlobPart); if (pad) data.push(new Uint8Array(pad)); at += a.byteLength + pad; return from; };
  // First of all the arrays, so that who only wants to look at the request does not have to open it whole.
  const seen: ([number, number] | null)[] = []; for (const m of list) { const b = await m.shot?.catch(() => null); seen.push(b ? [put(new Uint8Array(await b.arrayBuffer())), b.size] : null); }
  const tags: ([number, number] | null)[] = []; for (const b of over) tags.push(b ? [put(new Uint8Array(await b.arrayBuffer())), b.size] : null);
  const mats: object[] = [], known = new Map<THREE.Material, number>(), malhas: object[] = [];
  const photos: { b: Uint8Array; at: [number, number] }[] = [], photo = (b: Uint8Array): [number, number] => { const same = photos.find((x) => x.b.length === b.length && x.b.every((v, i) => v === b[i])); if (same) return same.at; const at: [number, number] = [put(b), b.byteLength]; photos.push({ b, at }); return at; };
  let names: Pick<PhotoParts, "kinds" | "finishes" | "worn"> = s; const sheet = async (m: THREE.MeshStandardMaterial) => {
    const tipo = s.kinds.get(m) ?? ""; let foto: [number, number] | null = null; if (m.map && names.worn.has(tipo)) { const b = await picture(m.map).catch(() => null); if (b) foto = photo(b); }
    return { tipo, acabamento: names.finishes[tipo] ?? null, cor: (m.color ?? new THREE.Color(1, 1, 1)).toArray(), aspereza: m.roughness ?? 0.8, metal: m.metalness ?? 0, opacidade: m.transparent ? m.opacity : 1, pontos: !!m.vertexColors, foto, metros: m.map ? 1 / (m.map.repeat.x || 1) : 1 };
  };
  const matOf = async (m: THREE.MeshStandardMaterial) => {
    const k = known.get(m); if (k !== undefined) return k; const n = mats.length; known.set(m, n); mats.push(await sheet(m)); return n;
  };
  s.root.updateMatrixWorld(true); const meshes: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => { if (s.skip.has(o)) return; const m = o as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute("position")?.count) meshes.push(m); o.children.forEach(walk); }; const need = list.filter((_, i) => !done[i]); if (need.length) { walk(s.root); for (const o of s.more) { o.updateMatrixWorld(true); walk(o); } }
  const reach = new Map(meshes.map((m) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld), d = Math.min(...need.map((x) => b.distanceToPoint(x.p))); return [m, b.getSize(new THREE.Vector3()).length() / (1 + d / 6) ** 1.5]; })); meshes.sort((a, b) => reach.get(b)! - reach.get(a)!);
  let left = 0; const v = new THREE.Vector3(), packed = new Map<THREE.Mesh, number>(), leafOf = new Map<THREE.Object3D, THREE.Object3D>(); for (const q of s.leaves) q.traverse((o) => { if ((o as THREE.Mesh).isMesh) leafOf.set(o, q); });
  const tint = (C: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, n: number) => { const u = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { u[i] = Math.round(C.getX(i) * 255); u[n + i] = Math.round(C.getY(i) * 255); u[2 * n + i] = Math.round(C.getZ(i) * 255); } return u; };
  const shape = (P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, M: THREE.Matrix4) => {
    const n = P.count, w = new Float32Array(n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); for (const [a, x] of [v.x, v.y, v.z].entries()) { w[i * 3 + a] = x; if (x < lo[a]!) lo[a] = x; if (x > hi[a]!) hi[a] = x; } }
    const q = new Uint16Array(n * 3); for (let a = 0; a < 3; a++) { const f = 65535 / Math.max(1e-6, hi[a]! - lo[a]!); let was = 0; for (let i = 0; i < n; i++) { const x = Math.round((w[i * 3 + a]! - lo[a]!) * f); q[a * n + i] = x - was; was = x; } } return { lo, hi, p: put(q) };
  };
  for (const [k, o] of meshes.entries()) {
    const g = o.geometry, P = g.getAttribute("position"), n = P.count, ni = g.index ? g.index.count : n; if (at + n * 9 + ni * 4 > MOST) { left++; continue; }
    const m = await matOf((Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial), C = (o.material as THREE.MeshStandardMaterial).vertexColors ? g.getAttribute("color") : undefined;
    const leaf = leafOf.get(o); let c = -1; if (C) c = put(tint(C, n)); const { lo, hi, p } = shape(P, o.matrixWorld);
    const x = new Int32Array(ni), I = g.index?.array; let was = 0; for (let i = 0; i < ni; i++) { const y = I ? I[i]! : i; x[i] = y - was; was = y; }
    packed.set(o, malhas.length); malhas.push({ m, v: n, i: ni, de: lo, ate: hi, p, x: put(x), c, ...(leaf ? { folha: 1 } : {}) }); if (k % 60 === 59) { onPct(Math.round((k / meshes.length) * 90)); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  // Each view with its doors and finishes: only what differs from the building as it stands now goes along.
  const moves: [number, number[] | null, { de: number[]; ate: number[]; p: number }?][][] = list.map((m, i) => {
    if (done[i] || m.xray) return []; const l: [number, number[] | null, { de: number[]; ate: number[]; p: number }?][] = [], M = new THREE.Matrix4(), at = s.doorsAt(m);
    for (const [o, k] of packed) {
      const q = leafOf.get(o), d = q && at.get(q); if (!d) continue; if (!d.at) { l.push([k, null]); continue; }
      const old = m.shapes?.get(o), e = M.copy(d.at).multiply(new THREE.Matrix4().copy(q!.matrixWorld).invert()).elements, still = e.every((x, n) => Math.abs(x - (n % 5 ? 0 : 1)) < 1e-4); if (still && !old) continue;
      const r = [0, 1, 2].flatMap((a) => [0, 4, 8, 12].map((b) => Math.round(e[a + b]! * 1e5) / 1e5)); if (!old) l.push([k, r]); else { const { lo, hi, p } = shape(new THREE.BufferAttribute(old, 3), o.matrixWorld); l.push([k, r, { de: lo, ate: hi, p }]); }
    }
    delete m.shapes; return l;
  });
  const looks: { materiais: object[]; cores: Record<number, number> }[] = [], now = s.lookKey({} as Moment), keys = list.map((m, i) => (done[i] || !m.look ? now : s.lookKey(m))), other = [...new Set(keys)].filter((k) => k !== now), wears = keys.map((k) => other.indexOf(k) + 1);
  await s.dressed(other.map((k) => list[keys.indexOf(k)]!.look!), async (_, n) => {
    names = n; const materiais: object[] = [], cores: Record<number, number> = {}; for (const m of known.keys()) materiais.push(await sheet(m as THREE.MeshStandardMaterial));
    for (const [o, k] of packed) if (["concrete", "steel", "mep"].includes(s.kinds.get(o.material as THREE.Material) ?? "") && (o.material as THREE.MeshStandardMaterial).vertexColors) { const C = o.geometry.getAttribute("color"); if (C) cores[k] = put(tint(C, C.count)); }
    looks.push({ materiais, cores });
  });
  const vistas = list.map((m, i) => ({ previa: seen[i], ...(done[i] ? { existe: true } : {}), ...(s.where ? { lugar: s.where(m) } : {}), ...(s.storeyOf?.(m) ? { pavimento: s.storeyOf(m) } : {}), ...(tags[i] ? { legenda: tags[i] } : {}), p: m.p.toArray(), giro: m.yaw, olhar: m.pitch, campo: m.fov, quadro: Math.round(m.aspect * 1e4) / 1e4, sol: m.sun.toArray(), ...(m.cut ? { corte: m.cut } : {}), ...(moves[i]?.length ? { folhas: moves[i] } : {}), ...(wears[i] ? { aparencia: wears[i] } : {}), ...(m.xray ? { raio: { centro: m.xray.c, alcance: m.xray.r, ...(m.xray.soil !== undefined ? { terra: m.xray.soil } : {}) } } : {}), pessoas: m.people.map((h) => ({ quem: h.who, tinta: h.dye, ossos: put(h.bones), n: h.bones.length / 12 })) }));
  for (const [i, m] of list.entries()) { if (done[i] || !m.screens?.length) continue; const telas: object[] = []; for (const q of m.screens) { const b = await q.foto.catch(() => null); if (b) telas.push({ onde: q.onde, foto: photo(new Uint8Array(await b.arrayBuffer())) }); } if (telas.length) Object.assign(vistas[i]!, { telas }); }
  const j = new TextEncoder().encode(JSON.stringify({ formato: 1, titulo, rumo: s.bearing, texturas: new URL("texturas/", document.baseURI).href, gente: new URL("pessoas/", document.baseURI).href, materiais: mats, malhas, ...(looks.length ? { aparencias: looks } : {}), vistas })), h = new Uint8Array(Math.ceil(j.length / 4) * 4).fill(32); h.set(j);
  const all = new Blob([new Uint8Array([73, 70, 67, 70]), new Uint32Array([1, h.length]), h, ...data]);
  return { blob: await new Response(all.stream().pipeThrough(new CompressionStream("gzip"))).blob(), left, raw: at };
}
