// The people who opened the same share link: who they are, where they walk and what they say. The connection belongs to the merger
// (it has the link and the server); here only messages come and go.
import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetApi, Line } from "@app/MeetPanel";
import type { Guest, GuestPose, ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { INSIDE, tell } from "./frame";

const NAME = "ifm-pres-name"; // the same name as in the live presentation
const saved = () => { try { return localStorage.getItem(NAME)?.trim().slice(0, 40) ?? ""; } catch { return ""; } };
export function useMeet(visit: Visit | null, ready: boolean, who: string | undefined): MeetApi | undefined {
  const [can, setCan] = useState(false), [on, setOn] = useState(false), [name, setName] = useState(saved), [joined, setJoined] = useState(false), [later, setLater] = useState(false), [people, setPeople] = useState<Guest[]>([]), [lines, setLines] = useState<Line[]>([]);
  const list = useRef<Guest[]>([]), poses = useRef(new Map<string, GuestPose | null>()), v = useRef(visit), n = useRef(0), first = useRef(true); v.current = visit;
  const add = useCallback((l: Omit<Line, "id" | "at">) => setLines((p) => [...p.slice(-199), { ...l, id: ++n.current, at: Date.now() }]), []);
  useEffect(() => {
    if (!INSIDE) return;
    const hear = (e: MessageEvent) => {
      const m = e.data as ToVisit; if (e.source !== window.parent || e.origin !== location.origin || m?.ifcTour !== 1) return;
      if (m.t === "juntos") { setCan(m.pode); setOn(m.ligado); if (!m.ligado) first.current = true; if (!m.pode) setJoined(false); }
      else if (m.t === "gente") {
        const was = list.current, now = m.lista, came = now.filter((x) => !was.some((y) => y.uid === x.uid)); list.current = now; setPeople(now); v.current?.guests(now);
        for (const x of came) { const p = poses.current.get(x.uid); if (p !== undefined) v.current?.guestPose(x.uid, p); if (!first.current) add({ text: `${x.nome} entrou no tour` }); }
        for (const x of was) if (!now.some((y) => y.uid === x.uid)) { poses.current.delete(x.uid); if (!first.current) add({ text: `${x.nome} saiu do tour` }); }
        if (first.current) v.current?.unlike(now.map((x) => x.who)); if (came.length) v.current?.poseAgain(); first.current = false;
      }
      else if (m.t === "pose") { poses.current.set(m.uid, m.p); v.current?.guestPose(m.uid, m.p); }
      else if (m.t === "fala") { const text = String(m.texto).slice(0, 500); add({ uid: m.uid, name: m.nome, text }); v.current?.guestSays(m.uid, text); }
    };
    window.addEventListener("message", hear); tell({ t: "oi" }); return () => window.removeEventListener("message", hear);
  }, [add]);
  // Whoever gave a name before appears as soon as the walk begins; the others are asked first.
  useEffect(() => { if (can && ready && !joined && !later && name && saved()) setJoined(true); }, [can, ready, joined, later]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (joined && can && who) tell({ t: "juntos", nome: name, who }); }, [joined, can, name, who]);
  useEffect(() => {
    if (!visit || !joined) return; visit.guests(list.current); for (const [u, p] of poses.current) visit.guestPose(u, p);
    visit.poseAgain(); visit.onPose = (p) => tell({ t: "pose", p }); return () => { visit.onPose = null; };
  }, [visit, joined, on]);
  if (!INSIDE || !can) return undefined;
  return {
    on, joined, later, name, people, lines,
    join: (t) => { const x = t.trim().slice(0, 40); if (!x) return; try { localStorage.setItem(NAME, x); } catch { /* private mode */ } setName(x); setJoined(true); setLater(false); },
    skip: () => setLater(true),
    say: (t) => { const x = t.trim().slice(0, 500); if (!x || !on) return false; tell({ t: "fala", texto: x }); add({ uid: "eu", name, text: x, mine: true }); return true; },
    goTo: (uid) => v.current?.meet(uid) ?? false, walking: (uid) => !!poses.current.get(uid),
  };
}
