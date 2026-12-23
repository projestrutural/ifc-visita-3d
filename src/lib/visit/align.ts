// Do the models of a visit stand in the same place? If not, columns drawn in both tell how far to move one of them.
import * as THREE from "three";
import type { FragmentsModel } from "@thatopen/fragments";
import type { ElementMeta } from "../ifc-categories";

export interface Standing { box: THREE.Box3; columns: THREE.Vector3[]; low: number }
/** Extent and column positions in the scene (Fragments already gives its boxes there, placement included). */
export async function standing(m: FragmentsModel, meta: ElementMeta[]): Promise<Standing> {
  m.object.updateMatrixWorld(true);
  const ids = meta.filter((x) => /COLUMN/.test(x.type)).map((x) => x.id).slice(0, 4000);
  const boxes = ids.length ? (await m.getBoxes(ids)).filter((b) => !b.isEmpty() && Number.isFinite(b.min.x)) : [];
  return { box: m.box.clone(), columns: boxes.map((b) => b.getCenter(new THREE.Vector3())), low: Math.min(...boxes.map((b) => b.min.y)) };
}
/** Share of the smaller footprint that lies over the other model, and the distance between centres. */
export function overlap(a: Standing, b: Standing) {
  const w = (s: Standing) => s.box.getSize(new THREE.Vector3()), i = a.box.clone().intersect(b.box), A = w(a), B = w(b), c = a.box.getCenter(new THREE.Vector3()).sub(b.box.getCenter(new THREE.Vector3()));
  const ix = i.isEmpty() ? 0 : Math.max(0, i.max.x - i.min.x) * Math.max(0, i.max.z - i.min.z);
  return { share: ix / Math.max(1e-6, Math.min(A.x * A.z, B.x * B.z)), away: Math.hypot(c.x, c.z), up: c.y, high: i.isEmpty() ? 0 : (i.max.y - i.min.y) / Math.max(1e-6, Math.min(A.y, B.y)) };
}
/** Models that hang in the air: another height reference (altitude above the sea, say) left them tens or hundreds of metres over or under the others.
 *  The largest group that shares heights stays; for each of the rest, how far it is from that group. */
export function adrift(l: Standing[], gap = 60): (number | null)[] {
  const order = l.map((s, i) => ({ i, a: s.box.min.y, b: s.box.max.y })).sort((x, y) => x.a - y.a), groups: { a: number; b: number; m: number[] }[] = [];
  for (const o of order) { const g = groups[groups.length - 1]; if (g && o.a - g.b < gap) { g.b = Math.max(g.b, o.b); g.m.push(o.i); } else groups.push({ a: o.a, b: o.b, m: [o.i] }); }
  const best = [...groups].sort((x, y) => y.m.length - x.m.length || x.a - y.a)[0]; return l.map((s, i) => (!best || best.m.includes(i) ? null : s.box.min.y > best.b ? s.box.min.y - best.a : s.box.max.y - best.a));
}
/** Share of the columns of `a` with one of `b` in the same place (within 25 cm). */
export function matched(a: Standing, b: Standing): number {
  const g = plan(b); let n = 0; const p = plan(a); for (const q of p) if (g.some((r) => Math.abs(r[0] - q[0]) < 0.25 && Math.abs(r[1] - q[1]) < 0.25)) n++;
  return p.length ? n / p.length : 0;
}
/** One point per column line, storeys merged. */
const plan = (s: Standing) => { const m = new Map<string, [number, number]>(); for (const c of s.columns) m.set(`${Math.round(c.x * 5)}|${Math.round(c.z * 5)}`, [c.x, c.z]); return [...m.values()].slice(0, 500); };
/** Shift (scene axes) that puts the columns of `move` on those of `base`. No turn is tried.
 *  Only a clear answer counts: many columns, each with its own partner, and no other shift nearly as good (a few columns in an even row fit in many places). */
export function shift(move: Standing, base: Standing): { by: THREE.Vector3; share: number } | null {
  const p = plan(move), q = plan(base), need = Math.max(8, Math.min(p.length, q.length) * 0.6); if (Math.min(p.length, q.length) < 8) return null;
  const votes = new Map<string, number>(), S = 0.2;
  for (const a of p) for (const b of q) { const k = `${Math.round((b[0] - a[0]) / S)}|${Math.round((b[1] - a[1]) / S)}`; votes.set(k, (votes.get(k) ?? 0) + 1); }
  const around = [...votes.keys()].map((k) => { const [x, z] = k.split("|").map(Number) as [number, number]; let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += votes.get(`${x + i}|${z + j}`) ?? 0; return { x: x * S, z: z * S, n }; }).sort((a, b) => b.n - a.n);
  const mid = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]!, tried: { x: number; z: number; n: number }[] = [];
  for (const c of around) {
    if (tried.length > 12) break; if (tried.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 0.7)) continue;
    const dx: number[] = [], dz: number[] = []; for (const a of p) for (const b of q) { const x = b[0] - a[0], z = b[1] - a[1]; if (Math.abs(x - c.x) < 0.35 && Math.abs(z - c.z) < 0.35) { dx.push(x); dz.push(z); } }
    if (!dx.length) continue; const x = mid(dx), z = mid(dz), used = new Set<number>(); let n = 0;
    for (const a of p) { const i = q.findIndex((b, k) => !used.has(k) && Math.abs(b[0] - a[0] - x) < 0.2 && Math.abs(b[1] - a[1] - z) < 0.2); if (i >= 0) { used.add(i); n++; } }
    tried.push({ x, z, n });
  }
  tried.sort((a, b) => b.n - a.n); const [best, next] = tried; if (!best || best.n < need || (next && next.n > best.n * 0.8)) return null;
  return { by: new THREE.Vector3(best.x, 0, best.z), share: best.n / Math.min(p.length, q.length) };
}
