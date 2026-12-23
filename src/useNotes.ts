// Sketches and measures of the visit: read from the merger's package, changed here and sent back to its project at once.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attachSketch, sketchInWorld, type Sketch } from "./lib/sketch";
import type { Placement } from "./lib/ifc-merge";
import { keepOwn, leaveNotes, readOwn, talk, type NotesTalk } from "./lib/visit/tour-link";

/** A model of the visit: `id` here, `key` in the merger. */
export interface NoteModel { id: string; key?: string; name: string; placement: Placement; shown: boolean }
export type NotesState = "none" | "saving" | "sent" | "kept" | "failed";
export interface NotesApi { list: Sketch[]; world: Sketch[]; add: (s: Sketch) => void; update: (id: string, p: Partial<Sketch>) => void; remove: (id: string) => void; undo: (() => void) | null; ownerName: (s: Sketch) => string | undefined; /** where they are: "sent" = saved in the merger's project; "kept" = waiting in this browser */ state: NotesState; linked: boolean; flush: () => Promise<void> }

export function useNotes({ project, first, store, models }: { project?: string; /** list of the package */ first?: Sketch[]; /** name under which this page keeps its copy */ store: string | null; models: NoteModel[] }): NotesApi {
  const [list, setList] = useState<Sketch[]>([]), [mine, setMine] = useState<string[]>([]), [state, setState] = useState<NotesState>("none");
  const cur = useRef(list); cur.current = list; const put = useRef(new Set<string>()), del = useRef(new Set<string>()), sent = useRef(0), got = useRef(0), timer = useRef(0), names = useRef(models); names.current = models;
  const at = useRef({ project, store }); at.current = { project, store };
  // Opening: the copy of this page wins, because it already has what was made here.
  useEffect(() => { if (!store) { setList([]); setMine([]); setState("none"); return; } let off = false; void readOwn(store).catch(() => undefined).then((own) => { if (!off) setList((l) => [...(own ?? first ?? []), ...l.filter((x) => put.current.has(x.id))]); }); return () => { off = true; }; }, [store, first]);
  const flush = useCallback(async () => {
    clearTimeout(timer.current); const { project: p, store: s } = at.current, a = [...put.current], b = [...del.current]; if (!a.length && !b.length) return; put.current.clear(); del.current.clear();
    try {
      if (s) await keepOwn(s, cur.current);
      if (p) { sent.current = await leaveNotes(p, cur.current.filter((x) => a.includes(x.id)), b); const c = talk(); c?.postMessage({ notes: p } satisfies NotesTalk); c?.close(); }
      setState((x) => (sent.current && got.current >= sent.current ? "sent" : !s ? "failed" : p && x === "saving" ? "saving" : "kept")); if (p) window.setTimeout(() => setState((x) => (x === "saving" && !put.current.size && !del.current.size ? "kept" : x)), 2500); // nobody answered
    } catch { for (const k of a) put.current.add(k); for (const k of b) del.current.add(k); setState("failed"); }
  }, []);
  const touch = useCallback(() => { setState("saving"); clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(), 350); }, [flush]);
  useEffect(() => { const c = talk(); if (c) c.onmessage = (e: MessageEvent<NotesTalk>) => { if (!("got" in e.data) || e.data.got !== at.current.project) return; got.current = Math.max(got.current, e.data.rev); if (sent.current && got.current >= sent.current && !put.current.size && !del.current.size) setState("sent"); }; const bye = () => void flush(), hid = () => { if (document.hidden) void flush(); }; window.addEventListener("pagehide", bye); document.addEventListener("visibilitychange", hid); return () => { c?.close(); window.removeEventListener("pagehide", bye); document.removeEventListener("visibilitychange", hid); }; }, [flush]);
  const change = useCallback((fn: (l: Sketch[]) => Sketch[]) => { cur.current = fn(cur.current); setList(cur.current); touch(); }, [touch]);
  const add = useCallback((s: Sketch) => { const m = names.current.find((x) => x.id === s.model); const { model: _m, ...loose } = s; const k = m?.key ? attachSketch(loose as Sketch, m.key, m.placement) : (loose as Sketch); put.current.add(k.id); setMine((l) => [...l, k.id]); change((l) => [...l, k]); }, [change]);
  const update = useCallback((id: string, p: Partial<Sketch>) => { put.current.add(id); change((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x))); }, [change]);
  const remove = useCallback((id: string) => { put.current.delete(id); del.current.add(id); setMine((l) => l.filter((x) => x !== id)); change((l) => l.filter((x) => x.id !== id)); }, [change]);
  const owner = (s: Sketch) => models.find((m) => m.key && m.key === s.model), spots = models.map((m) => `${m.id}|${m.key}|${m.shown}|${JSON.stringify(m.placement)}`).join();
  // A sketch goes with its model: out of the visit, it is not drawn.
  const world = useMemo(() => list.flatMap((s) => { const m = s.model ? owner(s) : undefined; return s.model && !m?.shown ? [] : [sketchInWorld(s, m?.placement)]; }), [list, spots]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = mine[mine.length - 1];
  return { list, world, add, update, remove, undo: last ? () => remove(last) : null, ownerName: (s) => owner(s)?.name, state, linked: !!project, flush };
}
