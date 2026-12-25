// Which of these views somebody else of the same link already asked for: their pictures are used again, and the model does not go again.
import type { Moment } from "@app/lib/visit/moments";
import type { SameViews, ToVisit } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { tell } from "./frame";
/** Null: there is nothing to compare with (no link, or a server that does not know). */
export async function sameViews(visit: Visit, l: Moment[]): Promise<SameViews | null> {
  const k = await visit.sameViews(l), sem = await new Promise<boolean[] | null>((ok) => {
    const end = (r: boolean[] | null) => { clearTimeout(t); window.removeEventListener("message", hear); ok(r); }, t = setTimeout(() => end(null), 9000);
    const hear = (e: MessageEvent) => { const m = e.data as ToVisit; if (e.source === window.parent && e.origin === location.origin && m?.ifcTour === 1 && m.t === "imagens" && m.casadas !== undefined) end(m.casadas); };
    window.addEventListener("message", hear); tell({ t: "imagens", passo: "casar", ...k });
  });
  return sem && sem.length === l.length ? { ...k, sem } : null;
}
