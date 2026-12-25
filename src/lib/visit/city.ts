// The neighbourhood of the building, seen from outside: Google's photorealistic 3D city, streamed as the visitor looks around,
// or plain volumes from OpenStreetMap over the aerial photo. The site itself stays free: there stands the model.
// Nothing of the city is stored; the credits its owners ask for are always on the screen.
import * as THREE from "three";
import { TilesRenderer } from "3d-tiles-renderer";
import { CesiumIonAuthPlugin, GoogleCloudAuthPlugin } from "3d-tiles-renderer/core/plugins";
import { GLTFExtensionsPlugin, UnloadTilesPlugin } from "3d-tiles-renderer/plugins";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { lasting } from "./finishes";
import { terrain, type World } from "./world";

export type CityMode = "none" | "blocks" | "photo";
/** `x`, `y` = point of the plan (metres, IFC axes) that sits on the coordinates; `north` = degrees clockwise from the plan's Y axis; `zero` = level of the models where the city's own height is zero, when somebody already fitted it. */
export interface CityPlace { lat: number; lon: number; north: number; x: number; y: number; zero?: number }
export interface CityKeys { google: string; ion: string }
/** The same places where IFC Merger keeps them: both apps live at one address. Never leave this browser, except to Google and Cesium themselves. */
const GKEY = "ifm-google-key", IKEY = "ifm-cesium-token";
const read = (k: string) => { try { return localStorage.getItem(k)?.trim() ?? ""; } catch { return ""; } };
export const cityKeys = (): CityKeys => ({ google: read(GKEY), ion: read(IKEY) });
/** Google keys start with "AIza"; Cesium ion tokens are JWTs. False: it is neither. */
export function saveCityKey(k: string): boolean { const t = k.trim(), name = /^AIza[\w-]{20,}$/.test(t) ? GKEY : /^ey[\w-]+\.[\w-]+\.[\w-]+$/.test(t) ? IKEY : null; if (!name) return false; try { localStorage.setItem(name, t); } catch { return false; } return true; }

const REACH = 34, SPAN = 40, D = Math.PI / 180, EARTH = 6378137, GOOGLE_ON_ION = "2275207", MB = 1 << 20;
const ENU = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1); // east, north, up → x, y, z of the scene

/** Where the model stands, in squares of the plan. Inside it nothing of the city is drawn. */
class Site {
  readonly tex: THREE.DataTexture; readonly x0: number; readonly z0: number; readonly c: number; readonly n: number; private readonly far: Float32Array; private readonly on: Uint8Array; private area = 0;
  constructor(w: World, level: (x: number, z: number) => number) {
    const b = w.box, pad = 36, side = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) + pad * 2, c = (this.c = Math.max(1, side / 640)), n = (this.n = Math.ceil(side / c)); this.x0 = b.min.x - pad; this.z0 = b.min.z - pad;
    const on = (this.on = new Uint8Array(n * n)), p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const, [A, B, C] = p;
    for (const bl of w.blocks) {
      if (!["site", "floor", "ceiling", "roof", "sheet", "clay", "wall", "concrete", "archConcrete"].includes(bl.kind)) continue;
      const P = bl.geometry.getAttribute("position"), I = bl.geometry.index!;
      for (let i = 0; i < I.count; i += 3) {
        p.forEach((v, k) => v.fromBufferAttribute(P, I.getX(i + k))); if (Math.max(A.y, B.y, C.y) < level(A.x, A.z) - 0.6) continue; // what is buried takes no room above
        const m = Math.min(900, Math.ceil(Math.max(Math.hypot(A.x - B.x, A.z - B.z), Math.hypot(A.x - C.x, A.z - C.z), Math.hypot(B.x - C.x, B.z - C.z)) / (c * 0.7))) || 1;
        for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const s = u / m, t = v / m, r = 1 - s - t, x = Math.floor((A.x * r + B.x * s + C.x * t - this.x0) / c), z = Math.floor((A.z * r + B.z * s + C.z * t - this.z0) / c); if (x >= 0 && z >= 0 && x < n && z < n) on[z * n + x] = 1; }
      }
    }
    // Courtyards belong to the building: only what can be reached from the edge is outside.
    const out = new Uint8Array(n * n); let q: number[] = []; for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (!on[k] && !out[k]) { out[k] = 1; q.push(k); }
    while (q.length) { const m: number[] = []; for (const k of q) for (const j of this.near(k)) if (!on[j] && !out[j]) { out[j] = 1; m.push(j); } q = m; }
    for (let k = 0; k < n * n; k++) { on[k] = out[k] ? 0 : 1; this.area += on[k]!; }
    this.far = new Float32Array(n * n); const px = new Uint8Array(n * n);
    this.tex = new THREE.DataTexture(px, n, n, THREE.RedFormat); this.tex.unpackAlignment = 1; this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.measure();
  }
  private measure() {
    const { n, c, far, on } = this, px = this.tex.image.data as Uint8Array; far.fill(99); let q: number[] = []; for (let k = 0; k < n * n; k++) if (on[k]) { far[k] = 0; q.push(k); }
    for (let d = 1; q.length && d * c < REACH; d++) { const m: number[] = []; for (const k of q) for (const j of this.near(k)) if (far[j] === 99) { far[j] = d * c; m.push(j); } q = m; }
    for (let k = 0; k < n * n; k++) px[k] = Math.min(255, (far[k]! / SPAN) * 255); this.tex.needsUpdate = true;
  }
  private near(k: number) { const n = this.n, x = k % n, l: number[] = []; if (x) l.push(k - 1); if (x < n - 1) l.push(k + 1); if (k >= n) l.push(k - n); if (k < n * (n - 1)) l.push(k + n); return l; }
  /** An existing building that stands where the project will: most of it under the model, or most of the model inside it. `clear` takes it out of the city. */
  replaces(ring: [number, number][], clear = false): boolean {
    const X = ring.map((v) => v[0]), Z = ring.map((v) => v[1]), { n, c } = this, i0 = Math.max(0, Math.floor((Math.min(...X) - this.x0) / c)), i1 = Math.min(n - 1, Math.floor((Math.max(...X) - this.x0) / c)), j0 = Math.max(0, Math.floor((Math.min(...Z) - this.z0) / c)), j1 = Math.min(n - 1, Math.floor((Math.max(...Z) - this.z0) / c)), cells: number[] = []; let under = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = this.x0 + (i + 0.5) * c, z = this.z0 + (j + 0.5) * c; let inside = false; for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) if (Z[a]! > z !== Z[b]! > z && x < ((X[b]! - X[a]!) * (z - Z[a]!)) / (Z[b]! - Z[a]!) + X[a]!) inside = !inside; if (!inside) continue; cells.push(j * n + i); under += this.on[j * n + i]!; }
    let size = 0; for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) size += (X[b]! * Z[a]! - X[a]! * Z[b]!) / 2; size = Math.abs(size) / (c * c);
    if (!under || (under < size * 0.35 && under < this.area * 0.5)) return false; if (clear) { for (const k of cells) this.on[k] = 1; this.measure(); } return true;
  }
  /** Metres to the model, 0 on it, 99 when far. */
  away(x: number, z: number) { const i = Math.floor((x - this.x0) / this.c), j = Math.floor((z - this.z0) / this.c); return i < 0 || j < 0 || i >= this.n || j >= this.n ? 99 : this.far[j * this.n + i]!; }
  /** Points all around, a few steps beyond the cleared strip. */
  ring(want: number, from = 5): [number, number][] {
    const l: [number, number][] = []; for (let k = 0; k < this.far.length; k++) if (this.far[k]! >= from && this.far[k]! < from + this.c) l.push([this.x0 + ((k % this.n) + 0.5) * this.c, this.z0 + (Math.floor(k / this.n) + 0.5) * this.c]);
    const cx = this.x0 + (this.n * this.c) / 2, cz = this.z0 + (this.n * this.c) / 2; l.sort((a, b) => Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx)); const s = Math.max(1, Math.floor(l.length / want)); return l.filter((_, i) => i % s === 0);
  }
}

interface Opts { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; scene: THREE.Scene; origin: THREE.Vector3; world: World; phone: boolean; changed: () => void }
export class City {
  mode: CityMode = "none"; state: "off" | "loading" | "on" | "failed" = "off"; credit = ""; note = ""; /** metres, by hand */ lift = 0; /** strip around the model kept free of the city, m */ free: number;
  private readonly root = new THREE.Group(); private tiles: TilesRenderer | null = null; private draco: DRACOLoader | null = null; private site: Site | null = null;
  private place: CityPlace | null = null; private readonly frame = new THREE.Matrix4(); private fitY: number | null = null; private fits = 0; private due = 0; private t0 = 0; private job = 0; private stop: AbortController | null = null; private readonly trash: { dispose: () => void }[] = [];
  private level: (x: number, z: number) => number; private readonly heights = new Map<number, number | null>();
  private readonly U = { uSite: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector3() }, uDay: { value: new THREE.Color(1, 1, 1) }, uFree: { value: 0 }, uOn: { value: 0 }, uDisc: { value: new THREE.Vector3(0, 0, 1e9) } };
  constructor(private readonly o: Opts) { const land = terrain(o.world); this.level = land ?? (() => o.world.groundY); this.root.userData["noAO"] = true; o.scene.add(this.root); this.free = this.U.uFree.value = land ? 0.7 : 3; }
  get key() { const k = cityKeys(); return !!(k.google || k.ion); }
  clearing(m: number) { this.free = this.U.uFree.value = Math.max(0.7, Math.min(30, m)); this.heights.clear(); this.fits = Math.min(this.fits, 12); this.o.changed(); }
  raise(m: number) { this.lift = m; this.heights.clear(); if (this.mode === "blocks") this.root.position.y = m; this.o.changed(); }
  show(on: boolean) { this.root.visible = on; }
  private on() { this.state = "on"; this.U.uOn.value = 1; }

  /** Light of the hour over photographs taken at noon. */
  day(c: THREE.Color) { this.U.uDay.value.copy(c); }
  /** Models came or went. */
  reset() { this.site?.tex.dispose(); this.site = null; const land = terrain(this.o.world); this.level = land ?? (() => this.o.world.groundY); this.heights.clear(); if (this.mode !== "none") this.cut(); if (this.mode === "photo" && this.place && this.state !== "failed") void this.replaced(this.place); }
  private cut() { if (!this.site) { const s = (this.site = new Site(this.o.world, this.level)); this.U.uSite.value = s.tex; this.U.uBox.value.set(s.x0, s.z0, s.n * s.c); } return this.site; }
  /** The city leaves room for the model; the lawn fills just that room. */
  open(m: THREE.Material, what: "photo" | "plain" | "air" | "lawn") {
    if (m.userData["city"]) return; m.userData["city"] = true; const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m)(); m.customProgramCacheKey = () => `${key}|city-${what}`;
    const near = `vec2 q = (vCity.xz - uBox.xy) / uBox.z; float away = q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture2D(uSite, q).r * ${SPAN}.0 : 99.0;`, disc = "distance(vCity.xz, uDisc.xy) < uDisc.z";
    const rule = what === "lawn" ? `if (uOn > 0.5) { ${near} if (away > uFree + 0.4 && ${disc}) discard; }` : `{ ${near} if (away < uFree${what === "air" ? ` || !(${disc})` : ""}) discard; }`;
    m.onBeforeCompile = (sh, r) => {
      before(sh, r); Object.assign(sh.uniforms, this.U);
      sh.vertexShader = "varying vec3 vCity;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n  vCity = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vCity;\nuniform sampler2D uSite; uniform vec3 uBox; uniform vec3 uDay; uniform vec3 uDisc; uniform float uFree; uniform float uOn;\n" + sh.fragmentShader.replace(/void main\(\)\s*\{/, (x) => `${x}\n  ${rule}`).replace("#include <opaque_fragment>", `${what === "photo" ? "outgoingLight *= uDay;" : ""}\n#include <opaque_fragment>`);
    };
    m.needsUpdate = true;
  }

  set(mode: CityMode, place: CityPlace | null) {
    this.clear(); this.mode = place ? mode : "none"; this.place = place; this.note = ""; this.state = "off";
    if (this.mode === "none" || !place) { this.o.changed(); return; }
    this.state = "loading"; this.t0 = performance.now(); this.cut();
    if (this.mode === "photo") this.stream(place); else void this.blocks(place);
    this.o.changed();
  }
  private fail(why: string) { if (this.state === "failed") return; const m = this.mode; this.clear(); this.mode = m; this.state = "failed"; this.note = why; this.o.changed(); }
  private clear() {
    this.job++; this.stop?.abort(); this.stop = null; if (this.tiles) { this.tiles.group.removeFromParent(); this.tiles.dispose(); this.tiles = null; this.glassy = null; } this.draco?.dispose(); this.draco = null;
    for (const t of this.trash.splice(0)) t.dispose(); this.root.clear(); this.root.position.y = 0; this.U.uOn.value = 0; this.U.uDisc.value.set(0, 0, 1e9); this.probe = 4200; this.fitY = null; this.fits = 0; this.heights.clear(); this.credit = "";
  }

  // ---- photorealistic city -------------------------------------------------------------------------------------
  private readonly refused: string[] = [];
  /** Cesium first, as in IFC Merger: the Google key kept there is often good for the flat map only. What one refuses, the other may give. */
  private stream(p: CityPlace, turn = 0) {
    const k = cityKeys(), ways = (["ion", "google"] as const).filter((w) => k[w]), way = ways[turn]; if (!turn) this.refused.length = 0; if (!way) { this.fail("Falta a chave para a cidade fotorrealista."); return; }
    const t = (this.tiles = new TilesRenderer()), phone = this.o.phone, job = this.job;
    t.registerPlugin(way === "google" ? new GoogleCloudAuthPlugin({ apiToken: k.google, autoRefreshToken: true, useRecommendedSettings: false }) : new CesiumIonAuthPlugin({ apiToken: k.ion, assetId: GOOGLE_ON_ION, autoRefreshToken: true, useRecommendedSettings: false }));
    this.draco = new DRACOLoader().setDecoderPath(new URL("draco/", document.baseURI).href); t.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: this.draco, autoDispose: false })); t.registerPlugin(new UnloadTilesPlugin() as never);
    t.errorTarget = phone ? 24 : 14; t.lruCache.minSize = phone ? 200 : 700; t.lruCache.maxSize = phone ? 350 : 1100; t.lruCache.minBytesSize = (phone ? 60 : 250) * MB; t.lruCache.maxBytesSize = (phone ? 100 : 380) * MB;
    if (p.zero !== undefined) { this.fitY = this.o.origin.y + p.zero; this.probe = this.o.world.box.max.y; }
    t.setCamera(this.o.camera); t.group.matrixAutoUpdate = false; t.ellipsoid.getEastNorthUpFrame(p.lat * D, p.lon * D, 0, this.frame); this.frame.invert(); t.group.visible = false;
    t.addEventListener("load-model", (e) => { (e as unknown as { scene: THREE.Object3D }).scene.traverse((x) => { x.userData["noAO"] = true; const m = (x as THREE.Mesh).material; if (m) for (const q of [m].flat()) { this.open(q, "photo"); x.userData["ge"] = (e as unknown as { tile?: { geometricError?: number } }).tile?.geometricError ?? 0; } }); this.heights.clear(); this.o.changed(); });
    t.addEventListener("needs-render", () => this.o.changed()); t.addEventListener("tiles-load-end", () => { this.credits(); this.o.changed(); });
    let lost = 0, got = 0; t.addEventListener("load-model", () => got++);
    t.addEventListener("load-error", (e) => {
      if (job !== this.job || this.state !== "loading") return; const x = e as unknown as { tile?: unknown; error?: Error };
      if (x.tile && (got || ++lost < 25)) return; // a piece that fails is only a hole, and it is asked for again
      const m = String(x.error?.message ?? ""), code = /(?:status|code) (\d{3})/.exec(m)?.[1]; console.warn("cidade fotorrealista", way, m);
      this.refused.push(way === "google" ? `Chave do Google: ${code ? `recusada (${code}). Ela precisa da Map Tiles API ativa, com faturamento, e aceitar este site.` : `sem resposta (${m.slice(0, 80)}).`}` : `Token do Cesium ion: ${code ? `recusado (${code}).${code === "401" ? " Ele venceu ou foi trocado." : code === "404" || code === "403" ? " Falta incluir Google Photorealistic 3D Tiles nos seus Assets do Cesium." : ""}` : `sem resposta (${m.slice(0, 80)}).`}`);
      if (ways[turn + 1]) { this.clear(); this.state = "loading"; this.t0 = performance.now(); this.cut(); this.stream(p, turn + 1); } else this.fail(window.origin === "null" ? OFF("A cidade fotorrealista não carregou.") : `A cidade fotorrealista não carregou. ${this.refused.join(" ")}`);
    });
    this.root.add(t.group); void this.replaced(p);
  }
  private credits() {
    const l: { type: string; value: unknown }[] = []; this.tiles?.getAttributions(l); const s = l.filter((x) => x.type === "string").map((x) => String(x.value)).join(" · ");
    this.credit = `Google Maps${this.tiles?.getPluginByName("CESIUM_ION_AUTH_PLUGIN") ? " · Cesium ion" : ""}${s ? ` · ${s}` : ""}`.slice(0, 240);
  }
  /** The project was turned: true north lies elsewhere. */
  turn(north: number) { if (!this.place || this.place.north === north) return; this.place = { ...this.place, north }; if (this.mode === "blocks") this.set("blocks", this.place); else this.fits = 0; this.o.changed(); }
  private beat = 0;
  /** Every frame. The tiles for this view load by themselves. */
  private seat(): THREE.Matrix4 {
    const p = this.place!, a = this.o.origin, m = new THREE.Matrix4().makeTranslation(a.x + p.x, (this.fitY ?? 0) + this.lift, a.z - p.y).multiply(new THREE.Matrix4().makeRotationY(-p.north * D)).multiply(ENU).multiply(this.frame), g = this.tiles!.group;
    if (!g.matrix.equals(m)) { g.matrix.copy(m); g.updateMatrixWorld(true); this.heights.clear(); } return m;
  }
  /** Eye behind a mirror in sight: the part of the city it shows is loaded too. */ glass: THREE.PerspectiveCamera | null = null; private glassy: THREE.PerspectiveCamera | null = null;
  tick(moving: boolean) {
    const t = this.tiles, p = this.place; if (!t || !p || (!moving && this.settled && performance.now() - this.beat < 400)) return; this.beat = performance.now();
    this.seat();
    if (this.state === "loading") this.aim(); else { t.setCamera(this.o.camera); t.setResolutionFromRenderer(this.o.camera, this.o.renderer); }
    if (this.glass && this.state === "on") { t.setCamera(this.glass); t.setResolution(this.glass, 900, 600); this.glassy = this.glass; } else if (this.glassy) { t.deleteCamera(this.glassy); this.glassy = null; }
    t.update(); const now = performance.now();
    if (now > this.due && this.fits < 14) { this.due = now + (this.state === "loading" ? 250 : 1500); this.fit(); }
    if (this.state === "loading" && now - this.t0 > 45000) this.fail("Não encontrei a cidade fotorrealista neste lugar. Experimente Edificações 3D.");
  }
  /** Until the ground is found the city may be hundreds of metres too high or low: it is looked at from straight above the site, wherever that is. */
  private readonly scout = new THREE.PerspectiveCamera(50, 1, 1, 20000);
  private aim() {
    const t = this.tiles!, c = this.o.world.box.getCenter(new THREE.Vector3()), s = this.scout; t.deleteCamera(this.o.camera);
    const size = this.o.world.box.getSize(new THREE.Vector3()); s.position.set(c.x, this.probe + Math.max(260, Math.max(size.x, size.z) * 1.4), c.z); s.up.set(0, 0, -1); s.lookAt(c.x, 0, c.z); s.updateMatrixWorld(); t.setCamera(s); t.setResolution(s, 900, 900);
  }
  private probe = 4200;
  /** Brings the streets around the site to the ground of the model. */
  private fit() {
    const t = this.tiles!, was = t.group.visible, ray = new THREE.Raycaster(); (ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true; t.group.visible = true;
    const d: number[] = []; let err = 0, high = -Infinity;
    for (const [x, z] of this.site!.ring(36, this.free + 2)) { ray.set(new THREE.Vector3(x, 9000, z), DOWN); ray.far = 20000; const h = ray.intersectObject(t.group, true)[0]; if (!h) continue; high = Math.max(high, h.point.y); err = Math.max(err, Number(h.object.userData["ge"] ?? 0)); d.push(h.point.y - this.level(x, z)); }
    t.group.visible = was; if (d.length < 6) return; if (this.state === "loading") this.probe = high; // the scout comes down to the true ground, and finer tiles follow
    if (this.state === "loading" && err > 24 && performance.now() - this.t0 < 25000) return; // still the coarse globe
    d.sort((a, b) => a - b); const by = d[Math.floor(d.length * 0.3)]! - this.lift; this.fits++; // roofs and trees stand above the street, so the lower part counts
    if (this.state === "on" && (this.place!.zero !== undefined || Math.abs(by) < 0.04)) return;
    if (this.place!.zero === undefined) { this.fitY = (this.fitY ?? 0) - by; this.seat(); } this.heights.clear();
    if (this.state === "loading") { t.deleteCamera(this.scout); t.group.visible = true; this.on(); this.credits(); } this.o.changed();
  }
  /** Nothing left to load for this view. */
  get settled() { return this.state === "failed" || this.state === "off" || (this.state === "on" && (!this.tiles || this.tiles.loadProgress > 0.96)); }

  /** Height of the city over a point: roofs and trees too. Null on the site and where nothing has loaded. */
  top(x: number, z: number): number | null {
    if (this.state !== "on" || this.cut().away(x, z) <= Math.max(this.free, this.site!.c)) return null; const r = new THREE.Raycaster(new THREE.Vector3(x, 5000, z), DOWN, 0, 10000); (r as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
    return r.intersectObject(this.tiles ? this.tiles.group : this.root, true)[0]?.point.y ?? null;
  }
  private node(i: number, j: number): number | null {
    const k = (i + 32768) * 65536 + j + 32768; let v = this.heights.get(k); if (v !== undefined) return v;
    if (this.heights.size > 6000) this.heights.clear(); v = this.top(i * 1.5, j * 1.5); this.heights.set(k, v); return v;
  }
  /** Ground under someone walking outside. `null`: nothing known here, the level of the model holds. NaN: a wall. */
  walk(x: number, z: number): number | null {
    if (this.state !== "on" || !this.tiles) return null; const away = this.cut().away(x, z); if (away <= Math.max(this.free, this.site!.c)) return null;
    const i = Math.floor(x / 1.5), j = Math.floor(z / 1.5), u = x / 1.5 - i, v = z / 1.5 - j, h = [this.node(i, j), this.node(i + 1, j), this.node(i, j + 1), this.node(i + 1, j + 1)]; if (h.some((q) => q === null)) return null;
    const [a, b, c, d] = h as number[], y = (a! * (1 - u) + b! * u) * (1 - v) + (c! * (1 - u) + d! * u) * v, base = this.level(x, z), k = Math.min(1, Math.max(0, (away - this.free) / 4));
    if (Math.max(...(h as number[])) - Math.min(...(h as number[])) > 1.6) return away < this.free + 2 ? base : NaN;
    return base + (y - base) * k; // the threshold of the site is always level with the model
  }

  // ---- volumes over the aerial photo ---------------------------------------------------------------------------
  private async blocks(p: CityPlace) {
    const job = this.job, stop = (this.stop = new AbortController()), R = this.o.phone ? 260 : 420, k = Math.cos(p.lat * D), cs = Math.cos(-p.north * D), sn = Math.sin(-p.north * D), o = this.o.origin, { at, lat0, lon0, c } = this.chart(p);
    const [air, plan] = await Promise.all([this.aerial(lat0, lon0, R, stop.signal).catch(() => null), this.osm(lat0, lon0, R, stop.signal).catch(() => null)]);
    if (job !== this.job) { air?.tex.dispose(); return; }
    if (!air && !plan) { this.fail(OFF("A vizinhança não carregou.")); return; }
    const g = (x: number, z: number) => this.level(x, z), y0 = median(this.site!.ring(40).map(([x, z]) => g(x, z)));
    const uvOf = (x: number, z: number): [number, number] => { if (!air) return [0, 0]; const X = x - o.x - p.x, Y = o.z - z - p.y, lon = p.lon + (X * cs + Y * sn) / (EARTH * k) / D, lat = p.lat + (-X * sn + Y * cs) / EARTH / D; return [(tileX(lon, air.z) - air.x) / air.n, 1 - (tileY(lat, air.z) - air.y) / air.n]; };
    const keep = <T extends { dispose: () => void }>(x: T) => { this.trash.push(x); return x; };
    if (air) {
      keep(air.tex); const q = [at(lat0 + deg(R), lon0 - deg(R) / k), at(lat0 + deg(R), lon0 + deg(R) / k), at(lat0 - deg(R), lon0 + deg(R) / k), at(lat0 - deg(R), lon0 - deg(R) / k)], geo = keep(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.Float32BufferAttribute(q.flatMap(([x, z]) => [x, y0 - 0.05, z]), 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(q.flatMap(() => [0, 1, 0]), 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(q.flatMap(([x, z]) => uvOf(x, z)), 2)); geo.setIndex([0, 3, 2, 0, 2, 1]);
      const mat = keep(new THREE.MeshStandardMaterial({ map: air.tex, roughness: 1 })); this.open(mat, "air"); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.userData["noAO"] = true; this.root.add(m);
    }
    let count = 0;
    if (plan?.length) {
      const wall = { p: [] as number[], n: [] as number[], u: [] as number[], c: [] as number[] }, roof = { p: [] as number[], u: [] as number[] }, tint = new THREE.Color();
      for (const b of plan) {
        let ring = b.ring.map(([la, lo]) => at(la, lo)); if (ring.length > 3 && Math.hypot(ring[0]![0] - ring.at(-1)![0], ring[0]![1] - ring.at(-1)![1]) < 0.05) ring = ring.slice(0, -1); if (ring.length < 3) continue;
        if (this.site!.replaces(ring)) continue; // the building that the project replaces
        const v = ring.map(([x, z]) => new THREE.Vector2(x, z)), cw = THREE.ShapeUtils.isClockWise(v); if (!cw) { v.reverse(); }
        const y = y0 - 0.4, top = y0 + b.h, s = (Math.abs(Math.sin(b.id * 12.9898) * 43758.5453) % 1); tint.setHSL(0.07 + s * 0.06, 0.1 + s * 0.14, 0.72 + ((s * 7) % 1) * 0.18); count++;
        for (let i = 0; i < v.length; i++) { const a = v[i]!, d = v[(i + 1) % v.length]!, l = a.distanceTo(d); if (l < 0.05) continue; const nx = (d.y - a.y) / l * -1, nz = (d.x - a.x) / l; for (const [q, h, w] of [[a, y, 0], [d, top, l], [a, top, 0], [a, y, 0], [d, y, l], [d, top, l]] as const) { wall.p.push(q.x, h, q.y); wall.n.push(-nx * -1, 0, nz); wall.u.push(w / 6, (h - y0) / 6); wall.c.push(tint.r, tint.g, tint.b); } }
        for (const f of THREE.ShapeUtils.triangulateShape(v, [])) for (const i of f) { const q = v[i]!; roof.p.push(q.x, top, q.y); roof.u.push(...uvOf(q.x, q.y)); }
      }
      const face = keep(windows()), wm = keep(new THREE.MeshStandardMaterial({ map: face, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })), rm = keep(new THREE.MeshStandardMaterial(air ? { map: air.tex, roughness: 1, side: THREE.DoubleSide } : { color: "#b9b4aa", roughness: 1, side: THREE.DoubleSide }));
      const wg = keep(new THREE.BufferGeometry()); wg.setAttribute("position", new THREE.Float32BufferAttribute(wall.p, 3)); wg.setAttribute("normal", new THREE.Float32BufferAttribute(wall.n, 3)); wg.setAttribute("uv", new THREE.Float32BufferAttribute(wall.u, 2)); wg.setAttribute("color", new THREE.Float32BufferAttribute(wall.c, 3)); wg.computeVertexNormals();
      const rg = keep(new THREE.BufferGeometry()); rg.setAttribute("position", new THREE.Float32BufferAttribute(roof.p, 3)); rg.setAttribute("normal", new THREE.Float32BufferAttribute(roof.p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); rg.setAttribute("uv", new THREE.Float32BufferAttribute(roof.u, 2));
      for (const [G, M] of [[wg, wm], [rg, rm]] as const) { this.open(M, "plain"); const m = new THREE.Mesh(G, M); m.userData["noAO"] = true; this.root.add(m); }
    }
    this.root.position.y = this.lift; if (air) this.U.uDisc.value.set(c.x, c.z, R * 0.985); this.on(); if (!air) this.U.uOn.value = 0; this.note = !plan ? "Os prédios vizinhos não responderam agora; ficou só a imagem aérea." : !count ? "Não há prédios vizinhos mapeados aqui; ficou só a imagem aérea." : !air ? "A imagem aérea não carregou; ficaram só os prédios." : "";
    this.credit = [air ? "Imagem aérea © Esri, Maxar, Earthstar Geographics" : "", count ? "Prédios © colaboradores do OpenStreetMap" : ""].filter(Boolean).join(" · "); this.o.changed();
  }
  // ---- neighbours for the realistic pictures -------------------------------------------------------------------
  private near: { key: string; mesh: Promise<THREE.Mesh | null> } | null = null;
  /** The neighbouring buildings as plain volumes on a paved ground, whatever is on the screen: nothing of Google's city or of the aerial photo may leave
   *  the browser. Data of OpenStreetMap, whose credit must be written on the picture. Null: no city chosen, or no building mapped there. */
  neighbours(): Promise<THREE.Mesh | null> {
    const p = this.place; if (this.mode === "none" || !p) return Promise.resolve(null); const key = [p.lat, p.lon, p.north, p.x, p.y, this.free, this.o.world.blocks.length].join(); if (this.near?.key === key) return this.near.mesh;
    const mesh = this.volumes(p).catch(() => null); this.near = { key, mesh }; void mesh.then((m) => { if (!m && this.near?.key === key) this.near = null; }); return mesh;
  }
  private async volumes(p: CityPlace): Promise<THREE.Mesh | null> {
    const R = this.o.phone ? 300 : 500, { at, lat0, lon0, c } = this.chart(p), plan = await this.osm(lat0, lon0, R, AbortSignal.timeout(30000)), site = this.cut(), pos: number[] = [], col: number[] = [], y0 = median(site.ring(40).map(([x, z]) => this.level(x, z)));
    const tri = (q: number[], r: number, g: number, b: number) => { pos.push(...q); for (let i = 0; i < 3; i++) col.push(r, g, b); }; let count = 0;
    for (const b of plan) {
      let ring = b.ring.map(([la, lo]) => at(la, lo)); if (ring.length > 3 && Math.hypot(ring[0]![0] - ring.at(-1)![0], ring[0]![1] - ring.at(-1)![1]) < 0.05) ring = ring.slice(0, -1); if (ring.length < 3 || site.replaces(ring) || ring.some(([x, z]) => site.away(x, z) < this.free)) continue;
      const v = ring.map(([x, z]) => new THREE.Vector2(x, z)); if (THREE.ShapeUtils.isClockWise(v)) v.reverse(); const y = y0 - 0.4, top = y0 + b.h, s = Math.abs(Math.sin(b.id * 12.9898) * 43758.5453) % 1, k = 0.6 + s * 0.14; count++;
      for (let i = 0; i < v.length; i++) { const a = v[i]!, d = v[(i + 1) % v.length]!; tri([a.x, y, a.y, d.x, top, d.y, d.x, y, d.y], k, k * 0.985, k * 0.96); tri([a.x, y, a.y, a.x, top, a.y, d.x, top, d.y], k, k * 0.985, k * 0.96); }
      for (const f of THREE.ShapeUtils.triangulateShape(v, [])) { const [a, d, e] = [v[f[0]!]!, v[f[1]!]!, v[f[2]!]!]; tri([a.x, top, a.y, e.x, top, e.y, d.x, top, d.y], k, k * 0.985, k * 0.96); }
    }
    if (!count) return null;
    const y = y0 - 0.03, quad = (x0: number, z0: number, x1: number, z1: number) => { tri([x0, y, z0, x0, y, z1, x1, y, z1], 0.3, 0.3, 0.3); tri([x0, y, z0, x1, y, z1, x1, y, z0], 0.3, 0.3, 0.3); }, W = R + 400, w = site.n * site.c, x0 = site.x0, z0 = site.z0, x1 = x0 + w, z1 = z0 + w;
    quad(Math.min(x0, c.x - W), Math.min(z0, c.z - W), Math.max(x1, c.x + W), z0); quad(Math.min(x0, c.x - W), z1, Math.max(x1, c.x + W), Math.max(z1, c.z + W)); quad(Math.min(x0, c.x - W), z0, x0, z1); quad(x1, z0, Math.max(x1, c.x + W), z1);
    for (let j = 0; j < site.n; j++) for (let i = 0; i < site.n; i++) { const out = (k: number) => site.away(x0 + (k + 0.5) * site.c, z0 + (j + 0.5) * site.c) > this.free + 0.6; if (!out(i)) continue; let e = i; while (e + 1 < site.n && out(e + 1)) e++; quad(x0 + i * site.c, z0 + j * site.c, x0 + (e + 1) * site.c, z0 + (j + 1) * site.c); i = e; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(g, NEIGHBOURS); m.position.y = this.mode === "blocks" ? this.lift : 0; return m;
  }
  /** Out of sight for a moment, while the screen is kept: Google's images may not be stored. */
  hide(on: boolean) { this.root.visible = !on; this.U.uOn.value = !on && this.state === "on" ? 1 : 0; }
  /** Coordinates on the plan and back, good for a few kilometres; `lat0`, `lon0` = middle of the building. */
  private chart(p: CityPlace) {
    const k = Math.cos(p.lat * D), cs = Math.cos(-p.north * D), sn = Math.sin(-p.north * D), o = this.o.origin, c = this.o.world.box.getCenter(new THREE.Vector3()), dx = c.x - o.x - p.x, dy = o.z - c.z - p.y;
    return { c, lat0: p.lat + (-dx * sn + dy * cs) / EARTH / D, lon0: p.lon + (dx * cs + dy * sn) / (EARTH * k) / D, at: (lat: number, lon: number): [number, number] => { const e = (lon - p.lon) * D * EARTH * k, n = (lat - p.lat) * D * EARTH; return [o.x + p.x + e * cs - n * sn, o.z - (p.y + e * sn + n * cs)]; } };
  }
  /** In the photographs the old building is still there: the map says where it stands. */
  private async replaced(p: CityPlace) {
    const job = this.job, stop = (this.stop = new AbortController()), { at, lat0, lon0 } = this.chart(p), s = this.o.world.box.getSize(new THREE.Vector3()), l = await this.osm(lat0, lon0, Math.hypot(s.x, s.z) / 2 + 30, stop.signal).catch(() => []); if (job !== this.job) return;
    const site = this.cut(); if (l.map((b) => b.ring.map(([la, lo]) => at(la, lo))).filter((r) => site.replaces(r)).map((r) => site.replaces(r, true)).length) { this.heights.clear(); this.fits = Math.min(this.fits, 11); this.o.changed(); }
  }
  private async aerial(lat: number, lon: number, R: number, signal: AbortSignal): Promise<{ tex: THREE.Texture; z: number; x: number; y: number; n: number }> {
    const z = this.o.phone ? 17 : 18, span = (deg(R) / Math.cos(lat * D)) * 1.02, x0 = Math.floor(tileX(lon - span, z)), y0 = Math.floor(tileY(lat + deg(R) * 1.02, z)), n = Math.max(Math.floor(tileX(lon + span, z)) - x0, Math.floor(tileY(lat - deg(R) * 1.02, z)) - y0) + 1;
    const cv = document.createElement("canvas"); cv.width = cv.height = n * 256; const g = cv.getContext("2d", { willReadFrequently: true })!; g.fillStyle = "#8b8f82"; g.fillRect(0, 0, cv.width, cv.height); let ok = 0;
    await Promise.all(Array.from({ length: n * n }, async (_, i) => { const x = i % n, y = Math.floor(i / n); try { const r = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y0 + y}/${x0 + x}`, { signal }); if (!r.ok) return; g.drawImage(await createImageBitmap(await r.blob()), x * 256, y * 256); ok++; } catch { /* one square less */ } }));
    if (ok < (n * n) / 2) throw new Error("sem imagem"); const tex = lasting(g); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return { tex, z, x: x0, y: y0, n };
  }
  private async osm(lat: number, lon: number, R: number, signal: AbortSignal): Promise<{ id: number; ring: [number, number][]; h: number }[]> {
    const q = `[out:json][timeout:20];(way["building"](around:${R},${lat.toFixed(6)},${lon.toFixed(6)});relation["building"](around:${R},${lat.toFixed(6)},${lon.toFixed(6)}););out geom 2500;`;
    type P = { lat: number; lon: number }; interface E { id: number; tags?: Record<string, string>; geometry?: P[]; members?: { role: string; geometry?: P[] }[] }
    for (const host of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
      try {
        const r = await fetch(host, { method: "POST", body: `data=${encodeURIComponent(q)}`, headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]) }); if (!r.ok) continue;
        return ((await r.json()) as { elements: E[] }).elements.flatMap((e) => { const t = e.tags ?? {}, n = parseFloat(t["height"] ?? ""), f = parseFloat(t["building:levels"] ?? ""), h = Math.min(320, Math.max(2.5, Number.isFinite(n) ? n : Number.isFinite(f) ? f * 3.05 + 0.8 : /apartments|hotel|office|hospital/.test(t["building"] ?? "") ? 13 : /garage|shed|roof|hut/.test(t["building"] ?? "") ? 3 : 6.5)); return (e.geometry ? [e.geometry] : (e.members ?? []).filter((m) => m.role !== "inner" && m.geometry).map((m) => m.geometry!)).map((g) => ({ id: e.id, h, ring: g.map((v): [number, number] => [v.lat, v.lon]) })); });
      } catch { if (signal.aborted) throw new Error("parou"); }
    }
    throw new Error("sem resposta");
  }
  dispose() { this.clear(); this.site?.tex.dispose(); this.root.removeFromParent(); }
}
/** The test page inside Claude cannot reach the internet. */
const OFF = (t: string) => `${t} ${window.origin === "null" ? "Esta página de teste não acessa a internet; use projestrutural.github.io/ifc-visita-3d." : "Confira a internet e tente de novo."}`;
/** Where on Earth a place of the visit is, and the bearing (degrees from north, clockwise) of who looks from there. */
export function onEarth(p: CityPlace, origin: THREE.Vector3, at: THREE.Vector3, yaw: number): [number, number, number] {
  const cs = Math.cos(-p.north * D), sn = Math.sin(-p.north * D), turn = (x: number, y: number): [number, number] => [x * cs + y * sn, -x * sn + y * cs], [e, n] = turn(at.x - origin.x - p.x, origin.z - at.z - p.y), [de, dn] = turn(-Math.sin(yaw), Math.cos(yaw));
  return [p.lat + n / EARTH / D, p.lon + e / (EARTH * Math.cos(p.lat * D)) / D, (Math.atan2(de, dn) / D + 360) % 360];
}
/** Never drawn on the screen. */
export const NEIGHBOURS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const DOWN = new THREE.Vector3(0, -1, 0), deg = (m: number) => m / EARTH / D, median = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0;
const tileX = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z, tileY = (lat: number, z: number) => ((1 - Math.log(Math.tan(lat * D) + 1 / Math.cos(lat * D)) / Math.PI) / 2) * 2 ** z;
/** A quiet façade: two floors by two windows in 6 m. */
function windows(): THREE.Texture {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256; const g = cv.getContext("2d", { willReadFrequently: true })!; g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
  for (const y of [0, 128]) { g.fillStyle = "rgba(0,0,0,.07)"; g.fillRect(0, y + 122, 256, 6); for (const x of [34, 162]) { g.fillStyle = "#dcdcdc"; g.fillRect(x - 4, y + 34, 68, 62); const s = g.createLinearGradient(0, y + 38, 0, y + 92); s.addColorStop(0, "#7d8c98"); s.addColorStop(1, "#56636e"); g.fillStyle = s; g.fillRect(x, y + 38, 60, 54); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(x + 28, y + 38, 3, 54); } }
  const t = lasting(g); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
