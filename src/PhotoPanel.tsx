import { useEffect } from "react";
import type { Visit } from "./lib/visit/visit";
import { EXTRA, MOST, type Moment } from "./lib/visit/moments";

/** Realistic pictures of the visit, calculated later by another computer and sent by e-mail. */
export interface PhotoApi { list: Moment[]; state: "idle" | "asking" | "confirm" | "packing" | "sending" | "sent" | "denied" | "failed"; email?: string; /** of each picture, in pixels */ width?: number; pct?: number; error?: string; /** the camera: keeps the view of now. False: the account is being checked first */ shoot: () => boolean; ask: () => void; send: () => void; back: () => void }

/** An old camera. */
export const Retro = () => <svg viewBox="0 0 48 40" aria-hidden="true"><path d="M9 6h7v4H9z" fill="#c9ccd1" /><path d="M17 3h14l2 7H15z" fill="#c9ccd1" /><rect x="20" y="5" width="8" height="4" rx="1" fill="#2b3038" /><rect x="2" y="9" width="44" height="28" rx="4" fill="#d9dce0" /><path d="M2 16h44v14H2z" fill="#3a2a22" /><circle cx="24" cy="23" r="11" fill="#c9ccd1" /><circle cx="24" cy="23" r="8.5" fill="#14181f" /><circle cx="24" cy="23" r="5" fill="#35506e" /><circle cx="22" cy="21" r="1.6" fill="#e8f1fa" /><rect x="35" y="11" width="7" height="3.4" rx="1" fill="#f7e6a8" /><circle cx="9" cy="12.7" r="1.7" fill="#d1433a" /></svg>;
export default function PhotoPanel({ api, visit }: { api: PhotoApi; visit: Visit }) {
  const { list, state } = api, busy = state === "asking" || state === "packing" || state === "sending";
  useEffect(() => { visit.moments.hold = true; return () => { visit.moments.hold = false; }; }, [visit]);
  return (
    <div className="v-pop v-crowd v-photos" role="group" aria-label="Imagens realistas"><span className="v-cap"><b>Imagens realistas por e-mail</b> · Premium</span>
      {state === "sent" ? <span className="v-cap" role="status">✅ Pedido recebido. As imagens chegam em <b>{api.email}</b> quando ficarem prontas. Pode fechar o tour.</span> : <>
        <span className="v-cap">{list.length ? "Os melhores momentos do passeio e as fotos que você tirou. Tire o que não quiser." : `O tour guarda sozinho até ${MOST} momentos enquanto você anda. Com a câmera, você tira mais ${EXTRA}.`}</span>
        {list.length > 0 && <ul>{list.map((m, i) => <li key={m.id}><img src={m.thumb} alt={`${m.mine ? "Foto" : "Momento"} ${i + 1}`} />{m.mine && <i title="Foto tirada por você"><Retro /></i>}<button disabled={busy} aria-label={`Tirar o momento ${i + 1}`} onClick={() => visit.moments.drop(m.id)}>✕</button></li>)}</ul>}
        {state !== "idle" && <span className="v-cap" role="status">{state === "asking" ? "Conferindo a sua conta…" : state === "packing" ? "Preparando a cena…" : state === "sending" ? `Enviando… ${api.pct ?? 0}%`
          : state === "denied" ? "Sua conta ainda não tem este recurso." : state === "failed" ? `Não foi possível enviar: ${api.error}`
          : <>{list.length === 1 ? "A imagem vai" : `As ${list.length} imagens vão`} para <b>{api.email}</b>{api.width ? `, com ${api.width} × ${Math.round((api.width * 9) / 16)} pixels` : ""}. O modelo vai junto para o cálculo e é apagado do servidor depois.</>}</span>}
        <div className="v-opts">
          {state === "confirm" ? <><button className="on" disabled={!list.length} onClick={api.send}>Enviar pedido</button><button onClick={api.back}>Cancelar</button></>
            : <button className="on" disabled={busy || !list.length} onClick={api.ask}>{busy ? "Aguarde…" : "Receber por e-mail"}</button>}
        </div></>}
    </div>
  );
}
