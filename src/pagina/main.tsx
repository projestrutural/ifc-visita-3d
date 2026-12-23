import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Viewer } from "@app/viewer";
import VisitBar, { type Adding } from "@app/VisitBar";
import { defaultFilters, excludedIds, type ElementMeta } from "@app/lib/ifc-categories";
import type { Visit, VisitUi } from "@app/lib/visit/visit";
import type { IfcHints } from "@app/lib/visit/door-hints";
import { disciplineOf, visitShows, type Layer } from "@app/lib/visit/finishes";
import { matched, overlap, shift, standing, type Standing } from "@app/lib/visit/align";
import workerUrl from "./convert.worker?worker&url";
import "@app/styles.css";
import "./page.css";

const root = document.documentElement; root.dataset.theme ||= matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
const here = (p: string) => new URL(p, document.baseURI).href;
const bytesOf = async (p: string) => { const r = await fetch(here(p)); if (!r.ok) throw new Error(`não carregou ${p} (${r.status})`); return r.arrayBuffer(); };
// The hosted page runs in a sealed frame that only takes classic workers, so module syntax is removed first.
const script = async (p: string) => URL.createObjectURL(new Blob([new TextDecoder().decode(await bytesOf(p)).replace(/import\.meta\.url/g, "self.location.href").replace(/export\s*\{[^}]*\};?\s*(\/\/# sourceMappingURL=.*)?\s*$/, "")], { type: "text/javascript" }));
const br = (n: number, d = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const secs = (ms: number) => `${br(ms / 1000, 1)} s`;

interface Item { id: string; name: string; size: number; status: string; pct?: number; convert?: number; meta?: ElementMeta[]; off?: Set<number>; bad?: boolean; hints?: IfcHints; layer?: Layer; stand?: Standing; note?: string; fix?: [number, number, number]; move?: [number, number, number] }
/** Is this model where the first one is? If not, says how far and, when the columns agree, how to move it. */
function place(s: Standing, base: Item): Partial<Item> {
  const o = overlap(s, base.stand!), same = matched(s, base.stand!), off = o.share < 0.3 || o.high < 0.15, m = shift(s, base.stand!), far = m ? Math.hypot(m.by.x, m.by.z) : 0;
  if (!off && (same > 0.4 || !m || far < 0.3)) return { note: undefined, fix: undefined };
  const up = Math.abs(o.up) > 6 && o.high < 0.15 ? -o.up : 0, d = m ? far : o.away, say = `${d < 1000 ? br(d, 1) + " m" : br(d / 1000, 1) + " km"}`;
  return { note: off ? `Está a ${say} de ${base.name}${up ? `, com ${br(Math.abs(o.up), 1)} m de diferença de altura` : ""}. ${o.away < 50 ? "Pode ser uma parte separada da obra, e aí está certo, ou um arquivo com coordenadas diferentes." : "Os arquivos usam coordenadas diferentes, por isso não aparecem juntos na visita."}` : `Os pilares parecem estar a ${say} dos de ${base.name}.`, fix: m ? [m.by.x, -m.by.z, up] : undefined };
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
  /** Closes one model, in the visit too. The others stay as they are. */
  const drop = async (x: Item) => {
    if (gone.current.has(x.id)) return; gone.current.add(x.id); while (joining.current) await new Promise((ok) => setTimeout(ok, 150)); // one change at a time
    setError("");
    if (visiting && x.meta && inside.current.has(x.id)) { setJoin({ text: `Retirando ${x.name}…` }); await new Promise((ok) => setTimeout(ok, 30)); await viewer.current!.shrinkVisit(x.id); setJoin({ text: `${x.name} saiu da visita.` }); }
    inside.current.delete(x.id); const left = all.current.filter((y) => y.id !== x.id), base = left.find((y) => y.stand);
    setItems(left.map((y) => (y === base ? { ...y, note: undefined, fix: undefined } : y.stand && base ? { ...y, note: undefined, fix: undefined, ...place(y.stand, base) } : y)));
    if (x.meta) await viewer.current!.remove(x.id); if (!left.length) setResult(null);
  };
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
          const v = viewer.current!; await v.load(id, r.frag, { dx: 0, dy: 0, dz: 0, angle: 0, cx: 0, cy: 0 });
          const meta = await v.elementMeta(id), layer = disciplineOf(meta, f.name);
          await v.setHidden(id, [...excludedIds(meta, defaultFilters(meta).filters)]); v.fit();
          if (gone.current.has(id)) { await v.remove(id); return; }
          const stand = await standing(v.model(id)!, meta), base = all.current.find((x) => x.stand && x.id !== id);
          patch(id, { status: "", meta, layer, stand, hints: r.hints, ...(base ? place(stand, base) : {}) });
        } catch (e) { patch(id, { status: `Não abriu: ${e instanceof Error ? e.message : e}`, pct: undefined, bad: true }); }
      });
    }
  }, []);
  // Models that become ready with the visit open join it, one at a time; one that is out of place waits for an answer.
  const inside = useRef(new Set<string>()), joining = useRef(false), [join, setJoin] = useState<{ text: string; until?: number } | null>(null), [kept, setKept] = useState<string[]>([]);
  const waiting = visiting && ui?.phase === "ready" ? items.find((x) => x.meta && x.stand && !inside.current.has(x.id)) : undefined, asks = waiting?.note && !kept.includes(waiting.id) ? waiting : undefined;
  const forVisit = (x: Item) => { const f = defaultFilters(x.meta!).filters; x.off = excludedIds(x.meta!, { ...f, types: f.types.filter((t) => !visitShows(t, x.layer!)) }); return { id: x.id, meta: x.meta!, layer: x.layer, off: x.off, hints: x.hints?.doors }; };
  useEffect(() => {
    if (!waiting || asks || joining.current) return;
    joining.current = true; inside.current.add(waiting.id); const x = waiting, say = (text: string) => setJoin({ text });
    say(`Incluindo ${x.name} na visita…`);
    void viewer.current!.growVisit([forVisit(x)], (p) => say(`Incluindo ${x.name} na visita… ${p}%`)).then((ok) => setJoin({ text: ok ? `${x.name} já está na visita${x.layer === "arch" ? "" : ". Use o Raio X para ver através das paredes"}.` : `${x.name} não tem nada para mostrar na visita.` })).catch((e) => setJoin({ text: `Não foi possível incluir ${x.name}: ${e instanceof Error ? e.message : e}` })).finally(() => { joining.current = false; setItems((l) => [...l]); });
  });
  useEffect(() => { if (!join || joining.current) return; const h = setTimeout(() => setJoin(null), 7000); return () => clearTimeout(h); }, [join, items]);
  const align = async (x: Item) => {
    const v = viewer.current!, base = all.current.find((y) => y.stand && y.id !== x.id)!; if (!x.fix) return;
    const move = x.fix; v.place(x.id, { dx: move[0], dy: move[1], dz: move[2], angle: 0, cx: 0, cy: 0 });
    const stand = await standing(v.model(x.id)!, x.meta!); patch(x.id, { note: undefined, stand, ...place(stand, base), fix: undefined, move }); v.fit();
  };
  const pick = (l: FileList | null) => { if (l?.length) add([...l].map((f) => ({ name: f.name, size: f.size, data: () => f.arrayBuffer() }))); };
  const sample = async () => { try { const n = ["arquitetura", "estrutura", "instalacoes"], b = await Promise.all(n.map((x) => bytesOf(`exemplo/${x}.txt`))); add(n.map((x, i) => ({ name: `exemplo_${x}.ifc`, size: b[i]!.byteLength, data: async () => b[i]!.slice(0) }))); } catch (e) { setError(String(e)); } };

  const queued = visiting ? items.find((x) => !x.meta && x.status) : undefined;
  const adding: Adding = { pick: (l) => pick(l), models: items.map((x) => ({ id: x.id, name: x.name, info: x.meta ? LAYERS[x.layer!] + (inside.current.has(x.id) ? "" : " · fora da visita") : x.status, fixed: inside.current.has(x.id) && inside.current.size < 2 })), remove: (id) => { const x = all.current.find((y) => y.id === id); if (x) void drop(x); }, status: join?.text ?? (queued ? `${queued.name}: ${queued.status.toLowerCase()}${queued.pct != null ? ` ${queued.pct}%` : queued.bad ? "" : "…"}` : error || null),
    ask: asks && !joining.current ? { text: `${asks.name}: ${asks.note}`, yes: asks.fix ? "Alinhar pelos pilares" : "Incluir assim mesmo", onYes: () => { if (asks.fix) void align(asks); else setKept((k) => [...k, asks.id]); }, no: asks.fix ? "Incluir assim mesmo" : "Não incluir", onNo: () => { if (asks.fix) setKept((k) => [...k, asks.id]); else { inside.current.add(asks.id); setItems((l) => [...l]); } } } : null };
  const open = items.filter((x) => x.meta), busy = items.some((x) => !x.meta && !x.bad);
  useEffect(() => {
    if (!visiting) return;
    let off = false; const L = live.current; L.t0 = performance.now(); L.prep = 0; L.gaps = []; L.air = []; L.visit = null;
    viewer.current!.startVisit(input.current!, ((l) => { inside.current = new Set(l.map((x) => x.id)); joining.current = false; setJoin(null); return l.map(forVisit); })(all.current.filter((x) => x.meta)), { site: Object.assign({}, ...all.current.map((x) => x.hints?.site ?? {}).reverse()), people: (n) => bytesOf(`pessoas/${n}`), onUi: (u) => { if (off) return; if (u.phase === "ready" && !L.prep) L.prep = performance.now() - L.t0; setUi(u); } })
      .then((v) => { if (!off) { setVisit(v); L.visit = v; } }).catch((e) => { setError(`A visita não abriu: ${e instanceof Error ? e.message : e}`); setVisiting(false); });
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
    viewer.current?.endVisit(); L.visit = null; setVisit(null); setUi(null); setVisiting(false); setCopied(false);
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
  const report = () => ["Teste da visita 3D", ...rows.map((r) => `${r[0]}: ${r[1]}${r[2] ? ` (${r[2]})` : ""}`), `Tipos de porta: ${br(result!.info.doorKinds.leaf)} com folha, ${br(result!.info.doorKinds.ajar)} já desenhadas abertas, ${br(result!.info.doorKinds.whole)} sem folha separada, ${br(result!.info.doorKinds.fixed)} fixas; ${br(result!.info.doorKinds.hardware)} ferragens presas às folhas; ${br(result!.info.cut)} com parede aberta no vão`, ...(result!.info.flaps ? [`Balcões com tampo que levanta: ${result!.info.flaps}`] : []), ...(result!.info.gates ? [`Catracas e cancelas: ${result!.info.gates}`] : []), ...(result!.info.closets ? [`Portas de shaft, só para ver dentro: ${result!.info.closets}`] : []), `Elevadores: ${result!.info.lifts.length ? result!.info.lifts.join("; ") : "nenhum com duas paradas"}`, `Lajes tratadas como telhado: ${br(result!.info.roofs)}`, `Outras portas consideradas: ${result!.info.rivals.length ? `\n  ${result!.info.rivals.join("\n  ")}` : "nenhuma"}`, `Pavimentos em relação ao terreno: ${result!.info.levels}`, `Entrada escolhida: ${result!.info.entry}`, ...(result!.info.fixedNames.length ? [`Portas fixas: ${result!.info.fixedNames.slice(0, 8).join("; ")}`] : []), `Triângulos: ${br(result!.info.triangles)} de ${br(result!.info.original)} no arquivo (${Object.entries(result!.info.byKind).sort((a, b) => b[1]! - a[1]!).slice(0, 5).map(([k, n]) => `${KIND[k] ?? k} ${br((n! / result!.info.triangles) * 100)}%`).join(", ")})`, ...open.map((x, i) => `Modelo ${i + 1}: ${br(x.size / 1e6, 1)} MB, ${br(x.meta!.length)} elementos, conversão ${secs(x.convert ?? 0)}, ${LAYERS[x.layer!]}${x.note ? " (FORA DE POSIÇÃO: " + x.note + ")" : ""}${x.move ? `, alinhado DX ${br(x.move[0], 2)} DY ${br(x.move[1], 2)} DZ ${br(x.move[2], 2)}` : ""}`), ...((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory ? [`Memória usada: ${br((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6)} MB`] : []), `Tela: ${innerWidth} × ${innerHeight}, densidade ${br(devicePixelRatio, 1)}`, `Placa de vídeo: ${gpu(viewer.current)}`].join("\n");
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
          <div className="t-head"><h1>Teste da visita 3D</h1>{items.length > 0 && <button className="t-fold" aria-expanded={!small} onClick={() => setSmall(!small)}><span>{small ? "Expandir" : "Recolher"}</span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={small ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg></button>}</div>
          {small ? <div className="t-bar"><span role="status">{pending ? `Preparando ${pending} de ${items.length} modelos…` : `${items.length} ${items.length > 1 ? "modelos" : "modelo"}${notes ? ` · ${notes} com aviso` : ""}`}</span>{open.length > 0 && <button className="primary" disabled={busy} onClick={() => setVisiting(true)}>{result ? "Visitar de novo" : "Visitar"}</button>}</div> : <>
          {!items.length && <p>Abra os IFC de um projeto e caminhe por dentro dele. No final, a página mostra se este aparelho dá conta.</p>}
          {error && <p className="t-err" role="alert">{error}</p>}
          {items.length > 0 && <ul>{items.map((x) => <li key={x.id}><div className="t-top"><b>{x.name}</b><button className="t-del" aria-label={`Excluir ${x.name}`} title="Excluir este modelo" onClick={() => void drop(x)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg></button></div><span className={x.bad ? "t-err" : ""}>{x.status ? `${x.status}${x.pct != null ? ` ${x.pct}%` : ""}` : `${br(x.meta!.length)} elementos · convertido em ${secs(x.convert!)}`}</span>{x.layer && <label className="t-layer">Tratar como <select value={x.layer} onChange={(e) => patch(x.id, { layer: e.target.value as Layer })}>{(Object.keys(LAYERS) as Layer[]).map((k) => <option key={k} value={k}>{LAYERS[k]}</option>)}</select></label>}{x.note && <p className="t-warn">{x.note}{x.fix ? <button onClick={() => void align(x)}>Alinhar pelos pilares</button> : " Não achei pilares em comum para alinhar sozinho."}</p>}{x.move && !x.note && <span>Alinhado: DX {br(x.move[0], 2)} · DY {br(x.move[1], 2)} · DZ {br(x.move[2], 2)} m</span>}</li>)}</ul>}
          {result && <table><caption>Resultado neste aparelho</caption><tbody>{rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td className={`t-${r[2]}`}>{r[2]}</td></tr>)}</tbody></table>}
          <div className="t-act">
            {open.length > 0 && <button className="primary" disabled={busy} onClick={() => setVisiting(true)}>{result ? "Visitar de novo" : "Visitar"}</button>}
            {result && <button className="t-sec" onClick={() => void copy()}>{copied ? "Copiado" : "Copiar resultado"}</button>}
            <label className={open.length ? "t-sec" : "primary t-file"} aria-disabled={!ready}>{items.length ? "Adicionar IFC" : "Abrir arquivos IFC"}<input type="file" accept=".ifc,.IFC" multiple disabled={!ready} onChange={(e) => { pick(e.target.files); e.target.value = ""; }} /></label>
            {!items.length && <button className="t-sec" disabled={!ready} onClick={() => void sample()}>Ver um exemplo</button>}
          </div>
          {text && <textarea readOnly value={text} rows={8} onFocus={(e) => e.target.select()} aria-label="Resultado para copiar" />}
          {!items.length && <p className="t-small">Os arquivos são lidos só neste aparelho e não são enviados. Arquitetura, estrutura e instalações podem vir em arquivos separados.</p>}</>}
        </section>
        {visiting && <div className="visit"><div ref={input} className="visit-in" /><VisitBar visit={visit} ui={ui} title={open[0]?.name.replace(/\.ifc$/i, "") ?? ""} onExit={exit} adding={adding} /></div>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
