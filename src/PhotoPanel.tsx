import { useEffect, useRef, useState } from "react";
import { About, Agree, AskExtras, AutoKey, Chooser, Count, Limits, Policy, Progress, SEND, spent, Watching, Where } from "./lib/visit/about-photos";
import type { Quota } from "./lib/visit/tour-link";
import type { Visit } from "./lib/visit/visit";
import { EXTRA, type Moment } from "./lib/visit/moments";

/** Realistic pictures of the visit, calculated later by another computer and sent by e-mail. */
export interface PhotoApi { list: Moment[]; /** kept and not sent */ left: number; /** the merger wants the question about them, or the list */ wants: "leave" | "list" | null; heard: () => void; state: "idle" | "asking" | "confirm" | "packing" | "sending" | "sent" | "denied" | "failed"; email?: string; /** of each picture, in pixels */ width?: number; /** where they are made */ service?: string; /** people of the presentation who receive them too */ others?: number; /** in a presentation of somebody else: only photos by hand */ watching: boolean; /** requests made and left */ quota?: Quota; /** asks for it again */ refresh: () => void; pct?: number; error?: string; /** signed in as */ user?: string; /** and agreed: the captures are on */ agreed: boolean; agree: (on: boolean) => void; /** views kept by themselves, besides the camera */ auto: boolean; setAuto: (on: boolean) => void; /** the camera: keeps the view of now. False: the captures are off, the panel explains and asks */ shoot: () => boolean; enter: () => void; ask: () => void; send: () => void; back: () => void }

/** An old camera. */
export const Retro = () => <svg viewBox="0 0 48 40" aria-hidden="true"><path d="M9 6h7v4H9z" fill="#c9ccd1" /><path d="M17 3h14l2 7H15z" fill="#c9ccd1" /><rect x="20" y="5" width="8" height="4" rx="1" fill="#2b3038" /><rect x="2" y="9" width="44" height="28" rx="4" fill="#d9dce0" /><path d="M2 16h44v14H2z" fill="#3a2a22" /><circle cx="24" cy="23" r="11" fill="#c9ccd1" /><circle cx="24" cy="23" r="8.5" fill="#14181f" /><circle cx="24" cy="23" r="5" fill="#35506e" /><circle cx="22" cy="21" r="1.6" fill="#e8f1fa" /><rect x="35" y="11" width="7" height="3.4" rx="1" fill="#f7e6a8" /><circle cx="9" cy="12.7" r="1.7" fill="#d1433a" /></svg>;
export default function PhotoPanel({ api, visit, pick = 0 }: { api: PhotoApi; visit: Visit; /** opened to choose: goes straight to the large view */ pick?: number }) {
  const { list: every, state } = api, list = every.filter((m) => m.chosen), [picking, setPicking] = useState(false), busy = state === "asking" || state === "packing" || state === "sending";
  useEffect(() => { if (pick && every.length) setPicking(true); }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { visit.moments.hold = true; return () => { visit.moments.hold = false; }; }, [visit]);
  const ready = !!api.user && api.agreed, last = useRef(api); last.current = api;
  useEffect(() => { if (!ready) return; last.current.refresh(); const h = setInterval(() => { if (!document.hidden) last.current.refresh(); }, 30000); return () => clearInterval(h); }, [ready]);
  useEffect(() => () => { if (last.current.state === "sent") last.current.back(); }, []); // the next time it opens on the new list
  const full = spent(api.quota);
  const [policy, setPolicy] = useState(api.agreed), [how, setHow] = useState(false), [agree, setAgree] = useState(false), intro = !api.user || !api.agreed || how;
  const top = <span className="v-cap v-phead"><b>Imagens fotorrealistas</b> <small>Grátis por enquanto</small>{!intro && <button className="v-how" onClick={() => setHow(true)}>Como funciona</button>}</span>;
  if (intro && state !== "sent") return (
    <div className="v-pop v-crowd v-photos v-about" role="dialog" aria-label="Imagens fotorrealistas">{top}<div className="v-text"><About /></div>
      {state === "denied" && <span className="v-cap" role="status">Você ainda não entrou, ou a sua conta não tem este recurso.</span>}
      <div className="v-opts v-start">{api.user ? <><Policy on={policy} set={(on) => { setPolicy(on); if (!on && api.agreed) api.agree(false); }} /><button className="on" disabled={!policy} onClick={() => { api.agree(true); setHow(false); }}>{api.agreed ? "Voltar às imagens" : "Iniciar capturas e ver imagens"}</button></>
        : <button className="on" disabled={busy} onClick={() => api.enter()}>{busy ? "Aguarde…" : "Entrar ou criar conta"}</button>}</div>
    </div>
  );
  return (
    <div className="v-pop v-crowd v-photos" role="group" aria-label="Imagens fotorrealistas">{top}
      <>
        {state === "sent" && <span className="v-cap" role="status">✅ Pedido recebido. As imagens chegam em <b>{api.email}</b> quando ficarem prontas. A lista foi limpa: continue o tour, que novos momentos são guardados para o próximo envio.</span>}
        {state !== "packing" && state !== "sending" && <Limits q={api.quota} />}
        <span className="v-cap">{every.length ? "Tire do envio as que não quiser, ou abra em tela grande para comparar e escolher." : !api.auto || api.watching ? `Use a câmera (tecla F) para fotografar o que quiser enviar, até ${EXTRA} fotos.` : `O tour guarda momentos automaticamente enquanto você anda, e você escolhe até ${SEND.auto} para enviar. Com a câmera, você tira mais ${EXTRA}.`}</span>
        {state !== "confirm" && !busy && (api.watching ? <Watching email={api.user} /> : <AutoKey on={api.auto} set={api.setAuto} />)}
        {every.length > 0 && state !== "confirm" && <div className="pic-list">{[false, true].map((mine) => <div key={String(mine)}><Count list={every} mine={mine} />{list.some((m) => m.mine === mine) && <ul>{list.filter((m) => m.mine === mine).map((m, i) => <li key={m.id}><img src={m.thumb} alt={`${m.mine ? "Foto" : "Momento"} ${i + 1}`} />{m.mine && <i title="Foto tirada por você"><Retro /></i>}<button disabled={busy} aria-label={`Não enviar a imagem ${i + 1}`} title="Não enviar" onClick={() => visit.moments.choose(m.id, false)}>✕</button></li>)}</ul>}</div>)}</div>}
        {every.length > 0 && !busy && <button className="v-more" onClick={() => setPicking(true)}>Ver em tela grande e escolher</button>}
        {picking && <Chooser list={every.map((m) => ({ ...m, big: m.shot }))} choose={(id, on) => visit.moments.choose(id, on)} drop={(id) => visit.moments.drop(id)} close={() => setPicking(false)} />}
        {(state === "packing" || state === "sending") && <Progress step={state === "packing" ? "scene" : "sending"} pct={api.pct} />}
        {state !== "idle" && state !== "sent" && state !== "packing" && state !== "sending" && <span className="v-cap" role="status">{state === "asking" ? "Conferindo a sua conta…"
          : state === "denied" ? "Sua conta ainda não tem este recurso." : state === "failed" ? `Não foi possível enviar: ${api.error}`
          : <Where n={list.length} to={api.service} email={api.email} width={api.width} others={api.others} />}</span>}
        {state === "confirm" && <AskExtras map />}
        {state === "confirm" && <Agree on={agree} set={setAgree} />}
        <div className="v-opts">
          {state === "confirm" ? <><button className="on" disabled={!list.length || !agree} onClick={() => { setAgree(false); api.send(); }}>Enviar pedido</button><button onClick={() => { setAgree(false); api.back(); }}>Cancelar</button></>
            : <button className="on" disabled={busy || !list.length || full} onClick={api.ask}>{busy ? "Aguarde…" : `Enviar ${list.length === 1 ? "esta imagem" : list.length ? `estas ${list.length} imagens` : "imagens"}…`}</button>}
        </div></>
    </div>
  );
}

/** Leaving with pictures that were not sent: they are lost with the tour. */
export function LeaveAsk({ api, choose, leave, stay }: { api: PhotoApi; choose: () => void; leave: () => void; stay: () => void }) {
  const n = api.left, mine = api.list.filter((m) => m.mine).length, busy = api.state === "packing" || api.state === "sending", box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={box} className="v-ask" aria-labelledby="v-ask-t" onCancel={(e) => { e.preventDefault(); stay(); }} onKeyDown={(e) => e.stopPropagation()}>
      <b id="v-ask-t">{busy ? "As imagens ainda estão sendo enviadas" : n === 1 ? "Você tem 1 imagem não enviada" : `Você tem ${n} imagens não enviadas`}</b>
      <p>{busy ? "Se você sair agora, o envio pode ser interrompido." : <>{n === 1 ? (mine ? "É uma foto tirada por você." : "É uma vista guardada pelo tour.") : mine === n ? "São fotos tiradas por você." : mine ? "São vistas guardadas pelo tour e fotos tiradas por você." : "São vistas guardadas pelo tour durante a visita."} {n === 1 ? "Ela será descartada" : "Elas serão descartadas"} ao sair. Quer escolher e enviar agora, para receber as imagens fotorrealistas por e-mail?</>}</p>
      {busy && <Progress step={api.state === "packing" ? "scene" : "sending"} pct={api.pct} />}
      <div>{busy ? <button className="on" autoFocus onClick={stay}>Esperar o envio</button> : <button className="on" autoFocus onClick={choose}>Escolher e enviar</button>}<button onClick={leave}>{busy ? "Sair assim mesmo" : "Sair sem enviar"}</button>{!busy && <button className="v-link" onClick={stay}>Continuar no tour</button>}</div>
    </dialog>
  );
}
