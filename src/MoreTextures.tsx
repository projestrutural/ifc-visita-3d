import { useEffect, useMemo, useState } from "react";
import { FIRST, GROUPS, SOURCES, pick as choose, wide, type Slot, type Source, type Wide } from "./lib/visit/textures";

let from: Source = "ph";
/** The whole catalogue of realistic textures (Poly Haven and AmbientCG), by kind of material or by search, for one part of the building. */
export default function MoreTextures({ slot, now, busy, pick }: { slot: Slot; now?: string; busy: string | null; pick: (id: string | null) => void }) {
  const own = /^(ph|acg):/.test(now ?? ""), [open, setOpen] = useState(own), [src, setSrcS] = useState<Source>(own ? (now!.startsWith("acg:") ? "acg" : "ph") : from), [list, setList] = useState<Wide[] | null>(null), [bad, setBad] = useState(false), [group, setGroup] = useState(FIRST[slot]), [q, setQ] = useState(""), [lim, setLim] = useState(24);
  const setSrc = (s: Source) => { from = s; setSrcS(s); };
  useEffect(() => { if (!open) return; let on = true; setList(null); setBad(false); wide(src).then((l) => on && setList(l), () => on && setBad(true)); return () => { on = false; }; }, [open, src]);
  useEffect(() => setLim(24), [group, q, src]);
  const shown = useMemo(() => (list ? choose(list, group, q) : []), [list, group, q]);
  if (!open) return <button className="v-more" onClick={() => setOpen(true)}>Mais texturas realistas</button>;
  return (
    <div className="v-gallery">
      <span className="v-cap">Mais texturas realistas</span>
      <div className="v-seg">{(Object.keys(SOURCES) as Source[]).map((s) => <button key={s} className={src === s ? "on" : ""} aria-pressed={src === s} onClick={() => setSrc(s)}>{SOURCES[s]}</button>)}</div>
      <select value={q ? "" : group} onChange={(e) => { setGroup(e.target.value); setQ(""); }} aria-label="Tipo de material">{q && <option value="">Resultado da busca</option>}{GROUPS.map(([g]) => <option key={g}>{g}</option>)}</select>
      <input type="search" placeholder="Buscar em inglês: brick, oak…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar textura" />
      {bad && <span className="v-cap" role="alert">Não foi possível abrir o catálogo da {SOURCES[src]} nesta página. Verifique a internet ou escolha o outro site.</span>}
      {!list && !bad && <span className="v-cap" role="status">Carregando o catálogo…</span>}
      {list && !shown.length && <span className="v-cap">Nenhuma textura encontrada.</span>}
      {shown.length > 0 && <div className="v-skins">{shown.slice(0, lim).map((t) => <button key={t.id} className={`${now === t.id ? "on" : ""} ${busy === t.id ? "wait" : ""}`} aria-pressed={now === t.id} title={`${t.name} · ${String(t.size).replace(".", ",")} m · ${SOURCES[src]}`} onClick={() => pick(now === t.id ? null : t.id)}><img src={t.thumb} alt="" loading="lazy" />{t.name}</button>)}</div>}
      {shown.length > lim && <button className="v-more" onClick={() => setLim((n) => n + 24)}>Mostrar mais ({shown.length - lim})</button>}
    </div>
  );
}
