// Visit mode: a small floor plan drawn from the model itself, by cutting the walls of one storey at chest height.
import * as THREE from "three";
import { levels, type Levels } from "./annexes";
import type { World } from "./world";

export interface FloorPlan {
  storey: number; name: string; y: number;
  /** drawing of the storey; `scale` pixels per metre, `x0`/`z0` = its top left corner in plan metres (already turned) */
  image: HTMLCanvasElement; scale: number; x0: number; z0: number; width: number; depth: number;
  /** turn applied so that the building stands square, with its front at the bottom */
  cos: number; sin: number;
  /** height of the floor drawn at a place: other buildings have their own */
  floor: Levels;
}
export const toPlan = (p: { cos: number; sin: number }, x: number, z: number): [number, number] => [x * p.cos + z * p.sin, -x * p.sin + z * p.cos];
export const fromPlan = (p: { cos: number; sin: number }, u: number, v: number): [number, number] => [u * p.cos - v * p.sin, u * p.sin + v * p.cos];

export async function drawFloor(w: World, storey: number, name: string, y: number, front: THREE.Vector3, alive: () => boolean): Promise<FloorPlan | null> {
  const roof = !!w.storeys[storey]?.roof, tol = roof ? 1 : 0.35; // roofs slope, and only their parapets stand up
  const turn = { cos: front.z, sin: -front.x }; // the front looks down the page
  const lv: Levels = roof ? { at: () => y, low: y, high: y } : await levels(w, y, alive); if (!alive()) return null;
  const at = y, walls: number[] = [], panes: number[] = [], things: number[] = [], floor: number[] = [];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, t = performance.now();
  const grow = (u: number, v: number) => { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); };
  for (const b of w.blocks) {
    const k = b.kind, solid = k === "wall" || k === "archConcrete" || k === "concrete" || k === "steel", pane = k === "glass" || k === "mirror" || k === "frame" || k === "rail", thing = k === "furniture" || k === "ceramic", ground = k === "floor" || (roof && (k === "sheet" || k === "clay" || k === "roof"));
    if (!solid && !pane && !thing && !ground) continue;
    const over = (thing ? 0.42 : k === "rail" ? 0.8 : roof ? 0.75 : 1.35), P = (b.geometry.getAttribute("position") as THREE.BufferAttribute).array, N = (b.geometry.getAttribute("normal") as THREE.BufferAttribute).array, I = b.geometry.index!.array;
    if (ground ? b.box.max.y < lv.low - tol - 0.05 || b.box.min.y > lv.high + tol + 0.05 : b.box.min.y > lv.high + over || b.box.max.y < lv.low + over) continue;
    const out = solid ? walls : pane ? panes : things;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i]! * 3, c = I[i + 1]! * 3, d = I[i + 2]! * 3, ya = P[a + 1]!, yc = P[c + 1]!, yd = P[d + 1]!;
      if (ground) {
        if (N[a + 1]! < 0.5) continue; const y = lv.at((P[a]! + P[c]! + P[d]!) / 3, (P[a + 2]! + P[c + 2]! + P[d + 2]!) / 3); if (Math.max(Math.abs(ya - y), Math.abs(yc - y), Math.abs(yd - y)) > tol && Math.max(Math.abs(ya - at), Math.abs(yc - at), Math.abs(yd - at)) > tol) continue; // a large triangle has its middle over a void or a stair, with another level
        for (const q of [a, c, d]) { const [u, v] = toPlan(turn, P[q]!, P[q + 2]!); floor.push(u, v); grow(u, v); }
      } else {
        if (Math.min(ya, yc, yd) > lv.high + over || Math.max(ya, yc, yd) < lv.low + over) continue; const cut = over + (lv.low === lv.high ? y : lv.at((P[a]! + P[c]! + P[d]!) / 3, (P[a + 2]! + P[c + 2]! + P[d + 2]!) / 3)), up = (ya > cut ? 1 : 0) + (yc > cut ? 1 : 0) + (yd > cut ? 1 : 0); if (up === 0 || up === 3) continue;
        for (const [q, r] of [[a, c], [c, d], [d, a]] as const) { const h = P[q + 1]!, g = P[r + 1]!; if (h > cut === g > cut) continue; const s = (cut - h) / (g - h), [u, v] = toPlan(turn, P[q]! + (P[r]! - P[q]!) * s, P[q + 2]! + (P[r + 2]! - P[q + 2]!) * s); out.push(u, v); if (solid) grow(u, v); }
      }
      if ((i & 16383) === 0 && performance.now() - t > 10) { await new Promise((ok) => setTimeout(ok)); if (!alive()) return null; t = performance.now(); }
    }
  }
  if (!(u1 > u0)) return null;
  u0 -= 2; v0 -= 2; u1 += 2; v1 += 2;
  const scale = Math.min(26, 2600 / Math.max(u1 - u0, v1 - v0)), image = document.createElement("canvas"); image.width = Math.ceil((u1 - u0) * scale); image.height = Math.ceil((v1 - v0) * scale);
  const g = image.getContext("2d")!; g.lineCap = "round"; g.lineJoin = "round";
  g.fillStyle = "#ffffff"; g.strokeStyle = "#ffffff"; g.lineWidth = 0.8; g.beginPath();
  for (let i = 0; i < floor.length; i += 6) { g.moveTo((floor[i]! - u0) * scale, (floor[i + 1]! - v0) * scale); g.lineTo((floor[i + 2]! - u0) * scale, (floor[i + 3]! - v0) * scale); g.lineTo((floor[i + 4]! - u0) * scale, (floor[i + 5]! - v0) * scale); g.closePath(); }
  g.fill("nonzero"); g.stroke();
  const lines = (l: number[], colour: string, width: number) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); for (let i = 0; i < l.length; i += 4) { g.moveTo((l[i]! - u0) * scale, (l[i + 1]! - v0) * scale); g.lineTo((l[i + 2]! - u0) * scale, (l[i + 3]! - v0) * scale); } g.stroke(); };
  lines(things, "#c3cad3", Math.max(0.8, scale * 0.02)); lines(panes, "#5b9bd5", Math.max(1.2, scale * 0.05)); lines(walls, "#3a424e", Math.max(1.6, scale * 0.1));
  g.strokeStyle = "#c08a52"; g.lineWidth = Math.max(1, scale * 0.05); g.beginPath(); // door leaves and their swing
  for (const d of w.doors) {
    if (Math.abs(d.base - lv.at(d.center.x, d.center.z)) > 0.6) continue;
    for (const l of d.leaves) {
      if (l.slide || l.whole || l.flap || l.roll) continue;
      const r = d.width / d.leaves.length * 0.92, s = d.swing || 1, h = l.home ?? l.group.position, n = [d.normal.x * s, d.normal.z * s], a = [d.along.x * l.sign, d.along.z * l.sign], at = (q: number) => { const [u, v] = toPlan(turn, h.x + (a[0]! * Math.cos(q) + n[0]! * Math.sin(q)) * r, h.z + (a[1]! * Math.cos(q) + n[1]! * Math.sin(q)) * r); return [(u - u0) * scale, (v - v0) * scale] as const; };
      const [hu, hv] = toPlan(turn, h.x, h.z); g.moveTo((hu - u0) * scale, (hv - v0) * scale); for (let i = 8; i >= 0; i--) { const [x, z] = at((i / 8) * 1.5708); g.lineTo(x, z); }
    }
  }
  g.stroke();
  return { storey, name, y, image, scale, x0: u0, z0: v0, width: u1 - u0, depth: v1 - v0, floor: lv, ...turn };
}
