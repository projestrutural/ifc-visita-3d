/// <reference lib="webworker" />
// Converts one IFC off the main thread. The page hands over the WebAssembly bytes, so nothing is fetched from here.
import { IfcImporter } from "@thatopen/fragments";
import { ifcHints } from "@app/lib/visit/door-hints";
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async (ev: MessageEvent<{ bytes: Uint8Array; wasm: ArrayBuffer }>) => {
  const t0 = performance.now(), real = scope.fetch.bind(scope), { bytes, wasm } = ev.data;
  scope.fetch = ((u: RequestInfo | URL, o?: RequestInit) => (String(u).endsWith(".wasm") ? Promise.resolve(new Response(wasm.slice(0), { headers: { "Content-Type": "application/wasm" } })) : real(u, o))) as typeof fetch;
  try {
    const im = new IfcImporter(); im.wasm = { absolute: true, path: "https://local/" };
    const hints = await ifcHints(new Blob([bytes as BlobPart])).catch(() => ({ doors: {}, site: {} }));
    let last = -1;
    const frag = await im.process({ bytes, progressCallback: (p: number) => { const pct = Math.round(p * 100); if (pct !== last) { last = pct; scope.postMessage({ pct }); } } });
    scope.postMessage({ frag, hints, ms: performance.now() - t0 }, [frag.buffer]);
  } catch (e) { scope.postMessage({ error: e instanceof Error ? e.message : String(e) }); }
};
