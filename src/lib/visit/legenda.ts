// What the person asked to have written on the realistic pictures: name of the project, floor and where the view is on the plan.
// Drawn here, where the plan is, as a transparent picture that render.py lays over the finished one.
import { toPlan, type FloorPlan } from "./floorplan";
import type { Extras } from "./tour-link";

export interface Caption { name: string; /** owed to who made the map */ credit: string; /** null outside the building */ storey: string | null; plan: FloorPlan | null; at: { x: number; z: number; yaw: number; fov: number; /** width / height of the picture */ aspect: number } }
const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
export function drawCaption(c: Caption, o: Extras): Promise<Blob | null> {
  const W = c.at.aspect >= 1 ? 2560 : 1440, H = Math.round(W / c.at.aspect); let foot = 48; // on a tall picture the plan goes above the name
  const el = document.createElement("canvas"); el.width = W; el.height = H; const g = el.getContext("2d")!; let some = false;
  const box = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.roundRect(x, y, w, h, 20); g.fill(); some = true; };
  const cut = (t: string, most: number) => { if (g.measureText(t).width <= most) return t; while (t.length > 1 && g.measureText(`${t}…`).width > most) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
  const lines: { t: string; f: string; h: number }[] = []; if (o.nome && c.name.trim()) lines.push({ t: c.name.trim(), f: `600 46px ${FONT}`, h: 58 }); if (o.pavimento && c.storey) lines.push({ t: c.storey, f: `400 36px ${FONT}`, h: 48 });
  if (lines.length) {
    let w = 0, h = 0; for (const l of lines) { g.font = l.f; l.t = cut(l.t, Math.min(1300, W - 160)); w = Math.max(w, g.measureText(l.t).width); h += l.h; }
    box(48, H - 48 - h - 40, w + 64, h + 40, "rgba(18, 24, 34, .72)"); g.fillStyle = "#fff"; g.textBaseline = "middle"; let y = H - 48 - h - 20; for (const l of lines) { g.font = l.f; g.fillText(l.t, 80, y + l.h / 2 + 2); y += l.h; }
    if (c.at.aspect < 1.2) foot = 48 + h + 40 + 24;
  }
  if (o.mapa && c.plan) {
    // The whole floor and the place of the view, which may be outside it.
    const p = c.plan, [u, v] = toPlan(p, c.at.x, c.at.z), u0 = Math.min(p.x0, u - 3), v0 = Math.min(p.z0, v - 3), u1 = Math.max(p.x0 + p.image.width / p.scale, u + 3), v1 = Math.max(p.z0 + p.image.height / p.scale, v + 3), k = Math.min(520 / (u1 - u0), 400 / (v1 - v0)), w = (u1 - u0) * k, h = (v1 - v0) * k, x = W - 48 - w - 32, y = H - foot - h - 32;
    box(x, y, w + 32, h + 32, "rgba(233, 237, 242, .92)"); const px = (q: number) => x + 16 + (q - u0) * k, py = (q: number) => y + 16 + (q - v0) * k;
    g.imageSmoothingQuality = "high"; g.drawImage(p.image, px(p.x0), py(p.z0), (p.image.width / p.scale) * k, (p.image.height / p.scale) * k);
    const [du, dv] = toPlan(p, -Math.sin(c.at.yaw), -Math.cos(c.at.yaw)), a = Math.atan2(dv, du), half = (Math.atan(Math.tan((c.at.fov * Math.PI) / 360) * c.at.aspect)), X = px(u), Y = py(v);
    g.save(); g.beginPath(); g.roundRect(x, y, w + 32, h + 32, 20); g.clip(); g.fillStyle = "rgba(232, 89, 12, .32)"; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, 84, a - half, a + half); g.closePath(); g.fill(); g.restore();
    g.fillStyle = "#e8590c"; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.arc(X, Y, 13, 0, 7); g.fill(); g.stroke();
  }
  if (c.credit) { g.font = `400 22px ${FONT}`; g.textAlign = "right"; g.textBaseline = "alphabetic"; g.shadowColor = "rgba(0, 0, 0, .9)"; g.shadowBlur = 8; g.fillStyle = "rgba(255, 255, 255, .92)"; g.fillText(c.credit, W - 48, H - 16); some = true; }
  return some ? new Promise((ok) => el.toBlob(ok, "image/png")) : Promise.resolve(null);
}
