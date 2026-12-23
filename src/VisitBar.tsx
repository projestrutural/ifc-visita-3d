import { useEffect, useRef, useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";
import SunPanel from "./SunPanel";
import CityPanel from "./CityPanel";
import Minimap from "./Minimap";
import { PEOPLE } from "./lib/visit/people";
import faces from "./lib/visit/people/people.webp?inline";
import { AMOUNTS, type Amount } from "./lib/visit/crowd";
import { CEILINGS, DOORS, FLOORS, WALLS, type CeilingFinish, type DoorFinish, type FloorFinish, type WallFinish } from "./lib/visit/finishes";

const P: Record<string, string> = {
  guide: "M5 19c0-6 14-4 14-10a4 4 0 0 0-8 0M5 19a1.5 1.5 0 1 0 0 .01M15 9a4 4 0 0 1 4-4", xray: "M4 4h16v16H4zM4 10h16M10 10v10M10 15h10", paint: "M4 5h13v5H4zM17 7h3v5h-9v3M9.5 15h3v5h-3z",
  person: "M12 3.5a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM5 20.5c0-4.5 3-7.2 7-7.2s7 2.7 7 7.2", walk: "M13 4.5a1.5 1.5 0 1 0 0 .01M9 21l3-6 3 2v4M12 15l-1-3 1-4 3 3 3 1M11 8L8 10v3", eye: "M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
  crowd: "M9 5a2.7 2.7 0 1 0 0 5.4A2.7 2.7 0 0 0 9 5zM3 19c0-3.7 2.5-5.7 6-5.7s6 2 6 5.7M16 5.6a2.4 2.4 0 0 1 0 4.6M17.5 13.6c2.2.6 3.5 2.4 3.5 5.4",
  city: "M3 21h18M5 21V9h6v12M11 21V4h8v17M8 12.5v.01M8 16.5v.01M14 8v.01M16.5 8v.01M14 12v.01M16.5 12v.01M14 16v.01M16.5 16v.01",
  add: "M12 5v14M5 12h14", bin: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", models: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2", level: "M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", exit: "M6 6l12 12M18 6L6 18",
};
const Ic = ({ n }: { n: keyof typeof P }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;

/** Controls over the visit: few, large and in plain words, because clients use them. */
export interface Adding { pick: (files: FileList) => void; /** models of the visit; one alone cannot leave */ models: { id: string; name: string; info: string; fixed?: boolean }[]; remove: (id: string) => void; /** what is being prepared now */ status: string | null; /** a decision that only the visitor can take */ ask?: { text: string; yes: string; onYes: () => void; no: string; onNo: () => void } | null }
export default function VisitBar({ visit, ui, title, onExit, adding }: { visit: Visit | null; ui: VisitUi | null; title: string; onExit: () => void; adding?: Adding }) {
  const [open, setOpen] = useState<"paint" | "sun" | "level" | "who" | "models" | "crowd" | "city" | null>(null);
  const [part, setPart] = useState<"floor" | "wall" | "ceiling" | "door" | "more">("floor");
  const [lost, setLost] = useState(false);
  const [hint, setHint] = useState(true);
  const [keys, setKeys] = useState<"on" | "fading" | "gone">("on");
  const touch = matchMedia("(pointer: coarse)").matches;
  const ready = ui?.phase === "ready", follow = ui?.mode === "follow";
  // The controls stay on screen for 30 s, counted from the moment the visitor can walk, and then fade.
  const begun = ready && !follow && ui.mode !== "enter";
  useEffect(() => { if (!begun) return; const a = setTimeout(() => setKeys("fading"), 30000), b = setTimeout(() => setKeys("gone"), 31600); return () => { clearTimeout(a); clearTimeout(b); }; }, [begun]);
  useEffect(() => { if (ui?.mode !== "walk") return; setHint(true); const h = setTimeout(() => setHint(false), ui.look === "off" ? 9000 : 6000); return () => clearTimeout(h); }, [ui?.mode, ui?.look]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.fullscreenElement) { e.stopImmediatePropagation(); if (ui && ui.look !== "off") visit?.lookOff(); else if (visit && performance.now() - visit.lookEnd < 500) return; else if (open) setOpen(null); else onExit(); } };
    window.addEventListener("keydown", k, { capture: true });
    return () => window.removeEventListener("keydown", k, { capture: true });
  }, [open, onExit, visit, ui]);
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); };
  const tog = (k: typeof open) => setOpen((o) => (o === k ? null : k));

  return (
    // After a click or tap on the menus the keyboard goes back to the walk; with Tab and Enter the focus stays where it is.
    <div className="visit-ui" onClick={(e) => { if (e.detail > 0 && (e.target as HTMLElement).closest("button")) (document.activeElement as HTMLElement | null)?.blur(); }} onPointerUp={(e) => { const t = e.target as HTMLInputElement; if (t.type === "range") t.blur(); }}>
      <div className={`v-veil ${ui?.veil !== false ? "on" : ""}`} />
      {!ready && (
        <div className="v-load" role="status">
          <b>{title}</b>
          {ui?.phase === "empty" ? <span>Não há nada visível para visitar. Ligue os modelos e tente de novo.</span> : <><span>Preparando a visita… {ui?.pct ?? 0}%</span><div className="v-bar"><i style={{ width: `${ui?.pct ?? 0}%` }} /></div></>}
        </div>
      )}
      {ready && ui.mode === "enter" && <button className="v-skip" onClick={() => visit?.skip()}>Pular abertura</button>}
      {ready && follow && <div className="v-note">Você está vendo a visita do apresentador</div>}
      {ready && ui.mode === "walk" && ui.door && !ui.lift && <div className="v-key"><kbd>Espaço</kbd> {{ open: "abre a porta", close: "fecha a porta", raise: "levanta o tampo do balcão", lower: "abaixa o tampo do balcão", free: "libera a passagem", block: "fecha a passagem" }[ui.door]}</div>}
      {ready && ui.lift && (ui.lift.going ? <div className="v-lift" role="status">Elevador: indo para {ui.lift.going}</div> : (
        <div className="v-lift"><b>Elevador</b><div className="v-opts">{ui.lift.stops.map((s, i) => <button key={i} disabled={s.here} onClick={() => visit?.lift(i)}>{!touch && !s.here && <kbd>{ui.lift!.stops.length === 2 ? "Espaço" : i + 1}</kbd>}{s.name}{s.here && <small>você está aqui</small>}</button>).reverse()}</div></div>))}
      {begun && ui.mode === "walk" && keys !== "gone" && (touch
        ? <div className={`v-note v-fade ${keys}`}>Controle da esquerda: andar · da direita: olhar · toque no chão para ir até lá</div>
        : <div className={`v-keys v-fade ${keys}`} role="note" aria-label="Comandos do teclado">
            <b>Comandos</b>
            <dl>
              <dt><kbd>↑</kbd><kbd>↓</kbd> <small>ou</small> <kbd>W</kbd><kbd>S</kbd></dt><dd>Andar</dd>
              <dt><kbd>←</kbd><kbd>→</kbd></dt><dd>{ui.look === "off" ? "Virar" : "Andar de lado"}</dd>
              <dt><kbd>A</kbd><kbd>D</kbd></dt><dd>Andar de lado</dd>
              <dt><kbd>Shift</kbd></dt><dd>Correr</dd>
              <dt><kbd>Espaço</kbd></dt><dd>Abrir portas</dd>
              <dt><kbd>Ctrl</kbd><kbd>↑</kbd><kbd>↓</kbd></dt><dd>Olhar para cima e para baixo</dd>
              <dt><kbd>V</kbd></dt><dd>Ver o personagem</dd>
              {ui.look === "off" ? <><dt>Clique na cena</dt><dd>Olhar com o mouse</dd></> : <><dt>Botão do meio</dt><dd>Raio X</dd><dt><kbd>Esc</kbd></dt><dd>Soltar o mouse</dd></>}
            </dl>
          </div>)}
      {ready && ui.mode === "walk" && hint && keys === "gone" && !touch && <div className="v-note">{ui.look === "off" ? "Clique na cena para olhar com o mouse · setas ou W A S D para andar · Shift corre · A e D, ou Z + ← →, andam de lado" : "W A S D ou setas para andar, também de lado · Shift corre · clique para ir até o ponto · Esc solta o mouse para usar o menu"}</div>}
      {ready && ui.mode === "walk" && ui.xray && (!hint || (!touch && keys !== "gone")) && !(touch && keys !== "gone") && <div className="v-note">Raio X: você atravessa as paredes</div>}
      {ready && ui.mode === "tour" && <div className="v-note">{ui.planning ? "Planejando o passeio…" : "Passeio guiado · clique para assumir o controle"}</div>}
      {ready && visit && ui.mode !== "enter" && <Minimap visit={visit} ui={ui} />}
      {ready && touch && !follow && !open && ui.mode !== "enter" && <><Stick label="Andar" icon="walk" onMove={(x, y) => visit?.stick(x, y)} /><Stick right label="Olhar" icon="eye" onMove={(x, y) => visit?.gaze(x, y)} /></>}
      {ready && ui.look === "lock" && <i className="v-dot" aria-hidden="true" />}

      {ready && !follow && open === "paint" && (
        <div className="v-pop v-paint">
          <div className="v-tabs" role="tablist">{([["floor", "Piso"], ["wall", "Paredes"], ["ceiling", "Teto"], ["door", "Portas"], ["more", "Mais"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={part === k} className={part === k ? "on" : ""} onClick={() => setPart(k)}>{l}</button>)}</div>
          {part === "floor" && <div className="v-opts">{(Object.keys(FLOORS) as FloorFinish[]).map((k) => <button key={k} className={ui.floor === k ? "on" : ""} onClick={() => visit?.finish(k, ui.wall)}><i style={{ background: FLOORS[k].dot }} />{FLOORS[k].label}</button>)}</div>}
          {part === "wall" && <div className="v-opts">{(Object.keys(WALLS) as WallFinish[]).map((k) => <button key={k} className={ui.wall === k ? "on" : ""} onClick={() => visit?.finish(ui.floor, k)}><i style={{ background: WALLS[k].dot }} />{WALLS[k].label}</button>)}</div>}
          {part === "ceiling" && <div className="v-opts">{(Object.keys(CEILINGS) as CeilingFinish[]).map((k) => <button key={k} className={ui.ceiling === k ? "on" : ""} onClick={() => visit?.finish(ui.floor, ui.wall, k)}><i style={{ background: CEILINGS[k].dot }} />{CEILINGS[k].label}</button>)}</div>}
          {part === "door" && <div className="v-opts">{(Object.keys(DOORS) as DoorFinish[]).map((k) => <button key={k} className={ui.leaf === k ? "on" : ""} onClick={() => visit?.leaf(k)}><i style={{ background: DOORS[k].dot }} />{DOORS[k].label}</button>)}</div>}
          {part === "more" && <>
            {ui.technical && <><span className="v-cap">Estrutura e instalações</span>
            <div className="v-opts"><button className={ui.vivid ? "" : "on"} onClick={() => visit?.vivid(false)}>Concreto e aço</button><button className={ui.vivid ? "on" : ""} onClick={() => visit?.vivid(true)}>Cores vivas</button></div></>}
            <span className="v-cap">Balanço ao caminhar</span>
            <div className="v-opts"><button className={ui.sway ? "on" : ""} onClick={() => visit?.balance(true)}>Ligado</button><button className={ui.sway ? "" : "on"} onClick={() => visit?.balance(false)}>Desligado</button></div>
          </>}
        </div>
      )}
      {ready && !follow && open === "who" && (
        <div className="v-pop v-who">
          <div className="v-tabs"><button className={ui.third ? "" : "on"} onClick={() => { visit?.behind(false); setOpen(null); }}>Ver pelos olhos</button><button className={ui.third ? "on" : ""} onClick={() => visit?.behind(true)}>Ver o personagem</button></div>
          <div className="v-people">{PEOPLE.map((p, i) => <button key={p.id} className={ui.third && ui.who === p.id ? "on" : ""} aria-pressed={ui.third && ui.who === p.id} aria-label={`${p.label}, ${p.moves === "f" ? "mulher" : "homem"}`} onClick={() => { setLost(false); void visit?.person(p.id).then((ok) => { setLost(!ok); if (ok) setOpen(null); }); }}><i style={{ backgroundImage: `url(${faces})`, backgroundPosition: `${(i / (PEOPLE.length - 1)) * 100}% 0` }} /><span>{p.label}</span></button>)}</div>
          {lost && <span className="v-cap" role="status">Não foi possível carregar este personagem. Verifique a internet e tente de novo.</span>}
        </div>
      )}
      {ready && !follow && open === "crowd" && (
        <div className="v-pop v-crowd" role="group" aria-label="Pessoas no edifício"><span className="v-cap">Pessoas no edifício</span>
          <div className="v-opts">{(Object.keys(AMOUNTS) as Amount[]).map((k) => <button key={k} className={ui.crowd === k ? "on" : ""} aria-pressed={ui.crowd === k} onClick={() => { setLost(false); void visit?.people(k).then((ok) => setLost(!ok)); }}>{AMOUNTS[k].label}</button>)}</div>
          <span className="v-cap" role="status">{lost ? "Não foi possível carregar as pessoas. Verifique a internet e tente de novo." : ui.gathering ? "As pessoas estão chegando…" : "Elas andam, conversam, sentam e trabalham nas mesas com computador."}</span>
        </div>
      )}
      {ready && !follow && open === "sun" && (
<SunPanel visit={visit!} ui={ui} />
      )}
      {ready && !follow && open === "city" && <CityPanel visit={visit!} city={ui.city} />}
      {ready && ui.city.wait && <div className="v-note" role="status">Carregando a vizinhança…</div>}
      {ready && ui.city.state === "on" && ui.city.credit && <div className="v-credit">{ui.city.credit}</div>}
      {ready && !follow && open === "level" && (
        <div className="v-pop"><div className="v-levels">{ui.storeys.map((s, i) => <button key={s.name} className={i === ui.storey ? "on" : ""} onClick={() => { setOpen(null); void visit?.storey(i); }}>{s.name}</button>).reverse()}</div></div>
      )}
      {ready && !follow && adding && open === "models" && (
        <div className="v-pop v-models" role="group" aria-label="Modelos"><ul>{adding.models.map((m) => <li key={m.id}><div><b>{m.name}</b><span>{m.info}</span></div><button disabled={m.fixed} aria-label={`Excluir ${m.name}`} title={m.fixed ? "A visita precisa de pelo menos um modelo" : "Excluir este modelo"} onClick={() => adding.remove(m.id)}><Ic n="bin" /></button></li>)}</ul>
          <label className="v-file v-more"><Ic n="add" /><span>Adicionar IFC</span><input type="file" accept=".ifc,.IFC" multiple onChange={(e) => { if (e.target.files?.length) { adding.pick(e.target.files); setOpen(null); } e.target.value = ""; e.target.blur(); }} /></label></div>)}
      {ready && adding && (adding.ask || adding.status) && <div className="v-add" role="status">{adding.ask ? <><span>{adding.ask.text}</span><div className="v-opts"><button className="on" onClick={adding.ask.onYes}>{adding.ask.yes}</button><button onClick={adding.ask.onNo}>{adding.ask.no}</button></div></> : <span>{adding.status}</span>}</div>}
      <div className="v-dock">
        {ready && !follow && <>
          <button className={ui.mode === "tour" ? "on" : ""} aria-pressed={ui.mode === "tour"} onClick={() => { setOpen(null); void visit?.guide(); }}><Ic n="guide" /><span>Passeio</span></button>
          <button className={ui.third ? "on" : ""} aria-expanded={open === "who"} title="Tecla V liga e desliga" onClick={() => { if (!ui.third) { visit?.behind(true); setOpen("who"); } else tog("who"); }}><Ic n="person" /><span>3ª pessoa</span></button>
          <button className={ui.xray ? "on" : ""} aria-pressed={ui.xray} onClick={() => visit?.xray(!ui.xray)}><Ic n="xray" /><span>Raio X</span></button>
          <button className={ui.crowd !== "none" ? "on" : ""} aria-expanded={open === "crowd"} onClick={() => { setLost(false); tog("crowd"); }}><Ic n="crowd" /><span>Pessoas</span></button>
          <button aria-expanded={open === "paint"} onClick={() => tog("paint")}><Ic n="paint" /><span>Acabamentos</span></button>
          <button aria-expanded={open === "sun"} onClick={() => tog("sun")}><Ic n="sun" /><span>Sol</span></button>
          <button className={ui.city.state === "on" ? "on" : ""} aria-expanded={open === "city"} onClick={() => tog("city")}><Ic n="city" /><span>Vizinhança</span></button>
          {ui.storeys.length > 1 && <button aria-expanded={open === "level"} onClick={() => tog("level")}><Ic n="level" /><span>Pavimentos</span></button>}
        </>}
        {ready && !follow && adding && <button aria-expanded={open === "models"} title="Adicionar ou excluir modelos IFC" onClick={() => tog("models")}><Ic n="models" /><span>Modelos</span></button>}
        {ready && !!document.documentElement.requestFullscreen && <button className="v-full" onClick={full}><Ic n="full" /><span>Tela cheia</span></button>}
        <button onClick={onExit}><Ic n="exit" /><span>Sair</span></button>
      </div>
    </div>
  );
}

function Stick({ onMove, label, icon, right }: { onMove: (x: number, y: number) => void; label: string; icon: string; right?: boolean }) {
  const move = useRef(onMove); move.current = onMove;
  useEffect(() => () => move.current(0, 0), []); // taken away while held (a menu opened)
  const [p, setP] = useState({ x: 0, y: 0 });
  const el = useRef<HTMLDivElement>(null);
  const at = (e: React.PointerEvent) => { const r = el.current!.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } setP({ x, y }); onMove(x, y); };
  const end = () => { setP({ x: 0, y: 0 }); onMove(0, 0); };
  return <div ref={el} className={`v-stick ${right ? "right" : ""}`} role="group" aria-label={label} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); }} onPointerUp={end} onPointerCancel={end}><i style={{ transform: `translate(${p.x * 34}px, ${p.y * 34}px)` }}><Ic n={icon} /></i></div>;
}
