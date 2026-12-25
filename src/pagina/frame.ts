import type { FromVisit } from "@app/lib/visit/tour-link";
document.documentElement.dataset.theme ||= matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; // before anything asks for it
/** Opened by the "Tour virtual" button of IFC Merger. */
export const TOUR = new URLSearchParams(location.search).get("tour");
/** Running in a frame of the merger, which has the server: links, live presentations and the other visitors pass through it. */
export const INSIDE = !!TOUR && window.parent !== window && new URLSearchParams(location.search).has("dentro");
type Tell<T> = T extends unknown ? Omit<T, "ifcTour"> : never;
export const tell = (m: Tell<FromVisit>) => { if (INSIDE) window.parent.postMessage({ ifcTour: 1, ...m }, location.origin); };
/** The tour opened by itself: the page of IFC Merger with the account in it (conta.html), in a frame over the tour that only shows up to ask something. */
const page = (() => {
  if (INSIDE) return null; const f = document.createElement("iframe"); f.src = new URL(`../ifc-merger-fragments/conta.html?tema=${document.documentElement.dataset.theme ?? "light"}`, document.baseURI).href;
  f.className = "t-account"; f.title = "Conta"; f.hidden = true; f.style.colorScheme = document.documentElement.dataset.theme ?? "light"; document.body.append(f); return f;
})();
/** Whoever has the account: the merger around the tour, or the page above. */
export const keeper = () => (INSIDE ? window.parent : page?.contentWindow ?? null);
export const tellKeeper = (m: Tell<FromVisit>) => keeper()?.postMessage({ ifcTour: 1, ...m }, location.origin);
/** Shows the page of the account, which takes the keyboard, or puts it away. */
export const showAccount = (on: boolean) => { if (!page || page.hidden === !on) return; page.hidden = !on; if (on) { if (document.fullscreenElement && !document.fullscreenElement.contains(page)) void document.exitFullscreen().catch(() => undefined); page.focus(); page.contentWindow?.focus(); } else window.focus(); };
