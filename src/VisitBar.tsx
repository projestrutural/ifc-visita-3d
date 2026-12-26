import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Visit, VisitUi } from "./lib/visit/visit";
import SunPanel from "./SunPanel";
import CityPanel from "./CityPanel";
import FinishPanel from "./FinishPanel";
import Minimap from "./Minimap";
import NotesPanel from "./NotesPanel";
import type { NotesApi } from "./useNotes";
import MeetPanel, { MeetName, type Line, type MeetApi } from "./MeetPanel";
import PhotoPanel, { LeaveAsk, Retro, type PhotoApi } from "./PhotoPanel";
import { EXTRA } from "./lib/visit/moments";
import { caught } from "./lib/visit/about-photos";
import UnrealPanel, { type UnrealApi } from "./UnrealPanel";
import { PEOPLE } from "./lib/visit/people";
import faces from "./lib/visit/people/people.webp?inline";
import { AMOUNTS, type Amount } from "./lib/visit/crowd";

const P: Record<string, string> = {
  guide: "M5 19c0-6 14-4 14-10a4 4 0 0 0-8 0M5 19a1.5 1.5 0 1 0 0 .01M15 9a4 4 0 0 1 4-4", xray: "M4 4h16v16H4zM4 10h16M10 10v10M10 15h10", paint: "M4 5h13v5H4zM17 7h3v5h-9v3M9.5 15h3v5h-3z",
  person: "M12 3.5a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM5 20.5c0-4.5 3-7.2 7-7.2s7 2.7 7 7.2", walk: "M13 4.5a1.5 1.5 0 1 0 0 .01M9 21l3-6 3 2v4M12 15l-1-3 1-4 3 3 3 1M11 8L8 10v3", eye: "M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
  crowd: "M9 5a2.7 2.7 0 1 0 0 5.4A2.7 2.7 0 0 0 9 5zM3 19c0-3.7 2.5-5.7 6-5.7s6 2 6 5.7M16 5.6a2.4 2.4 0 0 1 0 4.6M17.5 13.6c2.2.6 3.5 2.4 3.5 5.4",
  city: "M3 21h18M5 21V9h6v12M11 21V4h8v17M8 12.5v.01M8 16.5v.01M14 8v.01M16.5 8v.01M14 12v.01M16.5 12v.01M14 16v.01M16.5 16v.01",
  drone: "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10.5 10.5L6 6M13.5 10.5L18 6M10.5 13.5L6 18M13.5 13.5L18 18M5.5 3a2.5 2.5 0 1 0 0 5M18.5 3a2.5 2.5 0 1 1 0 5M5.5 21a2.5 2.5 0 1 1 0-5M18.5 21a2.5 2.5 0 1 0 0-5", play: "M7 4.5v15l12-7.5z", pause: "M8 5v14M16 5v14",
  pen: "M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.8zM14.5 6l3.5 3.5", ruler: "M3 16.5L16.5 3 21 7.5 7.5 21zM7 12.5l2 2M10 9.5l3 3M13 6.5l2 2",
  merger: "M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9", chat: "M4 5h16v11H11l-4.5 4v-4H4zM8 9h8M8 12h5",
  photos: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z",
  unreal: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6L3.3 9.3l6.1-.7z",
  add: "M12 5v14M5 12h14", bin: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", models: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2", level: "M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", exit: "M6 6l12 12M18 6L6 18",
};
const Ic = ({ n }: { n: keyof typeof P }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;

/** Controls over the visit: few, large and in plain words, because clients use them. */
export interface Adding { pick: (files: FileList) => void; /** models of the visit; one alone cannot leave */ models: { id: string; name: string; info: string; fixed?: boolean }[]; remove: (id: string) => void; /** what is being prepared now */ status: string | null; /** a decision that only the visitor can take */ ask?: { text: string; yes: string; onYes: () => void; no: string; onNo: () => void } | null }
/** What was just said, over the "Bate-papo" button (or over the nearest end of the bar, when the button is scrolled out of it). */
function ChatBalloon({ lines, high, onOpen }: { lines: Line[]; /** above the touch controls */ high: boolean; onOpen: () => void }) {
  const box = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const e = box.current, dock = document.querySelector<HTMLElement>(".v-dock"), b = dock?.querySelector<HTMLElement>(".v-meet"); if (!e || !dock || !b) return;
    const put = () => { const d = dock.getBoundingClientRect(), r = b.getBoundingClientRect(), x = Math.max(d.left + 24, Math.min(d.right - 24, r.left + r.width / 2)), w = e.offsetWidth, left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)); e.style.left = `${left}px`; e.style.setProperty("--tail", `${Math.max(16, Math.min(w - 16, x - left))}px`); };
    put(); dock.addEventListener("scroll", put); window.addEventListener("resize", put); return () => { dock.removeEventListener("scroll", put); window.removeEventListener("resize", put); };
  });
  return <button ref={box} className={`v-balloon ${high ? "high" : ""}`} title="Abrir o bate-papo" onClick={onOpen}>{lines.map((l) => <span key={l.id}>{l.uid ? <><b>{l.name}</b> {l.text}</> : l.text}</span>)}</button>;
}
export default function VisitBar({ visit, ui, title, onExit, direct, adding, notes, meet, unreal, photos }: { visit: Visit | null; ui: VisitUi | null; title: string; onExit: () => void; /** opened by a link: the way out is into IFC Merger */ direct?: boolean; adding?: Adding; notes?: NotesApi; /** the people of the same link */ meet?: MeetApi; /** drawn by Unreal Engine, when the merger offers it */ unreal?: UnrealApi; /** realistic pictures of the visit, sent by e-mail */ photos?: PhotoApi }) {
  /** Pictures that were not sent would be lost: asks first. */
  const [asking, setAsking] = useState(false), out = useRef(onExit); out.current = onExit; const hot = useRef(photos); hot.current = photos;
  const leave = useCallback(() => { const p = hot.current; if (p && ((p.user && p.left) || p.state === "packing" || p.state === "sending")) { visit?.lookOff(); setAsking(true); } else out.current(); }, [visit]);
  const [open, setOpen] = useState<"paint" | "sun" | "level" | "who" | "models" | "crowd" | "city" | "draw" | "measure" | "chat" | "unreal" | "photos" | null>(null);
  const [note, setNote] = useState<string | null>(null), noting = open === "draw" || open === "measure";
  useEffect(() => { visit?.notes.show(notes?.world ?? [], note); }, [visit, notes?.world, note, ui?.phase === "ready"]);
  useEffect(() => { if (!visit) return; visit.notes.onPick = (id) => { setNote(id); setOpen(notes?.list.find((s) => s.id === id)?.kind === "measure" ? "measure" : "draw"); visit.lookOff(); }; return () => { visit.notes.onPick = null; }; }, [visit, notes?.list]);
  useEffect(() => { if (!noting) setNote(null); }, [noting]);
  useEffect(() => { if (ui?.look !== "off" && noting && ui?.look) setOpen(null); }, [ui?.look]); // eslint-disable-line react-hooks/exhaustive-deps
  // Messages that arrived with the talk closed: counted on the button, and the last one shown for a moment.
  const talk = meet?.lines ?? [], last = talk[talk.length - 1], [read, setRead] = useState(0), unread = open === "chat" ? 0 : talk.filter((l) => l.id > read && !l.mine && l.uid).length, [fresh, setFresh] = useState(false);
  useEffect(() => { if (!last) return; if (open === "chat") { setRead(last.id); setFresh(false); return; } if (last.mine || last.id <= read) return; setFresh(true); const h = setTimeout(() => setFresh(false), 7000); return () => clearTimeout(h); }, [last?.id, open === "chat"]); // eslint-disable-line react-hooks/exhaustive-deps
  const [lost, setLost] = useState(false);
  const [picking, setPicking] = useState(0); useEffect(() => { const a = photos?.wants; if (!a) return; photos.heard(); if (a === "leave") leave(); else { visit?.lookOff(); setEnded(false); setOpen("photos"); } }, [photos?.wants]); // eslint-disable-line react-hooks/exhaustive-deps
  // The camera: pictures chosen by the visitor, besides the automatic ones.
  /** Without an account, the account comes first (the merger opens it); then the panel explains and asks. */
  const pics2 = () => { if (!photos) return; visit?.lookOff(); setEnded(false); setOpen("photos"); if (!photos.user && photos.state !== "asking") photos.enter(); };
  const [flash, setFlash] = useState(0), taken = photos?.list.filter((m) => m.mine).length ?? 0, click = () => { if (taken >= EXTRA || !photos) return; if (!photos.user) { pics2(); return; } if (photos.shoot()) setFlash((n) => n + 1); else { setEnded(false); setOpen("photos"); } }, press = useRef(click); press.current = click;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code !== "KeyF" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? "")) return; if (ui?.phase === "ready" && ui.mode !== "enter") press.current(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [ui?.phase, ui?.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // At the end of the guided tour the views it kept are offered, for a moment.
  // A moment kept by itself drops into the button; not more than one every few seconds.
  const auto = photos?.list.reduce((n, m) => (m.mine ? n : Math.max(n, m.id)), 0) ?? 0, dropped = useRef({ id: 0, at: 0 }), pics = useRef<HTMLButtonElement>(null);
  useEffect(() => { const d = dropped.current; if (auto <= d.id) { if (!auto) d.id = 0; return; } d.id = auto; if (performance.now() - d.at < 3500 || open === "photos") return; const m = photos?.list.find((x) => x.id === auto); if (m) { d.at = performance.now(); caught(pics.current, pics.current?.parentElement, m.thumb); } }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ended, setEnded] = useState(false), was = useRef(ui?.mode), many = (photos?.list.length ?? 0) > 1;
  useEffect(() => { const before = was.current; was.current = ui?.mode; if (before === "tour" && ui?.mode === "walk" && many && photos?.state === "idle") setEnded(true); }, [ui?.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ended) return; const h = setTimeout(() => setEnded(false), 15000); return () => clearTimeout(h); }, [ended]);
  const [hint, setHint] = useState(true);
  const [keys, setKeys] = useState<"on" | "fading" | "gone">("on");
  const touch = matchMedia("(pointer: coarse)").matches;
  const ready = ui?.phase === "ready", follow = ui?.mode === "follow";
  // The controls stay on screen for 30 s, counted from the moment the visitor can walk, and then fade.
  const begun = ready && !follow && ui.mode !== "enter";
  useEffect(() => { if (!begun) return; const a = setTimeout(() => setKeys("fading"), 30000), b = setTimeout(() => setKeys("gone"), 31600); return () => { clearTimeout(a); clearTimeout(b); }; }, [begun]);
  useEffect(() => { if (ui?.mode !== "walk") return; setHint(true); const h = setTimeout(() => setHint(false), ui.look === "off" ? 9000 : 6000); return () => clearTimeout(h); }, [ui?.mode, ui?.look]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (meet && e.code === "KeyT" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) && ui?.phase === "ready" && ui.mode !== "enter") { e.preventDefault(); e.stopImmediatePropagation(); visit?.lookOff(); setOpen("chat"); return; } if (e.key === "Escape" && !document.fullscreenElement) { e.stopImmediatePropagation(); if (ui && ui.look !== "off") visit?.lookOff(); else if (ui?.mode === "fly") void visit?.overfly(); else if (visit && performance.now() - visit.lookEnd < 500) return; else if (open && note) setNote(null); else if (open) setOpen(null); else leave(); } };
    window.addEventListener("keydown", k, { capture: true });
    return () => window.removeEventListener("keydown", k, { capture: true });
  }, [open, note, leave, visit, ui, meet]);
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); };
  // Full screen: the bar goes away. It comes back with the mouse at the lower edge, with the keyboard, with the small button on touch screens, or on leaving.
  const [wide, setWide] = useState(false), [edge, setEdge] = useState(false), [told, setTold] = useState(false);
  useEffect(() => { const h = () => { const on = !!document.fullscreenElement; setWide(on); setEdge(false); setTold(on); }; document.addEventListener("fullscreenchange", h); return () => document.removeEventListener("fullscreenchange", h); }, []);
  useEffect(() => { if (!told) return; const h = setTimeout(() => setTold(false), 6000); return () => clearTimeout(h); }, [told]);
  useEffect(() => {
    if (!wide) return; let h = 0;
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse" || document.pointerLockElement) return; const y = window.innerHeight - e.clientY; if (y < 60) setEdge(true); else if (y > 130) setEdge(false); };
    const down = (e: PointerEvent) => { if (e.pointerType === "mouse") return; clearTimeout(h); if (!(e.target as HTMLElement).closest(".v-dock, .v-show, .v-pop")) setEdge(false); else h = window.setTimeout(() => setEdge(false), 8000); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerdown", down); return () => { clearTimeout(h); window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", down); };
  }, [wide]);
  const bare = wide && !edge && !open && ready;
  // During the flight the controls leave the picture after a few seconds without a touch or a move of the mouse.
  const flying = ui?.mode === "fly", /** the panel of the flight was closed; the flight goes on */ [plain, setPlain] = useState(false), [still, setStill] = useState(false), asleep = useRef(false), woke = useRef(-1e9); // the tap that brings the controls back does nothing else
  useEffect(() => {
    setStill(false); setPlain(false); if (!flying) return; let h = 0; const wake = (e?: Event) => { if (asleep.current) { asleep.current = false; if (e?.type === "pointerdown") woke.current = performance.now(); } setStill(false); clearTimeout(h); h = window.setTimeout(() => { asleep.current = true; setStill(true); }, 4500); }; wake();
    const on = ["pointermove", "pointerdown", "keydown", "wheel"] as const; for (const k of on) window.addEventListener(k, wake); return () => { asleep.current = false; clearTimeout(h); for (const k of on) window.removeEventListener(k, wake); };
  }, [flying]);
  // With a menu open, a click or tap on the model only closes it. Dragging still turns the view, to look at the choice made.
  useEffect(() => { if (!visit) return; visit.onTap = () => { if (performance.now() - woke.current < 700) return true; if (!open || noting || open === "chat") return false; setOpen(null); return true; }; return () => { visit.onTap = null; }; }, [visit, open, noting]);
  const tog = (k: typeof open) => setOpen((o) => (o === k ? null : k));

  return (
    // After a click or tap on the menus the keyboard goes back to the walk; with Tab and Enter the focus stays where it is.
    <div className={`visit-ui ${flying && still && !open ? "v-still" : ""} ${bare ? "v-bare" : ""}`} onClick={(e) => { if (e.detail > 0 && (e.target as HTMLElement).closest("button")) (document.activeElement as HTMLElement | null)?.blur(); }} onPointerUp={(e) => { const t = e.target as HTMLInputElement; if (t.type === "range") t.blur(); }}>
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
      {ready && ui.mode === "walk" && ui.seated && (touch ? <div className="v-key">Ande para se levantar</div> : <div className="v-key"><kbd>Espaço</kbd> levanta</div>)}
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
              {photos && <><dt><kbd>F</kbd></dt><dd>Fotografar a vista</dd></>}
              {ui.look === "off" ? <><dt>Clique na cena</dt><dd>Olhar com o mouse</dd></> : <><dt>Botão do meio</dt><dd>Raio X</dd><dt><kbd>Esc</kbd></dt><dd>Soltar o mouse</dd></>}
            </dl>
          </div>)}
      {ready && ui.mode === "walk" && ui.roam === null && hint && keys === "gone" && !touch && <div className="v-note">{ui.look === "off" ? "Clique na cena para olhar com o mouse · setas ou W A S D para andar · Shift corre · A e D, ou Z + ← →, andam de lado" : "W A S D ou setas para andar, também de lado · Shift corre · clique para ir até o ponto · Esc solta o mouse para usar o menu"}</div>}
      {ready && ui.mode === "walk" && ui.roam === null && ui.xray && (!hint || (!touch && keys !== "gone")) && !(touch && keys !== "gone") && <div className="v-note">Raio X: você atravessa as paredes</div>}
      {ready && ui.roam !== null && ui.mode !== "enter" && <div className="v-note">{ui.planning ? "Planejando o passeio…" : `Passeio${ui.roam ? ` · ${ui.roam}` : " guiado"} · clique para assumir o controle`}</div>}
      {ready && flying && ui.orbit && !open && !plain && ui.roam === null && <FlyPanel visit={visit!} o={ui.orbit} touch={touch} onClose={() => setPlain(true)} />}
      {ready && visit && ui.mode !== "enter" && !flying && <Minimap visit={visit} ui={ui} />}
      {ready && touch && !follow && (!open || (noting && !note) || open === "chat") && ui.mode !== "enter" && !flying && <><Stick label="Andar" icon="walk" onMove={(x, y) => visit?.stick(x, y)} /><Stick right label="Olhar" icon="eye" onMove={(x, y) => visit?.gaze(x, y)} /></>}
      {ready && ui.look === "lock" && <i className="v-dot" aria-hidden="true" />}

      {ready && !follow && open === "paint" && <FinishPanel visit={visit!} ui={ui} />}
      {ready && !follow && open === "who" && (
        <div className="v-pop v-who">
          <div className="v-tabs"><button className={ui.third ? "" : "on"} onClick={() => { visit?.behind(false); setOpen(null); }}>Ver pelos olhos</button><button className={ui.third ? "on" : ""} onClick={() => visit?.behind(true)}>Ver o personagem</button></div>
          <div className="v-people">{PEOPLE.map((p, i) => <button key={p.id} className={ui.third && ui.who === p.id ? "on" : ""} aria-pressed={ui.third && ui.who === p.id} aria-label={`${p.label}, ${p.moves === "f" ? "mulher" : "homem"}`} onClick={() => { setLost(false); void visit?.person(p.id).then((ok) => { setLost(!ok); if (ok) setOpen(null); }); }}><i style={{ backgroundImage: `url(${faces})`, backgroundSize: `${PEOPLE.length * 100}% 100%`, backgroundPosition: `${(i / (PEOPLE.length - 1)) * 100}% 0` }} /><span>{p.label}</span></button>)}</div>
          {lost && <span className="v-cap" role="status">Não foi possível carregar este personagem. Verifique a internet e tente de novo.</span>}
        </div>
      )}
      {ready && !follow && open === "crowd" && (
        <div className="v-pop v-crowd" role="group" aria-label="Pessoas no edifício"><span className="v-cap">Pessoas no edifício</span>
          <div className="v-opts">{(Object.keys(AMOUNTS) as Amount[]).map((k) => <button key={k} className={ui.crowd === k ? "on" : ""} aria-pressed={ui.crowd === k} onClick={() => { setLost(false); void visit?.people(k).then((ok) => setLost(!ok)); }}>{AMOUNTS[k].label}</button>)}</div>
          <span className="v-cap" role="status">{lost ? "Não foi possível carregar as pessoas. Verifique a internet e tente de novo." : ui.gathering ? "As pessoas estão chegando…" : "Elas andam, conversam, sentam e trabalham nas mesas com computador."}</span>
        </div>
      )}
      {ready && photos && ui.mode !== "enter" && !open && <button className={`v-camera ${touch && !follow ? "high" : ""}`} disabled={taken >= EXTRA} title={taken >= EXTRA ? `As ${EXTRA} fotos já foram tiradas. Exclua uma para fazer outra.` : "Fotografar esta vista (tecla F)"} aria-label="Fotografar esta vista" onClick={click}><Retro />{taken > 0 && <em>{taken}</em>}</button>}
      {flash > 0 && <i key={flash} className="v-flash" aria-hidden="true" />}
      {photos && asking && <LeaveAsk api={photos} stay={() => setAsking(false)} leave={() => { setAsking(false); out.current(); }} choose={() => { setAsking(false); setEnded(false); setOpen("photos"); setPicking((n) => n + 1); }} />}
      {ready && photos && open === "photos" && <PhotoPanel pick={picking} api={photos} visit={visit!} />}
      {ready && !follow && photos && ended && open !== "photos" && <button className="v-said" onClick={() => { setEnded(false); visit?.lookOff(); setOpen("photos"); }}>📷 {photos.list.length} momentos do passeio guardados. Receber imagens fotorrealistas por e-mail?</button>}
      {ready && !follow && unreal && open === "unreal" && <UnrealPanel api={unreal} />}
      {ready && !follow && open === "sun" && (
<SunPanel visit={visit!} ui={ui} />
      )}
      {ready && !follow && open === "city" && <CityPanel visit={visit!} city={ui.city} />}
      {ready && !follow && notes && noting && <NotesPanel key={open} visit={visit!} notes={notes} tab={open} touch={touch} selected={note} onSelect={setNote} onClose={() => setOpen(null)} />}
      {ready && meet && open === "chat" && <MeetPanel meet={meet} follow={!!follow} touch={touch} onClose={() => setOpen(null)} />}
      {ready && meet && !meet.joined && !meet.later && !meet.name && ui.mode !== "enter" && !open && <div className="v-pop v-notes v-chat"><MeetName meet={meet} /></div>}
      {ready && meet && fresh && open !== "chat" && <ChatBalloon lines={talk.filter((l) => !l.mine && l.id > read && Date.now() - l.at < 7000).slice(-3)} high={touch && !follow} onOpen={() => { visit?.lookOff(); setOpen("chat"); }} />}
      {ready && ui.city.wait && <div className="v-note" role="status">Carregando a vizinhança…</div>}
      {ready && ui.city.state === "on" && ui.city.credit && <div className="v-credit">{ui.city.credit}</div>}
      {ready && !follow && open === "level" && (
        <div className="v-pop"><div className="v-levels">{ui.storeys.map((s, i) => <button key={s.name} className={i === ui.storey ? "on" : ""} onClick={() => { setOpen(null); void visit?.storey(i); }}>{s.name}</button>).reverse()}</div></div>
      )}
      {ready && !follow && adding && open === "models" && (
        <div className="v-pop v-models" role="group" aria-label="Modelos"><ul>{adding.models.map((m) => <li key={m.id}><div><b>{m.name}</b><span>{m.info}</span></div><button disabled={m.fixed} aria-label={`Excluir ${m.name}`} title={m.fixed ? "A visita precisa de pelo menos um modelo" : "Excluir este modelo"} onClick={() => adding.remove(m.id)}><Ic n="bin" /></button></li>)}</ul>
          <label className="v-file v-more"><Ic n="add" /><span>Adicionar IFC</span><input type="file" accept=".ifc,.IFC" multiple onChange={(e) => { if (e.target.files?.length) { adding.pick(e.target.files); setOpen(null); } e.target.value = ""; e.target.blur(); }} /></label></div>)}
      {ready && adding && (adding.ask || adding.status) && <div className="v-add" role="status">{adding.ask ? <><span>{adding.ask.text}</span><div className="v-opts"><button className="on" onClick={adding.ask.onYes}>{adding.ask.yes}</button><button onClick={adding.ask.onNo}>{adding.ask.no}</button></div></> : <span>{adding.status}</span>}</div>}
      {bare && touch && <button className="v-show" onClick={() => setEdge(true)}>Mostrar a barra</button>}
      {bare && told && !touch && <div className="v-note" role="status">Barra oculta. Leve o mouse até a borda de baixo para mostrá-la. Esc sai da tela cheia.</div>}
      <div className="v-dock">
        {ready && !follow && <>
          <button className={ui.roam !== null ? "on" : ""} aria-pressed={ui.roam !== null} title="Passeia sozinho pelo prédio, sem parar, até você interromper" onClick={() => { setOpen(null); void visit?.guide(); }}><Ic n="guide" /><span>Passeio</span></button>
          <button className={flying ? "on" : ""} aria-pressed={flying} title={flying ? (plain ? "Mostrar os ajustes do voo" : "Terminar o voo") : undefined} onClick={() => { setOpen(null); if (flying && plain) setPlain(false); else void visit?.overfly(); }}><Ic n="drone" /><span>Voo aéreo</span></button>
          <button className={ui.third ? "on" : ""} aria-expanded={open === "who"} title="Tecla V liga e desliga" onClick={() => { if (!ui.third) { visit?.behind(true); setOpen("who"); } else tog("who"); }}><Ic n="person" /><span>3ª pessoa</span></button>
          <button className={ui.xray ? "on" : ""} aria-pressed={ui.xray} onClick={() => visit?.xray(!ui.xray)}><Ic n="xray" /><span>Raio X</span></button>
          <button className={ui.crowd !== "none" ? "on" : ""} aria-expanded={open === "crowd"} onClick={() => { setLost(false); tog("crowd"); }}><Ic n="crowd" /><span>Pessoas</span></button>
          <button aria-expanded={open === "paint"} onClick={() => tog("paint")}><Ic n="paint" /><span>Acabamentos</span></button>
          {notes && <><button className={open === "draw" ? "on" : ""} aria-expanded={open === "draw"} title="Desenhar e comentar no modelo" onClick={() => { setNote(null); tog("draw"); }}><Ic n="pen" /><span>Rascunho</span></button>
          <button className={open === "measure" ? "on" : ""} aria-expanded={open === "measure"} onClick={() => { setNote(null); tog("measure"); }}><Ic n="ruler" /><span>Medir</span></button></>}
          <button aria-expanded={open === "sun"} onClick={() => tog("sun")}><Ic n="sun" /><span>Sol</span></button>
          <button className={ui.city.state === "on" ? "on" : ""} aria-expanded={open === "city"} onClick={() => tog("city")}><Ic n="city" /><span>Vizinhança</span></button>
          {unreal && <button aria-expanded={open === "unreal"} title="Recurso Premium" onClick={() => tog("unreal")}><Ic n="unreal" /><span>Unreal</span></button>}
          {ui.storeys.length > 1 && <button aria-expanded={open === "level"} onClick={() => tog("level")}><Ic n="level" /><span>Pavimentos</span></button>}
        </>}
        {ready && !follow && adding && <button aria-expanded={open === "models"} title="Adicionar ou excluir modelos IFC" onClick={() => tog("models")}><Ic n="models" /><span>Modelos</span></button>}
        {ready && photos && <button ref={pics} aria-expanded={open === "photos"} className="v-pics" title="Capturas: receba imagens fotorrealistas por e-mail" onClick={() => { setEnded(false); if (!photos.user && open !== "photos") pics2(); else tog("photos"); }}><Ic n="photos" /><span>Capturas</span>{photos.list.length > 0 && <em className="here">{photos.list.length}</em>}</button>}
        {ready && meet && <button className={`v-meet ${open === "chat" ? "on" : ""}`} aria-expanded={open === "chat"} aria-label={`Bate-papo${unread ? `, ${unread} não lidas` : ""}`} title={touch ? undefined : "Tecla T abre o bate-papo"} onClick={() => tog("chat")}><Ic n="chat" /><span>Bate-papo</span>{unread > 0 ? <em>{unread}</em> : meet.people.length > 0 && <em className="here">{meet.people.length + 1}</em>}</button>}
        {ready && !!document.documentElement.requestFullscreen && <button className="v-full" onClick={full}><Ic n="full" /><span>{wide ? "Sair da tela cheia" : "Tela cheia"}</span></button>}
        <button className="v-exit" title={direct ? "Abrir no IFC Merger" : undefined} aria-label={direct ? "Abrir no IFC Merger" : undefined} onClick={leave}><Ic n={direct ? "merger" : "exit"} /><span>{direct ? "IFC Merger" : follow ? "Sair do tour" : "Sair"}</span></button>
      </div>
    </div>
  );
}

const PACE = [[140, "Lento"], [80, "Normal"], [45, "Rápido"]] as const;
/** Controls of the aerial flight. */
function FlyPanel({ visit, o, touch, onClose }: { visit: Visit; o: NonNullable<VisitUi["orbit"]>; touch: boolean; onClose: () => void }) {
  return (
    <div className="v-pop v-fly" role="group" aria-label="Voo aéreo">
      <div className="v-nhead"><b>Voo aéreo</b><button className="v-x" aria-label="Fechar os ajustes" title="Fechar os ajustes (o voo continua)" onClick={onClose}>✕</button></div>
      <div className="v-fly-top"><button className="v-do" onClick={() => visit.setOrbit({ paused: !o.paused })}><Ic n={o.paused ? "play" : "pause"} />{o.paused ? "Continuar" : "Pausar"}</button>
        <div className="v-opts">{PACE.map(([t, l]) => <button key={t} className={o.turn === t ? "on" : ""} aria-pressed={o.turn === t} onClick={() => visit.setOrbit({ turn: t })}>{l}</button>)}</div></div>
      <label className="v-sun"><span>Altura</span><b>{Math.round(o.height)} m</b><input type="range" min={3} max={o.top} step={1} value={Math.round(o.height)} onChange={(e) => visit.setOrbit({ height: Number(e.target.value) })} /></label>
      <label className="v-sun"><span>Distância</span><b>{Math.round(o.dist)} m</b><input type="range" min={o.min} max={o.max} step={1} value={Math.round(o.dist)} onChange={(e) => visit.setOrbit({ dist: Number(e.target.value) })} /></label>
      <span className="v-cap">{touch ? "Arraste para girar, subir ou descer" : "Arraste para girar, subir ou descer · roda do mouse aproxima · Esc termina"}</span>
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
