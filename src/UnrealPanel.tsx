/** The same visit drawn by Unreal Engine, in a tab of its own. The visit here goes on as it is. */
export interface UnrealApi { state: "idle" | "asking" | "denied" | "missing" | "packing" | "ready" | "failed"; error?: string; /** page that opens the scene */ url?: string; size?: number; note?: string; start: () => void }

export default function UnrealPanel({ api }: { api: UnrealApi }) {
  const { state } = api, busy = state === "asking" || state === "packing", gpu = "gpu" in navigator;
  return (
    <div className="v-pop v-crowd" role="group" aria-label="Unreal Engine"><span className="v-cap"><b>Unreal Engine 5.9</b> · Premium · experimental</span>
      <span className="v-cap" role="status">{state === "asking" ? "Conferindo a sua conta…" : state === "packing" ? "Preparando a cena para o Unreal…"
        : state === "denied" ? "Sua conta ainda não tem este recurso." : state === "missing" ? "Sua conta está liberada, mas o motor Unreal ainda não foi instalado neste endereço."
        : state === "failed" ? `Não foi possível preparar a cena: ${api.error}` : state === "ready" ? `Cena pronta (${api.size} MB). Abre em outra aba; na primeira vez, o motor demora para baixar.`
        : "Abre esta cena em outra aba, desenhada pelo Unreal. O tour aqui continua como está. Use o Chrome ou o Edge, em um computador com placa de vídeo."}</span>
      {!gpu && <span className="v-cap">⚠️ Este navegador não tem WebGPU, que o Unreal exige.</span>}
      {state === "ready" && api.note && <span className="v-cap">{api.note}</span>}
      <div className="v-opts">{state === "ready" ? <a className="v-go" href={api.url} target="_blank" rel="noopener">Abrir no Unreal</a> : <button disabled={busy} onClick={api.start}>{busy ? "Aguarde…" : state === "idle" ? "Continuar" : "Tentar de novo"}</button>}</div>
    </div>
  );
}
