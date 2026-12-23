import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Visit } from "./lib/visit/visit";
import type { NotesApi } from "./useNotes";
import { clicksNeeded, DISCIPLINES, KIND_LABEL, PRIORITIES, PRIORITY_COLOR, sketchFrom, sketchPath, STATUSES, STATUS_COLOR, type P3, type Sketch, type SketchKind } from "./lib/sketch";
import { prepareImage } from "./lib/sketch-image";
import { areaPerimeter, f2, measure, MEASURES, MEASURE_COLOR, type MeasureMode } from "./lib/visit/measures";
import type { Tap } from "./lib/visit/notes";

const COLORS: [string, string][] = [["#ef4444", "Vermelho"], ["#facc15", "Amarelo"], ["#22c55e", "Verde"], ["#38bdf8", "Azul"], ["#ffffff", "Branco"]];
const TOOLS: [SketchKind, string][] = [["line", "no início e no fim"], ["arrow", "no início e na ponta"], ["rect", "em um canto e no canto oposto"], ["circle", "no centro e na borda"], ["cloud", "em um canto e no canto oposto"], ["text", "onde o texto deve ficar"], ["image", "em um canto e no canto oposto"]];
const SHAPE: Record<string, string> = { line: "M4 19L20 5", arrow: "M4 19L20 5M11 5h9v9", rect: "M4 6h16v12H4z", circle: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", cloud: "M7 18a4 4 0 0 1-.6-7.9A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17 18z", text: "M5 6V4h14v2M12 4v16M9 20h6", image: "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9v.01" };
const Shape = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={SHAPE[k]} /></svg>;
const Swatches = ({ value, onPick }: { value: string; onPick: (c: string) => void }) => <div className="v-inks" role="group" aria-label="Cor">{COLORS.map(([c, n]) => <button key={c} className={value === c ? "on" : ""} aria-pressed={value === c} aria-label={n} title={n} style={{ background: c }} onClick={() => onPick(c)} />)}</div>;
const centre = (s: Sketch) => { const p = sketchPath(s), c = p.reduce((a, q) => a.add(new THREE.Vector3(...q)), new THREE.Vector3()).multiplyScalar(1 / p.length); return { c, r: Math.max(...p.map((q) => c.distanceTo(new THREE.Vector3(...q)))) }; };

/** Sketches ("draw") and measures of IFC Merger, made inside the building. */
export default function NotesPanel({ visit, notes, tab, touch, selected, onSelect, onClose }: { visit: Visit; notes: NotesApi; tab: "draw" | "measure"; touch: boolean; selected: string | null; onSelect: (id: string | null) => void; onClose: () => void }) {
  const [tool, setTool] = useState<SketchKind | null>("line"), [mode, setMode] = useState<MeasureMode>("dist"), [color, setColor] = useState("#ef4444"), [spots, setSpots] = useState<Tap[]>([]), [img, setImg] = useState<{ data: string; aspect: number } | null>(null), [list, setList] = useState(false), [warn, setWarn] = useState(""), [ask, setAsk] = useState<Tap | null>(null), [text, setText] = useState(""), [big, setBig] = useState(false);
  const sel = notes.list.find((s) => s.id === selected), drawing = tab === "draw", busy = !sel && !ask && (drawing ? !!tool && (tool !== "image" || !!img) : true), ink = drawing ? color : MEASURE_COLOR[mode], loop = !drawing && mode === "area";
  const now = useRef({ spots, tool, mode, drawing, img, color }); now.current = { spots, tool, mode, drawing, img, color };
  const put = (l: Tap[]) => { setSpots(l); visit.notes.place(l.map((s) => s.p)); };
  const finish = (l: Tap[]) => { const s = measure(now.current.mode, l); put([]); if (s) { notes.add(s); setWarn(""); } else setWarn("Os pontos ficaram juntos demais para medir. Tente de novo."); };
  const draw = (l: Tap[], t?: string) => {
    const n = now.current, s = sketchFrom(n.tool!, l.map((x) => x.p.toArray() as P3), n.color, t, l[l.length - 1]!.basis, n.img ?? undefined); put([]); if (!s) return;
    notes.add({ ...s, ...(l[0]!.src ? { model: l[0]!.src } : {}) }); onSelect(s.id); if (n.tool === "image") setImg(null);
  };
  const onSpot = (t: Tap) => {
    const n = now.current, l = [...n.spots, t]; setWarn("");
    if (n.drawing) { if (n.tool === "text") { put([t]); setText(""); setAsk(t); } else if (l.length >= clicksNeeded(n.tool!)) draw(l); else put(l); return; }
    if (n.mode !== "area") { if (l.length === 2) finish(l); else put(l); return; }
    if (n.spots.length >= 3 && visit.notes.near(t.p, n.spots[0]!.p)) finish(n.spots); else put(l);
  };
  const spot = useRef(onSpot); spot.current = onSpot;
  useEffect(() => { setWarn(""); setAsk(null); }, [tab, tool, mode]);
  useEffect(() => { setSpots([]); if (!busy) { visit.pen(null); return; } visit.pen({ color: ink, loop, onSpot: (t) => spot.current(t) }); return () => visit.pen(null); }, [visit, busy, ink, loop, tab, tool, mode]);
  useEffect(() => { if (tab !== "draw" || tool !== "image" || sel) return; const f = (e: ClipboardEvent) => { const x = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))?.getAsFile(); if (x) { e.preventDefault(); void load(x); } }; window.addEventListener("paste", f); return () => window.removeEventListener("paste", f); }, [tab, tool, sel]);
  const load = async (f: Blob) => { try { setImg(await prepareImage(f)); setWarn(""); } catch { setWarn("Não foi possível ler esta imagem. Use JPG, PNG ou BMP."); } };
  useEffect(() => { if (big && !sel?.image) setBig(false); }, [big, sel]);
  const verb = touch ? "Toque" : "Clique", hint = drawing ? (!tool ? "Escolha uma ferramenta." : tool === "image" && !img ? "Escolha a imagem que vai para a parede." : `${verb} ${TOOLS.find(([k]) => k === tool)![1]}.`) : touch ? MEASURES.find((m) => m.k === mode)!.hint.replace(/Clique/g, "Toque").replace(/clique/g, "toque") : MEASURES.find((m) => m.k === mode)!.hint;
  const where = { none: notes.linked ? "O que você fizer aqui vai para o projeto no IFC Merger." : "O que você fizer aqui fica guardado neste navegador, com estes arquivos.", saving: "Salvando…", sent: "Já está no projeto do IFC Merger.", kept: notes.linked ? "Guardado. Entra no projeto assim que ele for aberto no IFC Merger." : "Guardado neste navegador.", failed: "Não foi possível salvar neste navegador. As anotações somem ao fechar esta página." }[notes.state];
  const go = (s: Sketch) => { const w = notes.world.find((x) => x.id === s.id); if (!w) { setWarn("O modelo desta anotação está fora do tour."); return; } const { c, r } = centre(w); visit.goTo(c, r); };
  const rows = notes.list.filter((s) => (tab === "measure") === (s.kind === "measure")), name = (s: Sketch) => (s.kind === "measure" ? s.text : `${KIND_LABEL[s.kind]}${s.text ? ` "${s.text}"` : ""}`) ?? "", more = (s: Sketch) => (s.kind === "measure" ? s.comment?.split(" — ").slice(1).join(" — ") : s.comment) ?? "";

  if (sel) { const set = (p: Partial<Sketch>) => notes.update(sel.id, { ...(sel.created ? {} : { created: new Date().toISOString() }), ...p }), disc = sel.disciplines ?? []; return (
    <div className="v-pop v-notes" role="region" aria-label="Anotação">
      <div className="v-nhead"><i style={{ background: sel.color }} /><b>{sel.kind === "measure" ? `Medida ${sel.text ?? ""}` : KIND_LABEL[sel.kind]}</b><small>{notes.ownerName(sel) ?? ""}</small><button className="v-x" aria-label="Fechar" onClick={() => onSelect(null)}>✕</button></div>
      {sel.image && <button className="v-pic" title="Ampliar" onClick={() => setBig(true)}><img src={sel.image} alt="Imagem da anotação" /></button>}
      {sel.kind === "text" && <label className="v-field"><span>Texto</span><input value={sel.text ?? ""} onChange={(e) => set({ text: e.target.value })} /></label>}
      <label className="v-field"><span>Comentário</span><textarea rows={3} value={sel.comment ?? ""} placeholder="Descreva o que precisa ser revisto" onChange={(e) => set({ comment: e.target.value })} /></label>
      <div className="v-field"><span>Situação</span><div className="v-opts">{STATUSES.map((s) => <button key={s} className={sel.status === s ? "on" : ""} aria-pressed={sel.status === s} style={sel.status === s ? { background: STATUS_COLOR[s], color: "#fff" } : undefined} onClick={() => set({ status: sel.status === s ? undefined : s })}>{s}</button>)}</div></div>
      <div className="v-field"><span>Prioridade</span><div className="v-opts">{PRIORITIES.map((p) => <button key={p} className={sel.priority === p ? "on" : ""} aria-pressed={sel.priority === p} style={sel.priority === p ? { background: PRIORITY_COLOR[p], color: "#fff" } : undefined} onClick={() => set({ priority: sel.priority === p ? undefined : p })}>{p}</button>)}</div></div>
      <details><summary>Disciplinas, prazo e responsável</summary>
        <div className="v-opts">{[...new Set([...DISCIPLINES, ...disc])].map((d) => <button key={d} className={disc.includes(d) ? "on" : ""} aria-pressed={disc.includes(d)} onClick={() => { const l = disc.includes(d) ? disc.filter((x) => x !== d) : [...disc, d]; set({ disciplines: l.length ? l : undefined }); }}>{d}</button>)}</div>
        <label className="v-field"><span>Data limite</span><input type="date" value={sel.due ?? ""} onChange={(e) => set({ due: e.target.value || undefined })} /></label>
        <label className="v-field"><span>Responsável</span><input value={sel.owner ?? ""} autoComplete="name" onChange={(e) => set({ owner: e.target.value || undefined })} /></label>
        <label className="v-field"><span>E-mail do responsável</span><input type="email" value={sel.ownerEmail ?? ""} autoComplete="email" onChange={(e) => set({ ownerEmail: e.target.value.trim() || undefined })} /></label></details>
      {sel.kind !== "image" && sel.kind !== "measure" && <Swatches value={sel.color} onPick={(c) => set({ color: c })} />}
      <div className="v-nfoot"><button onClick={() => go(sel)}>Ir até</button><button className="v-del" onClick={() => { onSelect(null); notes.remove(sel.id); }}>Apagar</button><button className="v-ok" onClick={() => onSelect(null)}>Pronto</button></div>
      <span className="v-cap" role="status">{warn || where}</span>
      {big && sel.image && <div className="v-big" onClick={() => setBig(false)}><img src={sel.image} alt={sel.comment || "Imagem da anotação"} /></div>}
    </div>); }

  return (
    <div className="v-pop v-notes" role="region" aria-label={drawing ? "Rascunho" : "Medir"}>
      <div className="v-nhead"><b>{drawing ? "Rascunho" : "Medir"}</b><button className="v-x" aria-label="Fechar" onClick={onClose}>✕</button></div>
      {drawing ? <><div className="v-tools">{TOOLS.map(([k]) => <button key={k} className={tool === k ? "on" : ""} aria-pressed={tool === k} onClick={() => setTool(tool === k ? null : k)}><Shape k={k} /><span>{KIND_LABEL[k]}</span></button>)}</div>
        {tool === "image" ? <div className="v-pickimg">{img && <img src={img.data} alt="Imagem escolhida" />}<label className="v-file v-more"><span>{img ? "Trocar imagem" : touch ? "Escolher ou fotografar" : "Escolher imagem"}</span><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; e.target.blur(); }} /></label></div> : <Swatches value={color} onPick={setColor} />}</>
        : <div className="v-opts">{MEASURES.map((m) => <button key={m.k} className={mode === m.k ? "on" : ""} aria-pressed={mode === m.k} onClick={() => setMode(m.k)}>{m.label}</button>)}</div>}
      {ask ? <form className="v-asktext" onSubmit={(e) => { e.preventDefault(); if (text.trim()) draw([ask], text); else put([]); setAsk(null); }}><label className="v-field"><span>Texto</span><input autoFocus value={text} onChange={(e) => setText(e.target.value)} /></label><button className="v-ok">Colocar</button></form>
        : <p className="v-hint">{warn || (spots.length && (drawing || !loop) ? "Agora o segundo ponto." : hint)}</p>}
      {loop && spots.length > 0 && <div className="v-nfoot"><span className="v-cap">{spots.length} {spots.length > 1 ? "pontos" : "ponto"}{spots.length > 2 ? ` · ${f2(areaPerimeter(spots.map((s) => s.p)).area, 2)} m²` : ""}</span><button onClick={() => put(spots.slice(0, -1))}>Voltar um ponto</button><button className="v-ok" disabled={spots.length < 3} onClick={() => finish(spots)}>Concluir</button></div>}
      {rows.length > 0 && <><div className="v-nfoot"><button aria-expanded={list} onClick={() => setList(!list)}>{list ? "Ocultar lista" : `Ver lista (${rows.length})`}</button>{notes.undo && <button onClick={notes.undo}>Desfazer última</button>}</div>
        {list && <ul className="v-nlist">{rows.map((s) => <li key={s.id}><button onClick={() => { go(s); onSelect(s.id); }}><i style={{ background: s.color }} /><span><b>{name(s)}</b><small>{more(s)}</small></span></button></li>)}</ul>}</>}
      <span className="v-cap" role="status">{where}</span>
    </div>
  );
}
