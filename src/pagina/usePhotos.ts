// Realistic pictures by e-mail: the visit keeps the views, the merger has the account and the server. Here the scene is packed and handed over.
import { useEffect, useRef, useState } from "react";
import type { PhotoApi } from "@app/PhotoPanel";
import { packPhotos } from "@app/lib/visit/fotos";
import { agreed, auto, extras, setAgreed, setAuto, spent } from "@app/lib/visit/about-photos";
import type { Moment } from "@app/lib/visit/moments";
import type { Quota, ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { keeper, tellKeeper } from "./frame";
import { sameViews } from "./iguais";

export function usePhotos(visit: Visit | null, title: () => string): PhotoApi | undefined {
  const [on, setOn] = useState(false), [list, setList] = useState<Moment[]>([]), [s, setS] = useState<Pick<PhotoApi, "state" | "email" | "pct" | "error" | "width" | "service" | "others">>({ state: "idle" }), /** signing in, and not sending */ first = useRef(false), [user, setUser] = useState<string>(), [ok, setOk] = useState(false), [self, setSelf] = useState(true), [watching, setWatching] = useState(false), now = useRef(visit); now.current = visit; const t = useRef(title), [quota, setQuota] = useState<Quota>(), /** on their way, and the last one there was */ going = useRef<Moment[]>([]), until = useRef(0), [left, setLeft] = useState(0), [ask, setAsk] = useState<"leave" | "list" | null>(null); t.current = title;
  useEffect(() => { setList([]); setS({ state: "idle" }); if (!visit) return; visit.moments.onChange = () => setList(visit.moments.list); return () => { visit.moments.onChange = null; }; }, [visit]);
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== keeper() || e.origin !== location.origin || m?.ifcTour !== 1 || m.t !== "imagens") return;
      if (m.mostra !== undefined) { setOn(m.mostra); setUser(m.conta); if (!m.conta) setQuota(undefined); setOk(agreed(m.conta)); setWatching(!!m.assistindo); }
      if (m.pode !== undefined) { const was = first.current; first.current = false; setUser(m.pode ? m.email : undefined); setOk(m.pode && agreed(m.email)); setS(!m.pode ? { state: "denied" } : was || spent(m.envios) ? { state: "idle" } : { state: "confirm", email: m.email, width: m.largura, service: m.servico, others: m.publico }); }
      if (m.envio !== undefined && m.envio > 100) { now.current?.moments.sent(going.current, until.current); going.current = []; tellKeeper({ t: "imagens", passo: "ver" }); } // the list starts again; what was kept meanwhile stays
      if (m.envios) setQuota(m.envios);
      if (m.sair) setAsk("leave"); if (m.abrir) setAsk("list");
      if (m.envio !== undefined) setS((x) => ({ state: m.envio! > 100 ? "sent" : "sending", email: x.email, pct: m.envio }));
      if (m.erro) setS((x) => ({ state: "failed", email: x.email, error: m.erro }));
    };
    window.addEventListener("message", hear); tellKeeper({ t: "imagens", passo: "ver" }); return () => window.removeEventListener("message", hear);
  }, []);
  // Nobody signed in, or did not agree: nothing is captured, and what was goes away.
  useEffect(() => { if (!visit) return; visit.moments.on = on && !!user && ok; const s = auto(user); setSelf(s); visit.moments.auto = s && !watching; if (!visit.moments.on) visit.moments.clear(); }, [visit, on, user, ok, watching]);
  useEffect(() => { setLeft(list.length); }, [list]);
  useEffect(() => { tellKeeper({ t: "imagens", passo: "guardadas", n: left }); }, [left]);
  if (!on || !visit) return undefined;
  return {
    quota, refresh: () => tellKeeper({ t: "imagens", passo: "ver" }), user, watching, auto: self, setAuto: (yes) => { if (user) setAuto(user, yes); setSelf(yes); visit.moments.auto = yes && !watching; }, agreed: ok, agree: (yes) => { if (user) { setAgreed(user, yes); setOk(yes); } }, shoot: () => { if (user && ok) { visit.keepView(); return true; } visit.lookOff(); return false; },
    enter: () => { first.current = true; setS({ state: "asking" }); tellKeeper({ t: "imagens", passo: "pedir" }); },
    left, wants: ask, heard: () => setAsk(null), list, ...s, back: () => setS({ state: "idle" }), ask: () => { setS({ state: "asking" }); tellKeeper({ t: "imagens", passo: "pedir" }); },
    send: () => {
      const l = visit.moments.list.filter((m) => m.chosen); if (!l.length) return; until.current = Math.max(...visit.moments.list.map((m) => m.id)); going.current = l; setS((x) => ({ state: "packing", email: x.email, pct: 0 }));
      setTimeout(() => void sameViews(visit, l).then(async (same) => ({ same, ...(await packPhotos(await visit.photoParts(extras().local), l, t.current(), await visit.captions(l, extras(), t.current()), same?.sem, 1, (pct) => setS((x) => (x.state === "packing" ? { ...x, pct: Math.max(x.pct ?? 0, pct) } : x)))) })).then(({ blob, same }) => { setS((x) => ({ state: "sending", email: x.email, pct: 0 })); tellKeeper({ t: "imagens", passo: "enviar", cena: blob, vistas: l.length, titulo: t.current(), ...(same ? { iguais: same } : {}) }); })
        .catch((e) => setS((x) => ({ state: "failed", email: x.email, error: e instanceof Error ? e.message : String(e) }))), 60);
    },
  };
}
