// The captures show what was seen when they were taken. Before a model comes into the visit or leaves it, their scene is packed and kept; when they are sent, it goes along.
import { extras } from "@app/lib/visit/about-photos";
import { LIMIT, packPhotos } from "@app/lib/visit/fotos";
import { joinScenes, type Part } from "@app/lib/visit/join-scenes";
import type { Frozen, Moment } from "@app/lib/visit/moments";
import type { SameViews } from "@app/lib/visit/tour-link";
import type { Visit } from "@app/lib/visit/visit";
import { sameViews } from "./iguais";

export async function freeze(visit: Visit): Promise<void> {
  const M = visit.moments, held = M.hold; M.hold = true;
  try {
    for (let l = M.live; l.length; l = M.live) { // one more may be taken by hand meanwhile
      const legenda = await visit.captionLater(l), { blob } = await packPhotos(await visit.photoParts(true, true, true), l, "", [], [], 2); M.freeze({ cena: blob, ids: l.map((m) => m.id), legenda });
    }
  } finally { M.hold = held; }
}
/** The scene of these views: of the visit as it is now, and of how it was before the models changed. */
export async function packAll(visit: Visit, l: Moment[], title: string, onPct: (pct: number) => void): Promise<{ blob: Blob; same: SameViews | null }> {
  const old = [...new Set(l.flatMap((m) => (m.frozen ? [m.frozen] : [])))] as Frozen[], live = l.filter((m) => !m.frozen), o = extras();
  const now = async (parts: number, lone: boolean) => { const same = lone ? await sameViews(visit, live) : null, { blob } = await packPhotos(await visit.photoParts(o.local, true, true), live, title, await visit.captions(live, o, title), same?.sem, parts, onPct); return { blob, same }; };
  if (!old.length) return now(1, true);
  const used = old.reduce((n, f) => n + f.cena.size, 0), room = LIMIT - used, big = () => new Error("as imagens mostram conjuntos de modelos diferentes e, juntas, passam do tamanho de um envio. Tire algumas da lista e envie em dois pedidos"); if (room < (live.length ? 4e6 : 0)) throw big();
  const parts: Part[] = []; for (const f of old) parts.push({ cena: f.cena, vistas: f.ids.map((id) => l.findIndex((m) => m.id === id)), legendas: await Promise.all(f.ids.map((id) => (l.some((m) => m.id === id) ? f.legenda(id, o, title) : null))), semLugar: !o.local });
  if (live.length) parts.push({ cena: (await now(LIMIT / room, false)).blob, vistas: live.map((m) => l.indexOf(m)) });
  const blob = await joinScenes(parts, title); if (blob.size > LIMIT * 1.03) throw big(); return { blob, same: null };
}
