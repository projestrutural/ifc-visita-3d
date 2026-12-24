import { useEffect, useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";
import { CEILINGS, CONCRETES, DOORS, FLOORS, PALETTES, PARTS, STEELS, WALLS, type ConcreteFinish, type PaletteName, type SteelFinish } from "./lib/visit/finishes";
import { sample, skins, type Skin, type Slot } from "./lib/visit/textures";
import MoreTextures from "./MoreTextures";

type Tab = "floor" | "wall" | "ceiling" | "door" | "struct" | "roof" | "ground" | "more";
const TABS: [Tab, string][] = [["floor", "Piso"], ["wall", "Paredes"], ["ceiling", "Teto"], ["door", "Portas"], ["struct", "Estrutura"], ["roof", "Cobertura"], ["ground", "Terreno"], ["more", "Mais"]];
let last: Tab = "floor";

/** Finishes of the visit: for each element, drawn finishes and photographed textures to choose from. */
export default function FinishPanel({ visit, ui }: { visit: Visit; ui: VisitUi }) {
  const [tab, setTabS] = useState<Tab>(last), [list, setList] = useState<Skin[]>([]), [bad, setBad] = useState(false), setTab = (t: Tab) => { last = t; setBad(false); setTabS(t); };
  useEffect(() => { let on = true; void skins().then((l) => on && setList(l)); return () => { on = false; }; }, []);
  const plain = <K extends string>(all: Record<K, { label: string; dot: string }>, now: K, slot: Slot, pick: (k: K) => void) => <div className="v-opts">{(Object.keys(all) as K[]).map((k) => <button key={k} className={now === k && !ui.skin[slot] ? "on" : ""} aria-pressed={now === k && !ui.skin[slot]} onClick={() => { setBad(false); pick(k); }}><i style={{ background: all[k].dot }} />{all[k].label}</button>)}</div>;
  const photos = (slot: Slot) => { const l = list.filter((s) => s.para.includes(slot)), more = <MoreTextures key={slot} slot={slot} now={ui.skin[slot]} busy={ui.dressing} pick={(id) => { setBad(false); void visit.wear(slot, id).then((ok) => setBad(!ok)); }} />; return !l.length ? more : <>
    <span className="v-cap">Texturas fotográficas</span>
    <div className="v-skins">{l.map((s) => <button key={s.id} className={`${ui.skin[slot] === s.id ? "on" : ""} ${ui.dressing === s.id ? "wait" : ""}`} aria-pressed={ui.skin[slot] === s.id} title={`${s.nome} · ${s.de === "ph" ? "Poly Haven" : "ambientCG"}`} onClick={() => { setBad(false); void visit.wear(slot, ui.skin[slot] === s.id ? null : s.id).then((ok) => setBad(!ok)); }}><img src={sample(s)} alt="" loading="lazy" />{s.nome}</button>)}</div>{more}</>; };
  const only = (slot: Slot, name: string) => <><div className="v-opts"><button className={ui.skin[slot] ? "" : "on"} aria-pressed={!ui.skin[slot]} onClick={() => void visit.wear(slot, null)}>{name}</button></div>{photos(slot)}</>;
  return (
    <div className="v-pop v-paint">
      <div className="v-tabs many" role="tablist">{TABS.filter(([k]) => k !== "struct" || ui.technical).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {bad && <span className="v-cap" role="alert">Esta textura não carregou. Verifique a internet e tente de novo.</span>}
      {tab === "floor" && <>{plain(FLOORS, ui.floor, "floor", (k) => visit.paint("floor", k))}{photos("floor")}</>}
      {tab === "wall" && <>{plain(WALLS, ui.wall, "wall", (k) => visit.paint("wall", k))}{photos("wall")}</>}
      {tab === "ceiling" && <>{plain(CEILINGS, ui.ceiling, "ceiling", (k) => visit.paint("ceiling", k))}{photos("ceiling")}</>}
      {tab === "door" && <>{plain(DOORS, ui.leaf, "door", (k) => visit.paint("door", k))}{photos("door")}</>}
      {tab === "struct" && <>
        <div className="v-seg"><button className={ui.vivid ? "" : "on"} aria-pressed={!ui.vivid} onClick={() => visit.vivid(false)}>Concreto e aço</button><button className={ui.vivid ? "on" : ""} aria-pressed={ui.vivid} onClick={() => visit.vivid(true)}>Cores vivas</button></div>
        {ui.vivid ? <>
          <div className="v-pals">{(Object.keys(PALETTES) as PaletteName[]).map((k) => <button key={k} className={ui.palette === k ? "on" : ""} aria-pressed={ui.palette === k} onClick={() => visit.palette(k)}><span>{PALETTES[k].c.map((c) => <i key={c} style={{ background: c }} />)}</span>{PALETTES[k].label}</button>)}</div>
          <div className="v-legend">{PARTS.map((p, i) => <span key={p}><i style={{ background: PALETTES[ui.palette].c[i] }} />{p}</span>)}</div>
        </> : <>
          <span className="v-cap">Concreto</span>{plain(CONCRETES, ui.concrete, "concrete", (k: ConcreteFinish) => visit.concrete(k))}{photos("concrete")}
          <span className="v-cap">Aço</span>{plain(STEELS, ui.steel, "steel", (k: SteelFinish) => visit.steel(k))}{photos("steel")}
        </>}
      </>}
      {tab === "roof" && only("roof", "Como no projeto")}
      {tab === "ground" && only("ground", "Gramado")}
      {tab === "more" && <><span className="v-cap">Balanço ao caminhar</span>
        <div className="v-opts"><button className={ui.sway ? "on" : ""} onClick={() => visit.balance(true)}>Ligado</button><button className={ui.sway ? "" : "on"} onClick={() => visit.balance(false)}>Desligado</button></div>
        <span className="v-cap">Texturas de Poly Haven e AmbientCG, de uso livre (CC0).</span></>}
    </div>
  );
}
