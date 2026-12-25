// Realistic pictures by e-mail: the visit keeps the views, the merger has the account and the server. Here the scene is packed and handed over.
import { useEffect, useRef, useState } from "react";
import type { PhotoApi } from "@app/PhotoPanel";
import { packPhotos } from "@app/lib/visit/fotos";
import { agreed, auto, extras, setAgreed, setAuto } from "@app/lib/visit/about-photos";
import type { Moment } from "@app/lib/visit/moments";
import type { ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { INSIDE, tell } from "./frame";
import { sameViews } from "./iguais";

export function usePhotos(visit: Visit | null, title: () => string): PhotoApi | undefined {
  const [on, setOn] = useState(false), [list, setList] = useState<Moment[]>([]), [s, setS] = useState<Pick<PhotoApi, "state" | "email" | "pct" | "error" | "width" | "service" | "others">>({ state: "idle" }), /** signing in, and not sending */ first = useRef(false), [user, setUser] = useState<string>(), [ok, setOk] = useState(false), [self, setSelf] = useState(true), [watching, setWatching] = useState(false), now = useRef(visit); now.current = visit; const t = useRef(title), /** on their way, and already sent */ going = useRef<number[]>([]), sent = useRef(new Set<number>()), [left, setLeft] = useState(0), [ask, setAsk] = useState<"leave" | "list" | null>(null); t.current = title;
  useEffect(() => { setList([]); setS({ state: "idle" }); if (!visit) return; visit.moments.onChange = () => setList(visit.moments.list); return () => { visit.moments.onChange = null; }; }, [visit]);
  useEffect(() => {
    if (!INSIDE) return;
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== window.parent || e.origin !== location.origin || m?.ifcTour !== 1 || m.t !== "imagens") return;
      if (m.mostra !== undefined) { setOn(m.mostra); setUser(m.conta); setOk(agreed(m.conta)); setWatching(!!m.assistindo); }
      if (m.pode !== undefined) { const was = first.current; first.current = false; setUser(m.pode ? m.email : undefined); setOk(m.pode && agreed(m.email)); setS(!m.pode ? { state: "denied" } : was ? { state: "idle" } : { state: "confirm", email: m.email, width: m.largura, service: m.servico, others: m.publico }); }
      if (m.envio !== undefined && m.envio > 100) { for (const i of going.current) sent.current.add(i); setLeft(now.current?.moments.list.filter((x) => !sent.current.has(x.id)).length ?? 0); }
      if (m.sair) setAsk("leave"); if (m.abrir) setAsk("list");
      if (m.envio !== undefined) setS((x) => ({ state: m.envio! > 100 ? "sent" : "sending", email: x.email, pct: m.envio }));
      if (m.erro) setS((x) => ({ state: "failed", email: x.email, error: m.erro }));
    };
    window.addEventListener("message", hear); tell({ t: "imagens", passo: "ver" }); return () => window.removeEventListener("message", hear);
  }, []);
  // Nobody signed in, or did not agree: nothing is captured, and what was goes away.
  useEffect(() => { if (!visit) return; visit.moments.on = on && !!user && ok; const s = auto(user); setSelf(s); visit.moments.auto = s && !watching; if (!visit.moments.on) visit.moments.clear(); }, [visit, on, user, ok, watching]);
  useEffect(() => { setLeft(list.filter((x) => !sent.current.has(x.id)).length); }, [list]);
  useEffect(() => { if (INSIDE) tell({ t: "imagens", passo: "guardadas", n: left }); }, [left]);
  if (!INSIDE || !on || !visit) return undefined;
  return {
    user, watching, auto: self, setAuto: (yes) => { if (user) setAuto(user, yes); setSelf(yes); visit.moments.auto = yes && !watching; }, agreed: ok, agree: (yes) => { if (user) { setAgreed(user, yes); setOk(yes); } }, shoot: () => { if (user && ok) { visit.keepView(); return true; } visit.lookOff(); return false; },
    enter: () => { first.current = true; setS({ state: "asking" }); tell({ t: "imagens", passo: "pedir" }); },
    left, wants: ask, heard: () => setAsk(null), list, ...s, back: () => setS({ state: "idle" }), ask: () => { setS({ state: "asking" }); tell({ t: "imagens", passo: "pedir" }); },
    send: () => {
      const l = visit.moments.list.filter((m) => m.chosen); if (!l.length) return; setS((x) => ({ state: "packing", email: x.email }));
      setTimeout(() => void sameViews(visit, l).then(async (same) => ({ same, ...(await packPhotos(await visit.photoParts(extras().local), l, t.current(), await visit.captions(l, extras(), t.current()), same?.sem)) })).then(({ blob, same }) => { going.current = l.map((m) => m.id); setS((x) => ({ state: "sending", email: x.email, pct: 0 })); tell({ t: "imagens", passo: "enviar", cena: blob, vistas: l.length, titulo: t.current(), ...(same ? { iguais: same } : {}) }); })
        .catch((e) => setS((x) => ({ state: "failed", email: x.email, error: e instanceof Error ? e.message : String(e) }))), 60);
    },
  };
}
