import { useEffect, useState } from "react";
import { About, Agree, AskExtras, setRead, wasRead } from "./lib/visit/about-photos";
import type { Visit } from "./lib/visit/visit";
import { EXTRA, MOST, type Moment } from "./lib/visit/moments";

/** Realistic pictures of the visit, calculated later by another computer and sent by e-mail. */
export interface PhotoApi { list: Moment[]; state: "idle" | "asking" | "confirm" | "packing" | "sending" | "sent" | "denied" | "failed"; email?: string; /** of each picture, in pixels */ width?: number; pct?: number; error?: string; /** signed in as */ user?: string; /** the camera was used before signing in: the picture is taken right after it */ wanted: boolean; /** the camera: keeps the view of now. False: nobody signed in yet, the panel explains and asks */ shoot: () => boolean; enter: () => void; ask: () => void; send: () => void; back: () => void }

/** An old camera. */
export const Retro = () => <svg viewBox="0 0 48 40" aria-hidden="true"><path d="M9 6h7v4H9z" fill="#c9ccd1" /><path d="M17 3h14l2 7H15z" fill="#c9ccd1" /><rect x="20" y="5" width="8" height="4" rx="1" fill="#2b3038" /><rect x="2" y="9" width="44" height="28" rx="4" fill="#d9dce0" /><path d="M2 16h44v14H2z" fill="#3a2a22" /><circle cx="24" cy="23" r="11" fill="#c9ccd1" /><circle cx="24" cy="23" r="8.5" fill="#14181f" /><circle cx="24" cy="23" r="5" fill="#35506e" /><circle cx="22" cy="21" r="1.6" fill="#e8f1fa" /><rect x="35" y="11" width="7" height="3.4" rx="1" fill="#f7e6a8" /><circle cx="9" cy="12.7" r="1.7" fill="#d1433a" /></svg>;
export default function PhotoPanel({ api, visit }: { api: PhotoApi; visit: Visit }) {
  const { list, state } = api, busy = state === "asking" || state === "packing" || state === "sending";
  useEffect(() => { visit.moments.hold = true; return () => { visit.moments.hold = false; }; }, [visit]);
  const [read, setR] = useState(wasRead), [how, setHow] = useState(false), [agree, setAgree] = useState(false), intro = !api.user || !read || how;
  useEffect(() => { if (api.user && state === "idle" && !read && how) setHow(false); }, [api.user]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = <span className="v-cap v-phead"><b>Imagens fotorrealistas</b> <small>Grátis por enquanto</small>{!intro && <button className="v-how" onClick={() => setHow(true)}>Como funciona</button>}</span>;
  if (intro && state !== "sent") return (
    <div className="v-pop v-crowd v-photos v-about" role="dialog" aria-label="Imagens fotorrealistas">{top}<div className="v-text"><About /></div>
      {state === "denied" && <span className="v-cap" role="status">Você ainda não entrou, ou a sua conta não tem este recurso.</span>}
      <div className="v-opts">{api.user ? <button className="on" onClick={() => { setRead(); setR(true); setHow(false); }}>{how ? "Voltar às imagens" : "Entendi, ver as imagens"}</button>
        : <button className="on" disabled={busy} onClick={() => { setRead(); setR(true); api.enter(); }}>{busy ? "Aguarde…" : "Entrar ou criar conta"}</button>}</div>
    </div>
  );
  return (
    <div className="v-pop v-crowd v-photos" role="group" aria-label="Imagens fotorrealistas">{top}
      {state === "sent" ? <span className="v-cap" role="status">✅ Pedido recebido. As imagens chegam em <b>{api.email}</b> quando ficarem prontas. Pode fechar o tour.</span> : <>
        <span className="v-cap">{list.length ? "Os melhores momentos do passeio e as fotos que você tirou. Exclua o que não quiser enviar." : `O tour guarda sozinho até ${MOST} momentos enquanto você anda. Com a câmera, você tira mais ${EXTRA}.`}</span>
        {list.length > 0 && <ul>{list.map((m, i) => <li key={m.id}><img src={m.thumb} alt={`${m.mine ? "Foto" : "Momento"} ${i + 1}`} />{m.mine && <i title="Foto tirada por você"><Retro /></i>}<button disabled={busy} aria-label={`Tirar o momento ${i + 1}`} onClick={() => visit.moments.drop(m.id)}>✕</button></li>)}</ul>}
        {state !== "idle" && <span className="v-cap" role="status">{state === "asking" ? "Conferindo a sua conta…" : state === "packing" ? "Preparando a cena…" : state === "sending" ? `Enviando… ${api.pct ?? 0}%`
          : state === "denied" ? "Sua conta ainda não tem este recurso." : state === "failed" ? `Não foi possível enviar: ${api.error}`
          : <>{list.length === 1 ? "A imagem vai" : `As ${list.length} imagens vão`} para <b>{api.email}</b>{api.width ? `, com ${api.width} × ${Math.round((api.width * 9) / 16)} pixels` : ""}. O modelo visível vai junto, sem criptografia, e é apagado do servidor no fim.</>}</span>}
        {state === "confirm" && <AskExtras />}
        {state === "confirm" && <Agree on={agree} set={setAgree} />}
        <div className="v-opts">
          {state === "confirm" ? <><button className="on" disabled={!list.length || !agree} onClick={() => { setAgree(false); api.send(); }}>Enviar pedido</button><button onClick={() => { setAgree(false); api.back(); }}>Cancelar</button></>
            : <button className="on" disabled={busy || !list.length} onClick={api.ask}>{busy ? "Aguarde…" : `Enviar ${list.length === 1 ? "esta imagem" : list.length ? `estas ${list.length} imagens` : "imagens"}…`}</button>}
        </div></>}
    </div>
  );
}
