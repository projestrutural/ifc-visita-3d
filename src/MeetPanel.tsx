import { useEffect, useRef, useState } from "react";
import { colourOf } from "./lib/visit/guests";
import type { Guest } from "./lib/visit/tour-link";

/** One line of the talk; without `uid` it tells who came and went. */
export interface Line { id: number; at: number; uid?: string; name?: string; text: string; mine?: boolean }
export interface MeetApi {
  /** connected */ on: boolean; /** visible to the others */ joined: boolean; /** chose not to appear for now */ later: boolean; name: string; people: Guest[]; lines: Line[];
  join: (name: string) => void; skip: () => void; say: (text: string) => boolean; goTo: (uid: string) => boolean; /** on foot, not in the flight */ walking: (uid: string) => boolean;
}
const hour = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Asks the name before showing somebody to the others. */
export function MeetName({ meet, onDone }: { meet: MeetApi; onDone?: () => void }) {
  const [t, setT] = useState(meet.name);
  return (
    <form className="v-meetname" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; meet.join(t); (document.activeElement as HTMLElement | null)?.blur(); onDone?.(); }}>
      <b>{meet.joined ? "Mudar seu nome" : "Visitar com outras pessoas"}</b>
      {!meet.joined && <span className="v-cap">Quem abrir este mesmo link vê seu personagem com o seu nome e pode conversar com você.</span>}
      <label className="v-field"><span>Seu nome</span><input value={t} maxLength={40} autoComplete="name" onChange={(e) => setT(e.target.value)} /></label>
      <div className="v-opts"><button className="on" disabled={!t.trim()}>{meet.joined ? "Salvar" : "Aparecer no tour"}</button><button type="button" onClick={() => { if (!meet.joined) meet.skip(); onDone?.(); }}>{meet.joined ? "Cancelar" : "Agora não"}</button></div>
    </form>
  );
}

export default function MeetPanel({ meet, follow, touch, onClose }: { meet: MeetApi; /** watching the presenter: cannot walk to anybody */ follow: boolean; touch: boolean; onClose: () => void }) {
  const [t, setT] = useState(""), [naming, setNaming] = useState(false), [msg, setMsg] = useState(""), end = useRef<HTMLUListElement>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { const e = end.current; if (e) e.scrollTop = e.scrollHeight; }, [meet.lines.length]);
  useEffect(() => { if (!touch && meet.joined) box.current?.focus(); }, [meet.joined]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!meet.joined || naming) return <div className="v-pop v-notes v-chat" role="dialog" aria-label="Bate-papo"><MeetName meet={meet} onDone={() => { setNaming(false); if (!meet.joined) onClose(); }} /></div>;
  return (
    <div className="v-pop v-notes v-chat" role="dialog" aria-label="Bate-papo">
      <div className="v-nhead"><b>Bate-papo</b><small role="status">{meet.on ? "" : "Conectando…"}</small><button aria-label="Fechar bate-papo" onClick={onClose}>✕</button></div>
      <ul className="v-here" aria-label="Pessoas no tour">
        <li><i style={{ background: "#f28c18" }} /><span>{meet.name} (você)</span><button onClick={() => setNaming(true)}>Mudar nome</button></li>
        {meet.people.map((p) => <li key={p.uid}><i style={{ background: colourOf(p.uid) }} /><span>{p.nome}</span>{!follow && <button onClick={() => { setMsg(meet.goTo(p.uid) ? "" : `${p.nome} não está em um lugar onde dá para chegar agora.`); }}>Ir até</button>}</li>)}
      </ul>
      {msg && <span className="v-cap" role="status">{msg}</span>}
      <ul className="v-lines" ref={end} aria-live="polite">
        {!meet.lines.length && <li className="sys">{meet.people.length ? "Escreva a primeira mensagem." : "Só você está no tour agora. Quem abrir o mesmo link e entrar no tour aparece aqui."}</li>}
        {meet.lines.map((l) => (l.uid ? <li key={l.id} className={l.mine ? "mine" : ""}>{!l.mine && <b style={{ background: colourOf(l.uid) }}>{l.name}</b>}<span>{l.text}</span><small>{hour(l.at)}</small></li> : <li key={l.id} className="sys">{l.text}</li>))}
      </ul>
      <form className="v-say" onSubmit={(e) => { e.preventDefault(); if (meet.say(t)) setT(""); box.current?.focus(); }}>
        <input ref={box} value={t} maxLength={500} placeholder="Escreva uma mensagem" aria-label="Mensagem" enterKeyHint="send" autoComplete="off" onChange={(e) => setT(e.target.value)} /><button disabled={!t.trim() || !meet.on}>Enviar</button>
      </form>
      <span className="v-cap">A conversa não fica gravada.</span>
    </div>
  );
}
