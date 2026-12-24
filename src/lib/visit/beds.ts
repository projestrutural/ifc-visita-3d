// Beds, stretchers and examination tables: where somebody can lie, which end the head goes to, and the sheet over the patient.
import * as THREE from "three";

export const BED = /\bmacas?\b|\bleitos?\b|mesa (de )?exame|mesa cir[úu]rgica|cama hospitalar|\bstretcher|hospital bed/i;
const NOT_BED = /protetor|bate|corrim|porta|r[ée]gua|painel|cabeceira|ginecol|infantil|ber[çc]o|suporte|moldura|visor|luminária|lumin/i;
export const isBed = (n: string) => BED.test(n) && !NOT_BED.test(n);
/** `p` = middle, on the floor; `to` = towards the head; `top` = height of the mattress every 5 cm, from the feet to the head. */
export interface Bed { p: THREE.Vector3; to: THREE.Vector3; len: number; w: number; top: number[]; /** one end is clearly the head: raised, or with the taller board */ sure: boolean; src: string }
const STEP = 0.05;
interface Piece { p: THREE.Vector3[]; i: ArrayLike<number> }

export function readBed(parts: Piece[], b: THREE.Box3, src: string): Bed | null {
  const y0 = b.min.y, H = b.max.y - y0; if (H < 0.45 || H > 1.7) return null;
  // The mattress: level faces at the height of a bed, seen from above.
  const tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][] = [], u = new THREE.Vector3(), v = new THREE.Vector3(); let sx = 0, sz = 0, s = 0;
  for (const q of parts) for (let k = 0; k < q.i.length; k += 3) {
    const a = q.p[q.i[k]!]!, c = q.p[q.i[k + 1]!]!, d = q.p[q.i[k + 2]!]!, n = u.subVectors(c, a).cross(v.subVectors(d, a)), area = n.length() / 2, y = (a.y + c.y + d.y) / 3 - y0; if (area < 1e-6 || Math.abs(n.y) < area * 1.5 || y < 0.4 || y > 1.15) continue;
    tris.push([a, c, d, area]); sx += ((a.x + c.x + d.x) / 3) * area; sz += ((a.z + c.z + d.z) / 3) * area; s += area;
  }
  if (s < 0.5) return null; const mx = sx / s, mz = sz / s; let xx = 0, xz = 0, zz = 0; for (const [a, c, d, area] of tris) for (const q of [a, c, d]) { xx += (q.x - mx) ** 2 * area; xz += (q.x - mx) * (q.z - mz) * area; zz += (q.z - mz) ** 2 * area; }
  const ang = 0.5 * Math.atan2(2 * xz, xx - zz), to = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), side = new THREE.Vector3(-to.z, 0, to.x);
  // Its outline along both ways, taken from the whole piece.
  let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity; for (const [a, c, d] of tris) for (const q of [a, c, d]) { const U = q.x * to.x + q.z * to.z, W = q.x * side.x + q.z * side.z; u0 = Math.min(u0, U); u1 = Math.max(u1, U); w0 = Math.min(w0, W); w1 = Math.max(w1, W); }
  const len = u1 - u0, w = w1 - w0; if (len < 1.5 || len > 2.6 || w < 0.4 || w > 1.35 || w > len * 0.75) return null;
  const wm = (w0 + w1) / 2, n = Math.floor(len / STEP), top: number[] = [], under = (x: number, z: number) => { let best = -1; for (const [a, c, d] of tris) { const D = (c.z - d.z) * (a.x - d.x) + (d.x - c.x) * (a.z - d.z); if (Math.abs(D) < 1e-9) continue; const l = ((c.z - d.z) * (x - d.x) + (d.x - c.x) * (z - d.z)) / D, m = ((d.z - a.z) * (x - d.x) + (a.x - d.x) * (z - d.z)) / D; if (l < -1e-3 || m < -1e-3 || l + m > 1.001) continue; best = Math.max(best, l * a.y + m * c.y + (1 - l - m) * d.y - y0); } return best; };
  for (let k = 0; k <= n; k++) { const U = u0 + (k * len) / n, h = [-0.14, -0.05, 0.05, 0.14].map((e) => under(to.x * U + side.x * (wm + e), to.z * U + side.z * (wm + e))).sort((p, q) => p - q); top.push(h[2]!); }
  // Gaps between cushions take the height of the neighbours; the ends without mattress are cut off.
  const known = top.filter((h) => h > 0).sort((p, q) => p - q), mid = known[known.length >> 1] ?? 0; if (known.length < n * 0.6) return null; for (let k = 0; k <= n; k++) if (top[k]! < mid - 0.12 || top[k]! > mid + 0.35) top[k] = -1; let a = top.findIndex((h) => h > 0), z = top.length - 1; while (z > 0 && top[z]! < 0) z--; for (let k = a, last = top[a]!; k <= z; k++) { if (top[k]! < 0) top[k] = last; last = top[k]!; }
  if ((z - a) * STEP < 1.45) return null; let prof = top.slice(a, z + 1); const L = (z - a) * (len / n), c0 = u0 + (a * len) / n + L / 2, p = new THREE.Vector3(to.x * c0 + side.x * wm, y0, to.z * c0 + side.z * wm);
  const mean = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length, q = Math.max(2, prof.length >> 2), lift = mean(prof.slice(-q)) - mean(prof.slice(0, q)); let turn = lift < 0, sure = Math.abs(lift) > 0.04;
  if (!sure) { let e0 = 0, e1 = 0; for (const x of parts) for (const k of x.p) { const U = k.x * to.x + k.z * to.z - c0, y = k.y - y0; if (U < -L / 2 - 0.02) e0 = Math.max(e0, y); else if (U > L / 2 + 0.02) e1 = Math.max(e1, y); } if (Math.abs(e0 - e1) > 0.05) { sure = true; turn = e0 > e1; } }
  if (turn) { prof = prof.reverse(); to.negate(); } return { p, to, len: L, w, top: prof, sure, src };
}
/** Height of the mattress at `s` metres from the foot end. */
export const mattress = (b: Bed, s: number) => { const x = Math.max(0, Math.min(b.top.length - 1.001, (s / b.len) * (b.top.length - 1))), k = Math.floor(x); return b.top[k]! + (b.top[k + 1]! - b.top[k]!) * (x - k); };

/** Where a body `tall` metres long lies: hip and bend of the back, on a bed whose head end may be raised. */
export function lying(b: Bed, tall: number) {
  const head = b.len - 0.1, foot = Math.max(-0.05, head - tall), hip = foot + tall * 0.53, flat = mattress(b, hip * 0.6); let hinge = b.len; for (let s = hip * 0.6; s < b.len; s += 0.03) if (mattress(b, s) > flat + 0.02) { hinge = s; break; }
  const rise = hinge < b.len - 0.25 ? Math.atan2(mattress(b, b.len - 0.08) - flat, b.len - 0.08 - hinge) : 0;
  return { foot, hip, hinge, rise, y: flat };
}

let linen: THREE.MeshStandardMaterial | null = null;
const SLOPE = 1.25;
/** The sheet from the feet to the chest, resting on what is under it and falling a little over both sides. In the axes of the bed: x across, −z towards the head, y from the floor.
 *  `body` = points of the person: across, metres from the foot end, height over the mattress. */
export function drape(b: Bed, tall: number, body: Float32Array | null): THREE.BufferGeometry {
  const at = lying(b, tall), W = Math.min(b.w, 0.98) / 2, over = 0.13, run = W + over, nx = 40, s0 = Math.max(0.01, at.foot - 0.09), s1 = Math.min(b.len - 0.35, at.foot + tall * 0.71), nz = Math.round((s1 - s0) / 0.032), cx = (2 * run) / nx, cz = (s1 - s0) / nz, H = new Float32Array((nx + 1) * (nz + 1)).fill(0.014), id = (i: number, j: number) => j * (nx + 1) + i;
  if (body) for (let k = 0; k < body.length; k += 3) { const x = (body[k]! + run) / cx, z = (body[k + 1]! - s0) / cz, h = body[k + 2]! + 0.02; if (z < 0 || z > nz + 1.5) continue; for (const i of [Math.floor(x), Math.ceil(x)]) for (const j of [Math.floor(z), Math.ceil(z)]) if (i >= 0 && i <= nx && j >= 0 && j <= nz && H[id(i, j)]! < h) H[id(i, j)] = h; }
  else for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) if (Math.abs(i * cx - run) < 0.24) H[id(i, j)] = 0.22;
  // Stretched between the high points, like cloth.
  const from = (k: number, m: number, d: number) => { const h = H[m]! - d * SLOPE; if (h > H[k]!) H[k] = h; }, dg = Math.hypot(cx, cz);
  for (let turn = 0; turn < 2; turn++) { for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = id(i, j); if (i) from(k, k - 1, cx); if (j) { from(k, k - nx - 1, cz); if (i) from(k, k - nx - 2, dg); if (i < nx) from(k, k - nx, dg); } } for (let j = nz; j >= 0; j--) for (let i = nx; i >= 0; i--) { const k = id(i, j); if (i < nx) from(k, k + 1, cx); if (j < nz) { from(k, k + nx + 1, cz); if (i < nx) from(k, k + nx + 2, dg); if (i) from(k, k + nx, dg); } } }
  const low = H.slice(); for (let turn = 0; turn < 3; turn++) { const old = H.slice(); for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) { const k = id(i, j); H[k] = Math.max(low[k]!, (old[k]! * 2 + old[k - 1]! + old[k + 1]! + old[k - nx - 1]! + old[k + nx + 1]!) / 6 + 0.002); } }
  const pos: number[] = [], idx: number[] = [], edge = Math.round((run - W) / cx);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const e = i * cx - run, d = Math.abs(e), s = s0 + j * cz, out = d > W, h = j ? H[id(out ? (e < 0 ? edge : nx - edge) : i, j)]! : 0.004; pos.push(out ? Math.sign(e) * (W + 0.014 + 0.012 * Math.sin(s * 17 + e)) : e, mattress(b, s) + (out ? Math.min(h, 0.09) - (d - W) : h), b.len / 2 - (j ? s : s0 + cz * 0.7)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(i, j), c = a + nx + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function sheet(b: Bed, tall: number): THREE.Mesh { linen ??= new THREE.MeshStandardMaterial({ color: "#dfeaf0", roughness: 0.95, side: THREE.DoubleSide }); const m = new THREE.Mesh(drape(b, tall, null), linen); m.receiveShadow = true; return m; }
