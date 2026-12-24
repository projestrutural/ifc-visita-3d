// Unreal Engine is a Premium extra: the merger, which has the account, says whether it is offered and allowed. Then the scene as it is now
// is left in this browser and its page opens in another tab.
import { useEffect, useRef, useState } from "react";
import type { UnrealApi } from "@app/UnrealPanel";
import { packScene } from "@app/lib/visit/cena";
import { putScene, type ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { INSIDE, tell } from "./frame";

export function useUnreal(visit: Visit | null, title: () => string): UnrealApi | undefined {
  const [on, setOn] = useState(false), [s, setS] = useState<Omit<UnrealApi, "start">>({ state: "idle" }), v = useRef(visit), t = useRef(title); v.current = visit; t.current = title;
  useEffect(() => { setS({ state: "idle" }); }, [visit]);
  useEffect(() => {
    if (!INSIDE) return;
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== window.parent || e.origin !== location.origin || m?.ifcTour !== 1 || m.t !== "unreal") return;
      setOn(m.mostra); if (m.pode === undefined) return;
      if (!m.pode) { setS({ state: "denied" }); return; } if (!m.motor) { setS({ state: "missing" }); return; }
      const page = new URL(m.motor), now = v.current; if (page.origin !== location.origin || !now) { setS({ state: "failed", error: "endereço do motor inválido" }); return; }
      setS({ state: "packing" });
      void (async () => {
        try {
          await new Promise((ok) => setTimeout(ok, 60)); // the notice is painted first
          const id = `cena:${Date.now().toString(36)}`, p = await packScene(now.sceneParts(), t.current()); await putScene({ id, made: Date.now(), title: t.current(), bytes: p.blob });
          page.searchParams.set("cena", id); setS({ state: "ready", url: page.href, size: Math.max(1, Math.round(p.blob.size / 1e6)), note: p.left ? "A cena é muito grande: as peças menores ficaram de fora." : undefined });
        } catch (e) { setS({ state: "failed", error: e instanceof Error ? e.message : String(e) }); }
      })();
    };
    window.addEventListener("message", hear); tell({ t: "unreal", abrir: false }); return () => window.removeEventListener("message", hear);
  }, []);
  if (!INSIDE || !on) return undefined;
  return { ...s, start: () => { setS({ state: "asking" }); tell({ t: "unreal", abrir: true }); } };
}
