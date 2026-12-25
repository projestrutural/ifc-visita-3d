// Realistic pictures by e-mail: the visit keeps the views, the merger has the account and the server. Here the scene is packed and handed over.
import { useEffect, useRef, useState } from "react";
import type { PhotoApi } from "@app/PhotoPanel";
import { packPhotos } from "@app/lib/visit/fotos";
import { extras } from "@app/lib/visit/about-photos";
import type { Moment } from "@app/lib/visit/moments";
import type { ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { INSIDE, tell } from "./frame";

export function usePhotos(visit: Visit | null, title: () => string): PhotoApi | undefined {
  const [on, setOn] = useState(false), [list, setList] = useState<Moment[]>([]), [s, setS] = useState<Pick<PhotoApi, "state" | "email" | "pct" | "error" | "width">>({ state: "idle" }), /** the account may ask for pictures */ may = useRef(false), /** the camera was pressed before knowing it */ first = useRef<"snap" | "enter" | null>(null), [user, setUser] = useState<string>(), now = useRef(visit); now.current = visit; const t = useRef(title); t.current = title;
  useEffect(() => { setList([]); setS({ state: "idle" }); if (!visit) return; visit.moments.onChange = () => setList(visit.moments.list); return () => { visit.moments.onChange = null; }; }, [visit]);
  useEffect(() => {
    if (!INSIDE) return;
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== window.parent || e.origin !== location.origin || m?.ifcTour !== 1 || m.t !== "imagens") return;
      if (m.mostra !== undefined) { setOn(m.mostra); if (m.conta) { may.current = true; setUser(m.conta); } }
      if (m.pode !== undefined) { may.current = m.pode; const was = first.current; first.current = null; setUser(m.pode ? m.email : undefined); if (was) { if (m.pode && was === "snap") now.current?.keepView(); setS({ state: m.pode ? "idle" : "denied" }); } else setS(m.pode ? { state: "confirm", email: m.email, width: m.largura } : { state: "denied" }); }
      if (m.envio !== undefined) setS((x) => ({ state: m.envio! > 100 ? "sent" : "sending", email: x.email, pct: m.envio }));
      if (m.erro) setS((x) => ({ state: "failed", email: x.email, error: m.erro }));
    };
    window.addEventListener("message", hear); tell({ t: "imagens", passo: "ver" }); return () => window.removeEventListener("message", hear);
  }, []);
  if (!INSIDE || !on || !visit) return undefined;
  return {
    user, wanted: first.current === "snap", shoot: () => { if (may.current) { visit.keepView(); return true; } first.current = "snap"; visit.lookOff(); return false; },
    enter: () => { first.current ??= "enter"; setS({ state: "asking" }); tell({ t: "imagens", passo: "pedir" }); },
    list, ...s, back: () => setS({ state: "idle" }), ask: () => { setS({ state: "asking" }); tell({ t: "imagens", passo: "pedir" }); },
    send: () => {
      const l = visit.moments.list; if (!l.length) return; setS((x) => ({ state: "packing", email: x.email }));
      setTimeout(() => void visit.captions(l, extras(), t.current()).then(async (c) => packPhotos(await visit.photoParts(extras().local), l, t.current(), c)).then(({ blob }) => { setS((x) => ({ state: "sending", email: x.email, pct: 0 })); tell({ t: "imagens", passo: "enviar", cena: blob, vistas: l.length, titulo: t.current() }); })
        .catch((e) => setS((x) => ({ state: "failed", email: x.email, error: e instanceof Error ? e.message : String(e) }))), 60);
    },
  };
}
