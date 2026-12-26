// What the person asked to have written on the realistic pictures: name of the project, floor and where the view is on the plan.
// Drawn here, where the plan is, as a transparent picture that render.py lays over the finished one.
import { toPlan, type FloorPlan } from "./floorplan";
import type { Extras } from "./tour-link";

/** Pixels of the layer laid over a picture of this format. */
export const captionSize = (aspect: number): [number, number] => { const w = aspect >= 1 ? 2560 : 1440; return [w, Math.round(w / aspect)]; };
/** Where a section box cuts the plan: the sides that go through it (what stays is where nx·x + nz·z + d ≥ 0). */
export type CutLine = [nx: number, nz: number, d: number];
export interface Caption { /** upright cuts of the section box */ cuts?: CutLine[]; /** cut from above: the storey in sight */ planOf?: string | null; /** sketches and measures, already in this size */ notes?: HTMLCanvasElement | ImageBitmap | null; name: string; /** owed to who made the map */ credit: string; /** null outside the building */ storey: string | null; plan: FloorPlan | null; at: { x: number; z: number; yaw: number; pitch: number; fov: number; /** width / height of the picture */ aspect: number } }
const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
export function drawCaption(c: Caption, o: Extras): Promise<Blob | null> {
  const [W, H] = captionSize(c.at.aspect); let foot = 48; // on a tall picture the plan goes above the name
  const el = document.createElement("canvas"); el.width = W; el.height = H; const g = el.getContext("2d")!; let some = false; if (c.notes) { g.drawImage(c.notes, 0, 0, W, H); some = true; }
  const box = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.roundRect(x, y, w, h, 20); g.fill(); some = true; };
  const cut = (t: string, most: number) => { if (g.measureText(t).width <= most) return t; while (t.length > 1 && g.measureText(`${t}…`).width > most) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
  const lines: { t: string; f: string; h: number }[] = []; if (o.nome && c.name.trim()) lines.push({ t: c.name.trim(), f: `600 46px ${FONT}`, h: 58 }); if (c.planOf && (o.pavimento || o.mapa)) lines.push({ t: `Corte em planta: ${c.planOf}`, f: `400 36px ${FONT}`, h: 48 }); else if (o.pavimento && c.storey) lines.push({ t: c.storey, f: `400 36px ${FONT}`, h: 48 });
  if (lines.length) {
    let w = 0, h = 0; for (const l of lines) { g.font = l.f; l.t = cut(l.t, Math.min(1300, W - 160)); w = Math.max(w, g.measureText(l.t).width); h += l.h; }
    box(48, H - 48 - h - 40, w + 64, h + 40, "rgba(18, 24, 34, .72)"); g.fillStyle = "#fff"; g.textBaseline = "middle"; let y = H - 48 - h - 20; for (const l of lines) { g.font = l.f; g.fillText(l.t, 80, y + l.h / 2 + 2); y += l.h; }
    if (c.at.aspect < 1.2) foot = 48 + h + 40 + 24;
  }
  if (o.mapa && c.plan) {
    // The whole floor and the place of the view, which may be outside it.
    // From far away the mark stays at the edge of the map, on the side where the view is, so that the plan can still be read.
    const p = c.plan, P1 = p.x0 + p.image.width / p.scale, Q1 = p.z0 + p.image.height / p.scale, far = Math.max(3, 0.22 * Math.max(P1 - p.x0, Q1 - p.z0)), hu = (P1 - p.x0) / 2 + far, hv = (Q1 - p.z0) / 2 + far, mu = (p.x0 + P1) / 2, mv = (p.z0 + Q1) / 2, [ru, rv] = toPlan(p, c.at.x, c.at.z), pull = Math.max(1, Math.abs(ru - mu) / hu, Math.abs(rv - mv) / hv), u = mu + (ru - mu) / pull, v = mv + (rv - mv) / pull;
    const u0 = Math.min(p.x0, u - 3), v0 = Math.min(p.z0, v - 3), u1 = Math.max(P1, u + 3), v1 = Math.max(Q1, v + 3), k = Math.min(520 / (u1 - u0), 400 / (v1 - v0)), w = (u1 - u0) * k, h = (v1 - v0) * k, x = W - 48 - w - 32, y = H - foot - h - 32;
    box(x, y, w + 32, h + 32, "rgba(233, 237, 242, .92)"); const px = (q: number) => x + 16 + (q - u0) * k, py = (q: number) => y + 16 + (q - v0) * k;
    g.imageSmoothingQuality = "high"; g.drawImage(p.image, px(p.x0), py(p.z0), (p.image.width / p.scale) * k, (p.image.height / p.scale) * k);
    if (c.cuts?.length) {
      // What the cut took away is greyed; the cut itself is a line of dashes and dots, with arrows to the side that is seen.
      const near = c.cuts.map(([a, b, d]): CutLine => { const [e, f] = toPlan(p, a, b), [e0, f0] = toPlan(p, 0, 0); return [e - e0, f - f0, d - (e - e0) * e0 - (f - f0) * f0]; }), all: [number, number][] = [[p.x0, p.z0], [P1, p.z0], [P1, Q1], [p.x0, Q1]], side = (t: CutLine, q: readonly number[]) => t[0] * q[0]! + t[1] * q[1]! + t[2];
      const clip = (keep: [number, number][], t: CutLine) => keep.flatMap((q, n): [number, number][] => { const z = keep[(n + 1) % keep.length]!, A = side(t, q), B = side(t, z), m = A / (A - B), hit: [number, number] = [q[0] + (z[0] - q[0]) * m, q[1] + (z[1] - q[1]) * m]; return A >= 0 ? (B >= 0 ? [q] : [q, hit]) : B >= 0 ? [hit] : []; }), area = (l: [number, number][]) => Math.abs(l.reduce((n, q, i) => { const z = l[(i + 1) % l.length]!; return n + q[0] * z[1] - z[0] * q[1]; }, 0)) / 2;
      const T = near.filter((t) => area(clip(all, t)) < 0.96 * area(all)), keep = T.reduce(clip, all); // a side that only shaves a corner of the drawing did not cut the building
      const draw = (l: [number, number][]) => { l.forEach(([a, b], n) => (n ? g.lineTo(px(a), py(b)) : g.moveTo(px(a), py(b)))); g.closePath(); };
      g.save(); g.beginPath(); draw(all); if (keep.length) draw(keep); g.fillStyle = "rgba(70, 80, 95, .42)"; g.fill("evenodd"); g.restore();
      for (const t of T) {
        const on = keep.filter((q) => Math.abs(side(t, q)) < 0.02 * Math.hypot(t[0], t[1])); if (on.length < 2) continue; const [A, B] = [on[0]!, on[on.length - 1]!], L = Math.hypot(px(B[0]) - px(A[0]), py(B[1]) - py(A[1])) || 1, ex = (px(B[0]) - px(A[0])) / L, ey = (py(B[1]) - py(A[1])) / L, m = Math.hypot(t[0], t[1]), nx = t[0] / m, ny = t[1] / m, out = 14;
        const a = [px(A[0]) - ex * out, py(A[1]) - ey * out] as const, b = [px(B[0]) + ex * out, py(B[1]) + ey * out] as const; g.save(); g.lineCap = "butt"; for (const [colour, wide] of [["#fff", 11], ["#c92a2a", 6]] as const) { g.strokeStyle = colour; g.lineWidth = wide; g.setLineDash(colour === "#fff" ? [] : [26, 8, 6, 8]); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
        g.setLineDash([]); g.fillStyle = "#c92a2a"; for (const q of [a, b]) { g.beginPath(); g.moveTo(q[0] - ex * 13, q[1] - ey * 13); g.lineTo(q[0] + ex * 13, q[1] + ey * 13); g.lineTo(q[0] + nx * 26, q[1] + ny * 26); g.closePath(); g.fill(); } g.restore();
      }
    }
    const [du, dv] = toPlan(p, -Math.sin(c.at.yaw), -Math.cos(c.at.yaw)), a = Math.atan2(dv, du), half = (Math.atan(Math.tan((c.at.fov * Math.PI) / 360) * c.at.aspect)), X = px(u), Y = py(v);
    g.save(); g.beginPath(); g.roundRect(x, y, w + 32, h + 32, 20); g.clip(); g.fillStyle = "rgba(232, 89, 12, .32)"; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, 84, a - half, a + half); g.closePath(); if (Math.abs(c.at.pitch) < 1.1) g.fill(); /* looking straight down there is no way ahead */ g.restore();
    g.fillStyle = "#e8590c"; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.arc(X, Y, 13, 0, 7); g.fill(); g.stroke();
  }
  if (c.credit) { g.font = `400 22px ${FONT}`; g.textAlign = "right"; g.textBaseline = "alphabetic"; g.shadowColor = "rgba(0, 0, 0, .9)"; g.shadowBlur = 8; g.fillStyle = "rgba(255, 255, 255, .92)"; g.fillText(c.credit, W - 48, H - 16); some = true; }
  return some ? new Promise((ok) => el.toBlob(ok, "image/png")) : Promise.resolve(null);
}
