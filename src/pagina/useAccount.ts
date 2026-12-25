// The account in the tour opened by itself. Inside IFC Merger the button is in its own bar.
import { useEffect, useState } from "react";
import type { ToVisit } from "@app/lib/visit/tour-link";
import { INSIDE, keeper, showAccount, tellKeeper } from "./frame";

export interface Account { /** null: nobody signed in */ email: string | null; enter: () => void; leave: () => void }
/** Undefined while there is no server to sign in to. */
export function useAccount(): Account | undefined {
  const [on, setOn] = useState<{ email: string | null }>();
  useEffect(() => {
    if (INSIDE) return;
    const hear = (e: MessageEvent) => { const m = e.data as ToVisit; if (e.source !== keeper() || e.origin !== location.origin || m?.ifcTour !== 1 || m.t !== "conta") return; setOn({ email: m.email }); showAccount(m.aberta); };
    window.addEventListener("message", hear); return () => window.removeEventListener("message", hear);
  }, []);
  return on && { email: on.email, enter: () => tellKeeper({ t: "conta", passo: "entrar" }), leave: () => tellKeeper({ t: "conta", passo: "sair" }) };
}
