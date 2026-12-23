import { useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";

const br = (n: number, d = 1) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
/** "-23.5505, -46.6333", as copied from Google Maps; Brazilian commas too. */
export function coordinates(t: string): [number, number] | null {
  const l = /^\s*\(?\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[;,\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*\)?\s*$/.exec(t); if (!l) return null;
  const a = Number(l[1]!.replace(",", ".")), b = Number(l[2]!.replace(",", ".")); return Math.abs(a) <= 85 && Math.abs(b) <= 180 && (a || b) ? [a, b] : null;
}

/** What stands around the building: Google's photorealistic city, plain volumes over the aerial photo, or only the lawn. */
export default function CityPanel({ visit, city }: { visit: Visit; city: VisitUi["city"] }) {
  const [key, setKey] = useState(""), [at, setAt] = useState(""), [bad, setBad] = useState(""), [ask, setAsk] = useState<"key" | "place" | null>(null);
  const choose = (m: VisitUi["city"]["mode"]) => { setBad(""); if (m !== "none" && !city.place) setAsk("place"); else if (m === "photo" && !city.key) setAsk("key"); else { setAsk(null); visit.around(m); } };
  const asking = ask ?? (city.place ? null : "place"), again = city.state === "failed" && city.mode === "photo";
  return (
    <div className="v-pop v-city" role="group" aria-label="Vizinhança"><span className="v-cap">Vizinhança</span>
      <div className="v-opts">{([["none", "Só o terreno"], ["photo", "Cidade fotorrealista"], ["blocks", "Edificações 3D"]] as const).map(([m, t]) => <button key={m} className={city.mode === m ? "on" : ""} aria-pressed={city.mode === m} onClick={() => choose(m)}>{t}</button>)}</div>
      {city.state === "loading" && <p className="v-hint" role="status">Carregando a vizinhança…</p>}
      {city.note && <p className={`v-hint ${city.state === "failed" ? "v-bad" : ""}`} role="status">{city.note}</p>}
      {asking === "place" && <form onSubmit={(e) => { e.preventDefault(); const c = coordinates(at); if (!c) { setBad("Escreva latitude e longitude, por exemplo -23.5505, -46.6333."); return; } setBad(""); setAsk(null); setAt(""); visit.cityAt(...c); }}>
        <label className="v-field"><span>Coordenadas do centro do edifício</span><input value={at} inputMode="text" placeholder="-23.5505, -46.6333" onChange={(e) => setAt(e.target.value)} /></label><button>Usar</button></form>}
      {asking === "place" && !bad && <p className="v-hint">No Google Maps, clique com o botão direito no local e copie os números.</p>}
      {(asking === "key" || again) && <form onSubmit={(e) => { e.preventDefault(); if (!visit.cityKey(key)) { setBad("Isso não parece uma chave do Google Maps nem um token do Cesium ion."); return; } setBad(""); setAsk(null); setKey(""); }}>
        <label className="v-field"><span>Chave do Google Maps ou token do Cesium ion</span><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label><button>Salvar</button></form>}
      {asking === "key" && !bad && <p className="v-hint">É a mesma chave do mapa do IFC Merger e fica só neste navegador. A do Google precisa da Map Tiles API ativa.</p>}
      {bad && <p className="v-hint v-bad" role="alert">{bad}</p>}
      {city.state === "on" && <>
        <label className="v-sun"><span>Altura da vizinhança</span><b>{city.lift > 0 ? "+" : ""}{br(city.lift)} m</b><input type="range" min={-10} max={10} step={0.1} value={city.lift} onChange={(e) => visit.cityLift(Number(e.target.value))} /></label>
        <label className="v-sun"><span>Faixa livre em volta do modelo</span><b>{br(city.free)} m</b><input type="range" min={0.7} max={30} step={0.1} value={city.free} onChange={(e) => visit.cityFree(Number(e.target.value))} /></label>
      </>}
      {city.place && asking !== "place" && <button className="v-link" onClick={() => { setBad(""); setAsk("place"); }}>Corrigir a localização</button>}
    </div>
  );
}
