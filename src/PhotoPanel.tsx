import { useEffect } from "react";
import type { Visit } from "./lib/visit/visit";
import { MOST, type Moment } from "./lib/visit/moments";

/** Realistic pictures of the visit, calculated later by another computer and sent by e-mail. */
export interface PhotoApi { list: Moment[]; state: "idle" | "asking" | "confirm" | "packing" | "sending" | "sent" | "denied" | "failed"; email?: string; pct?: number; error?: string; ask: () => void; send: () => void; back: () => void }

export default function PhotoPanel({ api, visit }: { api: PhotoApi; visit: Visit }) {
  const { list, state } = api, busy = state === "asking" || state === "packing" || state === "sending";
  useEffect(() => { visit.moments.hold = true; return () => { visit.moments.hold = false; }; }, [visit]);
  return (
    <div className="v-pop v-crowd v-photos" role="group" aria-label="Imagens realistas"><span className="v-cap"><b>Imagens realistas por e-mail</b> · Premium</span>
      {state === "sent" ? <span className="v-cap" role="status">✅ Pedido recebido. As imagens chegam em <b>{api.email}</b> quando ficarem prontas. Pode fechar o tour.</span> : <>
        <span className="v-cap">{list.length ? `O tour guardou ${list.length === 1 ? "este momento" : "estes momentos"} durante o passeio. Tire os que não quiser.` : "Os melhores momentos são guardados sozinhos enquanto você anda ou faz o passeio."}</span>
        {list.length > 0 && <ul>{list.map((m, i) => <li key={m.id}><img src={m.thumb} alt={`Momento ${i + 1}`} /><button disabled={busy} aria-label={`Tirar o momento ${i + 1}`} onClick={() => visit.moments.drop(m.id)}>✕</button></li>)}</ul>}
        {state !== "idle" && <span className="v-cap" role="status">{state === "asking" ? "Conferindo a sua conta…" : state === "packing" ? "Preparando a cena…" : state === "sending" ? `Enviando… ${api.pct ?? 0}%`
          : state === "denied" ? "Sua conta ainda não tem este recurso." : state === "failed" ? `Não foi possível enviar: ${api.error}`
          : <>As {list.length} imagens vão para <b>{api.email}</b>. O modelo vai junto para o cálculo e é apagado do servidor depois.</>}</span>}
        <div className="v-opts">
          {state === "confirm" ? <><button className="on" disabled={!list.length} onClick={api.send}>Enviar pedido</button><button onClick={api.back}>Cancelar</button></>
            : <button className="on" disabled={busy || !list.length} onClick={api.ask}>{busy ? "Aguarde…" : "Receber por e-mail"}</button>}
          {!busy && state !== "confirm" && <button onClick={() => visit.keepView()} title={`Até ${MOST} momentos`}>Guardar esta vista</button>}
        </div></>}
    </div>
  );
}
