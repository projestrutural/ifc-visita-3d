// Visit mode: lighter copies of dense meshes (chairs, basins, handles). Vertices closer than a small step become one;
// each keeps the outermost point, so corners and outlines stay where they are.
export interface Raw { positions: ArrayLike<number>; indices: ArrayLike<number>; normals: ArrayLike<number> | null }

export function lighter(m: Raw, target: number, minStep: number, maxStep: number): Raw {
  const n = m.positions.length / 3, P = m.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
  const size = [0, 1, 2].map((k) => hi[k]! - lo[k]!), diag = Math.hypot(size[0]!, size[1]!, size[2]!), mid = [0, 1, 2].map((k) => (hi[k]! + lo[k]!) / 2);
  if (!(diag > 0)) return m;
  let step = Math.min(maxStep, Math.max(minStep, diag / 90)), best = m;
  for (let round = 0; round < 4; round++) {
    const r = pass(m, lo, mid, step);
    if (r.indices.length && r.indices.length < best.indices.length) best = r;
    if (best.indices.length / 3 <= target || step >= maxStep) break;
    step = Math.min(maxStep, step * 1.5);
  }
  return best;
}

function pass(m: Raw, lo: number[], mid: number[], step: number): Raw {
  const P = m.positions, N = m.normals, I = m.indices, n = P.length / 3, cells = new Map<number, number>(), cellOf = new Int32Array(n), far: number[] = [], rep: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!, k = Math.round((x - lo[0]!) / step) + Math.round((y - lo[1]!) / step) * 4096 + Math.round((z - lo[2]!) / step) * 16777216;
    let c = cells.get(k); const d = (x - mid[0]!) ** 2 + (y - mid[1]!) ** 2 + (z - mid[2]!) ** 2;
    if (c === undefined) { c = far.length; cells.set(k, c); far.push(d); rep.push(i); } else if (d > far[c]!) { far[c] = d; rep[c] = i; }
    cellOf[i] = c;
  }
  // One corner per cell and facing (six directions), so hard edges stay hard; normals are averaged from the faces kept.
  const ids = new Map<number, number>(), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = cellOf[I[t]!]!, b = cellOf[I[t + 1]!]!, c = cellOf[I[t + 2]!]!;
    if (a === b || b === c || a === c) continue;
    const A = rep[a]! * 3, B = rep[b]! * 3, C = rep[c]! * 3, ux = P[B]! - P[A]!, uy = P[B + 1]! - P[A + 1]!, uz = P[B + 2]! - P[A + 2]!, vx = P[C]! - P[A]!, vy = P[C + 1]! - P[A + 1]!, vz = P[C + 2]! - P[A + 2]!;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (N) { const q = I[t]! * 3; if (nx * N[q]! + ny * N[q + 1]! + nz * N[q + 2]! < 0) { nx = -nx; ny = -ny; nz = -nz; } }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), o = ax >= ay && ax >= az ? (nx < 0 ? 0 : 1) : ay >= az ? (ny < 0 ? 2 : 3) : nz < 0 ? 4 : 5;
    for (const [cell, r] of [[a, A], [b, B], [c, C]] as const) {
      const k = cell * 6 + o; let i = ids.get(k);
      if (i === undefined) { i = pos.length / 3; ids.set(k, i); pos.push(P[r]!, P[r + 1]!, P[r + 2]!); nor.push(0, 0, 0); }
      nor[i * 3]! += nx; nor[i * 3 + 1]! += ny; nor[i * 3 + 2]! += nz; idx.push(i);
    }
  }
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i]!, nor[i + 1]!, nor[i + 2]!) || 1; nor[i]! /= l; nor[i + 1]! /= l; nor[i + 2]! /= l; }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(nor) };
}
