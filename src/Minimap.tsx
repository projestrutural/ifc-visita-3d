import { useCallback, useEffect, useRef, useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";
import { colourOf } from "./lib/visit/guests";
import { fromPlan, toPlan, type FloorPlan } from "./lib/visit/floorplan";

const HEAD = 7, MAN = "#f28c18";
/** The little person: head and body, feet at (0, 0). */
function person(g: CanvasRenderingContext2D, x: number, y: number, k: number, colour: string) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = colour; g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.lineJoin = "round";
  g.beginPath(); g.moveTo(-3, 0); g.lineTo(-3.6, -8); g.quadraticCurveTo(-7, -9, -6.4, -15); g.quadraticCurveTo(-6, -19, 0, -19); g.quadraticCurveTo(6, -19, 6.4, -15); g.quadraticCurveTo(7, -9, 3.6, -8); g.lineTo(3, 0); g.closePath(); g.stroke(); g.fill();
  g.beginPath(); g.arc(0, -24, 5, 0, HEAD); g.stroke(); g.fill(); g.restore();
}

/** Plan of the storey with the visitor on it. Drag the person (or tap a place) to go there; drag the plan to look around. */
export default function Minimap({ visit, ui }: { visit: Visit; ui: VisitUi }) {
  const cv = useRef<HTMLCanvasElement>(null), [plan, setPlan] = useState<FloorPlan | null>(null), [big, setBig] = useState(false), [open, setOpen] = useState(() => innerHeight > 520), [msg, setMsg] = useState("");
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => { try { return JSON.parse(localStorage.getItem("ifm-map") ?? "null"); } catch { return null; } }), box = useRef<HTMLDivElement>(null), grab = useRef<{ dx: number; dy: number } | null>(null);
  // The map is moved by its title bar and always stays inside the window.
  const keep = useCallback((p: { x: number; y: number }) => { const b = box.current, a = b?.offsetParent as HTMLElement | null; return b && a ? { x: Math.max(6, Math.min(a.clientWidth - b.offsetWidth - 6, p.x)), y: Math.max(6, Math.min(a.clientHeight - b.offsetHeight - 6, p.y)) } : p; }, []);
  useEffect(() => { const f = () => setPos((p) => (p ? keep(p) : p)); f(); addEventListener("resize", f); return () => removeEventListener("resize", f); }, [keep, big, open]);
  const hold = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest("button")) return; const b = box.current!; grab.current = { dx: e.clientX - b.offsetLeft, dy: e.clientY - b.offsetTop }; e.currentTarget.setPointerCapture(e.pointerId); };
  const carry = (e: React.PointerEvent) => { if (grab.current) setPos(keep({ x: e.clientX - grab.current.dx, y: e.clientY - grab.current.dy })); };
  const leave = () => { if (!grab.current) return; grab.current = null; try { localStorage.setItem("ifm-map", JSON.stringify(pos)); } catch { /* private mode */ } };
  const view = useRef({ zoom: 0, cu: 0, cv: 0, follow: true }), drag = useRef<{ x: number; y: number; ok: boolean } | null>(null), dirty = useRef(true);
  const [none, setNone] = useState(false), locked = ui.mode === "follow";
  useEffect(() => { let on = true; setNone(false); void visit.floorPlan(ui.storey).then((p) => { if (on) { setNone(!p); if (!p) { const c = cv.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); } setPlan(p); view.current.follow = true; dirty.current = true; } }); return () => { on = false; }; }, [visit, ui.storey, ui.storeys]);
  useEffect(() => { const v = view.current; v.zoom = 0; v.follow = true; dirty.current = true; }, [big, plan]);

  const frame = useCallback(() => {
    const c = cv.current; if (!c || !plan) return null;
    const W = c.clientWidth, H = c.clientHeight, v = view.current, fit = Math.min(W / plan.width, H / plan.depth);
    if (!v.zoom) v.zoom = big ? fit : Math.max(fit, Math.min(W, H) / 26); // small: about 26 m around the visitor; large: the whole storey
    return { c, W, H, v, fit };
  }, [plan, big]);
  const toScreen = (f: NonNullable<ReturnType<typeof frame>>, u: number, w: number): [number, number] => [(u - f.v.cu) * f.v.zoom + f.W / 2, (w - f.v.cv) * f.v.zoom + f.H / 2];
  const toWorld = (f: NonNullable<ReturnType<typeof frame>>, x: number, y: number) => fromPlan(plan!, (x - f.W / 2) / f.v.zoom + f.v.cu, (y - f.H / 2) / f.v.zoom + f.v.cv);

  useEffect(() => {
    if (!open || !plan) return;
    let id = 0, last = "";
    const draw = () => {
      id = requestAnimationFrame(draw);
      const f = frame(); if (!f) return;
      const { c, W, H, v } = f, me = visit.where(), pals = visit.guestsAt(), [mu, mv] = toPlan(plan, me.x, me.z), key = `${mu.toFixed(2)}|${mv.toFixed(2)}|${me.yaw.toFixed(2)}|${visit.ui.sun.north}|${W}|${H}|${pals.map((q) => `${q.uid}${q.p.x.toFixed(1)},${q.p.z.toFixed(1)}`)}`;
      if (!dirty.current && key === last) return;
      dirty.current = false; last = key;
      if (v.follow && !drag.current) { v.cu = big && v.zoom <= f.fit * 1.02 ? plan.x0 + plan.width / 2 : mu; v.cv = big && v.zoom <= f.fit * 1.02 ? plan.z0 + plan.depth / 2 : mv; }
      const d = Math.min(devicePixelRatio || 1, 2.5); if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
      const g = c.getContext("2d")!; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = "#dfe5ea"; g.fillRect(0, 0, W, H);
      const [x, y] = toScreen(f, plan.x0, plan.z0); g.imageSmoothingQuality = "high"; g.drawImage(plan.image, x, y, plan.width * v.zoom, plan.depth * v.zoom);
      const way = visit.trail(); // where it came from and where it is going
      if (way) {
        const a = toScreen(f, ...toPlan(plan, way.from.x, way.from.z)), b = toScreen(f, ...toPlan(plan, way.to.x, way.to.z)); g.strokeStyle = MAN; g.lineWidth = 3; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#fff"; for (const q of [a, b]) { g.beginPath(); g.arc(q[0], q[1], 5, 0, HEAD); g.fill(); g.stroke(); }
      }
      for (const q of pals) { // the other people of the link, by name
        const [x, y] = toScreen(f, ...toPlan(plan, q.p.x, q.p.z)); person(g, x, y, 0.85, colourOf(q.uid)); g.font = "600 11px system-ui"; g.textAlign = "center"; g.lineWidth = 3.5; g.strokeStyle = "#fff"; g.fillStyle = "#14181f"; g.strokeText(q.nome, x, y + 13); g.fillText(q.nome, x, y + 13);
      }
      const [px, py] = toScreen(f, mu, mv), [du, dw] = toPlan(plan, -Math.sin(me.yaw), -Math.cos(me.yaw)), a = Math.atan2(dw, du), held = drag.current;
      const cone = g.createRadialGradient(px, py, 2, px, py, 40); cone.addColorStop(0, "rgba(242,140,24,.6)"); cone.addColorStop(1, "rgba(242,140,24,0)");
      g.fillStyle = cone; g.beginPath(); g.moveTo(px, py); g.arc(px, py, 40, a - 0.55, a + 0.55); g.closePath(); g.fill();
      g.fillStyle = "rgba(20,24,31,.28)"; g.beginPath(); g.ellipse(px, py, 7, 3.2, 0, 0, HEAD); g.fill();
      if (!held) person(g, px, py, 1, MAN);
      else { // the person hangs from the finger, above the spot where it will land
        g.fillStyle = held.ok ? "rgba(22,163,74,.35)" : "rgba(220,38,38,.35)"; g.strokeStyle = held.ok ? "#15803d" : "#c62828"; g.lineWidth = 2; g.beginPath(); g.ellipse(held.x, held.y, 11, 6, 0, 0, HEAD); g.fill(); g.stroke();
        person(g, held.x, held.y - 7, 1.25, MAN);
      }
      const [nx, nz] = visit.north(), [nu, nv] = toPlan(plan, nx, nz), cx = W - 22, cy = H - 24; // true north
      g.save(); g.translate(cx, cy); g.fillStyle = "rgba(255,255,255,.88)"; g.beginPath(); g.arc(0, 0, 16, 0, HEAD); g.fill(); g.rotate(Math.atan2(nu, -nv));
      g.fillStyle = "#c62828"; g.beginPath(); g.moveTo(0, -14); g.lineTo(5, 1); g.lineTo(-5, 1); g.closePath(); g.fill(); g.fillStyle = "#8a94a3"; g.beginPath(); g.moveTo(0, 14); g.lineTo(5, 1); g.lineTo(-5, 1); g.closePath(); g.fill();
      g.fillStyle = "#fff"; g.font = "700 8px system-ui"; g.textAlign = "center"; g.fillText("N", 0, -1.5); g.restore();
    };
    draw(); return () => cancelAnimationFrame(id);
  }, [open, plan, big, visit, frame]);

  // One finger or the mouse: on the person = carry it; elsewhere = move the plan; a tap = go there. Two fingers = zoom.
  const touch = useRef(new Map<number, { x: number; y: number }>()), press = useRef<{ x: number; y: number; far: boolean; man: boolean } | null>(null), pinch = useRef(0);
  const at = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const say = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 1800); };
  const zoom = (k: number) => { const f = frame(); if (!f) return; f.v.zoom = Math.max(f.fit * 0.8, Math.min(60, f.v.zoom * k)); dirty.current = true; };
  const drop = async (x: number, y: number) => { const f = frame(); if (!f) return; const [wx, wz] = toWorld(f, x, y); const ok = await visit.dropAt(wx, wz, ui.storey); if (!ok) say("Não há piso livre aí"); else { view.current.follow = true; setBig(false); } dirty.current = true; }; // the large map steps aside to show the way
  const down = (e: React.PointerEvent) => {
    const p = at(e), f = frame(); if (!f) return; e.currentTarget.setPointerCapture(e.pointerId); touch.current.set(e.pointerId, p);
    if (touch.current.size === 2) { const [a, b] = [...touch.current.values()] as [typeof p, typeof p]; pinch.current = Math.hypot(a.x - b.x, a.y - b.y); press.current = null; drag.current = null; return; }
    const me = visit.where(), [x, y] = toScreen(f, ...toPlan(plan!, me.x, me.z)), man = !locked && Math.abs(p.x - x) < 18 && p.y > y - 36 && p.y < y + 12;
    press.current = { ...p, far: false, man };
  };
  const move = (e: React.PointerEvent) => {
    const p = at(e), f = frame(), q = touch.current.get(e.pointerId); if (!f || !q) { if (f && cv.current) { const me = visit.where(), [x, y] = toScreen(f, ...toPlan(plan!, me.x, me.z)); cv.current.style.cursor = !locked && Math.abs(p.x - x) < 18 && p.y > y - 36 && p.y < y + 12 ? "grab" : "pointer"; } return; }
    touch.current.set(e.pointerId, p);
    if (touch.current.size === 2) { const [a, b] = [...touch.current.values()] as [typeof p, typeof p], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch.current) zoom(d / pinch.current); pinch.current = d; return; }
    const s = press.current; if (!s) return;
    if (!s.far && Math.hypot(p.x - s.x, p.y - s.y) < 5) return; s.far = true;
    if (s.man) { const [wx, wz] = toWorld(f, p.x, p.y); drag.current = { ...p, ok: visit.canLand(wx, wz, ui.storey) }; }
    else { f.v.follow = false; f.v.cu -= (p.x - q.x) / f.v.zoom; f.v.cv -= (p.y - q.y) / f.v.zoom; }
    dirty.current = true;
  };
  const up = (e: React.PointerEvent) => {
    touch.current.delete(e.pointerId); pinch.current = 0; const s = press.current, d = drag.current, p = at(e); press.current = null; drag.current = null; dirty.current = true;
    if (e.type !== "pointerup" || !s || locked) return;
    if (d) void drop(p.x, p.y); else if (!s.far && !s.man) void drop(p.x, p.y);
  };
  if (!open) return <button className="v-map-open" onClick={() => setOpen(true)}>Mapa</button>;
  return (
    <div ref={box} className={`v-map ${big ? "big" : ""}`} style={pos ? { left: pos.x, top: pos.y } : undefined}>
      <canvas ref={cv} role="img" aria-label={`Planta: ${plan?.name ?? "carregando"}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.0014))} />
      <div className="v-map-bar" title="Arraste para mudar o mapa de lugar" onPointerDown={hold} onPointerMove={carry} onPointerUp={leave} onPointerCancel={leave}><b>{plan?.name ?? (none ? "Sem planta aqui" : "Desenhando a planta…")}</b><button onClick={() => zoom(1.4)} aria-label="Aproximar">+</button><button onClick={() => zoom(1 / 1.4)} aria-label="Afastar">−</button><button onClick={() => setBig((b) => !b)} aria-label={big ? "Reduzir mapa" : "Ampliar mapa"}>{big ? "⤡" : "⤢"}</button><button onClick={() => { setBig(false); setOpen(false); }} aria-label="Fechar mapa">✕</button></div>
      {msg ? <span className="v-map-tip" role="status">{msg}</span> : big && !locked && <span className="v-map-tip">Arraste o boneco ou toque em um lugar da planta</span>}
    </div>
  );
}
