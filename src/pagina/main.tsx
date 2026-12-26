import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Viewer } from "@app/viewer";
import VisitBar, { type Adding } from "@app/VisitBar";
import { defaultFilters, excludedIds, type ElementMeta } from "@app/lib/ifc-categories";
import type { Visit, VisitState, VisitUi } from "@app/lib/visit/visit";
import type { IfcHints } from "@app/lib/visit/door-hints";
import { isBed } from "@app/lib/visit/beds";
import { screenKind } from "@app/lib/visit/screens";
import { disciplineOf, visitShows, type Layer } from "@app/lib/visit/finishes";
import { adrift, matched, overlap, shift, standing, type Standing } from "@app/lib/visit/align";
import { getTour, TOUR_VERSION, type Tour, type TourModel, type ToVisit } from "@app/lib/visit/tour-link";
import { placeOf } from "@app/lib/visit/solar";
import { useNotes } from "@app/useNotes";
import { INSIDE, tell, TOUR } from "./frame";
import { useMeet } from "./useMeet";
import { useUnreal } from "./useUnreal";
import { packPhotos } from "@app/lib/visit/fotos";
import { sameViews } from "./iguais";
import { usePhotos } from "./usePhotos";
import { useAccount } from "./useAccount";
import workerUrl from "./convert.worker?worker&url";
import "@app/styles.css";
import "./page.css";

const root = document.documentElement;
const here = (p: string) => new URL(p, document.baseURI).href;
const bytesOf = async (p: string) => { const r = await fetch(here(p)); if (!r.ok) throw new Error(`não carregou ${p} (${r.status})`); return r.arrayBuffer(); };
// The hosted page runs in a sealed frame that only takes classic workers, so module syntax is removed first.
const script = async (p: string) => URL.createObjectURL(new Blob([new TextDecoder().decode(await bytesOf(p)).replace(/import\.meta\.url/g, "self.location.href").replace(/export\s*\{[^}]*\};?\s*(\/\/# sourceMappingURL=.*)?\s*$/, "")], { type: "text/javascript" }));
const br = (n: number, d = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const secs = (ms: number) => `${br(ms / 1000, 1)} s`;

interface Item { id: string; name: string; size: number; status: string; pct?: number; convert?: number; meta?: ElementMeta[]; off?: Set<number>; bad?: boolean; hints?: IfcHints; layer?: Layer; stand?: Standing; note?: string; fix?: [number, number, number]; move?: [number, number, number]; /** no 3D elements in the file */ empty?: boolean; /** so far away that it cannot belong to the scene */ far?: boolean; /** switched off for the visit only */ skip?: boolean; /** position and filters set in IFC Merger */ from?: Pick<TourModel, "placement" | "filters" | "key" | "layer"> & { /** place in the package */ n: number; auto: boolean } }
const ZERO = { dx: 0, dy: 0, dz: 0, angle: 0, cx: 0, cy: 0 };
/** Is this model where the first one is? If not, says how far and, when the columns agree, how to move it. */
function place(s: Standing, base: Item): Partial<Item> {
  const o = overlap(s, base.stand!), same = matched(s, base.stand!), off = o.share < 0.3 || o.high < 0.15, m = shift(s, base.stand!), far = m ? Math.hypot(m.by.x, m.by.z) : 0;
  if (!off && (same > 0.4 || !m || far < 0.3)) return { note: undefined, fix: undefined, far: false };
  const up = Math.abs(o.up) > 6 && o.high < 0.15 ? -o.up : 0, d = m ? far : o.away, say = `${d < 1000 ? br(d, 1) + " m" : br(d / 1000, 1) + " km"}`;
  return { far: off && o.away > 1000, note: off ? `Está a ${say} de ${base.name}${up ? `, com ${br(Math.abs(o.up), 1)} m de diferença de altura` : ""}. ${o.away < 50 ? "Pode ser uma parte separada da obra, e aí está certo, ou um arquivo com coordenadas diferentes." : "Os arquivos usam coordenadas diferentes, por isso não aparecem juntos na visita."}` : `Os pilares parecem estar a ${say} dos de ${base.name}.`, fix: m ? [m.by.x, -m.by.z, up] : undefined };
}
const LAYERS: Record<Layer, string> = { arch: "Arquitetura", struct: "Estrutura", mep: "Instalações" };
interface Result { prep: number; fps: number | null; worst: number | null; air: number | null; info: NonNullable<Visit["info"]>; doorsTotal: number }

const KIND: Record<string, string> = { wall: "paredes", floor: "pisos", ceiling: "tetos", door: "portas", frame: "esquadrias", trim: "ferragens", rail: "guarda-corpos", glass: "vidros", roof: "cobertura", sheet: "telhas", clay: "telhas cerâmicas", furniture: "móveis", ceramic: "louças", generic: "genéricos", site: "terreno", concrete: "concreto", steel: "aço", mep: "instalações", archConcrete: "concreto aparente" };
function gpu(v: Viewer | null) { try { const g = v!.renderer.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"); return String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); } catch { return "não informado"; } }

function App() {
  const host = useRef<HTMLDivElement>(null), input = useRef<HTMLDivElement>(null), viewer = useRef<Viewer | null>(null), parts = useRef<{ wasm: ArrayBuffer; conv: string } | null>(null);
  const [items, setItems] = useState<Item[]>([]), [error, setError] = useState(""), [ready, setReady] = useState(false), [visiting, setVisiting] = useState(false);
  const [ui, setUi] = useState<VisitUi | null>(null), [visit, setVisit] = useState<Visit | null>(null), [result, setResult] = useState<Result | null>(null), [copied, setCopied] = useState(false), [drag, setDrag] = useState(false);
  const all = useRef(items); all.current = items;
  const live = useRef<{ t0: number; prep: number; gaps: number[]; air: number[]; visit: Visit | null }>({ t0: 0, prep: 0, gaps: [], air: [], visit: null });
  // Live presentation, when inside the merger: `following` = this screen shows the presenter's visit.
  const follow = useRef({ on: false, s: null as VisitState | null });
  useEffect(() => {
    if (!INSIDE) return;
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== window.parent || e.origin !== location.origin || m?.ifcTour !== 1) return;
      const f = follow.current, v = live.current.visit;
      if (m.t === "estado") { f.s = m.s as VisitState; if (f.on) v?.follow(f.s); return; }
      if (m.t !== "seguir" || m.on === f.on) return; f.on = m.on; v?.follow(m.on ? f.s ?? v.state() : null);
    };
    window.addEventListener("message", hear); return () => window.removeEventListener("message", hear);
  }, []);
  const meet = useMeet(visit, ui?.phase === "ready" && ui.mode !== "enter", ui?.who);
  const unreal = useUnreal(visit, () => tour?.title ?? ""), photos = usePhotos(visit, () => tour?.title ?? items.find((x) => x.meta && !x.empty && !x.far && !x.skip)?.name.replace(/\.ifc$/i, "") ?? ""), account = useAccount(), [mine, setMine] = useState(false);
  const patch = (id: string, p: Partial<Item>) => setItems((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));

  useEffect(() => { void (async () => {
    try {
      const [wasm, conv, frag] = await Promise.all([bytesOf("web-ifc.wasm"), script(`assets/${workerUrl.split("/").pop()}`), script("fragments-worker.js")]);
      parts.current = { wasm, conv };
      viewer.current = new Viewer(host.current!, frag, true);
      viewer.current.setLook("theme", root.dataset.theme === "dark", true);
      (window as unknown as { trial: unknown }).trial = { viewer: viewer.current, live: live.current };
      setReady(true);
    } catch (e) { setError(`Este navegador não conseguiu iniciar o 3D: ${e instanceof Error ? e.message : e}. Tente no Chrome ou no Edge.`); }
  })(); }, []);

  const queue = useRef(Promise.resolve()), gone = useRef(new Set<string>());
  /** The pictures kept so far showed other models: they cannot be made any more. */
  const dropShots = () => { const m = live.current.visit?.moments, n = m?.list.length ?? 0; m?.clear(); return n ? ` ${n === 1 ? "A captura feita antes saiu da lista" : `As ${n} capturas feitas antes saíram da lista`}, porque mostravam outros modelos.` : ""; };
  /** Closes one model, in the visit too. The others stay as they are. */
  const drop = async (x: Item) => {
    if (gone.current.has(x.id)) return; gone.current.add(x.id); while (joining.current) await new Promise((ok) => setTimeout(ok, 150)); // one change at a time
    setError("");
    if (visiting && x.meta && inside.current.has(x.id)) { setJoin({ text: `Retirando ${x.name}…` }); await new Promise((ok) => setTimeout(ok, 30)); await viewer.current!.shrinkVisit(x.id); setJoin({ text: `${x.name} saiu da visita.${dropShots()}` }); }
    inside.current.delete(x.id); const left = all.current.filter((y) => y.id !== x.id), base = left.find((y) => y.stand);
    setItems(left.map((y) => (y === base ? { ...y, note: undefined, fix: undefined } : y.stand && base ? { ...y, note: undefined, fix: undefined, ...place(y.stand, base) } : y)));
    if (x.meta) await viewer.current!.remove(x.id); if (!left.length) setResult(null);
  };
  /** Shows a converted model and finds out what it is and where it stands. */
  const settle = async (id: string, name: string, frag: Uint8Array, hints: IfcHints, from?: Item["from"]) => {
    const v = viewer.current!; await v.load(id, frag, { ...ZERO, ...from?.placement });
    const meta = await v.elementMeta(id), layer = (from?.layer as Layer | undefined) ?? disciplineOf(meta, name), boxes = meta.length ? await v.model(id)!.getBoxes(meta.map((m) => m.id)) : [], empty = boxes.every((b) => b.isEmpty() || !Number.isFinite(b.min.x) || b.max.distanceTo(b.min) < 1e-6);
    await v.setHidden(id, [...excludedIds(meta, from?.filters ?? defaultFilters(meta).filters)]);
    if (gone.current.has(id)) { await v.remove(id); return; }
    if (empty) { v.setVisible(id, false); patch(id, { status: "", meta, layer, hints, empty, note: undefined }); return; }
    const stand = await standing(v.model(id)!, meta), base = all.current.find((x) => x.stand && x.id !== id && !x.far), at = base ? place(stand, base) : {};
    if (from?.auto) { at.far = false; at.note = at.fix = undefined; } // chosen by whoever opened the tour
    if (from && !at.far) { at.note = undefined; at.fix = undefined; } // whoever placed it in the merger knows where it goes
    if (at.far) v.setVisible(id, false); // hundreds of metres of nothing would shrink the rest to a dot
    patch(id, { status: "", meta, layer, stand, hints, from, ...at }); v.fit();
  };
  const settling = useRef(settle); settling.current = settle;
  const add = useCallback((files: { name: string; data: () => Promise<ArrayBuffer>; size: number }[]) => {
    const fresh = files.filter((f) => /\.ifc$/i.test(f.name) && !all.current.some((x) => x.name === f.name && x.size === f.size));
    if (!fresh.length) { setError(files.some((f) => /\.ifc$/i.test(f.name)) ? "Esse arquivo já está aberto." : "Escolha arquivos .ifc."); return; }
    setError(""); setResult(null);
    for (const f of fresh) {
      const id = Math.random().toString(36).slice(2);
      setItems((l) => [...l, { id, name: f.name, size: f.size, status: "Na fila" }]);
      queue.current = queue.current.then(async () => {
        try {
          if (gone.current.has(id)) return; patch(id, { status: "Convertendo", pct: 0 });
          const bytes = new Uint8Array(await f.data()), w = new Worker(parts.current!.conv);
          const r = await new Promise<{ frag: Uint8Array; ms: number; hints: IfcHints }>((ok, no) => {
            w.onmessage = (e) => { if (e.data.frag) ok(e.data); else if (e.data.error) no(new Error(e.data.error)); else patch(id, { pct: e.data.pct }); };
            w.onerror = (e) => no(new Error(e.message || "a conversão parou, talvez por falta de memória"));
            w.postMessage({ bytes, wasm: parts.current!.wasm }, [bytes.buffer]);
          }).finally(() => w.terminate());
          if (gone.current.has(id)) return; patch(id, { status: "Abrindo", pct: undefined, convert: r.ms });
          await settling.current(id, f.name, r.frag, r.hints);
        } catch (e) { patch(id, { status: `Não abriu: ${e instanceof Error ? e.message : e}`, pct: undefined, bad: true }); }
      });
    }
  }, []);
  // Models that become ready with the visit open join it, one at a time; one that is out of place waits for an answer.
  const inside = useRef(new Set<string>()), joining = useRef(false), [join, setJoin] = useState<{ text: string; until?: number } | null>(null), [kept, setKept] = useState<string[]>([]);
  const waiting = visiting && ui?.phase === "ready" ? items.find((x) => x.meta && x.stand && !x.empty && !x.skip && !inside.current.has(x.id)) : undefined, asks = waiting?.note && !kept.includes(waiting.id) ? waiting : undefined;
  const forVisit = (x: Item) => { const f = x.from?.filters ?? defaultFilters(x.meta!).filters; viewer.current!.setVisible(x.id, true); if (tour?.photos) { x.off = excludedIds(x.meta!, f); return { id: x.id, name: x.name, meta: x.meta!, layer: x.layer, off: x.off, hints: x.hints?.doors }; } /* pictures of the merger: exactly what was on its screen */ const types = f.types.filter((t) => !visitShows(t, x.layer!)); x.off = excludedIds(x.meta!, { ...f, types }); if (types.includes("IFCBUILDINGELEMENTPROXY")) { const tv = x.meta!.filter((m) => m.type === "IFCBUILDINGELEMENTPROXY" && (screenKind(`${m.name ?? ""} ${m.family}`) || isBed(`${m.name ?? ""} ${m.family}`))); if (tv.length) { const off = excludedIds(x.meta!, { ...f, types: types.filter((t) => t !== "IFCBUILDINGELEMENTPROXY") }); x.off = new Set(x.off); for (const m of tv) if (!off.has(m.id)) x.off.delete(m.id); } } /* televisions drawn as generic elements are shown */ return { id: x.id, name: x.name, meta: x.meta!, layer: x.layer, off: x.off, hints: x.hints?.doors }; };
  useEffect(() => {
    if (!waiting || asks || joining.current) return;
    joining.current = true; inside.current.add(waiting.id); const x = waiting, say = (text: string) => setJoin({ text });
    say(`Incluindo ${x.name} na visita…`);
    void viewer.current!.growVisit([forVisit(x)], (p) => say(`Incluindo ${x.name} na visita… ${p}%`)).then((ok) => setJoin({ text: ok ? `${x.name} já está na visita${x.layer === "arch" ? "" : ". Use o Raio X para ver através das paredes"}.${dropShots()}` : `${x.name} não tem nada para mostrar na visita.` })).catch((e) => setJoin({ text: `Não foi possível incluir ${x.name}: ${e instanceof Error ? e.message : e}` })).finally(() => { joining.current = false; setItems((l) => [...l]); });
  });
  useEffect(() => { if (!join || joining.current) return; const h = setTimeout(() => setJoin(null), 7000); return () => clearTimeout(h); }, [join, items]);
  const align = async (x: Item) => {
    const v = viewer.current!, base = all.current.find((y) => y.stand && y.id !== x.id)!; if (!x.fix) return;
    const move = x.fix, p = { ...ZERO, ...x.from?.placement }; v.setVisible(x.id, true); v.place(x.id, { ...p, dx: p.dx + move[0], dy: p.dy + move[1], dz: p.dz + move[2] });
    const stand = await standing(v.model(x.id)!, x.meta!); patch(x.id, { note: undefined, stand, ...place(stand, base), fix: undefined, move }); v.fit();
  };
  // Models handed over by IFC Merger: already converted, placed and filtered. The visit opens by itself.
  const [tour, setTour] = useState<Omit<Tour, "models"> | null>(null), [wait, setWait] = useState(TOUR ? "Recebendo os modelos…" : ""), asked = useRef(false);
  useEffect(() => {
    if (!ready || !TOUR || asked.current) return; asked.current = true;
    void (async () => {
      let t: Tour | undefined; const t0 = Date.now();
      for (;;) { t = await getTour(TOUR); if (t ? t.state !== "preparing" || Date.now() - t.made > 300000 : Date.now() - t0 > 6000) break; await new Promise((ok) => setTimeout(ok, 250)); }
      if (!t) throw new Error("Este tour não está mais neste navegador. Volte ao IFC Merger e toque em Tour virtual de novo, ou abra os arquivos IFC aqui.");
      const { models, ...rest } = t; root.dataset.theme = t.theme; viewer.current!.setLook("theme", t.theme === "dark", true); document.title = `${t.title} · Tour virtual`; setTour(rest);
      if (t.v > TOUR_VERSION) throw new Error("O IFC Merger foi atualizado. Recarregue esta página para receber os modelos.");
      if (t.state !== "ready") throw new Error(`O IFC Merger não conseguiu enviar os modelos${t.error ? `: ${t.error}` : ""}. Volte a ele e tente de novo.`);
      const l = models.map((m) => ({ m, id: Math.random().toString(36).slice(2) })), from = (m: TourModel, n: number) => ({ placement: m.placement, filters: m.filters, key: m.key, layer: m.layer, n, auto: !!t!.auto });
      if (t.auto) follow.current = { on: t.auto.following, s: follow.current.s ?? ((t.auto.start as VisitState | undefined) ?? null) }; setItems(l.map(({ m, id }) => ({ id, name: m.name, size: m.size, status: "Na fila", from: from(m, l.findIndex((x) => x.id === id)) })));
      for (const [i, { m, id }] of l.entries()) {
        setWait(`Abrindo modelo ${i + 1} de ${l.length}…`); if (gone.current.has(id)) continue; patch(id, { status: "Abrindo" });
        try { await settling.current(id, m.name, new Uint8Array(await m.frag.arrayBuffer()), m.hints, from(m, i)); } catch (e) { patch(id, { status: `Não abriu: ${e instanceof Error ? e.message : e}`, bad: true }); }
      }
      // Placed by hand or not, a model hundreds of metres over the others would be a second building in the sky.
      if (t.auto) { setWait(""); setTimeout(() => { if (all.current.some((x) => x.meta && !x.empty)) setVisiting(true); else setError("Os modelos recebidos não têm elementos 3D para visitar."); }, 60); return; }
      const up = all.current.filter((x) => x.meta && !x.empty && !x.far && x.stand); adrift(up.map((x) => x.stand!)).forEach((h, i) => { if (h === null) return; viewer.current!.setVisible(up[i]!.id, false); patch(up[i]!.id, { skip: true, note: `Está ${br(Math.abs(h), 1)} m ${h > 0 ? "acima" : "abaixo"} dos outros modelos, por isso veio desligado. Para usá-lo, acerte o DZ no IFC Merger e abra o Tour virtual de novo.` }); });
      setWait(""); setTimeout(() => { if (all.current.some((x) => x.meta && !x.empty && !x.far)) viewer.current!.fit(); /* the visitor chooses the models and starts */ else setError("Os modelos recebidos não têm elementos 3D para visitar."); }, 60);
    })().catch((e) => { setWait(""); setError(e instanceof Error ? e.message : String(e)); });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const built = tour?.photos && ui?.phase === "loading" ? Math.round((ui.pct ?? 0) / 2) : null;
  useEffect(() => { if (built !== null) tell({ t: "imagens", passo: "preparo", pct: built }); }, [built]);
  // Pictures of views chosen in the merger: this page only builds the scene, out of sight, and hands it over.
  const shot = useRef(false);
  useEffect(() => {
    const l = tour?.photos; if (!l || shot.current) return;
    if (error) { shot.current = true; tell({ t: "imagens", passo: "falhou", erro: error }); return; }
    if (!visit || (ui?.phase !== "ready" && ui?.phase !== "empty")) return; shot.current = true;
    void (async () => { if (ui.phase === "empty") throw new Error("os modelos não têm elementos para mostrar"); const m = visit.framed(l), same = (tour.partes ?? 1) > 1 ? null : await sameViews(visit, m), { blob } = await packPhotos(await visit.photoParts(tour.legenda?.local !== false, l.some((x) => x.entorno !== false)), m, tour.title, await visit.captions(m, tour.legenda, tour.title), same?.sem, tour.partes, (pct) => tell({ t: "imagens", passo: "preparo", pct: 50 + pct / 2 })); tell({ t: "imagens", passo: "enviar", cena: blob, vistas: l.length, titulo: tour.title, ...(same ? { iguais: same } : {}) }); })().catch((e) => tell({ t: "imagens", passo: "falhou", erro: e instanceof Error ? e.message : String(e) }));
  }, [tour, visit, ui?.phase, error]);
  // Sketches and measures: of the merger's project, or of these files when they were opened here.
  const files = !TOUR && items.length && items.every((x) => x.meta || x.bad) ? `arq:${items.map((x) => `${x.name}·${x.size}`).sort().join("|")}` : null;
  const marks = useNotes({ project: tour?.project, first: tour?.sketches, store: tour ? TOUR : files, models: items.map((x) => { const p = { ...ZERO, ...x.from?.placement }, m = x.move ?? [0, 0, 0]; return { id: x.id, key: x.from?.key, name: x.name, placement: { ...p, dx: p.dx + m[0], dy: p.dy + m[1], dz: p.dz + m[2] }, shown: !!x.meta && !x.skip && !x.far && !x.empty }; }) });
  /** To the merger, which stayed open in its own tab, or to its page. */
  const onOff = (x: Item, on: boolean) => { viewer.current!.setVisible(x.id, on); patch(x.id, { skip: !on }); viewer.current!.fit(); };
  const goBack = async () => { await marks.flush(); if (INSIDE) { tell({ t: "sair" }); return; } try { if (window.opener && !window.opener.closed) { window.opener.focus(); window.close(); } } catch { /* the other tab moved on */ } setTimeout(() => { if (!window.closed) location.assign(tour!.back); }, 250); };
  const pick = (l: FileList | null) => { if (l?.length) add([...l].map((f) => ({ name: f.name, size: f.size, data: () => f.arrayBuffer() }))); };
  const sample = async () => { try { const n = ["arquitetura", "estrutura", "eletrica", "hidraulica"], b = await Promise.all(n.map((x) => bytesOf(`exemplo/${x}.txt`))); add(n.map((x, i) => ({ name: `exemplo_${x}.ifc`, size: b[i]!.byteLength, data: async () => b[i]!.slice(0) }))); } catch (e) { setError(String(e)); } };

  const queued = visiting ? items.find((x) => !x.meta && x.status) : undefined;
  const adding: Adding = { pick: (l) => pick(l), models: items.map((x) => ({ id: x.id, name: x.name, info: x.empty ? "Sem elementos 3D" : x.meta ? LAYERS[x.layer!] + (inside.current.has(x.id) ? "" : " · fora da visita") : x.status, fixed: inside.current.has(x.id) && inside.current.size < 2 })), remove: (id) => { const x = all.current.find((y) => y.id === id); if (x) void drop(x); }, status: join?.text ?? (queued ? `${queued.name}: ${queued.status.toLowerCase()}${queued.pct != null ? ` ${queued.pct}%` : queued.bad ? "" : "…"}` : error || null),
    ask: asks && !joining.current ? { text: `${asks.name}: ${asks.note}`, yes: asks.fix ? "Alinhar pelos pilares" : "Incluir assim mesmo", onYes: () => { if (asks.fix) void align(asks); else setKept((k) => [...k, asks.id]); }, no: asks.fix ? "Incluir assim mesmo" : "Não incluir", onNo: () => { if (asks.fix) setKept((k) => [...k, asks.id]); else { inside.current.add(asks.id); setItems((l) => [...l]); } } } : null };
  const ready3d = items.filter((x) => x.meta && !x.empty && !x.far), open = ready3d.filter((x) => !x.skip), busy = items.some((x) => !x.meta && !x.bad);
  useEffect(() => {
    if (!visiting) return;
    let off = false; const L = live.current, F = follow.current, going = all.current.filter((x) => x.meta && !x.empty && !x.far && !x.skip);
    if (!F.on) tell({ t: "inicio", modelos: going.flatMap((x) => (x.from ? [{ n: x.from.n, layer: x.layer!, placement: x.move ? { ...x.from.placement, dx: x.from.placement.dx + x.move[0], dy: x.from.placement.dy + x.move[1], dz: (x.from.placement.dz ?? 0) + x.move[2] } : x.from.placement }] : [])) }); L.t0 = performance.now(); L.prep = 0; L.gaps = []; L.air = []; L.visit = null;
    viewer.current!.startVisit(input.current!, ((l) => { inside.current = new Set(l.map((x) => x.id)); joining.current = false; setJoin(null); return l.map(forVisit); })(all.current.filter((x) => x.meta && !x.empty && !x.far && !x.skip)), { map: tour?.site && { x: tour.site.x, y: tour.site.y, zero: tour.site.zero }, site: tour?.site ?? placeOf(all.current.filter((x) => x.meta && !x.skip).map((x) => ({ site: x.hints?.site, arch: x.layer === "arch" }))), people: (n) => bytesOf(`pessoas/${n === "tv.bin" ? "tv.mp4" : n}`), ...(INSIDE ? { onState: (s: VisitState) => tell({ t: "estado", s }), following: F.on, start: F.s ?? undefined } : {}), onUi: (u) => { if (off) return; if (u.phase === "ready" && !L.prep) L.prep = performance.now() - L.t0; setUi(u); } })
      .then((v) => { if (!off) { setVisit(v); L.visit = v; if (F.on && F.s) v.follow(F.s); } }).catch((e) => { setError(`A visita não abriu: ${e instanceof Error ? e.message : e}`); setVisiting(false); });
    // Smoothness: time between frames, only while the picture is moving.
    let last = 0, pose = "";
    const tick = (t: number) => { if (off) return; requestAnimationFrame(tick); const v = L.visit; if (!v || !L.prep || document.hidden) { last = 0; return; } const p = v.camera.matrixWorld.elements.map((x) => x.toFixed(4)).join(); if (last && p !== pose && t - last < 2000) (v.airborne ? L.air : L.gaps).push(t - last); pose = p; last = t; };
    requestAnimationFrame(tick);
    return () => { off = true; };
  }, [visiting]);
  const exit = useCallback(() => {
    const L = live.current, info = L.visit?.info;
    if (info && L.prep) {
      const g = L.gaps.slice(5).sort((a, b) => a - b), at = (q: number) => 1000 / g[Math.min(g.length - 1, Math.floor(g.length * q))]!;
      setResult({ prep: L.prep, fps: g.length > 60 ? at(0.5) : null, worst: g.length > 60 ? at(0.95) : null, air: L.air.length > 30 ? 1000 / [...L.air].sort((a, b) => a - b)[L.air.length >> 1]! : null, info, doorsTotal: Object.entries(info.doorKinds).reduce((n, [k, v]) => (k === "hardware" ? n : n + v), 0) });
    }
    if (document.fullscreenElement) void document.exitFullscreen();
    viewer.current?.endVisit(); L.visit = null; setVisit(null); setUi(null); setVisiting(false); setCopied(false); tell({ t: "sair" });
  }, []);

  const rows: [string, string, string][] = result ? [
    ["Fluidez ao andar", result.fps === null ? "Ande mais alguns segundos para medir" : `${br(result.fps)} quadros por segundo`, result.fps === null ? "" : result.fps >= 40 ? "Boa" : result.fps >= 24 ? "Aceitável" : "Fraca"],
    ["No sobrevoo", result.air === null ? "—" : `${br(result.air)} quadros por segundo`, result.air === null ? "" : result.air >= 24 ? "Boa" : result.air >= 14 ? "Aceitável" : "Fraca"],
    ["Nos piores momentos", result.worst === null ? "—" : `${br(result.worst)} quadros por segundo`, result.worst === null ? "" : result.worst >= 24 ? "Boa" : result.worst >= 14 ? "Aceitável" : "Fraca"],
    ["Preparar a visita", secs(result.prep), result.prep < 10000 ? "Boa" : result.prep < 30000 ? "Aceitável" : "Fraca"],
    ["Portas que dão passagem", result.doorsTotal ? `${br((result.info.moving + result.info.doorKinds.ajar))} de ${br(result.doorsTotal)}` : "O modelo não tem portas", !result.doorsTotal ? "" : (result.info.moving + result.info.doorKinds.ajar) >= result.doorsTotal * 0.8 ? "Boa" : (result.info.moving + result.info.doorKinds.ajar) >= result.doorsTotal * 0.4 ? "Aceitável" : "Fraca"],
    ["Elementos fora da visita", result.info.dropped ? `${br(result.info.dropped)} de estrutura e instalações` : "Nenhum", result.info.dropped ? "Aceitável" : "Boa"],
    ["Qualidade da imagem", ["Reduzida, para manter a fluidez", "Média, sem sombra de contato", "Completa"][result.info.quality]!, ["Fraca", "Aceitável", "Boa"][result.info.quality]!],
  ] : [];
  const report = () => ["Tour virtual IFC 3D", ...rows.map((r) => `${r[0]}: ${r[1]}${r[2] ? ` (${r[2]})` : ""}`), `Tipos de porta: ${br(result!.info.doorKinds.leaf)} com folha, ${br(result!.info.doorKinds.ajar)} já desenhadas abertas, ${br(result!.info.doorKinds.whole)} sem folha separada, ${br(result!.info.doorKinds.fixed)} fixas; ${br(result!.info.doorKinds.hardware)} ferragens presas às folhas; ${br(result!.info.cut)} com parede aberta no vão`, ...(result!.info.flaps ? [`Balcões com tampo que levanta: ${result!.info.flaps}`] : []), ...(result!.info.gates ? [`Catracas e cancelas: ${result!.info.gates}`] : []), ...(result!.info.closets ? [`Portas de shaft, só para ver dentro: ${result!.info.closets}`] : []), `Elevadores: ${result!.info.lifts.length ? result!.info.lifts.join("; ") : "nenhum com duas paradas"}`, `Lajes tratadas como telhado: ${br(result!.info.roofs)}`, `Outras portas consideradas: ${result!.info.rivals.length ? `\n  ${result!.info.rivals.join("\n  ")}` : "nenhuma"}`, `Pavimentos em relação ao terreno: ${result!.info.levels}`, `Entrada escolhida: ${result!.info.entry}`, ...(result!.info.fixedNames.length ? [`Portas fixas: ${result!.info.fixedNames.slice(0, 8).join("; ")}`] : []), `Triângulos: ${br(result!.info.triangles)} de ${br(result!.info.original)} no arquivo (${Object.entries(result!.info.byKind).sort((a, b) => b[1]! - a[1]!).slice(0, 5).map(([k, n]) => `${KIND[k] ?? k} ${br((n! / result!.info.triangles) * 100)}%`).join(", ")})`, ...open.map((x, i) => `Modelo ${i + 1}: ${br(x.size / 1e6, 1)} MB, ${br(x.meta!.length)} elementos, ${x.from ? "recebido do IFC Merger" : `conversão ${secs(x.convert ?? 0)}`}, ${LAYERS[x.layer!]}${x.note ? " (FORA DE POSIÇÃO: " + x.note + ")" : ""}${x.move ? `, alinhado DX ${br(x.move[0], 2)} DY ${br(x.move[1], 2)} DZ ${br(x.move[2], 2)}` : ""}`), ...((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory ? [`Memória usada: ${br((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6)} MB`] : []), `Tela: ${innerWidth} × ${innerHeight}, densidade ${br(devicePixelRatio, 1)}`, `Placa de vídeo: ${gpu(viewer.current)}`].join("\n");
  const [text, setText] = useState("");
  const [small, setSmall] = useState(false); // the panel folded into a bar, so that the model can be seen
  useEffect(() => { if (error || result || !items.length) setSmall(false); }, [error, result, items.length]);
  const pending = items.filter((x) => x.status && !x.bad).length, notes = items.filter((x) => x.note || x.bad).length;
  const copy = async () => { const t = report(); try { await navigator.clipboard.writeText(t); setCopied(true); } catch { setText(t); } };

  return (
    <div className={`app trial ${visiting ? "visiting" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => { if (!e.relatedTarget) setDrag(false); }} onDrop={(e) => { e.preventDefault(); setDrag(false); if (ready) pick(e.dataTransfer.files); }}>
      <main className="stage">
        <div ref={host} className="canvas" />
        <section className={`card t-panel ${drag ? "drag" : ""} ${small ? "small" : ""}`}>
          <div className="t-head"><h1>{tour?.title ?? "Tour virtual IFC 3D"}</h1>{items.length > 0 && <button className="t-fold" aria-expanded={!small} onClick={() => setSmall(!small)}><span>{small ? "Expandir" : "Recolher"}</span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={small ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg></button>}</div>
          {small ? <div className="t-bar"><span role="status">{pending ? `Preparando ${pending} de ${items.length} modelos…` : `${items.length} ${items.length > 1 ? "modelos" : "modelo"}${notes ? ` · ${notes} com aviso` : ""}`}</span>{ready3d.length > 0 && <button className="primary" disabled={busy || !open.length} onClick={() => setVisiting(true)}>{result ? "Visitar de novo" : tour ? "Iniciar tour" : "Visitar"}</button>}</div> : <>
          {account && (account.email ? <div className="t-user"><button aria-expanded={mine} onClick={() => setMine(!mine)}><i aria-hidden="true">{account.email[0]!.toUpperCase()}</i><span>{account.email}</span></button>{mine && <button className="t-sec" onClick={() => { setMine(false); account.leave(); }}>Sair da conta</button>}</div>
            : <div className="t-user"><button className="t-sec" onClick={account.enter}>👤 Entrar</button><span>Para receber imagens fotorrealistas do tour por e-mail. A conta é a mesma do IFC Merger.</span></div>)}
          {wait && <p role="status">{wait}</p>}
          {!items.length && !wait && <p>Abra os IFC de um projeto e caminhe por dentro dele. No final, a página mostra se este aparelho dá conta.</p>}
          {error && <p className="t-err" role="alert">{error}</p>}
          {tour && !result && !wait && ready3d.length > 1 && <p>Desmarque o que não quer ver no tour. Os modelos do IFC Merger não mudam.</p>}
          {items.length > 0 && <ul>{items.map((x) => <li key={x.id} className={x.skip ? "t-off" : ""}><div className="t-top">{x.meta && !x.empty && !x.far && items.length > 1 ? <label className="t-on"><input type="checkbox" checked={!x.skip} onChange={(e) => onOff(x, e.target.checked)} /><b>{x.name}</b></label> : <b>{x.name}</b>}<button className="t-del" aria-label={`Excluir ${x.name}`} title={tour ? "Tirar deste tour (o IFC Merger não muda)" : "Excluir este modelo"} onClick={() => void drop(x)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg></button></div><span className={x.bad ? "t-err" : ""}>{x.status ? `${x.status}${x.pct != null ? ` ${x.pct}%` : ""}` : x.empty ? "Sem elementos 3D: o arquivo só traz a lista de pavimentos. Fica fora da visita." : `${br(x.meta!.length)} elementos${x.convert ? ` · convertido em ${secs(x.convert)}` : ""}${x.far || x.skip ? " · fora da visita" : ""}`}</span>{x.layer && !x.empty && <label className="t-layer">Tratar como <select value={x.layer} onChange={(e) => patch(x.id, { layer: e.target.value as Layer })}>{(Object.keys(LAYERS) as Layer[]).map((k) => <option key={k} value={k}>{LAYERS[k]}</option>)}</select></label>}{x.note && <p className="t-warn">{x.note}{x.fix ? <button onClick={() => void align(x)}>Alinhar pelos pilares</button> : x.from ? "" : " Não achei pilares em comum para alinhar sozinho."}</p>}{x.move && !x.note && <span>Alinhado: DX {br(x.move[0], 2)} · DY {br(x.move[1], 2)} · DZ {br(x.move[2], 2)} m</span>}</li>)}</ul>}
          {result && !tour && <table><caption>Resultado neste aparelho</caption><tbody>{rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td className={`t-${r[2]}`}>{r[2]}</td></tr>)}</tbody></table>}
          <div className="t-act">
            {ready3d.length > 0 && <button className="primary" disabled={busy || !open.length} onClick={() => setVisiting(true)}>{result ? "Visitar de novo" : tour ? "Iniciar tour" : "Visitar"}</button>}
            {tour && <button className="t-sec" onClick={() => void goBack()}>{tour.direct ? "Abrir no IFC Merger" : "Voltar ao IFC Merger"}</button>}
            {result && <button className="t-sec" onClick={() => void copy()}>{copied ? "Copiado" : "Copiar resultado"}</button>}
            {!wait && !INSIDE && <label className={open.length ? "t-sec" : "primary t-file"} aria-disabled={!ready}>{items.length ? "Adicionar IFC" : "Abrir arquivos IFC"}<input type="file" accept=".ifc,.IFC" multiple disabled={!ready} onChange={(e) => { pick(e.target.files); e.target.value = ""; }} /></label>}
            {!items.length && !TOUR && <button className="t-sec" disabled={!ready} onClick={() => void sample()}>Ver um exemplo</button>}
          </div>
          {text && <textarea readOnly value={text} rows={8} onFocus={(e) => e.target.select()} aria-label="Resultado para copiar" />}
          {!items.length && <p className="t-small">Os arquivos são lidos só neste aparelho e não são enviados; só quem pede imagens fotorrealistas envia a cena da visita. Arquitetura, estrutura e instalações podem vir em arquivos separados.</p>}</>}
        </section>
        {visiting && <div className="visit"><div ref={input} className="visit-in" /><VisitBar visit={visit} ui={ui} title={tour?.title ?? open[0]?.name.replace(/\.ifc$/i, "") ?? ""} onExit={() => { void marks.flush(); exit(); }} adding={INSIDE ? undefined : adding} direct={tour?.direct} notes={marks} meet={meet} unreal={unreal} photos={photos} /></div>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
