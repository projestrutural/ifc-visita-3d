import type { FromVisit } from "@app/lib/visit/tour-link";
/** Opened by the "Tour virtual" button of IFC Merger. */
export const TOUR = new URLSearchParams(location.search).get("tour");
/** Running in a frame of the merger, which has the server: links, live presentations and the other visitors pass through it. */
export const INSIDE = !!TOUR && window.parent !== window && new URLSearchParams(location.search).has("dentro");
type Tell<T> = T extends unknown ? Omit<T, "ifcTour"> : never;
export const tell = (m: Tell<FromVisit>) => { if (INSIDE) window.parent.postMessage({ ifcTour: 1, ...m }, location.origin); };
