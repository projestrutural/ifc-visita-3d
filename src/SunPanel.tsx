import { useEffect, useMemo, useRef, useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";
import { findCities, nearestCity, type City } from "./lib/visit/cities";

const clock = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`; };
const br = (n: number, d = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const ROSE = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
const DAYS = (y: string) => [["Verão", `${y}-12-21`], ["Outono", `${y}-03-20`], ["Inverno", `${y}-06-21`], ["Primavera", `${y}-09-22`]] as const;
const KEY = "ifm-sun";
type Tab = "city" | "date" | "hour"; const TABS: [Tab, string][] = [["city", "Cidade"], ["date", "Data"], ["hour", "Horário"]];
/** The one open last, while the page is open. */
let lastTab: Tab = "hour";

/** Sun and shadows for the real place: city, day, time and the project's north. */
export default function SunPanel({ visit, ui }: { visit: Visit; ui: VisitUi }) {
  const { sun, day, site } = ui, [q, setQ] = useState(""), [pick, setPick] = useState(0), [other, setOther] = useState(false), box = useRef<HTMLInputElement>(null), [tab, setT] = useState<Tab>(ui.known ? lastTab : "city"), go = (t: Tab) => { lastTab = t; setT(t); };
  const found = useMemo(() => findCities(q), [q]), near = useMemo(() => (site.lat !== undefined && site.lon !== undefined ? nearestCity(site.lat, site.lon) : null), [site]);
  const choose = (c: City) => { visit.sunPlace({ name: `${c.name}, ${c.uf}`, lat: c.lat, lon: c.lon, tz: c.tz }); setQ(""); setOther(false); if (!ui.known) go("hour"); try { localStorage.setItem(KEY, JSON.stringify([c.name, c.uf])); } catch { /* private mode */ } };
  // First time: the place in the file, named after the nearest city; otherwise the city used last, which still has to be confirmed.
  const last = useMemo<City | null>(() => { try { const [n, u] = JSON.parse(localStorage.getItem(KEY) ?? "[]") as [string, string]; return n ? findCities(`${n} ${u}`, 3).find((c) => c.name === n && c.uf === u) ?? null : null; } catch { return null; } }, []);
  useEffect(() => { if (near && sun.name === "Local informado no IFC") visit.sunPlace({ name: `${near.name}, ${near.uf} (do IFC)`, tz: near.tz }); }, [near, sun.name, visit]);
  useEffect(() => { if (!ui.known) box.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const year = sun.date.slice(0, 4), lo = Math.ceil(day.rise * 4 + 0.6) / 4, hi = Math.floor(day.set * 4 - 0.6) / 4;
  const num = (v: string) => { const n = Number(v.replace(",", ".")); return v.trim() && Number.isFinite(n) ? n : null; };

  return (
    <div className="v-pop v-sunpop">
      <div className="v-tabs" role="tablist" aria-label="Sol">{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => go(k)}>{t}</button>)}</div>
      {tab === "city" && <>
        <label className="v-field"><span>Cidade do projeto</span>
          <input ref={box} value={q} placeholder={ui.known ? sun.name : "Digite o nome da cidade"} role="combobox" aria-expanded={found.length > 0} autoComplete="off"
            onChange={(e) => { setQ(e.target.value); setPick(0); }}
            onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setPick((p) => Math.min(found.length - 1, p + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setPick((p) => Math.max(0, p - 1)); } else if (e.key === "Enter" && found[pick]) choose(found[pick]!); }} />
        </label>
        {q.trim().length > 1 && <div className="v-cities" role="listbox">{found.map((c, i) => <button key={c.name + c.uf} role="option" aria-selected={i === pick} className={i === pick ? "on" : ""} onClick={() => choose(c)}>{c.name}, {c.uf}</button>)}{!found.length && <p>Nenhuma cidade com esse nome.</p>}</div>}
        {!ui.known && !q && <p className="v-hint">Sem a cidade, as sombras usam São Paulo como aproximação.{last && <> <button className="v-link" onClick={() => choose(last)}>Usar {last.name}, {last.uf}</button></>}</p>}
        <button className="v-link" aria-expanded={other} onClick={() => setOther((o) => !o)}>{other ? "Fechar coordenadas" : "Informar coordenadas"}</button>
        {other && <div className="v-row3">
          <Num label="Latitude" value={sun.lat} step={0.01} onSet={(v) => visit.sunPlace({ lat: Math.max(-66, Math.min(66, v)), name: "Coordenadas informadas" })} parse={num} />
          <Num label="Longitude" value={sun.lon} step={0.01} onSet={(v) => visit.sunPlace({ lon: Math.max(-180, Math.min(180, v)), name: "Coordenadas informadas" })} parse={num} />
          <Num label="Fuso (UTC)" value={sun.tz} step={0.5} onSet={(v) => visit.sunPlace({ tz: Math.max(-12, Math.min(14, v)) })} parse={num} />
        </div>}
        <Num label="Norte do projeto (graus)" value={sun.north} step={1} onSet={(v) => visit.sunPlace({ north: ((v % 360) + 360) % 360 > 180 ? (((v % 360) + 360) % 360) - 360 : ((v % 360) + 360) % 360 }, false)} parse={num} />
        <p className="v-hint">{site.north !== undefined ? `O norte veio do IFC (${br(site.north, 1)}°).` : "O IFC não informa o norte; confira o valor."} Sentido horário, a partir do eixo Y do projeto.</p>
      </>}
      {tab === "date" && <>
        <label className="v-field"><span>Data</span><input type="date" value={sun.date} onChange={(e) => { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) visit.sunPlace({ date: e.target.value }, false); }} /></label>
        <div className="v-opts">{DAYS(year).map(([n, d]) => <button key={n} className={sun.date === d ? "on" : ""} onClick={() => visit.sunPlace({ date: d }, false)}>{n}</button>)}</div>
        <p className="v-hint">O sol nasce às {clock(day.rise)} e se põe às {clock(day.set)}.</p>
      </>}
      {tab === "hour" && <>
        <label className="v-sun"><span>Hora do dia</span><b>{clock(ui.hour)}</b><input type="range" min={lo} max={hi} step={0.25} value={ui.hour} onChange={(e) => visit.hour(Number(e.target.value))} /></label>
        <p className="v-hint">Sol a {br(Math.max(0, day.alt))}° de altura, a {ROSE[Math.round(day.az / 45) % 8]} (azimute {br(day.az)}°).</p>
      </>}
    </div>
  );
}
function Num({ label, value, step, onSet, parse }: { label: string; value: number; step: number; onSet: (v: number) => void; parse: (v: string) => number | null }) {
  const [t, setT] = useState<string | null>(null);
  return <label className="v-field"><span>{label}</span><input inputMode="decimal" value={t ?? value.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} onFocus={(e) => e.target.select()} onChange={(e) => { setT(e.target.value); const n = parse(e.target.value); if (n !== null) onSet(n); }} onBlur={() => setT(null)} onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setT(null); onSet(Math.round((value + (e.key === "ArrowUp" ? step : -step)) * 1e4) / 1e4); } }} /></label>;
}
