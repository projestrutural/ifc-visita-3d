// Visit mode ("Visitar"): walk through the open models like the scenery of a game, in finishes instead of model colours.
// It borrows the viewer's renderer and gives it back untouched. `state()` / `follow()` carry the whole scene in a few numbers,
// for the shared link (start here) and the live presentation (everyone sees what the presenter sees).
import type { SceneParts } from "./cena";
import type { PhotoParts } from "./fotos";
import type { ViewKey, PhotoView } from "./tour-link";
import { Moments, type Frozen, type Moment, type Scene as Shot } from "./moments";
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { disciplineOf, Finishes, repaint, type ConcreteFinish, type PaletteName, type SteelFinish, type CeilingFinish, type DoorFinish, type FloorFinish, type Kind, type WallFinish, type Look } from "./finishes";
import { Orbit, type OrbitUi } from "./orbit";
import { captionSize, drawCaption, type Caption, type CutLine } from "./legenda";
import { Roam } from "./roam";
import { NONE, Section } from "./section";
import type { Extras } from "./tour-link";
import { skinOf, weave, type Slot } from "./textures";
import { City, NEIGHBOURS, onEarth, saveCityKey, type CityMode, type CityPlace } from "./city";
import { buildWorld, masses, terrain, type Block, type Door, type Mass, type VisitSource, type World, type Seat } from "./world";
import { Avatar, fromSite, type PeopleFile } from "./avatar";
import { isHome } from "./home";
import { PEOPLE, personOf } from "./people";
import { Crowd, type Amount } from "./crowd";
import { Guests } from "./guests";
import type { Guest, GuestPose } from "./tour-link";
import { EYE, Ground, type Plan } from "./ground";
import { assignWays } from "./escalators";
import { Mirror, teachSpot } from "./mirror";
import { Screens } from "./screens";
import { PeopleShadows } from "./shadows";
import { Notes, type Pen } from "./notes";
import { Cabin, findLifts, plain, type Lift, type LiftStop } from "./lifts";
import { daylight, northVector, sunAt, sunVector, today, type SunPlace } from "./solar";
import type { SiteHint } from "./door-hints";
import { drawFloor, type FloorPlan } from "./floorplan";
import { forget } from "./annexes";

/** Everything another screen needs to show the same scene. `p` = eyes, metres in IFC axes from the shared origin. */
export interface VisitState { v: 1; p: [number, number, number]; yaw: number; pitch: number; hour: number; xray: boolean; floor: FloorFinish; wall: WallFinish; ceiling?: CeilingFinish; door?: DoorFinish; /** people in the building */ crowd?: Amount; /** doors standing open */ doors?: number[]; /** structure and services in vivid colours */ vivid?: boolean; palette?: PaletteName; concrete?: ConcreteFinish; steel?: SteelFinish; skin?: Partial<Record<Slot, string>>; /** cut height while moving across the plan */ top?: number; /** upright cut of the guided tour: normal in the plan and distance */ cut?: [number, number, number]; /** place, day and north, for true shadows */ sun?: SunPlace; /** seen from behind the visitor, and which person */ third?: boolean; who?: string; /** neighbourhood: kind, height, free strip and place */ city?: { m: CityMode; l: number; f: number; at: CityPlace }; /** in a lift: which, height of the cabin floor, doors 0 to 1, stop it goes to */ ride?: [number, number, number, number] }
/** Part of the guided tour. `pass`: nothing to look at when it ends. `see`: the walls turn to glass on the way, or at the stop. `ride`: it ends in a lift. */
interface TourLeg { /** doors on the way, worked out when it begins */ gates?: Gate[]; p: THREE.Vector3[]; pass?: boolean; stair?: boolean; see?: "way" | "stop"; ride?: { lift: Lift; from: number; to: number } }
/** `x`: seconds of X-ray left. `done`: no more legs will come. */
/** A door on the way: `i` = the stretch that goes through it, `stop` = how far from it to wait. */
interface Gate { x: Door; c: THREE.Vector3; i: number; stop: number; t?: number; done?: boolean }
interface Tour { legs: TourLeg[]; leg: number; at: number; turn: number; v: number; x: number; done: boolean; /** squares of the floor where it began */ plan?: Plan; /** outside: where the building is, and when that was last worked out */ home?: THREE.Vector3 | null; homeIn?: number; side?: number }
export interface VisitUi { /** the visitor is in a chair */ seated: boolean; /** finish of the doors */ leaf: DoorFinish; concrete: ConcreteFinish; steel: SteelFinish; /** colours of the structure by function */ palette: PaletteName; /** photographed texture in use, by element */ skin: Partial<Record<Slot, string>>; /** one on its way */ dressing: string | null; /** people in the building, and whether they are still arriving */ crowd: Amount; gathering: boolean; phase: "loading" | "ready" | "empty"; pct: number; mode: "enter" | "walk" | "tour" | "fly" | "follow"; /** the flight round the building */ orbit: OrbitUi | null; planning: boolean; /** the guided tour is on (it only ends when the visitor takes over), and what it is showing */ roam: string | null; veil: boolean; hour: number; xray: boolean; vivid: boolean; /** the view sways with the steps */ sway: boolean; /** a lift within reach, or the one the visitor is in */ lift: { stops: { name: string; here: boolean }[]; /** name of the floor it is going to */ going: string | null } | null; /** seen from behind the visitor */ third: boolean; /** person chosen for the third person view */ who: string; /** the view follows the mouse: pointer held by the page, or free where the page may not hold it */ look: "off" | "lock" | "free"; /** there is structure or services to colour */ technical: boolean; floor: FloorFinish; wall: WallFinish; ceiling: CeilingFinish; storeys: { name: string; y: number }[]; storey: number; dropped: number; /** place, day and north used for the sun; `known` = chosen by someone or read from the file */ sun: SunPlace; known: boolean; /** what stands around the building. `place`: its coordinates are known; `key`: there is a key for the photorealistic city; `wait`: the opening waits for it */ city: { mode: CityMode; state: City["state"]; note: string; credit: string; place: boolean; key: boolean; wait: boolean; lift: number; free: number }; /** what the file itself says */ site: SiteHint; day: { rise: number; set: number; alt: number; az: number }; /** what the space bar would do to the door ahead */ door: "open" | "close" | "raise" | "lower" | "free" | "block" | null }
export interface VisitOptions { renderer: THREE.WebGLRenderer; host: HTMLElement; sources: VisitSource[]; origin: THREE.Vector3; from: { position: THREE.Vector3; target: THREE.Vector3 }; /** place and north read from the IFC */ site?: SiteHint; /** the building was put on the map in IFC Merger: the neighbourhood comes by itself */ map?: { x?: number; y?: number; zero?: number }; /** where the files of the people come from, when not from the site itself */ people?: PeopleFile; onUi: (u: VisitUi) => void; onState?: (s: VisitState) => void; start?: VisitState; following?: boolean }

/** Triangles for a phone, twice as many when it says it has memory to spare. Half of them are for structure and services. */
const ROOMY = ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) >= 8 ? 3e6 : 1.5e6;
/** Failed glimpses in a row before a block counts as hidden. */
const BLIND = 28;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k: number) => k * k * (3 - 2 * k);
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
/** On, unless the person chose otherwise or their system asks for less motion. */
const swayDefault = () => { try { const v = localStorage.getItem("ifm-sway"); if (v) return v === "1"; } catch { /* private mode */ } return !matchMedia("(prefers-reduced-motion: reduce)").matches; };
const whoDefault = () => { try { return personOf(localStorage.getItem("ifm-who")).id; } catch { return personOf(null).id; } };
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
interface Entry { p: THREE.Vector3; yaw: number; door: THREE.Vector3; out: THREE.Vector3; body: THREE.Box3; walkIn: boolean; note?: string }

export class Visit {
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.08, 1500);
  readonly scene = new THREE.Scene();
  private readonly fin = new Finishes();
  private world: World | null = null;
  private ground: Ground | null = null;
  private readonly feet = new THREE.Vector3();
  private readonly sway = { x: 0, z: 0, v: 0, amp: 0, t: 0, roll: 0, nod: 0, off: new THREE.Vector3() };
  /** Eyes of the visitor. The camera is there, or behind in third person. */
  private readonly head = new THREE.Vector3(); private avatar: Avatar | null = null; private arm = 0; private raise = 1;
  private eyeY = 0; private yaw = 0; private pitch = 0;
  private wantYaw = 0; private wantPitch = 0;
  private readonly keys = new Set<string>();
  private dragging = false;
  private readonly touch = matchMedia("(pointer: coarse)").matches;
  private joy = { x: 0, y: 0 };
  /** Second stick (touch) and, with a free pointer, the push of the screen edges. */
  private eyes = { x: 0, y: 0, on: false }; private edge = 0; private lockable = true; private el: HTMLElement | null = null; lookEnd = -1e9;
  private readonly speed = new THREE.Vector2();
  private move: { t: number; dur: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private flight: { t: number; dur: number; path: THREE.CatmullRomCurve3; look: THREE.CatmullRomCurve3; end: THREE.Vector3; yaw: number; walkIn: boolean } | null = null;
  private tour: Tour | null = null;
  private remote: VisitState | null = null;
  private entry: Entry | null = null;
  private lane: { p: THREE.Vector3; d: THREE.Vector3; width: number } | null = null; private laneAt = new THREE.Vector3(1e9, 0, 0); private laneSeen = 0; private laneOff = 0;
  private xk = 0; private soil: THREE.Mesh | null = null; private grass: THREE.Mesh | null = null; private pit = false;
  private readonly veils: { mesh: THREE.Mesh; box: THREE.Box3 }[] = [];
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xb9ae9e, 1);
  private readonly lamp = new THREE.PointLight(0xfff1de, 0, 9, 1.4);
  private readonly sky = new Sky();
  private readonly sunDir = new THREE.Vector3();
  /** The graphics card dropped everything and came back: the ambient light has to be made again, or the rooms stay dark. */
  private lostLight = false; private relight = () => { this.lostLight = true; this.people3d?.forget(); this.envDue = performance.now(); this.shadowAt.x = 1e9; this.w = 0; this.dirty = 3; if (this.world) { this.plans.clear(); this.drawn.clear(); forget(this.world!); this.set({ storeys: [...this.ui.storeys] }); } };
  private pmrem: THREE.PMREMGenerator; private env: THREE.WebGLRenderTarget | null = null;
  private envDue = 0;
  private composer: EffectComposer | null = null; private ao: GTAOPass | null = null;
  private level: 0 | 1 | 2; private readonly best: 0 | 1 | 2; private cap: 0 | 1 | 2; private capAt = 0; private retries = 6; private tried = 0; private keep = 0; private gaps: number[] = []; private idle = 0; private readonly thinAt = new THREE.Vector3(1e9, 0, 0); private thinX = false;
  private readonly shadowAt = new THREE.Vector3(1e9, 0, 0);
  private indoor = 0; private indoorAt = new THREE.Vector3(1e9, 0, 0); private expo = 1;
  private last = performance.now(); private dirty = 3; private dead = false; private sent = ""; private sentAt = 0; private w = 0; private h = 0;
  private readonly saved: { tone: THREE.ToneMapping; expo: number; shadow: boolean; type: THREE.ShadowMapType; ratio: number; auto: boolean; planes: THREE.Plane[]; autoClear: boolean; local: boolean };
  ui: VisitUi;
  private readonly offs: (() => void)[] = [];

  constructor(private readonly o: VisitOptions, input: HTMLElement) {
    const r = o.renderer;
    this.saved = { tone: r.toneMapping, expo: r.toneMappingExposure, shadow: r.shadowMap.enabled, type: r.shadowMap.type, ratio: r.getPixelRatio(), auto: r.shadowMap.autoUpdate, planes: r.clippingPlanes, autoClear: r.autoClear, local: r.localClippingEnabled };
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.clippingPlanes = []; r.localClippingEnabled = false; r.autoClear = true;
    const phone = matchMedia("(pointer: coarse)").matches;
    this.level = this.best = this.cap = phone ? 1 : 2;
    r.setPixelRatio(this.ratio());
    this.camera.rotation.order = "YXZ";
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sky.scale.setScalar(1200); this.sky.userData["noAO"] = true;
    this.notes = new Notes({ renderer: this.o.renderer, camera: this.camera, origin: this.o.origin, ground: () => this.ground, xray: () => this.ui.xray, far: () => !!this.orbit, redraw: () => { this.dirty = Math.max(this.dirty, 2); } });
    this.scene.add(this.sky, this.hemi, this.sun, this.sun.target, this.lamp);
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(phone ? 1024 : 4096); this.sun.shadow.normalBias = 0.03; this.sun.shadow.bias = -0.0002;
    this.ui = { seated: false, phase: "loading", pct: 0, mode: o.following ? "follow" : "enter", orbit: null, planning: false, roam: null, veil: true, hour: 10, xray: false, vivid: false, sway: swayDefault(), look: "off", third: false, who: whoDefault(), lift: null, technical: false, floor: "porcelain", wall: "white", ceiling: "plaster", leaf: "veneer", concrete: "form", steel: "primer", palette: "vivid", skin: {}, dressing: null, crowd: "none", gathering: false, storeys: [], storey: 0, dropped: 0, door: null, city: { mode: "none", state: "off", note: "", credit: "", place: false, key: false, wait: false, lift: 0, free: 3 }, ...this.firstPlace(o.site ?? {}) };
    this.bind(input); r.domElement.addEventListener("webglcontextrestored", this.relight); this.offs.push(() => r.domElement.removeEventListener("webglcontextrestored", this.relight));
  }

  private set(p: Partial<VisitUi>) { this.ui = { ...this.ui, ...p }; this.dirty = 3; if (!this.dead) this.o.onUi(this.ui); }

  async start() {
    const phone = this.level === 1;
    const w = await buildWorld(this.o.sources, this.fin, phone ? ROOMY : 6e6, (pct) => { if (pct !== this.ui.pct) this.set({ pct }); }, () => !this.dead);
    if (!w || this.dead) return;
    if (!w.blocks.length) { this.set({ phase: "empty" }); return; }
    if (!w.storeys.length) w.storeys.push({ name: "Pavimento", y: w.groundY, doors: 0 });
    this.world = w; assignWays(w.belts); this.ground = new Ground(w); this.lifts = findLifts(w, this.ground);
    this.scene.add(w.root); this.glaze();
    this.veil(w.blocks);
    this.entry = this.findEntry(w);
    if (this.entry.walkIn && !w.blocks.some((b) => b.kind === "site")) { const o = this.entry.door.clone().addScaledVector(this.entry.out, 1.3), y = this.ground.height(o.x, this.entry.p.y, o.z, 1.2); if (y !== null) w.groundY = Math.min(y, this.entry.p.y); } // the lawn meets the main door
    this.lawn(w);
    this.openCity(w); this.setHour(this.ui.hour);
    if (this.level === 2) this.effects();
    this.set({ phase: "ready", veil: this.city!.state === "loading" && !this.o.start && this.ui.mode !== "follow", storeys: w.storeys, dropped: w.dropped, technical: this.isTechnical(w) });
    if (this.o.start) { this.apply(this.o.start); this.jump(this.o.start); }
    if (this.ui.mode === "follow") return;
    if (this.o.start) { this.set({ mode: "walk" }); return; }
    if (this.city!.state === "loading") { // the opening flies over the neighbours: it waits a little for them
      this.stand(this.entry.p, this.entry.yaw); this.set({ city: { ...this.ui.city, wait: true } }); const t0 = performance.now();
      while (!this.dead && this.ui.city.wait && this.city!.state === "loading" && performance.now() - t0 < 14000) await new Promise((ok) => setTimeout(ok, 150));
      if (this.dead) return; const skipped = !this.ui.city.wait; this.set({ city: { ...this.ui.city, wait: false }, veil: false }); if (skipped) { this.set({ mode: "walk" }); return; }
    }
    this.enter();
  }

  // ---- neighbourhood -------------------------------------------------------------------------------------------
  private city: City | null = null; private spotAt: CityPlace | null = null;
  private openCity(w: World) {
    const c = (this.city = new City({ renderer: this.o.renderer, camera: this.camera, scene: this.scene, origin: this.o.origin, world: w, phone: this.best === 1, changed: () => { this.dirty = Math.max(this.dirty, 2); this.tellCity(); } })), m = this.o.map, s = this.ui.site;
    c.open(this.fin.ground, "lawn"); if (s.lat !== undefined && s.lon !== undefined) this.spotAt = { lat: s.lat, lon: s.lon, north: this.ui.sun.north, x: m?.x ?? 0, y: m?.y ?? 0, zero: m?.zero };
    this.ground!.outside = (x, z) => (Math.hypot(x - this.feet.x, z - this.feet.z) < 12 ? c.walk(x, z) : null);
    let last: string | null = null; try { last = localStorage.getItem("ifm-city"); } catch { /* private mode */ }
    if (m && this.spotAt && last !== "none") this.around(c.key ? "photo" : "blocks", false); else this.tellCity();
  }
  private tellCity() { const c = this.city; if (!c || this.dead) return; const n = { mode: c.mode, state: c.state, note: c.note, credit: c.credit, place: !!this.spotAt, key: c.key, wait: this.ui.city.wait, lift: c.lift, free: c.free }; if (JSON.stringify(n) !== JSON.stringify(this.ui.city)) this.set({ city: n }); }
  around(mode: CityMode, keep = true) {
    const c = this.city; if (!c) return; if (keep) try { localStorage.setItem("ifm-city", mode); } catch { /* private mode */ }
    c.set(mode, this.spotAt); const f = this.scene.fog as THREE.Fog | null, on = c.mode !== "none"; if (f) { f.near = c.mode === "photo" ? 600 : on ? 260 : 180; f.far = c.mode === "photo" ? 5200 : on ? 1000 : 850; } else if (on) this.scene.fog = new THREE.Fog(0xcfdde8, 600, 5200);
    this.camera.far = c.mode === "photo" ? 7000 : 1500; this.camera.updateProjectionMatrix(); this.setHour(this.ui.hour); this.tellCity();
  }
  /** Coordinates of the middle of the building, as Google Maps shows them. */
  cityAt(lat: number, lon: number) {
    const b = (this.entry?.body ?? this.world!.archBox).getCenter(new THREE.Vector3()), o = this.o.origin; this.spotAt = { lat, lon, north: this.ui.sun.north, x: b.x - o.x, y: o.z - b.z };
    this.sunPlace({ lat, lon, name: "Coordenadas informadas", tz: lat > -34 && lat < 6 && lon > -54 && lon < -34 ? -3 : Math.round(lon / 15) }); this.around(this.city!.mode === "none" ? (this.city!.key ? "photo" : "blocks") : this.city!.mode);
  }
  /** False: it is not a key. */
  cityKey(k: string) { if (!saveCityKey(k)) return false; this.around("photo"); return true; }
  cityLift(m: number) { this.city?.raise(m); this.tellCity(); }
  cityFree(m: number) { this.city?.clearing(m); this.tellCity(); }

  /** Models that arrive with the visit already open: they are prepared while the visitor goes on walking, and then appear in place. */
  async include(sources: VisitSource[], progress: (pct: number) => void): Promise<boolean> {
    const w = this.world; if (!w || this.dead) return false;
    const phone = matchMedia("(pointer: coarse)").matches, all = [...this.o.sources, ...sources];
    const n = await buildWorld(sources, this.fin, phone ? ROOMY : 6e6, progress, () => !this.dead, { bearing: w.bearing, structured: all.some((s) => (s.layer ?? disciplineOf(s.meta)) === "struct"), dressed: all.some((s) => (s.layer ?? disciplineOf(s.meta)) === "arch") });
    if (!n || this.dead) return false;
    while (this.busy || this.flight || this.orbit) { await new Promise((ok) => setTimeout(ok, 200)); if (this.dead) return false; } // not in the middle of a flight or in the lift
    if (n.blocks.length) await this.beforeModels?.(); if (this.dead) return false;
    this.o.sources.push(...sources); if (!n.blocks.length) return false;
    const bare = !w.doors.length && n.doors.length > 0, deep = bare || n.blocks.some((b) => b.kind === "site" || ((b.kind === "floor" || b.kind === "concrete") && b.box.min.y < w.groundY - (b.kind === "floor" ? 1.5 : 0.3)));
    w.blocks.push(...n.blocks); w.doors.push(...n.doors); w.belts.push(...n.belts); assignWays(w.belts); w.box.union(n.box); w.root.add(n.root);
    if (n.blocks.some((b) => b.kind === "wall")) w.archBox.union(n.archBox);
    w.triangles += n.triangles; w.original += n.original; w.dropped += n.dropped; w.cut += n.cut; w.roofs += n.roofs; w.fixedNames.push(...n.fixedNames); w.seats.push(...n.seats); w.computers.push(...n.computers); w.screens.push(...n.screens); w.beds.push(...n.beds); w.care += n.care;
    for (const k of Object.keys(n.doorKinds) as (keyof typeof n.doorKinds)[]) w.doorKinds[k] += n.doorKinds[k];
    for (const [k, v] of Object.entries(n.byKind) as [Kind, number][]) w.byKind[k] = (w.byKind[k] ?? 0) + v;
    if (bare) { w.storeys.splice(0, w.storeys.length, ...n.storeys); w.groundY = n.groundY; } else for (const s of n.storeys) if (!s.roof && w.storeys.every((t) => Math.abs(t.y - s.y) > 1)) w.storeys.push(s);
    w.storeys.sort((a, b) => a.y - b.y);
    this.ground!.grow(); this.veil(n.blocks); if (n.doors.some((d) => d.lift)) { this.lifts = findLifts(w, this.ground!); this.near = null; }
    if (bare) this.entry = this.findEntry(w);
    this.settle(deep); return true;
  }
  /** Takes a model out of the visit. The last one cannot leave. */
  async exclude(id: string): Promise<boolean> {
    const w = this.world, g = this.ground; if (!w || !g || this.dead) return false;
    while (this.busy || this.flight || this.orbit) { await new Promise((ok) => setTimeout(ok, 200)); if (this.dead) return false; }
    const left = this.o.sources.filter((s) => s.id !== id); if (!left.length || left.length === this.o.sources.length) return false;
    await this.beforeModels?.(); if (this.dead) return false;
    this.stopTour(); this.move = null; this.o.sources.splice(0, this.o.sources.length, ...left);
    const out = new Set(w.blocks.filter((b) => b.src === id)), shapes = new Set([...out].map((b) => b.geometry)), away = w.doors.filter((d) => d.src === id);
    for (const v of this.veils.filter((x) => shapes.has(x.mesh.geometry))) this.scene.remove(v.mesh); const kept = this.veils.filter((x) => !shapes.has(x.mesh.geometry)); this.veils.splice(0, this.veils.length, ...kept);
    for (const b of out) { b.mesh.removeFromParent(); b.geometry.dispose(); }
    for (const d of away) for (const l of d.leaves) { l.group.traverse((x) => (x as THREE.Mesh).geometry?.dispose()); l.group.removeFromParent(); }
    const stay = w.blocks.filter((b) => !out.has(b)), doors = w.doors.filter((d) => d.src !== id); w.blocks.splice(0, w.blocks.length, ...stay); w.doors.splice(0, w.doors.length, ...doors); for (const e of w.belts) if (e.src === id) e.dispose(); w.belts = w.belts.filter((e) => e.src !== id); assignWays(w.belts); this.lent.length = this.veiled.length = 0;
    w.seats = w.seats.filter((x) => x.src !== id); w.computers = w.computers.filter((x) => x.src !== id); w.screens = w.screens.filter((x) => x.src !== id); w.beds = w.beds.filter((x) => x.src !== id);
    w.box.makeEmpty(); w.archBox.makeEmpty(); w.triangles = 0; for (const k of Object.keys(w.byKind) as Kind[]) delete w.byKind[k];
    for (const b of stay) { w.box.union(b.box); if (b.kind === "wall") w.archBox.union(b.box); const n = (b.geometry.index?.count ?? 0) / 3; w.triangles += n; w.byKind[b.kind] = (w.byKind[b.kind] ?? 0) + n; }
    if (w.archBox.isEmpty()) w.archBox.copy(w.box);
    if (away.length && doors.length) { const s = w.storeys.filter((x) => x.roof || doors.some((d) => Math.abs(d.base - x.y) < 1.2)); if (s.length) w.storeys.splice(0, w.storeys.length, ...s); }
    g.grow(); this.cabin?.dispose(); this.cabin = null; this.lifts = findLifts(w, g); this.near = null;
    if (away.length) this.entry = this.findEntry(w);
    this.settle(true);
    if (this.ui.mode === "walk" && g.height(this.feet.x, this.feet.y, this.feet.z, 1) === null) { const p = this.entry ? this.entry.p : this.spot(this.feet.x, this.feet.y, this.feet.z); if (p) this.stand(p); } // the floor went away with the model
    return true;
  }
  /** After models came or went: everything worked out from the scene is worked out again. */
  private settle(deep: boolean) {
    const w = this.world!, g = this.ground!; g.furniture(!this.ui.xray); this.glaze();
    if (deep) { for (const m of [this.soil, this.grass]) if (m) { this.scene.remove(m); m.geometry.dispose(); } this.soil = this.grass = null; this.pit = false; this.lawn(w); }
    if (deep) this.city?.reset();
    if (this.ui.palette !== "vivid") for (const b of w.blocks) if ((b.kind === "concrete" || b.kind === "steel") && !b.geometry.userData["part"]) repaint(b.geometry, this.ui.palette);
    this.crowd?.reset(); this.plans.clear(); this.drawn.clear(); forget(this.world!); this.thinAt.x = this.shadowAt.x = this.indoorAt.x = 1e9; this.lane = null; this.dirty = 3;
    this.set({ storeys: [...w.storeys], storey: -1, dropped: w.dropped, technical: this.isTechnical(w) }); this.onStorey();
    if (this.ui.mode === "walk" && !this.ui.xray && !g.free(this.feet.x, this.feet.y, this.feet.z)) { const p = this.landing(this.feet.x, this.feet.z, this.feet.y, 3) ?? this.spot(this.feet.x, this.feet.y, this.feet.z); if (p) this.stand(p, this.yaw, this.pitch); }
  }
  private mirror: Mirror | null = null;
  /** Sketches and measures. */
  readonly notes: Notes;
  /** A tool in hand: clicks place points instead of walking, and the mouse is free. The keys still walk. */
  pen(p: Pen | null) { if (p) { this.lookOff(); if (this.orbit) this.setOrbit({ paused: true }); else if (this.tour || this.roam || this.ui.planning) this.stopTour(); this.move = null; } this.notes.hold(p); if (this.el) this.el.style.cursor = p ? "crosshair" : ""; }
  /** Takes the visitor to a sketch: in front of it when there is floor there, looking at it. */
  goTo(center: THREE.Vector3, size: number) {
    if (!this.ground || this.busy) return; if (this.flight) this.skip(); this.manual(); if (this.orbit) this.grounded(); const c = center.clone().add(this.o.origin), g = this.ground, at = new THREE.Vector3(); let best: THREE.Vector3 | null = null, score = -1e9;
    for (const d of [Math.max(2, size * 1.6), 1.5, 4, 7]) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; for (const from of [c.y + 0.6, c.y - 1.2]) { const y = g.height(x, from, z, 3.2); if (y === null) continue; if (!g.free(x, y, z)) continue; at.set(x, y + EYE, z); const near = -Math.abs(d - Math.max(2, size * 1.6)) - Math.abs(at.y - c.y) * 0.4 + (g.sees(at, c.clone().lerp(at, 0.04)) ? 20 : 0); if (near > score) { score = near; best = new THREE.Vector3(x, y, z); } } }
    if (!best) return; const dx = c.x - best.x, dz = c.z - best.z; this.stand(best, Math.atan2(-dx, -dz), Math.atan2(c.y - best.y - EYE, Math.hypot(dx, dz))); this.set({ mode: "walk" });
  }
  /** Screens and mirrors of the building, if there are any. */
  private screens: Screens | null = null;
  private glaze() {
    this.screens?.dispose(); this.screens = null; if (this.world!.screens.length) { this.screens = new Screens(this.world!, this.ground!, this.o.people ?? fromSite, () => { this.dirty = 3; }, isHome(this.o.sources.map((s) => s.name ?? ""), this.o.sources.map((s) => s.meta), this.world!.care)); this.scene.add(this.screens.root); }
    this.mirror?.dispose(); this.mirror = null; if (!this.world!.blocks.some((b) => b.kind === "mirror")) return; teachSpot(); this.mirror = new Mirror(this.o.renderer, this.scene, this.world!, this.ground!, this.best === 1); if (!this.mirror.any) { this.mirror.dispose(); this.mirror = null; } }
  private isTechnical(w: World) { return w.blocks.some((b) => b.kind === "concrete" || b.kind === "steel" || b.kind === "mep"); }
  private veil(l: Block[]) { for (const b of l) { const m = this.fin.veil.get(b.kind); if (!m || b.barrier) continue; const mesh = new THREE.Mesh(b.geometry, m); mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2; this.scene.add(mesh); this.veils.push({ mesh, box: b.box }); } }

  // ---- scenery -------------------------------------------------------------------------------------------------
  /** Squares of side `c` inside pits and openings of the ground floor: a slab below the ground, open above it and closed all around by walls or by the slab itself. */
  private pits(w: World, c: number): [number, number][] {
    const y = w.groundY - 0.08, g = this.ground!, seeds = new Map<string, THREE.Vector3>(), done = new Set<string>(), out = new Map<string, [number, number]>(), o = new THREE.Vector3(), d = new THREE.Vector3();
    for (const b of w.blocks) {
      if ((b.kind !== "floor" && b.kind !== "concrete") || b.barrier || b.box.min.y > y - 0.2) continue;
      const P = b.geometry.getAttribute("position").array, N = b.geometry.getAttribute("normal").array, I = b.geometry.index!.array;
      for (let k = 0; k < I.length; k += 3) {
        const p = I[k]! * 3, q = I[k + 1]! * 3, s = I[k + 2]! * 3; if (N[p + 1]! < 0.9 || P[p + 1]! > y - 0.2 || P[p + 1]! < y - 6 || seeds.size > 24000) continue;
        const n = Math.min(300, Math.ceil(Math.max(Math.hypot(P[q]! - P[p]!, P[q + 2]! - P[p + 2]!), Math.hypot(P[s]! - P[p]!, P[s + 2]! - P[p + 2]!)) / 0.2));
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const a = (u + 0.33) / (n + 1), e = (v + 0.33) / (n + 1), x = P[p]! + (P[q]! - P[p]!) * a + (P[s]! - P[p]!) * e, z = P[p + 2]! + (P[q + 2]! - P[p + 2]!) * a + (P[s + 2]! - P[p + 2]!) * e, m = `${Math.floor(x * 4)}|${Math.floor(z * 4)}`; if (!seeds.has(m)) seeds.set(m, new THREE.Vector3(x, P[p + 1]!, z)); }
      }
    }
    // From the entrance outwards, for a second at the most: what matters is where the visit starts.
    const e = this.entry!.p, end = performance.now() + 1000, far = (s: THREE.Vector3) => (s.x - e.x) ** 2 + (s.z - e.z) ** 2;
    for (const s of [...seeds.values()].sort((a, b) => far(a) - far(b))) {
      if (performance.now() > end) break;
      const i0 = Math.floor(s.x / c), j0 = Math.floor(s.z / c); if (done.has(`${i0}|${j0}`)) continue; if (g.cast(o.set(s.x, s.y + 0.03, s.z), d.set(0, 1, 0), y + 0.7 - s.y)) continue; // covered: a pile cap, a footing
      const mine = new Map<string, [number, number]>([[`${i0}|${j0}`, [i0, j0]]]), line: [number, number][] = [[i0, j0]]; let closed = true;
      while (line.length) {
        const [i, j] = line.pop()!; if (mine.size > 2500 || Math.abs(i - i0) * c > 6 || Math.abs(j - j0) * c > 6) { closed = false; break; }
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const m = `${i + a}|${j + b}`; if (mine.has(m) || g.cast(o.set((i + 0.5) * c, y, (j + 0.5) * c), d.set(a, 0, b), c) || g.cast(o.set((i + a + 0.5) * c, y + 0.7, (j + b + 0.5) * c), d.set(0, -1, 0), 0.7)) continue; if (done.has(m)) { closed = false; line.length = 0; break; } /* the outside, already walked */ mine.set(m, [i + a, j + b]); line.push([i + a, j + b]); }
      }
      for (const m of mine.keys()) done.add(m); if (!closed || mine.size * c * c < 0.06) continue;
      const all = [...mine.values()], some = all.filter((_, k) => k % Math.ceil(all.length / 60) === 0), slab = some.filter(([i, j]) => g.cast(o.set((i + 0.5) * c, y, (j + 0.5) * c), d.set(0, -1, 0), 6.5)).length; if (slab < some.length * 0.85) continue; // bare earth between beams
      for (const [i, j] of all) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) out.set(`${i + a}|${j + b}`, [i + a, j + b]); // up to inside the walls
    }
    return [...out.values()];
  }
  /** Lawn around the building, with a hole where there is a basement or a terrain of its own. */
  private lawn(w: World) {
    // Earth under everything, seen only through the X-ray lens when it opens the ground floor.
    const e = w.box.getCenter(new THREE.Vector3()), soil = (this.soil = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7a6a58", roughness: 1 })));
    soil.position.set(e.x, Math.min(w.box.min.y, w.groundY - 1.4) - 0.3, e.z); soil.visible = false; this.scene.add(soil);
    if (w.blocks.some((b) => b.kind === "site")) return;
    // The lawn is left out exactly where there is a basement floor below, in squares of 50 cm.
    let C = 0.5; const c = w.box.getCenter(new THREE.Vector3()), R = 900, low = new Set<number>(), K = 65536, key = (i: number, j: number) => (i + 32768) * K + j + 32768; let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const b of w.blocks) {
      if (b.kind !== "floor" || b.box.min.y > w.groundY - 1.5) continue;
      const P = b.geometry.getAttribute("position").array, I = b.geometry.index!.array;
      for (let k = 0; k < I.length; k += 3) {
        const [p, q, r] = [I[k]! * 3, I[k + 1]! * 3, I[k + 2]! * 3]; if (Math.max(P[p + 1]!, P[q + 1]!, P[r + 1]!) > w.groundY - 1.5) continue;
        const n = Math.min(500, Math.ceil(Math.max(Math.hypot(P[q]! - P[p]!, P[q + 2]! - P[p + 2]!), Math.hypot(P[r]! - P[p]!, P[r + 2]! - P[p + 2]!), Math.hypot(P[r]! - P[q]!, P[r + 2]! - P[q + 2]!)) / (C * 0.7)) || 1);
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, t = v / n, i = Math.floor((P[p]! + (P[q]! - P[p]!) * s + (P[r]! - P[p]!) * t) / C), j = Math.floor((P[p + 2]! + (P[q + 2]! - P[p + 2]!) * s + (P[r + 2]! - P[p + 2]!) * t) / C); low.add(key(i, j)); if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
      }
    }
    // And over the pits of the lifts, to the centimetres: their walls stop the lawn. With a basement they are part of it.
    if (!low.size) { const pits = this.pits(w, 0.1); if (pits.length) C = 0.1; for (const [i, j] of pits) { low.add(key(i, j)); i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } }
    const pos: number[] = [], uv: number[] = [], quad = (x0: number, z0: number, x1: number, z1: number) => { for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]] as const) { pos.push(x, 0, z); uv.push(x, z); } };
    if (!low.size) quad(c.x - R, c.z - R, c.x + R, c.z + R);
    else {
      const [x0, x1, z0, z1] = [i0 * C, (i1 + 1) * C, j0 * C, (j1 + 1) * C]; quad(c.x - R, c.z - R, c.x + R, z0); quad(c.x - R, z1, c.x + R, c.z + R); quad(c.x - R, z0, x0, z1); quad(x1, z0, c.x + R, z1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (low.has(key(i, j))) continue; let e = i; while (e < i1 && !low.has(key(e + 1, j))) e++; quad(i * C, j * C, (e + 1) * C, (j + 1) * C); i = e; }
      soil.visible = true; this.pit = true; // an open pit shows earth, not sky
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, this.fin.ground); m.position.y = w.groundY - 0.08; m.receiveShadow = true;
    this.scene.add(m); this.grass = m;
    this.scene.fog = new THREE.Fog(0xcfdde8, 180, 850);
  }

  /** São Paulo stands in until somebody says where the building is. */
  private firstPlace(site: SiteHint): Pick<VisitUi, "sun" | "known" | "site" | "day"> {
    // 42.36 N, 71.06 W is Boston, what Revit writes when nobody set the location.
    const real = site.lat !== undefined && site.lon !== undefined && Math.hypot(site.lat - 42.36, site.lon + 71.06) > 0.4, hint: SiteHint = real ? site : { north: site.north };
    const sun: SunPlace = { name: real ? "Local informado no IFC" : "", lat: real ? site.lat! : -23.55, lon: real ? site.lon! : -46.63, tz: !real || (site.lat! > -34 && site.lat! < 6 && site.lon! > -54 && site.lon! < -34) /* eastern Brazil keeps Brasília time */ ? -3 : Math.round(site.lon! / 15), date: today(), north: site.north ?? 0 };
    return { sun, known: real, site: hint, day: this.dayOf(sun, 10) };
  }
  private dayOf(sun: SunPlace, hour: number) { const d = daylight(sun) ?? { rise: 0, set: 24 }, p = sunAt(sun, hour); return { rise: d.rise, set: d.set, alt: p.alt, az: p.az }; }
  /** Place, day or north changed. */
  sunPlace(p: Partial<SunPlace>, known = true) {
    const sun = { ...this.ui.sun, ...p }, d = daylight(sun), h = d ? Math.max(Math.ceil(d.rise * 4 + 0.6) / 4, Math.min(Math.floor(d.set * 4 - 0.6) / 4, this.ui.hour)) : this.ui.hour;
    this.set({ sun, known: this.ui.known || known, hour: h, day: this.dayOf(sun, h) }); this.setHour(h); if (p.north !== undefined && this.spotAt) { this.spotAt = { ...this.spotAt, north: sun.north }; this.city?.turn(sun.north); }
  }
  /** True north on the ground (scene x, z). */
  north() { return northVector(this.ui.sun.north); }

  private setHour(hour: number) {
    const [sx, sy, sz] = sunVector(this.ui.sun, hour), el = Math.asin(sy), low = Math.max(0, 1 - Math.max(el, 0) / 0.5);
    this.sunDir.set(sx, Math.max(sy, 0.02), sz).normalize();
    const u = this.sky.material.uniforms as Record<string, { value: unknown }>;
    (u["sunPosition"]!.value as THREE.Vector3).copy(this.sunDir);
    u["turbidity"]!.value = 3 + 4 * low; u["rayleigh"]!.value = 1 + 1.6 * low; u["mieCoefficient"]!.value = 0.004; u["mieDirectionalG"]!.value = 0.8;
    this.sun.color.setHSL(0.09 - 0.02 * low, 0.35 + 0.6 * low, 0.86 - 0.18 * low); this.sun.intensity = 3.4 - 1.2 * low;
    this.hemi.color.setHSL(0.1, 0.12 + 0.3 * low, 0.95); this.hemi.intensity = 0.75 - 0.25 * low;
    (this.scene.fog as THREE.Fog | null)?.color.setHSL(0.57 - 0.48 * low, 0.32, 0.86 - 0.12 * low);
    this.city?.day(new THREE.Color(1, 1 - 0.2 * low, 1 - 0.4 * low).multiplyScalar(1.3 - 0.45 * low)); // photographs taken near noon
    this.shadowAt.x = 1e9; this.envDue = performance.now() + (this.env ? 120 : 0); this.dirty = 3;
  }
  /** Soft light from all around: a neutral gradient by time of day, so white walls stay white. */
  private bakeEnv() {
    if (this.lostLight) { this.lostLight = false; this.pmrem = new THREE.PMREMGenerator(this.o.renderer); this.env = null; }
    const c = document.createElement("canvas"); c.width = 4; c.height = 128;
    const g = c.getContext("2d")!, gr = g.createLinearGradient(0, 0, 0, 128), low = Math.max(0, 1 - this.sunDir.y / 0.5);
    gr.addColorStop(0, low > 0.4 ? "#b9bccb" : "#d5dfe8"); gr.addColorStop(0.42, low > 0.4 ? "#f2cfa6" : "#fbfaf6"); gr.addColorStop(0.52, "#cfc6b8"); gr.addColorStop(1, "#8a8276");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })); s.add(ball);
    const old = this.env; this.env = this.pmrem.fromScene(s, 0.02); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.55 - 0.15 * low;
    ball.geometry.dispose(); ball.material.dispose(); t.dispose(); old?.dispose();
  }

  private effects() {
    const s = this.o.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.o.renderer, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const ao = (this.ao = new GTAOPass(this.scene, this.camera, s.x, s.y));
    ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.5, rings: 2, samples: 12 });
    // Storeys cut away while moving across the plan must not leave their contact shadows behind.
    // Some files draw their solids inside out: what is seen always faces the eye, or the room would count as buried and turn black.
    const facing = (ao as unknown as { normalMaterial: THREE.Material }).normalMaterial; facing.side = THREE.DoubleSide;
    facing.onBeforeCompile = (sh) => {
      sh.uniforms["uT"] = this.fin.lens.uT; sh.uniforms["uS"] = this.fin.lens.uS; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTop; varying vec3 vEye;").replace("#include <project_vertex>", "#include <project_vertex>\nvTop = (modelMatrix * vec4(transformed, 1.0)).xyz; vEye = mvPosition.xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying vec3 vTop; varying vec3 vEye; uniform float uT; uniform vec4 uS;\nvoid main() {\nif (vTop.y > uT || (dot(vTop.xz, uS.xz) > uS.w && vTop.y > uS.y)) discard;").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (dot(normal, vEye) > 0.0) normal = -normal;");
    };
    // Glass and sky must not darken what is behind them.
    const inner = ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
    inner._overrideVisibility = () => this.scene.traverseVisible((x) => { const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m && (m.transparent || x.userData["noAO"])) inner._visibilityCache.push(x); });
    const push = inner._overrideVisibility; inner._overrideVisibility = () => { push(); for (const x of inner._visibilityCache) x.visible = false; };
    // Contact shadows are a hint: whatever goes wrong in them, a surface keeps a good part of its light.
    const blend = (ao as unknown as { blendMaterial: THREE.ShaderMaterial }).blendMaterial; blend.fragmentShader = blend.fragmentShader.replace("texel.rgb, intensity", "max(texel.rgb, vec3(0.3)), intensity");
    this.composer.addPass(ao); this.composer.addPass(new OutputPass());
    this.w = 0; // sizes are set on the next frame
  }

  // ---- entrance ------------------------------------------------------------------------------------------------
  /** Main door: leads from open country into the bulkiest building (not an annex), preferably on the front, the side the view cube calls FRENTE. */
  private rivals: string[] = [];
  private findEntry(w: World): Entry {
    const g = this.ground!, dirs = Array.from({ length: 12 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 6), 0, Math.sin((i * Math.PI) / 6)));
    // On sloping land each building has its own ground: levels are measured from the terrain beside the door.
    const land = terrain(w), main = masses(w, w.groundY, land)[0] ?? null, body = main?.box ?? w.archBox;
    const openness = (p: THREE.Vector3) => { const e = p.clone().setY(p.y + 1.3); return dirs.filter((d) => !g.cast(e, d, 25)).length + (g.cast(e, UP, 60) ? 0 : 5); };
    const far = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.2618 + 0.05), 0, Math.sin(i * 0.2618 + 0.05))), views = (p: THREE.Vector3) => { const e = p.clone().setY(p.y + 1.5); return far.filter((d) => !g.cast(e, d, 80)).length; };
    // The facade that faces the front most squarely, for buildings turned in plan.
    const front = this.front(w);
    let best: (Entry & { s: number; grand: boolean }) | null = null, atMark = false;
    // Kept for the report: the other doors considered and why the likely ones were left out.
    const seen: { s: number; t: string }[] = [], label = (d: Door, face: number) => `${d.name.split(":")[0]!.trim().slice(0, 60)}${/:(\d{5,})/.exec(d.name) ? ` [${/:(\d{5,})/.exec(d.name)![1]}]` : ""}, nível ${(d.base - w.groundY).toFixed(2).replace(".", ",")}, ${d.width.toFixed(2).replace(".", ",")} m, ${face > 0.7 ? "frente" : face < -0.7 ? "fundos" : "lateral"}`;
    for (const d of w.doors) {
      if (d.flap) continue;
      const near = land && [2.5, -2.5].map((m) => Math.abs(d.base - land(d.center.x + d.normal.x * m, d.center.z + d.normal.z * m))), rise = near ? Math.min(...near) : Math.abs(d.base - w.groundY);
      if (rise > 4.5) continue;
      const side = (s: number, m: number) => { const p = d.center.clone().addScaledVector(d.normal, s * m).setY(d.base + 0.05); const y = g.height(p.x, p.y, p.z, 1.2); return y === null ? null : p.setY(y); };
      const a = side(1, 1.3), b = side(-1, 1.3);
      const no = (why: string, near: number) => { seen.push({ s: near - 100 + d.width, t: `${label(d, Math.abs(d.normal.dot(front)) > 0.7 ? d.normal.dot(front) * Math.sign(d.normal.dot(d.center.clone().sub(body.getCenter(new THREE.Vector3()))) || 1) : 0)}: ${why}` }); };
      if (!a || !b) { const o = a ?? b; if (o && openness(o) >= 5) no("sem piso de um dos lados", 5); continue; }
      const oa0 = openness(a), ob0 = openness(b); if (Math.max(oa0, ob0) < 3) continue; // indoors
      // Out of the building one sees far: from a courtyard nobody does, whatever sky there is above. Halls behind a glazed front see out too, but less.
      const fa = views(a), fb = views(b), country = Math.max(fa, fb) >= 4 && Math.abs(fa - fb) >= 3, oa = country ? fa : oa0, ob = country ? fb : ob0, sgn = oa > ob ? 1 : -1, inside = sgn > 0 ? b : a;
      if (Math.abs(oa - ob) < 3) { if (Math.max(oa, ob) >= 5) no("não dá para distinguir dentro de fora", 20); continue; }
      if (!g.free(inside.x, inside.y, inside.z)) { no("algo ocupa o lado de dentro", 30); continue; }
      if (!g.covered(inside)) { no("sem cobertura do lado de dentro", 10); continue; }
      if (main && !main.has(inside.x, inside.z)) { no("fora do bloco principal", 25); continue; } // an annex, a gatehouse, a bin store
      if (rise > 1.3 && side(sgn, 4) === null) { no("parece sacada", 8); continue; } // a balcony, not a way in
      const out = d.normal.clone().multiplyScalar(sgn), face = out.dot(front);
      let score = face * 16 + Math.min(Math.abs(oa - ob), 9) * 0.6 + (/principal|entrada|social|hall|portaria/i.test(d.name) ? 6 : 0) - (/servi[çc]o|t[ée]cnic|lixo|g[áa]s|dep[óo]sito|garag/i.test(d.name) ? 5 : 0) - (/corta.?fogo|antip[âa]nico|emerg[êe]ncia|\bpcf\b/i.test(d.name) ? 20 : 0) + (/elevador/i.test(d.name) ? 0 : /autom[áa]tic/i.test(d.name) ? 8 : /vidro|pivotante/i.test(d.name) ? 4 : 0) + Math.min(d.width, 4) * 2 + d.leaves.length - rise * 2 - (country ? 0 : 25) - (d.width < 1.4 && w.seats.some((s) => s.kind === "basin" && Math.abs(s.height - d.base) < 1.6 && Math.hypot(s.p.x - inside.x, s.p.z - inside.z) < 3) ? 14 : 0); // a washroom with a door to the yard
      // A cupboard or a meter room behind a narrow outer door: nothing further than 3 m to see from inside.
      const marked = w.marks.some((m) => Math.abs(m.y - d.base) < 1.6 && Math.hypot(m.x - d.center.x, m.z - d.center.z) < Math.max(2, d.width / 2 + 0.5)); if (marked) score += 60; // the survey mark was set at this door
      const eye = inside.clone().setY(inside.y + 1.3); if (d.width < 1.2 && dirs.every((q) => q.dot(out) > 0.3 || (g.cast(eye, q, 9)?.distance ?? 9) < 3)) score -= 8;
      seen.push({ s: score, t: `${label(d, face)}: ${score.toFixed(1).replace(".", ",")} pontos${country ? "" : ", dá para um pátio ou lugar fechado"}${marked ? ", junto ao marco de referência" : ""}` }); atMark ||= marked;
      if (!best || score > best.s) best = { s: score, p: inside, yaw: Math.atan2(out.x, out.z), door: d.center.clone(), out, body, walkIn: true, grand: d.width >= 1.4 || /principal|entrada|social|hall|portaria|autom[áa]tic|vidro|pivotante/i.test(d.name), note: `${d.name.trim()}, ${d.width.toFixed(2).replace(".", ",")} m, ${face > 0.7 ? "frente" : face < -0.7 ? "fundos" : "lateral"}` };
    }
    const names = new Map<string, number>(); for (const x of seen.sort((x, y) => y.s - x.s)) names.set(x.t, (names.get(x.t) ?? 0) + 1);
    this.rivals = [...names].slice(0, 12).map(([t, n]) => (n > 1 ? `${t} (${n} iguais)` : t));
    if (!atMark) { const m = this.markedWay(w, body, front, views); if (m) return m; }
    if (!best?.grand && main) { const hall = this.openHall(w, main, front, views); if (hall) return hall; } // nothing that looks like a main door: is there a way in without one?
    if (best) return best;
    // The main building shows no outer door: come up to its widest side, then appear inside.
    const c = body.getCenter(new THREE.Vector3()), size = body.getSize(new THREE.Vector3()), out = size.x > size.z ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const door = c.clone().addScaledVector(out, (size.x > size.z ? size.z : size.x) / 2), yaw = Math.atan2(out.x, out.z);
    for (const y of [land ? land(c.x, c.z) : w.groundY, ...w.storeys.map((s) => s.y)]) { const p = this.spot(c.x, y, c.z, main); if (p) return { p, yaw, door, out, body, walkIn: false }; }
    return { p: new THREE.Vector3(door.x, w.groundY, door.z).addScaledVector(out, 6), yaw, door, out, body, walkIn: false };
  }
  /** The survey mark stands under the edge of the building, where there is no door: people walk in there. */
  private markedWay(w: World, body: THREE.Box3, front: THREE.Vector3, views: (p: THREE.Vector3) => number): Entry | null {
    const g = this.ground!, side = new THREE.Vector3(-front.z, 0, front.x); let best: (Entry & { s: number }) | null = null;
    for (const m of w.marks) {
      const y = g.height(m.x, m.y + 0.3, m.z, 2); if (y === null || Math.abs(y - w.groundY) > 1.5) continue; const door = new THREE.Vector3(m.x, y, m.z), e = door.clone().setY(y + 1.4);
      for (const out of [front, front.clone().negate(), side, side.clone().negate()]) {
        let sky = 0; for (let k = 1; k <= 12 && !sky; k++) { const q = door.clone().addScaledVector(out, k), f = g.height(q.x, y + 0.05, q.z, 0.8); if (f === null) break; if (!g.covered(q.setY(f))) sky = k; }
        if (!sky || g.cast(e, out, sky + 3)) continue; const see = views(door.clone().addScaledVector(out, sky + 3)); if (see < 4) continue;
        let p: THREE.Vector3 | null = null;
        for (const n of [3.5, 4.5, 2.5, 5.5]) for (const u of [0, 0.8, -0.8, 1.6, -1.6]) { if (p) break; const q = door.clone().addScaledVector(out, -n).add(new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(u)), f = g.height(q.x, y + 0.05, q.z, 0.3); if (f !== null && Math.abs(f - y) < 0.12 && g.free(q.x, f, q.z, 0.4) && g.covered(q.setY(f))) p = q; }
        const s = see * 0.5 - sky + out.dot(front) * 8; if (p && (!best || s > best.s)) best = { s, p, yaw: Math.atan2(out.x, out.z), door, out, body, walkIn: true, note: "acesso aberto junto ao marco de referência do modelo" };
      }
    }
    return best;
  }
  /** Buildings entered through a wide covered hall, open to the air and with no door of its own. The rooms open to it. */
  private openHall(w: World, main: Mass, front: THREE.Vector3, views: (p: THREE.Vector3) => number): Entry | null {
    const g = this.ground!, b = main.box, side = new THREE.Vector3(-front.z, 0, front.x), levels = w.storeys.filter((s) => !s.roof && s.doors >= 3 && s.y > b.min.y - 1.5 && s.y < b.max.y);
    let best: (Entry & { s: number }) | null = null; const o = new THREE.Vector3();
    for (const s of levels) for (let x = b.min.x + 1; x < b.max.x; x += 2) for (let z = b.min.z + 1; z < b.max.z; z += 2) {
      if (!main.has(x, z)) continue; const y = g.height(x, s.y + 0.05, z, 0.3); if (y === null || Math.abs(y - s.y) > 0.2 || !g.covered(o.set(x, y, z))) continue;
      for (const [d, n] of [[front, side], [side, front]] as const) {
        const eye = new THREE.Vector3(x, s.y + 1.4, z), l = g.cast(eye, n, 14), r = l && g.cast(eye, n.clone().negate(), 14); if (!l || !r) continue;
        const width = l.distance + r.distance; if (width < 3.5 || width > 14 || Math.abs(l.normal.dot(n)) < 0.9 || Math.abs(r.normal.dot(n)) < 0.9) continue;
        const mid = new THREE.Vector3(x, s.y, z).addScaledVector(n, (l.distance - r.distance) / 2), e = mid.clone().setY(s.y + 1.4);
        // Walks out along the middle line both ways, until there is sky above.
        const reach = (sg: number) => { const h = g.cast(e, d.clone().multiplyScalar(sg), 45)?.distance ?? 45; for (let k = 1; k < h - 1.5; k++) { const q = mid.clone().addScaledVector(d, sg * k), f = g.height(q.x, s.y + 0.05, q.z, 0.8); if (f === null) return null; if (!g.covered(q.setY(f))) return k; } return null; };
        const A = reach(1), B = reach(-1); if (A === null && B === null) continue;
        const wall = (sg: number) => Math.min(45, g.cast(e, d.clone().multiplyScalar(sg), 45)?.distance ?? 45), long = (A ?? wall(1)) + (B ?? wall(-1)); if (long < Math.max(8, width)) continue; // a porch
        for (const [sg, k] of [[1, A], [-1, B]] as const) {
          if (k === null) continue; const out = d.clone().multiplyScalar(sg), door = mid.clone().addScaledVector(out, k), see = views(door.clone().addScaledVector(out, 4)); if (see < 4) continue;
          const rooms = w.doors.filter((q) => { if (q.flap || Math.abs(q.base - s.y) > 0.5) return false; const v = q.center.clone().sub(door), t = -v.dot(out); return t > 0 && t < long && Math.abs(v.dot(n)) < width / 2 + 1; }).length; if (rooms < 2) continue;
          const score = Math.min(width, 8) * 1.5 + Math.min(long, 25) * 0.6 + rooms * 1.5 + see * 0.5 + out.dot(front) * 10; if (best && score <= best.s) continue;
          let p: THREE.Vector3 | null = null; for (const m of [3.5, 4.5, 2.5, 5.5]) for (const u of [0, 0.8, -0.8, 1.6, -1.6]) { if (p) break; const q = door.clone().addScaledVector(out, -m).addScaledVector(n, u), f = g.height(q.x, s.y + 0.05, q.z, 0.3); if (f !== null && Math.abs(f - y) < 0.12 && g.free(q.x, f, q.z, 0.4)) p = q.setY(f); }
          if (p) best = { s: score, p, yaw: Math.atan2(out.x, out.z), door, out, body: b, walkIn: true, note: `hall aberto, sem porta, ${width.toFixed(1).replace(".", ",")} m de largura, ${rooms} portas dão para ele` };
        }
      }
    }
    return best;
  }
  private front(w: World) { let r = new THREE.Vector3(0, 0, 1), f = -1; for (let k = 0; k < 4; k++) { const a = w.bearing + (k * Math.PI) / 2, v = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); if (v.z > f) { f = v.z; r = v; } } return r; }

  // ---- map -----------------------------------------------------------------------------------------------------
  private readonly plans = new Map<number, Promise<FloorPlan | null>>();
  /** Where the visitor is, for the marker on the map. */
  where() { const p = this.hop?.now ?? (this.flight || this.orbit ? this.camera.position : this.head); return { x: p.x, z: p.z, yaw: this.yaw }; }
  floorPlan(i: number): Promise<FloorPlan | null> {
    const w = this.world, s = w?.storeys[i]; if (!w || !s) return Promise.resolve(null);
    let p = this.plans.get(i); if (!p) { this.plans.set(i, (p = drawFloor(w, i, s.name, s.y, this.front(w), () => !this.dead))); void p.then((q) => { if (q && this.world === w) this.drawn.set(i, q); }); }
    return p;
  }
  /** Free floor at a point of a storey, or very near it. */
  private landing(x: number, z: number, y: number, reach: number): THREE.Vector3 | null {
    const g = this.ground!;
    for (let r = 0; r <= reach; r += 0.3) for (let k = 0, n = r ? Math.round(r * 14) : 1; k < n; k++) {
      const px = x + Math.cos((k / n) * 6.2832) * r, pz = z + Math.sin((k / n) * 6.2832) * r, h = g.height(px, y + 0.25, pz, 0.9);
      if (h !== null && g.free(px, h, pz)) return new THREE.Vector3(px, h, pz);
    }
    return null;
  }
  /** Level of the plan at a place: other buildings of the model stand on their own. */
  private readonly drawn = new Map<number, FloorPlan>(); private planLevel(x: number, z: number, storey: number) { return this.drawn.get(storey)?.floor.at(x, z) ?? this.world!.storeys[storey]!.y; }
  canLand(x: number, z: number, storey: number) { const s = this.world?.storeys[storey]; return !!s && !!this.landing(x, z, this.planLevel(x, z, storey), 0.6); }
  /** Puts the visitor down somewhere else on the map. */
  async dropAt(x: number, z: number, storey: number): Promise<boolean> {
    if (this.ride) return false; if (this.hop) return true; // one move at a time
    const s = this.world?.storeys[storey], p = s && (this.landing(x, z, this.planLevel(x, z, storey), 1.8) ?? this.landing(x, z, s.y, 1.8));
    if (!p || this.ui.mode === "follow") return false;
    this.stopTour(); this.flight = null; this.move = null; this.lane = null;
    if (this.ui.mode !== "walk") this.set({ mode: "walk" });
    const d = Math.hypot(p.x - this.feet.x, p.z - this.feet.z);
    if (d < 1.5) { this.move = { t: 0, dur: 0.6, from: this.feet.clone(), to: p }; return true; }
    this.startHop(p, d);
    return true;
  }
  // Moving across the plan: rises until the storey is seen from above without its roof, crosses to the new place and comes down.
  private hop: { t: number; dur: number; rise: number; go: number; from: number; turn: number; a: THREE.Vector3; b: THREE.Vector3; h: number; yaw: number; now: THREE.Vector3; signs: THREE.Group } | null = null;
  private startHop(b: THREE.Vector3, d: number) {
    this.crowd?.expect(b);
    const a = this.feet.clone(), signs = new THREE.Group(), flat = (c: string, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.28, d).rotateX(-Math.PI / 2), flat("#e8590c", 0.95)); line.position.copy(a).add(b).multiplyScalar(0.5); line.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    const from = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32).rotateX(-Math.PI / 2), flat("#e8590c", 1)); from.position.copy(a);
    const to = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.1, 40).rotateX(-Math.PI / 2), flat("#e8590c", 1)); to.position.copy(b);
    const c = document.createElement("canvas"); c.width = 128; c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#d94800"; g.strokeStyle = "#fff"; g.lineWidth = 12; g.lineJoin = "round";
    g.beginPath(); g.moveTo(44, 244); g.lineTo(40, 168); g.quadraticCurveTo(14, 160, 18, 118); g.quadraticCurveTo(22, 88, 64, 88); g.quadraticCurveTo(106, 88, 110, 118); g.quadraticCurveTo(114, 160, 88, 168); g.lineTo(84, 244); g.closePath(); g.stroke(); g.fill(); g.beginPath(); g.arc(64, 44, 32, 0, 7); g.stroke(); g.fill();
    const man = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, toneMapped: false })); man.center.set(0.5, 0); man.scale.set(1.5, 3, 1); man.position.copy(b);
    signs.add(line, from, to, man); signs.children.forEach((x, i) => { x.renderOrder = 20 + i; x.position.y += 0.06; x.userData["noAO"] = true; }); this.scene.add(signs);
    this.speed.set(0, 0); this.lane = null; this.thinAt.x = 1e9;
    // Rises turning until the view stands like the map (front of the building at the bottom); only then does it travel.
    const f = this.front(this.world!), turn = wrap(Math.atan2(f.x, f.z) - this.yaw), rise = 1.6 + (Math.abs(turn) / Math.PI) * 1.2, go = Math.min(4, 1.8 + d / 25);
    this.hop = { t: 0, dur: rise + go + 1, rise, go, a, b, h: Math.min(80, Math.max(22, 18 + d * 0.65)), yaw: this.yaw, from: this.yaw, turn, now: a.clone(), signs };
  }
  private hopping(dt: number) {
    if (this.avatar) this.avatar.root.visible = false; this.arm = 0;
    const q = this.hop!; q.t += dt; const k = Math.min(q.t / q.dur, 1), c01 = (v: number) => Math.max(0, Math.min(1, v)), up = ease(c01(q.t / q.rise)) * ease(c01((q.dur - q.t) / 1.6)), s = ease(c01((q.t - q.rise) / q.go)), pitch = -1.12 * Math.min(1, up * 1.9); // looks down early and straightens late
    q.yaw = q.from + q.turn * ease(c01((q.t / q.rise - 0.12) / 0.88)); this.yaw = this.wantYaw = q.yaw;
    q.now.lerpVectors(q.a, q.b, s);
    const back = (q.h * up) / Math.tan(1.12) * up; // stays behind the point it looks at
    this.camera.position.set(q.now.x + Math.sin(q.yaw) * back, q.now.y + EYE + q.h * up, q.now.z + Math.cos(q.yaw) * back); this.camera.rotation.set(pitch, q.yaw, 0); this.pitch = pitch;
    const open = Math.min(c01(k / 0.14), c01((1 - k) / 0.14)); this.fin.lens.uT.value = open > 0 ? Math.max(q.now.y, Math.min(q.a.y, q.b.y)) + 4 - 1.8 * open : 1e9;
    const big = Math.max(1, (q.h * up) / 13), [line, from, to, man] = q.signs.children; // same size to the eye from any height
    line!.scale.x = big; from!.scale.setScalar(big); to!.scale.setScalar(big); man!.scale.set(1.5 * big, 3 * big, 1);
    for (const x of q.signs.children) x.visible = k < 0.9; this.dirty = 3;
    if (k >= 1) this.landHop();
  }
  private landHop() {
    const q = this.hop; if (!q) return; this.hop = null; this.fin.lens.uT.value = 1e9;
    this.scene.remove(q.signs); q.signs.traverse((x) => { const m = x as THREE.Mesh; if (!(x instanceof THREE.Sprite)) m.geometry?.dispose(); const t = m.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined; t?.map?.dispose(); t?.dispose(); });
    this.stand(q.b, q.yaw); this.thinAt.x = 1e9; this.indoorAt.x = 1e9;
  }
  /** The way being covered, for the map. */
  trail() { return this.hop ? { from: this.hop.a, to: this.hop.b } : null; }
  /** Storey the visitor is on now. */
  private onStorey() { const l = this.world!.storeys; let k = 0; for (let i = 0; i < l.length; i++) if (l[i]!.y <= this.feet.y + 0.9) k = i; if (l.length && k !== this.ui.storey) this.set({ storey: k }); }

  /** Nearest free floor to a point, in growing circles. */
  private spot(x: number, y: number, z: number, only: Mass | null = null, roof = false): THREE.Vector3 | null {
    const g = this.ground!, b = this.world!.archBox;
    for (let r = 0; r < 25; r += 0.8) for (let k = 0, n = Math.max(1, Math.round(r * 5)); k < n; k++) {
      const px = x + Math.cos((k / n) * 6.283) * r, pz = z + Math.sin((k / n) * 6.283) * r;
      if (px < b.min.x || px > b.max.x || pz < b.min.z || pz > b.max.z) continue;
      if (only && !only.has(px, pz)) continue;
      const h = g.height(px, y + 0.1, pz, 0.5);
      if (h !== null && g.free(px, h, pz, 0.35) && g.covered(new THREE.Vector3(px, h, pz)) !== roof) return new THREE.Vector3(px, h, pz);
    }
    return null;
  }

  /** Opening shot: around the main building, down to the door and in, always above the terrain and over whatever is in the way. */
  enter() {
    const w = this.world, e = this.entry; if (!w || !e) return;
    const c = e.body.getCenter(new THREE.Vector3()), size = e.body.getSize(new THREE.Vector3()), R = Math.hypot(size.x, size.z) / 2, H = size.y, base = e.p.y;
    const a1 = Math.atan2(e.out.z, e.out.x), at = (a: number, r: number, y: number) => new THREE.Vector3(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r);
    const eye = e.p.clone().setY(base + EYE), door = e.door.clone().setY(base + EYE), mid = c.clone().setY(base + H * 0.4);
    // Canopy over the entrance: the camera comes down before it and walks in underneath.
    let cover = 0; for (let d = 0.8; d < 30; d += 0.7) if (this.ground!.cast(door.clone().addScaledVector(e.out, d), UP, 12)) cover = d + 0.7; else if (d > cover + 2) break;
    const far = door.clone().addScaledVector(e.out, Math.max(14, R * 0.9, cover + 11)).setY(base + Math.max(4.5, H * 0.45)), front = door.clone().addScaledVector(e.out, Math.max(5, cover + 3.5)).setY(base + EYE + 0.4);
    const last = e.walkIn ? [front, ...(cover > 3 ? [door.clone().addScaledVector(e.out, cover * 0.6)] : []), door.clone().addScaledVector(e.out, 1.2), eye] : [front.clone().addScaledVector(e.out, 2)];
    const raw = new THREE.CatmullRomCurve3([at(a1 - 2.1, R * 2 + 10, base + H + R * 0.9), at(a1 - 1.2, R * 1.8 + 9, base + H * 0.9 + 6), far, ...last], false, "centripetal");
    const N = 72, pts = Array.from({ length: N + 1 }, (_, i) => raw.getPoint(i / N)), away = pts.map((p) => Math.hypot(p.x - door.x, p.z - door.z));
    // Lowest height allowed at each point: far away, over roofs and trees; close to the door, over the ground only (there may be a canopy).
    const floor = pts.map((p, i) => { const near = away[i]! < cover + 7, h = this.ground!.cast(new THREE.Vector3(p.x, near ? base + 2 : w.box.max.y + 50, p.z), DOWN, 500); return away[i]! < 2.6 ? -Infinity : Math.max(h ? h.point.y : -Infinity, near ? -Infinity : this.city?.top(p.x, p.z) ?? -Infinity, w.groundY) + (near ? 1.5 : 3); });
    const need = pts.map((p, i) => Math.max(p.y, ...floor.slice(Math.max(0, i - 4), i + 5)));
    pts.forEach((p, i) => { if (away[i]! < 2.6) return; let s = 0, n = 0; for (let k = -4; k <= 4; k++) { const y = need[i + k]; if (y !== undefined) { const g = Math.exp(-k * k / 8); s += y * g; n += g; } } p.y = Math.max(s / n, floor[i]!); if (away[i]! < cover + 1.5) p.y = Math.min(p.y, base + EYE + 0.45); });
    const ahead = eye.clone().addScaledVector(e.out, -6);
    const look = new THREE.CatmullRomCurve3(e.walkIn ? [mid, mid, door, door.clone().addScaledVector(e.out, -2), ahead, ahead] : [mid, mid, door, door], false, "centripetal");
    this.stopTour(); this.move = null;
    this.flight = { t: 0, dur: Math.min(13, 9 + R / 25), path: new THREE.CatmullRomCurve3(pts), look, end: e.p.clone(), yaw: e.yaw, walkIn: e.walkIn };
    this.set({ mode: "enter" });
  }
  skip() { if (this.ui.city.wait) { this.set({ city: { ...this.ui.city, wait: false } }); return; } const f = this.flight; if (!f) return; this.flight = null; this.stand(f.end, f.yaw); this.set({ mode: "walk" }); }
  private stand(p: THREE.Vector3, yaw = this.yaw, pitch = 0) { if (this.sit) this.unseat(); this.feet.copy(p); this.eyeY = p.y + EYE; this.yaw = this.wantYaw = yaw; this.pitch = this.wantPitch = pitch; this.speed.set(0, 0); this.head.set(p.x, this.eyeY, p.z); this.arm = 0; this.lane = null; this.laneAt.x = 1e9; this.dirty = 3; }

  // ---- commands ------------------------------------------------------------------------------------------------
  hour(h: number) { this.set({ hour: h, day: this.dayOf(this.ui.sun, h) }); this.setHour(h); }
  xray(on: boolean, /** by the guided tour, which also puts it back */ self = false) { if (this.orbit) this.grounded(); if (this.ride) return;
    if (!self && this.tour) this.tour.x = 0;
    this.set({ xray: on }); const g = this.ground; if (!g) return;
    g.furniture(!on); g.ghost = on; this.lane = null;
    if (!on && this.ui.mode === "walk" && !this.flight && !this.hop && !g.free(this.feet.x, this.feet.y, this.feet.z)) { const p = this.landing(this.feet.x, this.feet.z, this.feet.y, 3) ?? this.spot(this.feet.x, this.feet.y, this.feet.z); if (p) { this.move = null; this.stand(p, this.yaw, this.pitch); } } // was standing where a wall or a sofa comes back
  }
  private readonly sewing: Partial<Record<Slot, string | null>> = {};
  /** A photographed texture on one kind of element; null goes back to the drawn finish. False: it did not load. */
  async wear(s: Slot, id: string | null): Promise<boolean> {
    this.sewing[s] = id; if (!id) { this.fin.wear(s, null); const { [s]: _, ...rest } = this.ui.skin; this.set({ skin: rest, dressing: null }); delete this.sewing[s]; return true; }
    this.set({ dressing: id }); const k = await skinOf(id), c = k ? await weave(k).catch(() => null) : null;
    if (this.dead || this.sewing[s] !== id) { c?.map.dispose(); c?.normal?.dispose(); return true; } delete this.sewing[s];
    if (!c) { this.set({ dressing: null }); return false; } this.fin.wear(s, c); this.set({ skin: { ...this.ui.skin, [s]: id }, dressing: null }); return true;
  }
  /** One of the drawn finishes was chosen: the photographed one leaves. */
  private bare(s: Slot) { delete this.sewing[s]; if (this.ui.skin[s]) { this.fin.wear(s, null); const { [s]: _, ...rest } = this.ui.skin; this.ui = { ...this.ui, skin: rest }; } }
  concrete(c: ConcreteFinish) { this.bare("concrete"); this.fin.structure(c, this.ui.steel); this.set({ concrete: c }); }
  steel(c: SteelFinish) { this.bare("steel"); this.fin.structure(this.ui.concrete, c); this.set({ steel: c }); }
  palette(p: PaletteName) { for (const b of this.world?.blocks ?? []) if (b.kind === "concrete" || b.kind === "steel") repaint(b.geometry, p); this.set({ palette: p }); }
  /** From the menu: the drawn finish of one element. */
  paint(s: "floor" | "wall" | "ceiling" | "door", k: string) { this.bare(s); if (s === "door") this.leaf(k as DoorFinish); else this.finish(s === "floor" ? (k as FloorFinish) : this.ui.floor, s === "wall" ? (k as WallFinish) : this.ui.wall, s === "ceiling" ? (k as CeilingFinish) : this.ui.ceiling); }
  finish(floor: FloorFinish, wall: WallFinish, ceiling: CeilingFinish = this.ui.ceiling) { this.fin.set(floor, wall, ceiling); this.set({ floor, wall, ceiling }); this.dirty = 3; }
  leaf(door: DoorFinish) { this.fin.setDoor(door); this.set({ leaf: door }); }
  /** The finishes in use now. */
  looks(): Look { const u = this.ui; return { floor: u.floor, wall: u.wall, ceiling: u.ceiling, door: u.leaf, concrete: u.concrete, steel: u.steel, palette: u.palette, vivid: u.vivid, skin: { ...u.skin } }; }
  private lookKey(l: Look) { return JSON.stringify([l.floor, l.wall, l.ceiling, l.door, l.concrete, l.steel, l.palette, l.vivid, Object.entries(l.skin).filter(([, x]) => x).sort()]); }
  private still = false;
  /** Puts on the finishes of each of these moments, one after the other, and then the ones of now again. The screen stays as it is meanwhile. */
  private async dressed(l: Look[], each: (k: number, names: ReturnType<Finishes["names"]>) => Promise<void>): Promise<void> {
    if (!l.length) return; const f = this.fin, B = this.world!.blocks; let on = this.looks(); this.still = true;
    const put = async (to: Look) => {
      for (const s of new Set([...Object.keys(on.skin), ...Object.keys(to.skin)]) as Set<Slot>) { const id = to.skin[s]; if (id === on.skin[s]) continue; const k = id ? await skinOf(id) : undefined; f.wear(s, k ? await weave(k).catch(() => null) : null); }
      f.set(to.floor, to.wall, to.ceiling); f.setDoor(to.door); f.structure(to.concrete, to.steel);
      if (to.palette !== on.palette) for (const b of B) if (b.kind === "concrete" || b.kind === "steel") repaint(b.geometry, to.palette);
      if (to.vivid !== on.vivid) { f.vivid(to.vivid); for (const b of B) if (b.kind === "mep") b.geometry.setAttribute("color", b.geometry.userData[to.vivid ? "vivid" : "natural"] as THREE.BufferAttribute); } on = to;
    };
    try { for (const [k, to] of l.entries()) { await put(to); await each(k, f.names()); } } finally { await put(this.looks()); this.still = false; this.dirty = 3; }
  }
  /** Where the leaves of the doors were, in the scene, when a view was kept; null = out of the picture. Shutters change their shape instead. */
  private doorsAt(m: Moment): Map<THREE.Object3D, { at: THREE.Matrix4 | null; open: number }> {
    const D = this.world!.doors, was = D.map((x) => [x.open, x.side] as const), then = new Map((m.doors ?? D.flatMap((x, i): [number, number, number][] => (x.open > 0 ? [[i, x.open, x.side]] : []))).map(([i, o, s]) => [i, [o, s] as const])), out = new Map<THREE.Object3D, { at: THREE.Matrix4 | null; open: number }>();
    D.forEach((x, i) => { const [o, s] = then.get(i) ?? [0, x.side]; if (o !== x.open || s !== x.side) { x.open = o; x.side = s; this.swing(x); } for (const l of x.leaves) { l.group.updateMatrixWorld(true); out.set(l.group, { at: l.whole && o > 0.5 ? null : l.group.matrixWorld.clone(), open: l.roll ? o : 0 }); } });
    m.shapes = new Map(); D.forEach((x, i) => { if (x.leaves.some((l) => l.roll) && x.open !== was[i]![0]) for (const l of x.leaves) l.group.traverse((q) => { const g = (q as THREE.Mesh).geometry; if (g) m.shapes!.set(q, (g.getAttribute("position").array as Float32Array).slice()); }); });
    D.forEach((x, i) => { const [o, s] = was[i]!; if (o !== x.open || s !== x.side) { x.open = o; x.side = s; this.swing(x); } for (const l of x.leaves) l.group.updateMatrixWorld(true); }); return out;
  }
  private crowd: Crowd | null = null; private crowdAt = 0; private shove = 0;
  /** How many people live in the building. False when they could not be loaded. */
  /** What another engine needs to draw this visit: the building as it stands now, the sun and the visitor. */
  sceneParts(): SceneParts { const w = this.world!; return { root: w.root, skip: new Set(w.blocks.filter((b) => b.barrier).map((b) => b.mesh)), feet: this.feet.clone(), yaw: this.yaw, sun: this.sunDir.clone(), night: this.sunDir.y < 0.03 }; }
  async photoParts(/** the place on Earth goes along */ local = true, /** the buildings around it too */ around = true, /** photographed in the visit, where the lawn is always in sight */ here = false): Promise<PhotoParts> { const near = around ? await this.city?.neighbours() : null, n = this.fin.names(); n.kinds.set(NEIGHBOURS, "vizinhos"); const spot = !local ? null : this.o.map || (this.city && this.city.mode !== "none") ? this.spotAt : null; // coordinates written in the IFC alone are often those of the template
    return { ...this.sceneParts(), ...n, leaves: this.world!.doors.flatMap((x) => x.leaves.map((q) => q.group)), doorsAt: (m) => this.doorsAt(m), lookKey: (m) => this.lookKey(m.look ?? this.looks()), dressed: (l, f) => this.dressed(l, f), where: spot ? (m) => onEarth(spot, this.o.origin, m.p, m.yaw) : undefined, storeyOf: (m) => { const k = this.cutOf(m).floor; if (k >= 0) return plain(this.world!.storeys[k]!.name); const f = this.floorOf(m); return f.inside && !m.cut ? f.name : null; }, bearing: this.world!.bearing, more: [...(near ? [near] : []), ...(this.grass && (here || this.world!.blocks.some((b) => b.kind === "wall" || b.kind === "site")) ? [this.grass] : [])] }; } // photographed in the merger, a structure by itself stands on a plain floor, with its foundations in sight
  /** Views chosen in the merger, as moments to photograph. */
  framed(l: PhotoView[]): Moment[] {
    const o = this.o.origin; return l.map((v, i) => { const p = new THREE.Vector3(...v.p).add(o), d = new THREE.Vector3(...v.alvo).add(o).sub(p).normalize(), b = v.corte;
      return { id: i, mine: true, chosen: true, score: 0, p, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(Math.max(-1, Math.min(1, d.y))), fov: v.campo, aspect: v.quadro ?? 16 / 9, look: this.looks(), ...(v.notas?.length ? { notes: v.notas, high: v.alto ?? 800 } : {}), sun: this.sunDir.clone(), people: [], screens: this.screens?.now(p) ?? [], thumb: "", ...(v.foto ? { shot: Promise.resolve(v.foto) } : {}), ...(b ? { cut: { min: [b.min[0] + o.x, b.min[2] + o.y, o.z - b.max[1]], max: [b.max[0] + o.x, b.max[2] + o.y, o.z - b.min[1]], ...(b.faces ? { faces: b.faces.map(([x, y, z, d]): [number, number, number, number] => [x, z, -y, d - x * o.x - z * o.y + y * o.z]) } : {}) } } : {}) }; });
  }
  /** The same view, seen by several people of one link, is calculated once: what tells it apart, and the finishes in use. */
  async sameViews(l: Moment[]): Promise<{ grupo: string; det: ViewKey[] }> {
    const o = this.o.origin, r = (n: number) => Math.round(n * 1000) / 1000, look = [5, !!this.city && this.city.mode !== "none", this.world!.original, this.o.sources.map((s) => [s.name ?? "", s.meta.length, s.hidden.size, [...s.hidden].reduce((a, b) => a + b, 0)].join()).sort()]; // the same models and elements
    const sum = async (x: unknown) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x))))].map((b) => b.toString(16).padStart(2, "0")).join(""), grupo = await sum(look);
    // Finishes, doors standing open near by and whether there are people: as they were when each view was kept.
    const state = await Promise.all(l.map(async (m) => (await sum([m.look && this.lookKey(m.look), (m.doors ?? []).filter(([i, k]) => k > 0.3 && this.world!.doors[i]!.center.distanceTo(m.p) < 14).map(([i, , side]) => [i, side]), m.people.length > (m.me ? 1 : 0), m.cut?.faces?.map((x) => x.map((y) => Math.round(y * 100))) ?? 0])).slice(0, 10)));
    // The format of the screen tells views apart; nobody else has the visitor's own person in the picture.
    const frame = (m: Moment, i: number) => { const q = m.mine ? 50 : 8, f = Math.round(Math.log(m.aspect) * q); return `|a${state[i]}${m.xray ? `|x${Math.round(m.xray.r * 5)}` : ""}${f === Math.round(Math.log(16 / 9) * q) ? "" : `|q${f}`}${m.me ? `|${crypto.randomUUID().slice(0, 13)}` : ""}`; };
    return { grupo, det: l.map((m, i) => ({ p: [r(m.p.x - o.x), r(m.p.y - o.y), r(m.p.z - o.z)], giro: r(m.yaw), olhar: r(m.pitch), campo: r(m.fov), sol: [r(m.sun.x), r(m.sun.y), r(m.sun.z)], corte: (m.cut ? JSON.stringify([m.cut.min, m.cut.max].map((c) => [c[0] - o.x, c[1] - o.y, c[2] - o.z].map((x) => (Math.abs(x) > 9e4 ? 9e4 : Math.round(x * 100) / 100)))) : "") + frame(m, i), mao: m.mine })) };
  }
  /** Where a view was taken: inside the building or not, and the storey (outside, the one at the ground). */
  private floorOf(m: Moment): { inside: boolean; at: number; name: string } {
    const w = this.world!, S = w.storeys, g = this.ground!, h = g.height(m.p.x, m.p.y - 1, m.p.z, 3), inside = h !== null && g.covered(new THREE.Vector3(m.p.x, h, m.p.z)), y = inside ? h! : w.groundY;
    const at = S.length ? S.reduce((b, x, i) => (Math.abs(x.y - y) < Math.abs(S[b]!.y - y) ? i : b), 0) : -1; return { inside: inside && at >= 0, at, name: at >= 0 ? plain(S[at]!.name) : "" };
  }
  /** What the section box of a view cuts: the storey in sight from above, and the upright sides that go through the building. */
  private cutOf(m: Moment): { floor: number; lines: (y: number) => CutLine[] } {
    const c = m.cut, B = this.world!.box, S = this.world!.storeys; if (!c) return { floor: -1, lines: () => [] };
    const F = c.faces ?? ([0, 1, 2] as const).flatMap((k): [number, number, number, number][] => { const n = (s: number): [number, number, number] => [k === 0 ? s : 0, k === 1 ? s : 0, k === 2 ? s : 0]; return [[...n(1), -c.min[k]], [...n(-1), c.max[k]]]; }), mid = B.getCenter(new THREE.Vector3());
    const tops = F.filter((f) => f[1] < -0.7).map((f) => (f[3] + f[0] * mid.x + f[2] * mid.z) / -f[1]), top = Math.min(...tops); let floor = -1; if (top < B.max.y - 0.3) S.forEach((s, i) => { if (s.y <= top - 0.4 && (floor < 0 || s.y > S[floor]!.y)) floor = i; });
    return { floor, lines: (y) => F.filter((f) => Math.abs(f[1]) <= 0.7).map((f): CutLine => [f[0], f[2], f[3] + f[1] * (y + 1.2)]).filter(([a, b, d]) => [B.min.x, B.max.x].some((x) => [B.min.z, B.max.z].some((z) => a * x + b * z + d < -0.3))) };
  }
  /** What was asked to be written on these views, drawn over nothing. */
  /** Called when the models are about to change, with the visit still as it was: the pictures kept so far are packed (usePhotos.ts). */
  beforeModels: (() => Promise<void>) | null = null;
  /** All that may be written on these views, worked out now, for when what to write is chosen after the models changed. */
  async captionLater(l: Moment[]): Promise<Frozen["legenda"]> {
    const w = this.world!, credit = (await this.city?.neighbours()) ? "Prédios vizinhos © colaboradores do OpenStreetMap" : "", all = new Map<number, { c: Omit<Caption, "name" | "notes">; notes: Blob | null }>();
    for (const m of l) {
      const { inside, at: here, name: floor } = this.floorOf(m), cut = this.cutOf(m), at = cut.floor >= 0 ? cut.floor : here, [W, H] = captionSize(m.aspect), paper = m.notes?.length ? await this.notes.paint(m.notes, m, m.high ?? 800, W, H) : null;
      all.set(m.id, { notes: paper ? await new Promise<Blob | null>((ok) => paper.toBlob(ok, "image/png")) : null, c: { credit: m.cut ? "" : credit, storey: inside && !m.cut ? floor : null, cuts: at >= 0 ? cut.lines(w.storeys[at]!.y) : [], planOf: cut.floor >= 0 ? plain(w.storeys[cut.floor]!.name) : null, plan: at >= 0 ? await this.floorPlan(at) : null, at: { x: m.p.x, z: m.p.z, yaw: m.yaw, pitch: m.pitch, fov: m.fov, aspect: m.aspect } } });
    }
    return async (id, o, name) => { const x = all.get(id); if (!x) return null; const notes = o.notas && x.notes ? await createImageBitmap(x.notes) : null, b = await drawCaption({ ...x.c, name, notes }, o); notes?.close(); return b; };
  }
  async captions(l: Moment[], o: Extras | undefined, name: string): Promise<(Blob | null)[]> {
    const w = this.world; const credit = (await this.city?.neighbours()) ? "Prédios vizinhos © colaboradores do OpenStreetMap" : ""; o ??= { nome: false, mapa: false, pavimento: false }; if (!w || !this.ground || !(o.nome || o.mapa || o.pavimento || o.notas || credit)) return []; const out: (Blob | null)[] = [];
    for (const m of l) {
      const { inside, at: here, name: floor } = this.floorOf(m), cut = this.cutOf(m), at = cut.floor >= 0 ? cut.floor : here;
      const [W, H] = captionSize(m.aspect), notes = o.notas && m.notes?.length ? await this.notes.paint(m.notes, m, m.high ?? 800, W, H) : null;
      out.push(await drawCaption({ name, notes, credit: m.cut ? "" : credit, storey: inside && !m.cut ? floor : null, cuts: at >= 0 ? cut.lines(w.storeys[at]!.y) : [], planOf: cut.floor >= 0 ? plain(w.storeys[cut.floor]!.name) : null, plan: o.mapa && at >= 0 ? await this.floorPlan(at) : null, at: { x: m.p.x, z: m.p.z, yaw: m.yaw, pitch: m.pitch, fov: m.fov, aspect: m.aspect } }, o));
    }
    return out;
  }
  /** Views worth a photograph, kept by themselves during the visit. */
  readonly moments = new Moments(); private aim1 = false; private aim2 = false;
  /** Keeps the view of now too. */
  keepView() { this.aim1 = true; this.dirty = 3; }
  private album(now: number) {
    const walking = this.ui.phase === "ready" && !this.airborne && !this.ride && !(this.remote && (this.remote.ride || this.remote.top !== undefined)) && this.xk === (this.ui.xray ? 1 : 0), hand = this.aim1, tour = !hand && this.aim2 && !!this.orbit; this.aim2 = false; if (!this.ground || (!hand && !tour && (!walking || this.sit || !["walk", "tour", "follow"].includes(this.ui.mode)))) return;
    // Google's city is on the screen only: the picture that is kept is drawn again without it, and the screen put back at once.
    const el = this.o.renderer.domElement, draw = () => { if (this.composer && this.ao) this.composer.render(0); else this.o.renderer.render(this.scene, this.camera); this.notes.draw(); }; let bare = false; const clean = () => { if (!bare && this.city?.mode === "photo" && this.city.state === "on") { bare = true; this.city.hide(true); draw(); } return el; };
    const c = this.camera, cr = this.crowd, s: Shot = { ground: this.ground, eye: c.position, yaw: c.rotation.y, pitch: c.rotation.x, fov: c.fov, me: !!this.avatar?.root.visible, look: this.looks(), doors: this.world!.doors.flatMap((x, i): [number, number, number][] => (x.open > 0 ? [[i, x.open, x.side]] : [])), notes: this.notes.seen, high: this.h, ...(this.fin.lens.uR.value > 0.05 ? { xray: { c: this.fin.lens.uC.value.toArray(), r: this.fin.lens.uR.value, ...(this.soil ? { soil: this.soil.position.y } : {}) } } : {}), sun: this.sunDir, people: cr?.root.visible ? cr.folk : [], seats: this.world!.seats, screens: () => this.screens?.now(this.camera.position) ?? [], posed: () => [...(this.avatar?.posed() ? [this.avatar.posed()!] : []), ...(this.pals?.posed() ?? []), ...(cr?.posed() ?? [])], get canvas() { return clean(); } };
    const top = this.fin.lens.uT.value, cut = top < NONE ? { min: [-1e5, -1e5, -1e5] as [number, number, number], max: [1e5, top, 1e5] as [number, number, number] } : undefined;
    if (hand) { this.aim1 = false; this.moments.add(s, cut); } else if (tour) this.moments.view(s, cut); else this.moments.watch(now, s);
    if (bare) { this.city!.hide(false); draw(); }
  }
  async people(amount: Amount): Promise<boolean> {
    if (!this.world || !this.ground) return false;
    if (!this.crowd) { const c = (this.crowd = new Crowd(this.world, this.ground, this.touch, () => { if (!this.dead && this.crowd === c && (this.ui.crowd !== c.amount || this.ui.gathering !== c.busy)) this.set({ crowd: c.amount, gathering: c.busy }); this.dirty = 3; }, this.o.people)); this.scene.add(c.root); }
    this.crowd.as(this.ui.who); return this.crowd.set(amount, this.feet);
  }
  vivid(on: boolean) {
    this.fin.vivid(on);
    for (const b of this.world?.blocks ?? []) if (b.kind === "mep") b.geometry.setAttribute("color", b.geometry.userData[on ? "vivid" : "natural"] as THREE.BufferAttribute);
    this.set({ vivid: on });
  }
  stick(x: number, y: number) { this.joy = { x, y }; if (x || y) this.manual(); }
  /** Second stick. Within its travel it places the view, as a drag does, and holding it still keeps the view still; only at the very end of the travel does the view keep turning. */
  gaze(x: number, y: number) {
    const e = this.eyes; if ((x || y) && !this.flight) this.stopTour();
    if (!x && !y) { this.eyes = { x: 0, y: 0, on: false }; return; } // let go: the view stays where it is
    if (e.on && !this.flight && !this.hop) { // about 30 degrees to each side and 17 up or down over the whole travel
      this.wantYaw -= (x - e.x) * 0.52; this.wantPitch = Math.max(-1.35, Math.min(1.35, this.wantPitch - (y - e.y) * 0.3));
      this.lane = null; this.laneAt.x = 1e9; this.laneOff = performance.now() + 700; this.dirty = 3;
    }
    this.eyes = { x, y, on: true };
  }
  /** The view follows the mouse, as in first person games. Where the browser refuses to hold the pointer, it stays free and the sides of the screen keep turning. */
  private lookOn() {
    const el = this.el; if (!el || this.ui.look !== "off" || this.ui.mode === "follow") return;
    const free = () => { if (this.dead || !this.lockable || document.pointerLockElement === el) return; this.lockable = false; this.set({ look: "free" }); el.style.cursor = "crosshair"; };
    if (!this.lockable) { this.lockable = true; free(); return; }
    if (!el.requestPointerLock) { free(); return; }
    // Once it has worked, a refusal is only the browser's pause after Esc: the next click takes the mouse again.
    try { const p = el.requestPointerLock() as Promise<void> | undefined; p?.catch?.(() => { if (!this.held) free(); }); } catch { if (!this.held) free(); }
  }
  private held = false;
  lookOff() {
    if (this.ui.look === "off") return;
    this.lookEnd = performance.now(); this.edge = 0; if (this.el) this.el.style.cursor = "";
    if (document.pointerLockElement === this.el) document.exitPointerLock();
    this.set({ look: "off" });
  }
  private glance(dx: number, dy: number) {
    if (this.flight || this.hop || this.orbit || this.remote || Math.abs(dx) > 400 || Math.abs(dy) > 400) return; // some browsers send one wild jump
    if (!dx && !dy) return;
    if (this.tour) this.stopTour();
    this.wantYaw -= dx * 0.0022; this.wantPitch = Math.max(-1.35, Math.min(1.35, this.wantPitch - dy * 0.0022));
    this.lane = null; this.laneAt.x = 1e9; this.laneOff = performance.now() + 700; this.dirty = 3;
  }
  private readonly spin = { x: 0, y: 0 };
  private turnEyes(dt: number) {
    const k = Math.hypot(this.eyes.x, this.eyes.y) > 0.97 ? 1 : 0, s = this.spin, on = damp(k ? 3 : 9, dt); // up to 86 degrees a second, gathered gradually
    s.x += (this.eyes.x * k * 1.5 - s.x) * on; s.y += (this.eyes.y * k * 0.75 - s.y) * on; if (!k && Math.hypot(s.x, s.y) < 0.004) s.x = s.y = 0;
    const x = s.x + this.edge * 1.9, y = s.y; if (!x && !y) return;
    this.wantYaw -= x * dt; this.wantPitch = Math.max(-1.35, Math.min(1.35, this.wantPitch - y * dt));
    this.lane = null; this.laneAt.x = 1e9; this.laneOff = performance.now() + 700; this.dirty = 3;
  }
  async storey(i: number) {
    const s = this.world?.storeys[i]; if (!s || !this.ground) return;
    if (this.busy) return;
    this.stopTour(); this.flight = null; this.move = null;
    this.set({ veil: true, mode: "walk" });
    await new Promise((ok) => setTimeout(ok, 280));
    if (this.dead) return;
    let p = this.spot(this.feet.x, s.y, this.feet.z, null, !!s.roof);
    if (!p && s.roof) { const c = (masses(this.world!, this.world!.groundY)[0]?.box ?? this.world!.archBox).getCenter(new THREE.Vector3()); p = this.spot(c.x, s.y, c.z, null, true); }
    if (!p && !s.roof) for (const d of this.world!.doors.filter((x) => !x.closet && Math.abs(x.base - s.y) < 0.8).sort((a, b) => a.center.distanceTo(this.feet) - b.center.distanceTo(this.feet)).slice(0, 60)) { // the floor starts far from here: beside its nearest door
      for (const k of d.lift ? [1.2, -1.2] : [1, -1]) { const q = this.landing(d.center.x + d.normal.x * k, d.center.z + d.normal.z * k, d.base, 0.3); if (q && Math.abs(q.y - d.base) < 0.3 && this.ground.covered(q)) { p = q; break; } } if (p) break;
    }
    if (p) this.stand(p);
    this.set(p ? { veil: false, storey: i } : { veil: false });
  }
  private orbit: Orbit | null = null; private back: { p: THREE.Vector3; yaw: number; pitch: number } | null = null; private leaving = false;
  /** Aerial flight round the building, on and off. The visitor comes back to where he was. */
  async overfly() {
    if (this.roam && !this.roam.own) { const up = !!this.orbit; this.quit(); if (!up && this.busy) return; }
    if (this.orbit) { if (this.leaving) return; this.leaving = true; this.set({ veil: true }); await new Promise((ok) => setTimeout(ok, 280)); this.leaving = false; if (this.dead) return; this.grounded(); this.set({ veil: false }); return; }
    if (this.busy || !this.world || !this.entry || this.remote || this.leaving) return; if (this.flight) this.skip(); this.stopTour(); this.move = null; this.lookOff(); if (this.ui.xray) this.xray(false);
    this.leaving = true; this.set({ veil: true }); await new Promise((ok) => setTimeout(ok, 280)); this.leaving = false; if (this.dead || this.remote || !this.world) return; if (this.busy) { this.set({ veil: false }); return; }
    this.back = { p: this.feet.clone(), yaw: this.yaw, pitch: this.pitch }; this.speed.set(0, 0); this.keys.clear(); if (this.avatar) this.avatar.root.visible = false;
    this.orbit = new Orbit(this.world, this.entry.body, Math.atan2(this.entry.out.z, this.entry.out.x) - 0.6, (x, z) => this.city?.top(x, z) ?? null); this.thinAt.x = this.shadowAt.x = 1e9; this.set({ mode: "fly", orbit: { ...this.orbit.ui }, veil: false });
  }
  setOrbit(p: Partial<Pick<OrbitUi, "height" | "dist" | "turn" | "paused">>) { const o = this.orbit; if (!o) return; o.set(p); this.set({ orbit: { ...o.ui } }); }
  /** Ends the flight at once. */
  /** The section box of the guided tour, over the flight. Seconds it takes; 0 = none. */ private slice: Section | null = null; private sliceAt = 0;
  private cutaway(on: boolean): number {
    if (this.slice) { this.slice.dispose(); this.slice = null; for (const b of this.world?.blocks ?? []) b.mesh.customDepthMaterial = undefined; this.thinAt.x = this.shadowAt.x = 1e9; this.dirty = 3; } if (!on || !this.orbit || !this.world || !this.entry) return 0;
    const s = (this.slice = new Section(this.world, this.entry.body, this.fin.lens.uT, this.fin.lens.uS, this.world.storeys.filter((x) => !x.roof), () => this.camera.position.clone())); this.scene.add(s.root); for (const b of this.world.blocks) if (b.mesh.castShadow) b.mesh.customDepthMaterial = this.fin.shade; this.thinAt.x = 1e9; const near = this.orbit.close(); this.setOrbit({ dist: near, height: Math.round(this.orbit.high * 0.8 + near * 0.7), turn: 110 }); return s.dur;
  }
  private grounded() { const b = this.back; if (!this.orbit) return; this.cutaway(false); this.orbit = null; this.back = null; this.gaps.length = 0; this.thinAt.x = this.shadowAt.x = this.indoorAt.x = 1e9; if (b) this.stand(b.p, b.yaw, b.pitch); this.set({ mode: this.remote ? "follow" : "walk", orbit: null }); }
  private circle(dt: number) {
    const o = this.orbit!, { p, to, moving } = o.tick(dt, performance.now()), a = this.aim(to, p); this.camera.position.copy(p); this.camera.rotation.set(a.pitch, a.yaw, 0); this.yaw = a.yaw; this.pitch = a.pitch; if (moving) this.dirty = 3;
    if (this.slice) { this.slice.tick(dt); this.dirty = 3; const now = performance.now(); if (now - this.sliceAt > (this.touch ? 500 : 200)) { this.sliceAt = now; this.o.renderer.shadowMap.needsUpdate = true; } }
  }
  private roam: Roam | null = null;
  /** Ends the guided tour from outside: a tool was opened, say. */
  takeOver() { if (this.roam) { if (this.orbit) this.quit(); else this.stopTour(); } }
  private quit() { const r = this.roam; if (!r) return; this.roam = null; r.end(); if (this.tour?.x) this.xray(false); this.tour = null; this.set({ roam: null, planning: false, ...(this.ui.mode === "tour" ? { mode: "walk" as const } : {}) }); }
  private stopTour() { if (this.roam && !this.roam.own) this.quit(); if (this.orbit) this.grounded(); if (this.tour || this.ui.planning || this.ui.mode === "tour") { const x = this.tour?.x; this.tour = null; if (x) this.xray(false); this.set({ mode: "walk", planning: false }); } }
  /** The visitor took over: whatever was moving by itself stops. */
  private manual() { if (this.ride) { this.quit(); return; } if (this.sit) { this.getUp(); return; } this.move = null; if (this.flight) this.skip(); this.stopTour(); }
  /** A click or tap on the scene, before anything else: true when it was used (it closed a menu, say). */
  onTap: (() => boolean) | null = null;
  /** On and off. It goes on for as long as nobody interrupts it (roam.ts). */
  async guide() {
    if (this.roam) { this.takeOver(); return; }
    if (this.orbit) this.grounded(); if (this.busy || !this.ground || !this.entry) return; if (this.flight) this.skip(); this.move = null; this.lookOff();
    if (!this.ground.covered(this.feet)) this.stand(this.entry.p, this.entry.yaw);
    const v = this, eye = () => v.head.clone(), rel = (p: THREE.Vector3) => p.clone().sub(v.o.origin), level = (y: number) => v.world!.storeys.reduce((b, x, i, l) => (Math.abs(x.y - y) < Math.abs(l[b]!.y - y) ? i : b), 0);
    const r = this.roam = new Roam({
      get ui() { return v.ui; }, touch: v.touch, storeys: v.world!.storeys, worth: (i) => v.worth(v.world!.storeys[i]!), hereAt: () => level(v.feet.y),
      walkFrom: (n, first) => v.walkFrom(n, first), outdoors: () => !v.ground!.covered(v.feet), storey: (i) => v.storey(i), overfly: () => v.overfly(), people: (a) => v.people(a), person: (id) => v.person(id), behind: (on) => v.behind(on), hour: (h) => v.hour(h), paint: (a, k) => v.paint(a, k), around: (m, k) => v.around(m, k),
      wander: async (i) => {
        const S = v.world!.storeys[i]!, l = v.world!.doors.filter((d) => !d.closet && !d.flap && Math.abs(d.base - S.y) < 0.8 && d.center.distanceTo(v.feet) > 6), d = l[Math.floor(Math.random() * l.length)]; if (!d) return false;
        for (const k of [1.2, -1.2]) if (await r.act(() => v.dropAt(d.center.x + d.normal.x * k, d.center.z + d.normal.z * k, i))) { v.roam && v.set({ mode: "tour" }); while (v.hop || v.move) { await new Promise((ok) => setTimeout(ok, 150)); if (v.dead) return true; } return v.ground!.covered(v.feet); } return false;
      },
      probe: (dir, from) => { // only what is seen: finished rooms hide the structure and the services inside them
        const g = v.ground, h = g?.cast(from ? from.clone().add(v.o.origin) : eye(), dir, 14, g.every.filter((b) => !b.barrier && b.kind !== "mep")); return h ? { p: rel(h.point), n: h.normal.clone() } : null; }, eye: () => rel(eye()), facing: () => ({ ahead: new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)), right: new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)) }),
      props: (l) => v.notes.lend(l), say: (t) => { if (v.roam) v.set({ roam: t }); }, low: () => { const o = v.orbit; if (o) v.setOrbit({ dist: Math.round(o.close() * 1.2), height: Math.max(3, Math.round(o.high * 0.4)), turn: 70 }); }, section: (on) => v.cutaway(on), cutting: () => v.slice?.say ?? "", picture: () => { if (v.slice && v.slice.still === null) return; v.aim2 = true; },
      spin: (dt) => { v.wantYaw += dt * 0.3; v.wantPitch += (-0.12 - v.wantPitch) * damp(2, dt); v.dirty = 3; },
    });
    this.set({ mode: "tour", roam: "" }); await r.next();
  }
  /** The rooms of the floor where the visitor is, and then up to `floors` others by stair or lift. False: nowhere to go. */
  private async walkFrom(floors: number, /** the opening of the tour: a few stops, with a short walk outside if there is a way out near */ first = false): Promise<boolean> {
    if (!this.ground || !this.entry) return false; const r = this.roam; this.set({ planning: true, mode: "tour" });
    const alive = () => !this.dead && this.roam === r && this.ui.planning; let plan = first ? await this.ground.plan(this.feet, alive, 10, 0, Infinity, 16) : await this.ground.plan(this.feet, alive); if (!alive()) return true;
    const out = first && plan ? plan.stroll(this.feet, (c) => !this.ground!.covered(new THREE.Vector3(c.x, c.y, c.z))) : null;
    const others = floors > 0 && plan ? this.world!.storeys.filter((x) => this.worth(x) && Math.abs(x.y - plan!.level) > 1.8).length : 0, max = first ? (out === null ? 4 : 3) : others ? 3 : 5; let { legs, end } = plan ? await (async () => { if (out === null) return plan.tour(this.feet, max, !first); const c = plan.cells[out]!, walk = plan.path(plan.nearest(this.feet), out), r = await plan.tour(new THREE.Vector3(c.x, c.y, c.z), max, false); return walk.length > 1 ? { legs: [walk, ...r.legs], end: r.end } : plan.tour(this.feet, max, false); })() : { legs: [] as THREE.Vector3[][], end: 0 }; if (!alive()) return true;
    if (!legs.length && this.entry.p.distanceTo(this.feet) > 3) { // nowhere to go from here: on from the main door
      this.stand(this.entry.p, this.entry.yaw); plan = await this.ground.plan(this.feet, alive); if (!alive()) return true; if (plan) ({ legs, end } = await plan.tour(this.feet, max)); if (!alive()) return true;
    }
    if (!legs.length || !plan) { this.set({ planning: false }); return false; }
    const t: Tour = { legs: this.glances(legs.map((p) => ({ p }))), leg: 0, at: 0, turn: 0, v: 0, x: 0, done: !others, plan }; this.tour = t; this.set({ planning: false });
    if (others) void this.onward(t, plan, end, floors).finally(() => { t.done = true; });
    return true;
  }
  /** Storeys worth a visit: those with rooms. */
  private worth(s: World["storeys"][number]) { return !s.roof && s.doors >= Math.max(3, Math.max(...this.world!.storeys.map((x) => x.doors)) * 0.08); }
  /** Now and then the walls turn to glass for a while: at random, never twice running, at least once on each floor. */
  private glances(l: TourLeg[]): TourLeg[] {
    const can = l.filter((x) => !x.pass); let last = false; for (const x of can) { last = !last && Math.random() < 0.3; if (last) x.see = Math.random() < 0.5 ? "way" : "stop"; }
    if (can.length && !can.some((x) => x.see)) can[Math.floor(Math.random() * can.length)]!.see = "stop";
    return l;
  }
  /** Works out the rest of the tour while its first floor is being walked: other floors, by stair and by lift in turn. */
  private async onward(t: Tour, plan: Plan, end: number, floors: number) {
    const g = this.ground!, S = this.world!.storeys, seen = new Set<number>(), alive = () => !this.dead && this.tour === t, floorOf = (y: number) => S.reduce((b, s, i) => (Math.abs(s.y - y) < Math.abs(S[b]!.y - y) ? i : b), 0);
    for (let n = 0; n < floors; n++) {
      const here = floorOf(plan.level); seen.add(here); const y0 = plan.level, left = S.map((_, i) => i).filter((i) => !seen.has(i) && this.worth(S[i]!) && Math.abs(S[i]!.y - y0) > 1.8), ground = this.world!.groundY - 1.5;
      const most = Math.max(...S.map((x) => x.doors)), rank = (i: number) => (S[i]!.y < ground ? 2 : 0) + (S[i]!.doors < most * 0.25 ? 1 : 0), // floors with rooms first; plant rooms and basements last
        near = [...left.filter((i) => S[i]!.y > y0).slice(0, 1), ...left.filter((i) => S[i]!.y < y0).slice(-1)].sort((a, b) => rank(a) - rank(b)), high = [...left].sort((a, b) => rank(a) - rank(b) || S[b]!.y - S[a]!.y);
      const first = Math.random() < 0.5 ? 1 : 0, stairs = near.map((i) => ({ i, lift: false })), lifts = high.map((i) => ({ i, lift: true })); let found: { plan: Plan; end: number; legs: TourLeg[] } | null = null;
      for (const c of (n + first) % 2 ? [...lifts, ...stairs] : [...stairs, ...lifts]) {
        const way = c.lift ? this.byLift(plan, end, S[c.i]!.y) : await g.climb(plan, end, S[c.i]!.y, alive).then((r) => r && { legs: [{ p: plan.path(end, r.foot), pass: true }, { p: r.path, pass: true, stair: true }] as TourLeg[], to: r.path[r.path.length - 1]! }); if (!alive()) return;
        if (!way) continue;
        const p = await g.plan(way.to, alive, 4, 12); if (!p || !alive()) return;
        const r = await p.tour(way.to, 4, false, 12); if (!alive()) return; if (!r.legs.length) continue;
        found = { plan: p, end: r.end, legs: [...way.legs.filter((l) => l.p.length > 1 || l.ride), ...this.glances(r.legs.map((q) => ({ p: q })))] }; break;
      }
      if (!found) return; t.legs.push(...found.legs); plan = found.plan; end = found.end;
    }
  }
  private byLift(plan: Plan, end: number, y: number): { legs: TourLeg[]; to: THREE.Vector3 } | null {
    const dist = plan.reach(end); let best: { legs: TourLeg[]; to: THREE.Vector3 } | null = null, d = Infinity;
    for (const l of this.lifts) {
      const a = l.stops.findIndex((s) => Math.abs(s.y - plan.level) < 0.6), b = l.stops.findIndex((s) => Math.abs(s.y - y) < 0.8); if (a < 0 || b < 0 || a === b) continue;
      const p = this.front2(l, l.stops[a]!), k = plan.nearest(p), c = plan.cells[k]!; if (Math.hypot(c.x - p.x, c.z - p.z) > 0.7 || !(dist[k]! < d)) continue;
      d = dist[k]!; const way = plan.path(end, k); best = { legs: [{ p: way.length ? way : [p], pass: true, ride: { lift: l, from: a, to: b } }], to: this.front2(l, l.stops[b]!) };
    }
    return best;
  }

  /** Facts for the trial page: how much was built and how it is being drawn. */
  get info() { const w = this.world; return w && { triangles: w.triangles, original: w.original, cut: w.cut, roofs: w.roofs, lifts: this.lifts.map((l) => l.stops.map((s) => plain(s.name)).join(" ↔ ")), rivals: this.rivals, levels: w.storeys.map((s) => `${s.name} ${(s.y - w.groundY).toFixed(2).replace(".", ",")}`).join("; "), doors: w.doors.filter((d) => !d.flap).length, moving: w.doors.filter((d) => d.leaves.length && !d.flap).length, flaps: w.doors.filter((d) => d.flap && !d.gate).length, gates: w.doors.filter((d) => d.gate).length, closets: w.doors.filter((d) => d.closet && !d.flap).length, doorKinds: w.doorKinds, fixedNames: w.fixedNames, entry: this.entry?.note ?? "nenhuma porta externa reconhecida", byKind: w.byKind, dropped: w.dropped, storeys: w.storeys.length, quality: this.level }; }

  // ---- other people of the same link ----------------------------------------------------------------------------
  private pals: Guests | null = null; private poseSent = "?"; private poseAt = 0;
  /** Called when this visitor moved, at most 10 times a second. */ onPose: ((p: GuestPose | null) => void) | null = null;
  guests(list: Guest[]) { if (!list.length && !this.pals) return; (this.pals ??= new Guests({ scene: this.scene, host: this.o.host, origin: this.o.origin, file: this.o.people, changed: () => { this.dirty = Math.max(this.dirty, 2); }, sees: (a, b) => this.ui.xray || !this.ground || this.ground.sees(a, b) })).set(list); }
  guestPose(uid: string, p: GuestPose | null) { this.pals?.pose(uid, p); }
  guestSays(uid: string, text: string) { this.pals?.say(uid, text); }
  guestsAt() { return this.pals?.where() ?? []; }
  /** Appears as somebody else than those already here, when the visitor never chose a person. */
  unlike(taken: string[]) { try { if (localStorage.getItem("ifm-who")) return; } catch { /* private mode */ } if (!taken.includes(this.ui.who)) return; const l = PEOPLE.filter((p) => !p.job && !taken.includes(p.id)), p = l[Math.floor(Math.random() * l.length)]; if (!p) return; this.set({ who: p.id }); void this.avatar?.wear(p.id); this.crowd?.as(p.id); this.dirty = 3; }
  /** Goes to where somebody is. */
  meet(uid: string): boolean {
    const g = this.guestsAt().find((x) => x.uid === uid); if (!g || !this.ground || this.ride || this.hop || this.ui.mode === "follow") return false; if (this.sit) this.unseat(); if (this.orbit) this.grounded();
    let p: THREE.Vector3 | null = null; for (const a of [0, 0.7, -0.7, 1.5, -1.5, Math.PI]) { const x = g.p.x - Math.sin(g.yaw + a) * 1.5, z = g.p.z - Math.cos(g.yaw + a) * 1.5, h = this.ground.height(x, g.p.y + 0.25, z, 0.9); if (h !== null && this.ground.free(x, h, z)) { p = new THREE.Vector3(x, h, z); break; } } p ??= this.landing(g.p.x, g.p.z, g.p.y, 2.5); if (!p) return false;
    this.stopTour(); this.flight = null; this.move = null; this.lane = null; if (this.ui.mode !== "walk") this.set({ mode: "walk" }); this.stand(p, Math.atan2(p.x - g.p.x, p.z - g.p.z)); this.dirty = 3; return true;
  }
  private myPose(): GuestPose | null {
    if (this.remote || this.airborne || this.ui.phase !== "ready") return null; const h = this.head, o = this.o.origin, r = (n: number) => Math.round(n * 100) / 100, s = this.sit && (this.sit.step === "in" || this.sit.step === "on") ? this.sit : null;
    return s ? [r(s.on.x - o.x), r(o.z - s.on.z), r(s.on.y - o.y), r(s.yaw), r(s.s.height)] : [r(h.x - o.x), r(o.z - h.z), r(h.y - EYE + this.low - o.y), r(wrap(this.yaw))];
  }
  private tellPose(now: number) { if (!this.onPose || now - this.poseAt < 100) return; const p = this.myPose(), k = JSON.stringify(p); if (k === this.poseSent) return; this.poseSent = k; this.poseAt = now; this.onPose(p); }
  /** Says again where this visitor is (somebody has just come). */ poseAgain() { this.poseSent = "?"; }

  // ---- shared scene --------------------------------------------------------------------------------------------
  state(): VisitState {
    const c = this.airborne ? this.camera.position : this.head, o = this.o.origin, r = (n: number, k = 1000) => Math.round(n * k) / k;
    return { v: 1, p: [r(c.x - o.x), r(-(c.z - o.z)), r(c.y - o.y)], yaw: r(wrap(this.yaw)), pitch: r(this.airborne ? this.camera.rotation.x : this.pitch), hour: this.ui.hour, xray: this.ui.xray, floor: this.ui.floor, wall: this.ui.wall, ceiling: this.ui.ceiling, ...(this.ui.leaf !== "veneer" ? { door: this.ui.leaf } : {}), ...(this.ui.crowd !== "none" ? { crowd: this.ui.crowd } : {}), vivid: this.ui.vivid, palette: this.ui.palette, concrete: this.ui.concrete, steel: this.ui.steel, ...(Object.keys(this.ui.skin).length ? { skin: this.ui.skin } : {}), ...(this.city && this.city.mode !== "none" && this.spotAt ? { city: { m: this.city.mode, l: this.city.lift, f: this.city.free, at: this.spotAt } } : {}), ...(this.ui.third && !this.orbit ? { third: true, who: this.ui.who } : {}), ...(this.ride ? { ride: [this.lifts.indexOf(this.ride.lift), r(this.ride.y - o.y), r(this.ride.step === "go" ? 0 : (this.ride.step === "open" || this.ride.step === "out" ? this.ride.to : this.ride.from).door.open, 100), this.ride.lift.stops.indexOf(this.ride.to)] as [number, number, number, number] } : {}), sun: this.ui.sun, ...(this.hop || this.fin.lens.uT.value < NONE ? { top: r(this.fin.lens.uT.value - o.y) } : {}), ...(this.slice && this.fin.lens.uS.value.w < NONE ? { cut: [r(this.fin.lens.uS.value.x, 1e5), r(this.fin.lens.uS.value.z, 1e5), r(this.fin.lens.uS.value.w - this.fin.lens.uS.value.x * o.x - this.fin.lens.uS.value.z * o.z)] as [number, number, number] } : {}), doors: this.world?.doors.flatMap((d, i) => (d.hold || d.auto ? [i] : [])) ?? [] };
  }
  /** Live presentation: show the presenter's scene (null = walk on alone from here). */
  follow(s: VisitState | null) {
    if (s) this.quit(); if (!s) { if (this.remote && !this.hop) { this.fin.lens.uT.value = NONE; this.fin.lens.uS.value.set(0, 0, 0, NONE); this.dirty = 3; } this.remote = null; if (this.ui.mode === "follow") { this.land(); this.set({ mode: "walk" }); this.aside(); } return; }
    const first = !this.remote; this.remote = s;
    if (this.ui.mode !== "follow") { this.orbit = null; this.back = null; this.flight = null; this.move = null; this.tour = null; this.set({ mode: "follow", planning: false }); }
    if (this.world) { this.apply(s); if (first) this.jump(s); }
  }
  /** Leaving the presenter's view one stands exactly where the presenter is: a step to the side (or back), where there is room and nobody else. */
  private aside() {
    const g = this.ground; if (!g || this.airborne || this.ride) return; const f = this.feet, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), one = Math.random() < 0.5 ? 1 : -1, others = this.guestsAt();
    for (const [side, back] of [[0.95, 0], [-0.95, 0], [0.8, 0.6], [-0.8, 0.6], [1.6, 0], [-1.6, 0], [1.3, 0.9], [-1.3, 0.9], [0, 1], [0, 1.7], [0.6, 0.3], [-0.6, 0.3], [0, -1]] as const) {
      const at = (k: number) => { const x = f.x + (-fz * side * one - fx * back) * k, z = f.z + (fx * side * one - fz * back) * k, h = g.height(x, f.y + 0.25, z, 0.6); return h !== null && g.free(x, h, z) ? new THREE.Vector3(x, h, z) : null; };
      const to = at(1); if (!to || ![0.35, 0.7].every((k) => at(k)) || others.some((o) => o.p.distanceTo(to) < 0.55 && o.p.distanceTo(f) > 0.4)) continue;
      this.move = { t: 0, dur: 0.7, from: f.clone(), to }; this.dirty = 3; return;
    }
  }
  private eye(s: VisitState) { const o = this.o.origin; return new THREE.Vector3(s.p[0] + o.x, s.p[2] + o.y, -s.p[1] + o.z); }
  private apply(s: VisitState) {
    if (s.floor !== this.ui.floor || s.wall !== this.ui.wall || (s.ceiling ?? "plaster") !== this.ui.ceiling) this.finish(s.floor, s.wall, s.ceiling ?? "plaster");
    if (s.sun && JSON.stringify(s.sun) !== JSON.stringify(this.ui.sun)) { this.set({ sun: s.sun, known: true, hour: s.hour, day: this.dayOf(s.sun, s.hour) }); this.setHour(s.hour); }
    if (s.hour !== this.ui.hour) this.hour(s.hour);
    if ((s.door ?? "veneer") !== this.ui.leaf) this.leaf(s.door ?? "veneer");
    if ((s.crowd ?? "none") !== (this.crowd?.amount ?? "none") && this.crowdWant !== (s.crowd ?? "none")) { this.crowdWant = s.crowd ?? "none"; void this.people(this.crowdWant); }
    if (s.xray !== this.ui.xray) this.xray(s.xray);
    if (!!s.vivid !== this.ui.vivid) this.vivid(!!s.vivid);
    if ((s.palette ?? "vivid") !== this.ui.palette) this.palette(s.palette ?? "vivid");
    if ((s.concrete ?? "form") !== this.ui.concrete || (s.steel ?? "primer") !== this.ui.steel) { this.fin.structure(s.concrete ?? "form", s.steel ?? "primer"); this.set({ concrete: s.concrete ?? "form", steel: s.steel ?? "primer" }); }
    for (const k of new Set([...Object.keys(s.skin ?? {}), ...Object.keys(this.ui.skin)]) as Set<Slot>) if (s.skin?.[k] !== this.ui.skin[k] && this.sewing[k] !== (s.skin?.[k] ?? null)) void this.wear(k, s.skin?.[k] ?? null);
    if (s.third && s.who && s.who !== this.ui.who) { this.set({ who: personOf(s.who).id }); void this.avatar?.wear(this.ui.who); this.crowd?.as(this.ui.who); }
    if (!!s.third !== this.ui.third) this.behind(!!s.third);
    this.neighbours(s.city);
    this.dirty = 3;
  }
  private cityWant = "";
  /** The presenter's neighbourhood. Keys never travel: without one here, the photorealistic city becomes plain buildings. */
  private neighbours(n: VisitState["city"]) {
    const c = this.city, k = JSON.stringify(n ?? null); if (!c || k === this.cityWant) return; this.cityWant = k;
    if (!n) { if (c.mode !== "none") this.around("none", false); return; }
    const m = n.m === "photo" && !c.key ? "blocks" : n.m, moved = JSON.stringify(n.at) !== JSON.stringify(this.spotAt);
    if (moved) this.spotAt = n.at; if (moved || c.mode !== m) this.around(m, false);
    if (c.lift !== n.l) this.cityLift(n.l); if (c.free !== n.f) this.cityFree(n.f);
  }
  private crowdWant: Amount = "none";
  private jump(s: VisitState) { const e = this.eye(s); this.stand(new THREE.Vector3(e.x, e.y - EYE, e.z), s.yaw, s.pitch); }
  private land() { const g = this.ground; if (!g) return; const y = g.height(this.feet.x, this.feet.y, this.feet.z, 3); if (y !== null) this.feet.y = y; else if (this.entry) this.stand(this.entry.p, this.entry.yaw); }

  // ---- input ---------------------------------------------------------------------------------------------------
  private bind(el: HTMLElement) {
    const on = <T extends Event>(t: EventTarget, k: string, f: (e: T) => void, opt?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, opt); this.offs.push(() => t.removeEventListener(k, f as EventListener, opt)); };
    this.dragging = false; this.el = el;
    on(document, "pointerlockchange", () => { if (document.pointerLockElement === el) { this.held = true; this.set({ look: "lock" }); } else if (this.ui.look === "lock") { this.lookEnd = performance.now(); this.set({ look: "off" }); } });
    on(document, "pointerlockerror", () => { if (!this.held) { const l = this.lockable; if (l && this.ui.look === "off") { this.lockable = false; this.set({ look: "free" }); el.style.cursor = "crosshair"; } } });
    on<PointerEvent>(el, "pointermove", (e) => { if (!this.notes.busy || this.dragging || e.pointerType !== "mouse" || e.buttons) return; this.notes.aim(e); });
    let was: { x: number; y: number } | null = null; // free pointer: last place
    on(el, "pointerleave", () => { was = null; this.edge = 0; }); on(window, "blur", () => { was = null; this.edge = 0; });
    on<PointerEvent>(el, "pointermove", (e) => {
      if (e.pointerType !== "mouse" || this.ui.look === "off") { was = null; return; }
      if (this.ui.look === "lock") { this.glance(e.movementX, e.movementY); return; }
      if (was) this.glance(e.clientX - was.x, e.clientY - was.y); was = { x: e.clientX, y: e.clientY };
      const r = el.getBoundingClientRect(), k = ((e.clientX - r.left) / r.width) * 2 - 1, o = Math.max(0, (Math.abs(k) - 0.7) / 0.3); this.edge = Math.sign(k) * o * o;
    });
    let down: { x: number; y: number; id: number; t: number; far: boolean } | null = null;
    // With the mouse in charge of the view, the wheel button turns the X-ray on and off. No page scrolling comes with it.
    on<MouseEvent>(el, "mousedown", (e) => { if (e.button === 1) { e.preventDefault(); if (this.ui.phase === "ready" && this.ui.look !== "off" && this.ui.mode !== "follow" && !this.busy) this.xray(!this.ui.xray); } });
    on<MouseEvent>(el, "auxclick", (e) => e.preventDefault());
    on<PointerEvent>(el, "pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 1) return; (document.activeElement as HTMLElement | null)?.blur?.(); if (down || this.ui.mode === "follow") return; if (this.roam && (this.orbit || this.busy)) this.quit(); down = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now(), far: false }; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } });
    on<PointerEvent>(el, "pointermove", (e) => {
      if (!down || e.pointerId !== down.id || this.flight || this.hop) return;
      if (this.orbit) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.far && Math.hypot(dx, dy) < 5) return; down.far = true; down.x = e.clientX; down.y = e.clientY; this.orbit.drag(dx * 0.005, dy * 0.12 * Math.max(1, this.orbit.ui.dist / 120)); this.set({ orbit: { ...this.orbit.ui } }); return; }
      if (this.ui.look !== "off" && e.pointerType === "mouse") { if (this.ui.look === "free" && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.far = true; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.far && Math.hypot(dx, dy) < 5) return;
      if (!down.far) { down.far = true; this.dragging = true; if (this.tour || this.roam) this.stopTour(); }
      const k = 1.9 / Math.max(el.clientHeight, 300);
      const s = e.pointerType === "touch" ? -1.25 : 1; // a finger points where to look; the mouse drags the scene, as in street views
      this.wantYaw += dx * k * s; this.wantPitch = Math.max(-1.35, Math.min(1.35, this.wantPitch + dy * k * s));
      down.x = e.clientX; down.y = e.clientY; this.dirty = 3;
    });
    const up = (e: PointerEvent) => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; this.dragging = false; if (e.type === "pointerup" && !d.far && performance.now() - d.t < 500) {
      if (this.onTap?.()) return;
      if (this.notes.busy || (this.ui.look !== "lock" && !this.busy && !this.flight)) { if (this.notes.tap(e)) return; }
      if (this.orbit) { this.setOrbit({ paused: !this.orbit.ui.paused }); return; }
      if (e.pointerType === "mouse" && e.button === 0 && this.ui.look === "off" && !this.hop) { if (this.flight) this.skip(); this.stopTour(); this.lookOn(); if (!this.busy && this.ground && !this.ui.xray) { const s = this.seatAt(this.along(e, el)); if (s) this.takeSeat(s); } return; } // first click takes the mouse, the next ones walk; a chair is taken at once
      const r = el.getBoundingClientRect(); this.go(this.ui.look === "lock" ? { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 } : e, el);
    } };
    on(el, "pointerup", up); on(el, "pointercancel", up);
    on<WheelEvent>(el, "wheel", (e) => { if (!this.orbit) return; e.preventDefault(); this.setOrbit({ dist: Math.round(this.orbit.ui.dist * Math.exp(Math.sign(e.deltaY) * 0.08)) }); });
    on<Event>(el, "contextmenu", (e) => e.preventDefault());
    const MOVE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    on<KeyboardEvent>(window, "keydown", (e) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !(e.code.startsWith("Key") && (t as HTMLInputElement).type === "range")) return;
      if (this.ui.mode === "follow" || this.ui.phase !== "ready") return;
      if (e.code === "Space") {
        if (t?.matches?.("button:focus-visible")) return; // a button reached with Tab keeps its own space bar
        if (this.orbit) { e.preventDefault(); if (!e.repeat) this.setOrbit({ paused: !this.orbit.ui.paused }); return; }
        e.preventDefault(); if (t?.tagName === "BUTTON") t.blur(); if (!e.repeat) { const n = this.near; if (this.sit) this.getUp(); else if (!n) this.useDoor(); else if (n.lift.stops.length === 2) this.lift(1 - n.at); else this.lookOff(); } return;
      }
      if (this.near && /^(Digit|Numpad)[1-9]$/.test(e.code)) { this.lift(+e.code.slice(-1) - 1); return; }
      if (this.orbit && this.roam && MOVE.has(e.code)) this.quit();
      if (this.orbit && MOVE.has(e.code)) { e.preventDefault(); const k = e.code; if (/Left|KeyA/.test(k)) this.orbit.drag(-0.06, 0); else if (/Right|KeyD/.test(k)) this.orbit.drag(0.06, 0); else this.orbit.drag(0, (/Up|KeyW/.test(k) ? 0.02 : -0.02) * this.orbit.ui.dist); this.set({ orbit: { ...this.orbit.ui } }); return; }
      if (e.code === "KeyV" && !e.repeat && !e.ctrlKey && !e.metaKey) { this.behind(!this.ui.third); return; }
      if (MOVE.has(e.code)) { e.preventDefault(); if (!e.repeat) this.manual(); this.keys.add(e.code); this.dirty = 3; }
      else if (e.key === "Shift" || e.key === "Control") this.keys.add(e.key); else if (e.code === "KeyZ" && !e.ctrlKey && !e.metaKey) this.keys.add(e.code);
    });
    on<KeyboardEvent>(window, "keyup", (e) => { this.keys.delete(e.key === "Shift" || e.key === "Control" ? e.key : e.code); });
    on<Event>(window, "blur", () => this.keys.clear());
  }
  /** The chair the visitor is on, or on the way to: walks to it, sits down, stays, gets up. */
  private sit: { s: Seat; yaw: number; step: "to" | "in" | "on" | "out"; t: number; dur: number; from: THREE.Vector3; at: THREE.Vector3; on: THREE.Vector3; next: THREE.Vector3 | null; /** where it is best seen from */ view?: number } | null = null;
  /** how much lower the eyes are, and how far into the seat (0 to 1) */ private low = 0; private settled = 0;
  /** Which way a point of the picture lies. */
  private along(e: { clientX: number; clientY: number }, el: HTMLElement) { const r = el.getBoundingClientRect(); return new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize(); }
  /** The seat a click points at. */
  private seatAt(dir: THREE.Vector3): Seat | null {
    const o = this.camera.position, hit = this.ground!.cast(o, dir, 14), wall = hit?.distance ?? 14, v = new THREE.Vector3(); let best: Seat | null = null, least = 1e9;
    for (const s of this.world!.seats) {
      if (s.kind !== "seat" || s.height < 0.3 || s.height > 0.62 || Math.abs(s.p.y - this.feet.y) > 4) continue;
      v.copy(s.p).setY(s.p.y + 0.5); const on = hit && hit.point.y > s.p.y + 0.12 && hit.point.y < s.p.y + 1.35 ? Math.hypot(hit.point.x - s.p.x, hit.point.z - s.p.z) : 1e9; // the very chair that was hit
      const t = v.sub(o).dot(dir), off = v.addScaledVector(dir, -t).length(); if (t < 0.2 || t > wall + 0.6 || off > 0.5) { if (on < 0.4 && on < least) { least = on; best = s; } continue; }
      const k = on < 0.5 ? on : 0.6 + off + t * 0.05; if (k < least) { least = k; best = s; }
    }
    return best;
  }
  private takeSeat(s: Seat): boolean {
    if (this.sit) { const same = this.sit.s === s; this.getUp(); if (!same && this.sit) this.sit.next = null; if (same) return true; this.unseat(); }
    if (this.pals?.sitting().some((q) => q.p.distanceTo(s.p) < 0.45) || (this.crowd && !this.crowd.claim(s))) return false; const f = (s.front?.clone() ?? this.feet.clone().sub(s.p)).setY(0); if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize();
    // Stands up where there is room: in front, or beside or behind the chair when a table is there.
    const g = this.ground!, spots = [[0.6, 0], [0, 0.65], [0, -0.65], [0.35, 0.6], [0.35, -0.6], [-0.7, 0], [0.8, 0]].map(([u, w]) => { const q = s.p.clone().addScaledVector(f, u); q.x += -f.z * w; q.z += f.x * w; const h = g.height(q.x, s.p.y + 0.1, q.z, 0.5); if (h !== null) q.y = h; return { q, ok: h !== null && g.free(q.x, q.y, q.z) }; });
    const at = (spots.find((x) => x.ok) ?? spots[0]).q, d = at.distanceTo(this.feet);
    this.move = null; this.lane = null; this.speed.set(0, 0); this.sit = { s, yaw: Math.atan2(-f.x, -f.z), step: "to", t: 0, dur: Math.max(0.05, Math.min(d / 2.6, 4)), from: this.feet.clone(), at, on: s.p.clone().addScaledVector(f, -0.03), next: null }; this.dirty = 3; return true;
  }
  /** Up from the chair, and on to `next` if there is somewhere to go. */
  private getUp(next: THREE.Vector3 | null = null) { const q = this.sit; if (!q) return; this.dirty = 3; if (q.step === "to") { this.unseat(); if (next) this.move = { t: 0, dur: Math.min(Math.max(next.distanceTo(this.feet) / 3.2, 0.6), 4), from: this.feet.clone(), to: next }; return; } q.next = next; if (q.step !== "out") { q.t = q.step === "in" ? 1 - q.t / q.dur : 0; q.step = "out"; q.dur = 0.9; q.t *= q.dur; this.set({ seated: false }); } }
  private unseat() { this.sit = null; this.low = this.settled = 0; this.crowd?.claim(null); if (this.ui.seated) this.set({ seated: false }); this.dirty = 3; }
  /** Seen from outside: from the front and a little to the side with more room, since a chair often has its back to a wall. */
  private facing(q: { yaw: number; on: THREE.Vector3; view?: number }): number {
    if (q.view === undefined) { const o = q.on.clone().setY(q.on.y + 1.2); let far = -1; for (const a of [2.5, -2.5, 1.7, -1.7, Math.PI, 0.6, -0.6]) { const y = q.yaw + a, d = Math.min(3.2, this.ground!.cast(o, new THREE.Vector3(Math.sin(y), 0.12, Math.cos(y)).normalize(), 3.4)?.distance ?? 3.4); if (d > far + 0.4) { far = d; q.view = y; } } }
    return q.view!;
  }
  private sitting(dt: number) {
    const q = this.sit!, ease = (k: number) => k * k * (3 - 2 * k); q.t += dt; const k = Math.min(1, q.t / q.dur), drop = Math.max(0.2, EYE - (q.s.height + 0.78));
    if (q.step === "on") return; this.dirty = 3;
    if (q.step === "to") { this.feet.lerpVectors(q.from, q.at, k); const h = this.ground!.height(this.feet.x, this.feet.y + 0.3, this.feet.z, 0.7); if (h !== null && Math.abs(h - this.feet.y) < 0.3) this.feet.y = h; if (k >= 1) { q.step = "in"; q.t = 0; q.dur = 1.15; } return; }
    const e = ease(q.step === "in" ? k : 1 - k); this.settled = e; this.low = drop * e; this.feet.lerpVectors(q.at, q.on, e); if (q.step === "in" && !this.dragging) { const to = this.ui.third ? this.facing(q) : q.yaw; this.wantYaw += wrap(to - this.wantYaw) * damp(5, dt); if (!this.ui.third) this.wantPitch += (-0.08 - this.wantPitch) * damp(3, dt); }
    if (k < 1) return; if (q.step === "in") { q.step = "on"; this.set({ seated: true }); return; } const next = q.next; this.unseat(); if (next) this.move = { t: 0, dur: Math.min(Math.max(next.distanceTo(this.feet) / 3.2, 0.6), 4), from: this.feet.clone(), to: next };
  }
  /** A click or tap goes to that place; on a wall, it stops in front of it. */
  private go(e: { clientX: number; clientY: number }, el: HTMLElement) {
    if (this.flight) { this.skip(); return; }
    if (this.busy) return; // always shown to the end
    if (!this.ground || this.ui.mode === "follow") return;
    this.stopTour();
    const dir = this.along(e, el), chair = this.ui.xray ? null : this.seatAt(dir); if (chair && this.takeSeat(chair)) return;
    const g = this.ground, hit = (this.ui.xray && dir.y < -0.03 ? g.floorAlong(this.camera.position, dir, 60) : null) ?? g.cast(this.camera.position, dir, 60); let p: THREE.Vector3;
    if (hit) { const n = hit.normal.clone(); if (n.dot(dir) > 0) n.negate(); p = hit.point.clone(); if (Math.abs(n.y) < 0.5) p.addScaledVector(n.setY(0).normalize(), 0.7); p.y = hit.point.y; }
    else { if (dir.y > -0.02) return; const t = (this.world!.groundY - this.camera.position.y) / dir.y; if (t < 0 || t > 60) return; p = this.camera.position.clone().addScaledVector(dir, t); }
    const low = hit && Math.abs(hit.normal.y) < 0.5, y = g.height(p.x, low ? this.feet.y : p.y, p.z, low ? 1 : 0.5);
    if (y === null) return;
    p.y = y; g.resolve(p);
    const lane = p.distanceTo(this.feet) > 2.5 ? g.corridor(this.feet, Math.atan2(this.feet.x - p.x, this.feet.z - p.z)) : null; // along a corridor: stop on its middle line
    if (lane) { const along = (p.x - lane.p.x) * lane.d.x + (p.z - lane.p.z) * lane.d.z, q = lane.p.clone().addScaledVector(lane.d, along); if (Math.hypot(q.x - p.x, q.z - p.z) < lane.width / 2 && g.free(q.x, p.y, q.z)) { p.x = q.x; p.z = q.z; } }
    if (!g.free(p.x, p.y, p.z)) return;
    const dist = p.distanceTo(this.feet);
    if (this.sit) { this.getUp(p); return; }
    if (dist > 0.15) this.move = { t: 0, dur: Math.min(Math.max(dist / 3.2, 0.6), 4), from: this.feet.clone(), to: p };
    this.dirty = 3;
  }

  // ---- frame ---------------------------------------------------------------------------------------------------
  /** Called on every animation frame by the viewer; draws only while something changes. */
  frame() {
    const now = performance.now(), gap = now - this.last, dt = Math.min(gap / 1000, 0.1); this.last = now;
    const W = this.o.host.clientWidth || 1, H = this.o.host.clientHeight || 1;
    if (W !== this.w || H !== this.h) {
      this.w = W; this.h = H; if (this.o.renderer.getPixelRatio() !== this.ratio()) this.o.renderer.setPixelRatio(this.ratio()); this.o.renderer.setSize(W, H, false); this.camera.aspect = W / H; this.camera.fov = W < H ? 78 : 68; this.camera.updateProjectionMatrix();
      this.composer?.setPixelRatio(this.o.renderer.getPixelRatio()); this.composer?.setSize(W, H); this.dirty = 3;
    }
    if (!this.world || !this.ground) return; this.roam?.tick(dt);
    const before = this.camera.matrixWorld.elements.slice();
    if (this.sit && (this.remote || this.orbit || this.flight || this.hop || this.ride || this.tour)) this.unseat();
    if (this.remote) this.track(dt); else if (this.orbit) this.circle(dt); else if (this.flight) this.fly(dt); else if (this.hop) this.hopping(dt); else if (this.ride) { this.turnEyes(dt); this.riding(dt); this.place(dt); } else { this.turnEyes(dt); if (this.sit) this.sitting(dt); else if (this.tour) this.walkTour(dt); else if (this.move) this.glide(dt); else { this.walk(dt); this.carried(dt); } this.place(dt); }
    this.camera.updateMatrixWorld();
    if (this.camera.matrixWorld.elements.some((v, i) => Math.abs(v - before[i]!) > 1e-5)) this.dirty = 3;
    if (this.world.belts.length || this.mirror || this.screens) {
      this.view.setFromProjectionMatrix(this.viewM.multiplyMatrices(this.camera.projectionMatrix, this.viewI.copy(this.camera.matrixWorld).invert())); let seen = false;
      for (const e of this.world.belts) if (e.tick(dt, this.camera.position, this.view, this.ground, false)) seen = true;
      if (seen && !this.dirty && now - this.crowdAt > 30) { this.dirty = 1; this.crowdAt = now; }
    }
    const glass = !!this.mirror && this.xk < 0.5 && this.mirror.aim(this.camera, this.view, dt); let me: THREE.Object3D | null = null;
    if (glass && !this.ui.third && !this.airborne && !this.ride && !this.remote && (this.mirror!.away(this.head) ?? 99) < 30) { // the visitor shows in the mirror
      if (!this.avatar) this.embody(); const a = this.avatar!; if ((a.sit(this.settled, this.sit?.yaw ?? this.yaw, this.sit?.s.height ?? 0.46), a.pose(new THREE.Vector3(this.head.x, this.head.y - EYE + this.low, this.head.z), this.yaw, dt))) this.dirty = 3; a.root.visible = false; if (a.ready) me = a.root;
    }
    if (this.crowd) this.crowd.glass = glass ? this.mirror!.view : null; if (this.city) this.city.glass = glass ? this.mirror!.wide : null;
    if (this.crowd) { // moving people keep the picture alive, at 30 frames a second when nothing else moves
      const seen = this.crowd.tick(dt, this.camera, this.feet, this.ui.xray || this.xk > 0.35 || this.airborne || !!this.ride, this.ui.storeys[this.ui.storey]?.y ?? this.feet.y);
      if (seen && !this.dirty && now - this.crowdAt > 30) this.dirty = 1; if (this.dirty) this.crowdAt = now;
    }
    if (this.pals) { if (this.crowd) for (const q of this.pals.sitting()) this.crowd.yield(q.p); if (this.pals.tick(dt, this.camera, this.head, this.w, this.h, !!this.hop) && !this.dirty && now - this.crowdAt > 30) { this.dirty = 1; this.crowdAt = now; } }
    if (this.screens) { const c = this.crowd, news = this.screens.tick(dt, this.camera, this.view, this.o.renderer.toneMappingExposure, this.xk > 0 || this.ui.xray || (!!this.ride && this.ride.step === "go"), this.airborne, () => [...(c?.root.visible ? c.sitting() : []), ...(this.sit?.step === "on" ? [{ p: this.feet }] : []), ...(this.pals?.sitting() ?? [])], () => (c ? c.taken() : [])); if (news && !this.dirty && now - this.crowdAt > 30) { this.dirty = 1; this.crowdAt = now; } }
    if (this.city) { this.city.show(!this.hop); this.city.tick(this.dirty > 0); }
    this.doors(dt);
    const xt = this.ui.xray ? 1 : 0;
    if (this.xk !== xt) { this.xk = xt > this.xk ? Math.min(1, this.xk + dt / 1.3) : Math.max(0, this.xk - dt / 1.3); this.dirty = 3; }
    if (this.xk > 0 || this.fin.lens.uR.value > 0) this.lens();
    this.showLift(); if (this.cabin && !this.ride && !this.remote) { let open = 0; for (const s of this.cabin.lift.stops) open = Math.max(open, s.door.open); this.cabin.root.visible = open > 0; }
    this.light(dt); this.thin(); if (!this.airborne && !this.xk) this.glimpse(this.touch ? 1.2 : 1.6); if (!this.airborne) this.onStorey();
    if (!this.dirty && now - this.idle > 60) { this.idle = now; this.ground.warm(this.camera.position, 22); }
    if (this.dirty) this.idle = now + 200;
    if (this.envDue && now >= this.envDue) { this.envDue = 0; this.bakeEnv(); this.dirty = 3; }
    if (this.still) return; // finishes of other moments are on, only to be written down
    this.share(now); this.tellPose(now); this.notes.tick(this.dirty > 0);
    if (this.dirty <= 0) return;
    this.dirty--;
    if (this.mirror) { this.mirror.shine(this.sunDir, this.sun); }
    this.cast(); if (this.mirror && glass) this.mirror.take(this.level, me);
    if (this.composer && this.ao) { this.ao.enabled = this.xk < 0.02; this.composer.render(dt); } else this.o.renderer.render(this.scene, this.camera);
    this.notes.draw(); this.album(now);
    if (this.lent.length) { for (const b of this.lent) if ((b.miss ?? 0) >= BLIND) b.mesh.visible = false; this.lent.length = 0; }
    this.tune(gap);
  }
  private ratio() { const d = window.devicePixelRatio || 1; return this.level ? Math.min(d, this.best === 1 ? 1.25 : 1.75) : Math.min(d, 0.85 + this.soft); }
  /** On the lowest level the resolution still goes up, little by little, while there is time to spare. */
  private soft = 0; private softMost = 0.35;
  /** Keeps the walk smooth: contact shadows go first, then resolution. When there is room again, quality comes back, once per level. */
  private tune(gap: number) {
    if (this.airborne) { this.gaps.length = 0; return; } // seen from the air it shows the whole site and says little about the walk
    if (gap > 1500) return;
    this.gaps.push(gap); if (this.gaps.length < 90 && !(this.gaps.length >= 8 && this.gaps.reduce((a, b) => a + b, 0) > 2500)) return; // about two seconds of walking
    const mid = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]!; this.gaps = [];
const now = performance.now(), tried = this.tried; this.tried = 0;
    if (this.level === 0 && this.soft > 0 && mid > 27) { this.softMost = Math.max(0, this.soft - 0.1); this.soft = this.softMost; this.w = 0; this.dirty = 3; return; }
    if (this.level === 0 && mid < 18.5 && this.soft + 0.05 < this.softMost) { this.soft = Math.min(this.softMost, this.soft + 0.12); this.w = 0; this.dirty = 3; return; }
    // A lower picture that is hardly faster was not the remedy (the scene itself is heavy there): the better one comes back, and stays for a while.
    if (tried && mid > tried * 0.85 && this.level < this.best) { this.cap = (this.level + 1) as 1 | 2; this.keep = now + 45000; this.grade(this.cap); return; }
    if (mid > 36 && this.level > 0 && now > this.keep) { this.capAt = now; this.tried = mid; this.cap = (this.level - 1) as 0 | 1; this.grade(this.cap); }
    else if (mid < 20 && this.level === this.cap && this.cap < this.best && this.retries > 0 && now - this.capAt > 12000 * 2 ** (6 - this.retries)) { this.retries--; this.capAt = now; this.cap = (this.cap + 1) as 1 | 2; this.grade(this.cap); } // a heavy moment does not lower the picture for good
    else if (mid < 20 && this.level < this.cap) this.grade((this.level + 1) as 1 | 2);
  }
  /** Opening flight or relocation: the camera is up in the air. */
  get airborne() { return !!this.flight || !!this.hop || !!this.orbit; }
  private grade(l: 0 | 1 | 2) {
    this.level = l; this.gaps = [];
    if (l === 2 && !this.composer) this.effects();
    if (l < 2 && this.composer) { this.ao?.dispose(); this.composer.dispose(); this.composer = null; this.ao = null; }
    this.w = 0; this.dirty = 3; // the new size is set right before the next picture: changing it wipes the canvas
  }
  /** Moves the X-ray lens with the eyes; only the blocks it touches get a veil. */
  private lens() {
    this.fin.xray(ease(this.xk), this.camera.position, this.camera.getWorldDirection(new THREE.Vector3()));
    const { uC, uR } = this.fin.lens;
    if (this.soil) this.soil.visible = this.pit || uR.value > 0;
    for (const v of this.veils) v.mesh.visible = uR.value > 0 && v.box.distanceToPoint(uC.value) < uR.value;
  }
  /** Small things far away are not drawn, nor what stands behind walls: together they are most of the triangles. */
  private thin() {
    const c = this.camera.position, x = this.xk > 0, fly = this.airborne;
    if (this.thinAt.distanceTo(c) < 1.5 && this.thinX === x) return;
    this.thinAt.copy(c); this.thinX = x; this.veiled.length = 0;
    for (const b of this.world!.blocks) {
      const k = b.kind; if (k !== "furniture" && k !== "ceramic" && k !== "generic" && k !== "mep" && k !== "rail" && k !== "frame" && k !== "glass") continue;
      if (b.barrier) continue;
      const d = b.box.distanceToPoint(c), put = k === "furniture" || k === "ceramic", far = b.tiny ? 9 : put && fly && !this.hop ? (this.slice ? (this.level === 2 ? 110 : 60) : this.level === 2 ? 28 : 14) /* from the air little is seen of the rooms, and furniture is most of the triangles */ : k === "frame" || k === "glass" ? Infinity : this.hop ? 22 : fly ? 45 : k === "mep" && x ? 45 : k === "rail" || k === "generic" ? 40 : 18, on = !(x && put) && d < far && !(this.hop && b.box.min.y > this.fin.lens.uT.value);
      if (!on) { b.mesh.visible = false; b.miss = 0; continue; }
      if (x || fly || k === "mep" || d < 1.5) { b.mesh.visible = true; b.miss = 0; } else { this.veiled.push(b); b.mesh.visible = (b.miss ?? 0) < BLIND; }
    }
  }
  private readonly lent: Block[] = []; private calm = 0;
  private readonly veiled: Block[] = []; private turn_ = 0; private readonly was = new THREE.Vector3();
  /** Asks, a few blocks at a time, whether anything of them can be seen from here or from where the visitor is about to be. One glimpse shows a block; many failed ones hide it. */
  private glimpse(ms: number) {
    const l = this.veiled, g = this.ground; if (!l.length || !g) return;
    const t = performance.now(), c = this.camera.position, ahead = c.clone().sub(this.was); this.was.copy(c); this.calm = ahead.lengthSq() < 1e-6 ? this.calm + 1 : 0; if (this.calm > 240) return; // nothing new to find standing still if (ahead.length() > 1) ahead.set(0, 0, 0); ahead.setY(0).multiplyScalar(18);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let n = 0; n < 400; n++) {
      if ((n & 3) === 3 && performance.now() - t > ms) break;
      const q = l[this.turn_++ % l.length]!, p = q.geometry.getAttribute("position"), v = Math.floor(Math.random() * p.count);
      b.fromBufferAttribute(p as THREE.BufferAttribute, v); a.copy(c).addScaledVector(ahead, Math.random()); a.x += (Math.random() - 0.5) * 0.5; a.z += (Math.random() - 0.5) * 0.5;
      if (g.sees(a, b)) { q.miss = 0; if (!q.mesh.visible) { q.mesh.visible = true; this.dirty = Math.max(this.dirty, 1); } }
      else if ((q.miss = (q.miss ?? 0) + 1) === BLIND) q.mesh.visible = false;
    }
  }

  /** Sway of the head while walking: two rises per pair of steps, one lean to each side, following the distance really covered. */
  private stride(dt: number) {
    const s = this.sway, d = Math.hypot(this.feet.x - s.x, this.feet.z - s.z), v = dt > 0 && d < 1.5 ? Math.min(d / dt, 6) : 0; s.x = this.feet.x; s.z = this.feet.z;
    s.v += (v - s.v) * damp(8, dt); s.amp += ((this.ui.sway ? Math.min(1.25, s.v / 2) : 0) - s.amp) * damp(v > 0.2 ? 5 : 7, dt);
    if (s.amp < 0.004) { s.amp = 0; s.t = 0; s.off.set(0, 0, 0); return; }
    s.t += Math.min(2.9, s.v / (0.45 + 0.25 * s.v)) * dt; // steps; longer strides when fast
    const up = -Math.cos(s.t * 2 * Math.PI) * 0.026 * s.amp, side = Math.sin(s.t * Math.PI) * 0.02 * s.amp;
    s.off.set(Math.cos(this.yaw) * side, up, -Math.sin(this.yaw) * side); s.roll = -Math.sin(s.t * Math.PI) * 0.0045 * s.amp; s.nod = Math.cos(s.t * 2 * Math.PI) * 0.0022 * s.amp;
  }
  balance(on: boolean) { this.set({ sway: on }); this.dirty = 3; try { localStorage.setItem("ifm-sway", on ? "1" : "0"); } catch { /* private mode */ } }
  // ---- lifts ---------------------------------------------------------------------------------------------------
  private lifts: Lift[] = []; private cabin: Cabin | null = null; private near: { lift: Lift; at: number } | null = null;
  private ride: { lift: Lift; from: LiftStop; to: LiftStop; step: "call" | "in" | "turn" | "go" | "open" | "out"; t: number; dur: number; a: THREE.Vector3; b: THREE.Vector3; yaw0: number; yaw: number; y: number } | null = null;
  /** The visitor is being carried: across the plan or in a lift. */
  private get busy() { return !!this.hop || !!this.ride; }
  private front2(l: Lift, s: LiftStop) { const x = l.x - l.into.x * 1.15, z = l.z - l.into.z * 1.15; return this.landing(x, z, s.y, 0.6) ?? new THREE.Vector3(x, s.y, z); }
  private cabinFor(l: Lift) { if (this.cabin?.lift !== l) { this.cabin?.dispose(); this.cabin = new Cabin(l); this.scene.add(this.cabin.root); } this.cabin.root.visible = true; return this.cabin; }
  /** Calls the lift within reach and takes the visitor to one of its floors. */
  lift(stop: number) {
    const n = this.near, to = n?.lift.stops[stop]; if (!n || !to || stop === n.at || this.busy || this.flight || this.ui.xray || this.ui.mode === "follow") return;
    this.stopTour(); this.board(n.lift, n.at, to);
  }
  private board(l: Lift, from: number, to: LiftStop) {
    const n = { lift: l, at: from }; this.move = null; this.lane = null; this.speed.set(0, 0);
    this.ride = { lift: n.lift, from: n.lift.stops[n.at]!, to, step: "call", t: 0, dur: 0, a: this.feet.clone(), b: this.front2(n.lift, n.lift.stops[n.at]!), yaw0: this.yaw, yaw: Math.atan2(-n.lift.into.x, -n.lift.into.z), y: n.lift.stops[n.at]!.y };
    this.ride.dur = Math.max(0.9, this.ride.a.distanceTo(this.ride.b) / 1.6); this.cabinFor(n.lift); this.near = null; this.set({ door: null }); this.showLift();
  }
  private riding(dt: number) {
    const r = this.ride!, l = r.lift, inside = new THREE.Vector3(l.x, r.y, l.z).addScaledVector(l.into, 0.2 + (l.depth - 0.2) * 0.52).addScaledVector(l.along, (l.right - l.left) / 2), k0 = r.dur ? Math.min(1, r.t / r.dur) : 1;
    r.t += dt; const k = r.dur ? Math.min(1, r.t / r.dur) : 1, e = ease(k), next = (step: NonNullable<typeof this.ride>["step"], dur: number, to?: THREE.Vector3, yaw?: number) => { r.step = step; r.t = 0; r.dur = dur; r.a = this.feet.clone(); r.b = to ?? this.feet.clone(); r.yaw0 = this.wantYaw; r.yaw = yaw ?? this.wantYaw; };
    const steer = () => { this.wantYaw = r.yaw0 + wrap(r.yaw - r.yaw0) * e; this.wantPitch += ((r.step === "turn" ? 0.16 : 0) - this.wantPitch) * damp(3, dt); }, step = () => { this.feet.lerpVectors(r.a, r.b, e); }, out = Math.atan2(l.into.x, l.into.z);
    const at = r.step === "open" || r.step === "out" ? r.to : r.from; this.dirty = 3;
    if (r.step === "call") { step(); steer(); if (k > 0.5) at.door.hold = true; if (k >= 1 && at.door.open >= 1) next("in", 1.5, inside); }
    else if (r.step === "in") { step(); steer(); if (k >= 1) next("turn", 1.3, undefined, out); }
    else if (r.step === "turn") { steer(); at.door.hold = false; if (k >= 1 && at.door.open <= 0) next("go", Math.min(12, Math.max(3, 1.4 + Math.abs(r.to.y - r.from.y) / 1.7))); }
    else if (r.step === "go") { const was = r.y; r.y = r.from.y + (r.to.y - r.from.y) * e; this.feet.y = r.y; this.eyeY += r.y - was; if (k >= 1 && k0 < 1) { r.y = r.to.y; this.feet.y = r.y; } if (k >= 1 && r.t > r.dur + 0.35) next("open", 0); }
    else if (r.step === "open") { at.door.hold = true; if (at.door.open >= 1) next("out", 1.6, this.front2(l, r.to), out); }
    else { step(); steer(); if (k >= 1) { at.door.hold = false; this.ride = null; this.shadowAt.x = this.indoorAt.x = 1e9; this.world!.root.visible = true; this.showLift(); return; } }
    const shut = r.step === "go"; this.world!.root.visible = !shut; // behind closed doors nothing else is seen, whatever crosses the shaft in the model
    let here = r.from; for (const s of l.stops) if (Math.abs(s.y - r.y) < Math.abs(here.y - r.y)) here = s;
    this.cabin!.set(r.y, shut ? 0 : at.door.open, plain(here.name), shut || r.step === "turn" ? (r.to.y > r.from.y ? 1 : -1) : 0);
  }
  /** Which lift can be called from here, for the panel on the screen. */
  private showLift() {
    let v: VisitUi["lift"] = null;
    if (this.ride) v = { stops: this.ride.lift.stops.map((s) => ({ name: plain(s.name), here: false })), going: plain(this.ride.to.name) };
    else {
      this.near = null;
      if (!this.ui.xray && !this.hop && !this.flight && this.ui.mode === "walk") { let best = 2.6; for (const l of this.lifts) l.stops.forEach((s, at) => { if (Math.abs(this.feet.y - s.y) > 1) return; const dx = l.x - this.feet.x, dz = l.z - this.feet.z, d = Math.hypot(dx, dz), before = dx * l.into.x + dz * l.into.z; if (d < best && before > 0.1 && (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / (d || 1) > 0.5) { best = d; this.near = { lift: l, at }; } }); }
      const n = this.near as { lift: Lift; at: number } | null; if (n) v = { stops: n.lift.stops.map((s, i) => ({ name: plain(s.name), here: i === n.at })), going: null };
    }
    if (JSON.stringify(v) !== JSON.stringify(this.ui.lift)) this.set({ lift: v });
  }
  /** Third person on or off. */
  behind(on: boolean) { if (this.orbit) this.grounded(); this.arm = 0; this.set({ third: on }); this.dirty = 3; if (this.sit && this.sit.step !== "to") this.yaw = this.wantYaw = on ? this.facing(this.sit) : this.sit.yaw; if (!on && this.avatar) this.avatar.root.visible = false; }
  /** Chooses the person seen in third person. */
  async person(id: string) {
    const was = this.ui.who; this.set({ who: personOf(id).id }); if (!this.ui.third) this.behind(true); this.dirty = 3;
    if (this.avatar && !(await this.avatar.wear(this.ui.who))) { this.set({ who: this.avatar.who || was }); return false; }
    this.crowd?.as(this.ui.who);
    try { localStorage.setItem("ifm-who", this.ui.who); } catch { /* private mode */ }
    return true;
  }
  private embody() { this.avatar = new Avatar(() => { this.dirty = 3; }, this.o.people); this.scene.add(this.avatar.root); void this.avatar.wear(this.ui.who); }
  /** Camera on an arm behind the visitor, over the right shoulder; walls, ceilings and closed doors shorten the arm. */
  private rig(dt: number) {
    if (!this.avatar) this.embody();
    const a = this.avatar!, h = this.head, full = this.camera.aspect < 1 ? 3.4 : 3.2;
    // Under a low ceiling the camera comes down to the shoulders, well clear of it.
    const away = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), room = (d: number) => this.ground!.cast(h.clone().addScaledVector(away, d), UP, 3)?.distance ?? 3, over = this.ui.xray ? 3 : Math.min(room(0), room(Math.min(this.arm, full) * 0.5), room(Math.max(0, this.arm - 0.1)));
    const lift = Math.max(-0.05, Math.min(1, (over - 0.85) / 0.62)); if (this.arm === 0) this.raise = lift; else this.raise += (lift - this.raise) * damp(3, dt); if (Math.abs(lift - this.raise) > 0.004) this.dirty = 3;
    const tilt = 0.15 * this.raise, high = 0.14 * this.raise, top = Math.asin(Math.max(0.02, Math.min(1, (over - 0.5 - high) / full))), turn = new THREE.Euler(Math.max(this.pitch * 0.9 - tilt, -top), this.yaw, 0, "YXZ");
    const pivot = h.clone(); pivot.y += high;
    const reach = (from: THREE.Vector3, d: THREE.Vector3, far: number) => {
      if (this.ride) return 0; // no room behind the visitor in the cabin
      if (this.ui.xray) return far;
      let r = Math.min(far, (this.ground!.cast(from, d, far + 0.3)?.distance ?? 1e9) - 0.25);
      for (const x of this.world!.doors) { // leaves are not part of the walls
        if (!x.leaves.length || x.flap || x.open > 0.5 || Math.abs(this.feet.y - x.base) > 1.3) continue;
        const n = (from.x - x.center.x) * x.normal.x + (from.z - x.center.z) * x.normal.z, g = d.x * x.normal.x + d.z * x.normal.z; if (n * g >= 0) continue;
        const t = -n / g, u = (from.x + d.x * t - x.center.x) * x.along.x + (from.z + d.z * t - x.center.z) * x.along.z; if (Math.abs(u) < x.width / 2 && t - 0.2 < r) r = t - 0.2;
      }
      return Math.max(0, r);
    };
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); pivot.addScaledVector(side, reach(pivot, side, this.camera.aspect < 1 ? 0.18 : 0.42));
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(turn), want = reach(pivot, dir, full);
    this.arm = want < this.arm ? want : this.arm + (want - this.arm) * damp(4, dt); // in at once, out gently
    if (Math.abs(want - this.arm) > 0.004) this.dirty = 3;
    const close = this.arm < 0.75, k = Math.min(1, Math.max(0, (this.arm - 0.35) / 0.4)); // against a wall it becomes the view of the eyes
    this.camera.position.copy(h).lerp(pivot, k).addScaledVector(dir, close ? this.arm * k : this.arm); this.camera.rotation.copy(turn).x = this.pitch * (1 - k * 0.1) - tilt * k;
    if ((a.sit(this.settled, this.sit?.yaw ?? this.yaw, this.sit?.s.height ?? 0.46), a.pose(new THREE.Vector3(h.x, h.y - EYE + this.low, h.z), this.yaw, dt))) this.dirty = 3;
    a.root.visible = !close && a.ready;
  }
  private place(dt: number) {
    const quick = damp(this.ui.look === "off" ? 18 : 40, dt);
    this.yaw += wrap(this.wantYaw - this.yaw) * quick; this.pitch += (this.wantPitch - this.pitch) * quick;
    this.eyeY += (this.feet.y + EYE - this.low - this.eyeY) * damp(11, dt); // steps feel like a ramp
    this.stride(dt); const s = this.sway;
    this.head.set(this.feet.x, this.eyeY, this.feet.z);
    if (this.ui.third) { this.rig(dt); return; }
    this.camera.position.copy(this.head).add(s.off); this.camera.rotation.set(this.pitch + (s.amp ? s.nod : 0), this.yaw, s.amp ? s.roll : 0);
  }
  private walk(dt: number) {
    const k = this.keys, arrows = (k.has("ArrowRight") ? 1 : 0) - (k.has("ArrowLeft") ? 1 : 0), aside = k.has("KeyZ") || this.ui.look !== "off" ? arrows : 0, turn = aside ? 0 : -arrows; // sideways with Z held, or whenever the mouse does the turning
    if (turn) { this.wantYaw += turn * 1.7 * dt; this.dirty = 3; }
    const rise = (k.has("ArrowUp") ? 1 : 0) - (k.has("ArrowDown") ? 1 : 0), look = k.has("Control"); // Ctrl + arrow: look up or down, standing still
    if (look && rise) { this.wantPitch = Math.max(-1.35, Math.min(1.35, this.wantPitch + rise * 1.1 * dt)); this.dirty = 3; }
    let f = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0) + (look ? 0 : rise) - this.joy.y, s = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0) + aside + this.joy.x;
    if (this.follows(f, s, turn !== 0 || (look && rise !== 0), dt)) s = 0;
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const v = k.has("Shift") ? 4.4 : 2.1;
    this.speed.x += (s * v - this.speed.x) * damp(9, dt); this.speed.y += (f * v - this.speed.y) * damp(9, dt);
    if (this.speed.length() < 0.02) { this.speed.set(0, 0); return; }
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let dx = (-sn * this.speed.y + cs * this.speed.x) * dt, dz = (-cs * this.speed.y - sn * this.speed.x) * dt;
    if (this.lane) { // drifts gently to the middle, never faster than a natural step aside
      const { p, d } = this.lane, off = (p.x - this.feet.x) * -d.z + (p.z - this.feet.z) * d.x, v2 = Math.max(-0.6, Math.min(0.6, off * 1.6)) * Math.min(1, Math.abs(this.speed.y)) * dt;
      dx += -d.z * v2; dz += d.x * v2;
    }
    if (this.crowd && !this.ui.xray && this.crowd.blocks(this.feet, dx, dz) && (this.shove += dt) < 0.6) return; if (this.shove > 0) this.shove = Math.max(0, this.shove - dt * 0.4); // people stop the visitor for a moment, never for good
    const n = Math.ceil(Math.hypot(dx, dz) / 0.1) || 1;
    for (let i = 0; i < n; i++) { const [ax, az] = this.shut(dx / n, dz / n); if ((!ax && !az) || !(this.through(ax, az) || this.ground!.step(this.feet, ax, az))) break; }
    this.dirty = 3;
  }
  /** Going forward in a corridor: keeps to its middle line and faces along it. Turning, stepping aside or dragging the view takes over at once. */
  private follows(f: number, s: number, turning: boolean, dt: number): boolean {
    const now = performance.now();
    if (this.ui.xray) { this.lane = null; return false; } // walls do not lead the way when they can be walked through
    if (f < 0.4 || Math.abs(s) > 0.38 || turning || this.dragging) { this.lane = null; this.laneAt.x = 1e9; if (turning || this.dragging || Math.abs(s) > 0.38) this.laneOff = now + 700; return false; }
    if (now < this.laneOff) return false;
    if (this.laneAt.distanceTo(this.feet) > 0.35) {
      this.laneAt.copy(this.feet);
      const c = this.ground!.corridor(this.feet, this.wantYaw);
      if (c) { this.lane = c; this.laneSeen = 0; } else if (this.lane && (this.laneSeen += 0.35) > 2.6) this.lane = null; // open doors and niches interrupt the walls: hold the line for a while
    }
    if (this.lane && Math.abs(wrap(Math.atan2(-this.lane.d.x, -this.lane.d.z) - this.wantYaw)) > 0.65) { this.lane = null; this.laneAt.x = 1e9; } // heading elsewhere: that line no longer counts
    if (!this.lane) return false;
    const { d } = this.lane; this.wantYaw += wrap(Math.atan2(-d.x, -d.z) - this.wantYaw) * damp(2.2, dt);
    return true;
  }
  private readonly view = new THREE.Frustum(); private readonly viewM = new THREE.Matrix4(); private readonly viewI = new THREE.Matrix4(); private readonly by = new THREE.Vector3();
  /** Standing on an escalator: the step takes the visitor along, and that counts as no walking. */
  private carried(dt: number): number {
    const f = this.feet, e = this.ground!.belt(f.x, f.y, f.z); if (!e) return 0;
    const d = e.carry(f.x, f.z, dt, this.by); f.x += d.x; f.z += d.z; f.y = e.top(f.x, f.z); this.sway.x += d.x; this.sway.z += d.z; this.avatar?.drift(d); this.dirty = 3; return Math.hypot(d.x, d.z);
  }
  private glide(dt: number) {
    const m = this.move!; m.t += dt; const k = Math.min(m.t / m.dur, 1);
    this.feet.lerpVectors(m.from, m.to, ease(k)); this.dirty = 3;
    if (k >= 1) this.move = null;
  }
  private aim(to: THREE.Vector3, from: THREE.Vector3) { const d = to.clone().sub(from); return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; }
  private fly(dt: number) {
    const f = this.flight!; f.t += dt; const k = Math.min(f.t / f.dur, 1), e = ease(k), p = f.path.getPoint(e), a = this.aim(f.look.getPoint(e), p);
    const blend = Math.max(0, (k - 0.85) / 0.15), yaw = a.yaw + wrap(f.yaw - a.yaw) * blend, pitch = a.pitch * (1 - blend);
    this.camera.position.copy(p); this.head.copy(p); this.camera.rotation.set(pitch, yaw, 0); this.yaw = yaw; this.pitch = pitch; this.dirty = 3;
    if (k >= 1 && f.walkIn) { this.flight = null; this.stand(f.end, f.yaw); this.set({ mode: "walk" }); }
    else if (k >= 1 && !this.ui.veil) { this.set({ veil: true }); setTimeout(() => { if (this.dead) return; if (this.flight === f) this.skip(); this.set({ veil: false }); }, 300); }
  }
  /** Guided tour: unhurried walk through each room, with a slow look around in the middle of it. */
  private walkTour(dt: number) {
    const t = this.tour!, step = t.legs[t.leg], leg = step?.p; this.dirty = 3;
    if (t.x > 0 && (t.x -= dt) <= 0) { t.x = 0; this.xray(false, true); }
    if (!step || !leg) { if (t.done) { if (t.x > 0) this.xray(false, true); this.tour = null; const r = this.roam; if (r) void r.next(); else this.stopTour(); } else { this.wantYaw += dt * 0.25; this.wantPitch *= 1 - damp(2, dt); } return; } // the next floor is still being worked out
    const see = () => { if (!this.ui.xray) { this.xray(true, true); t.x = 7.5; } };
    if (step.see === "way" && t.at === 0 && t.turn <= 0) { step.see = undefined; see(); }
    if ((t.homeIn = (t.homeIn ?? 0) - dt) <= 0) { t.homeIn = 0.3; t.home = t.plan && Math.abs(this.feet.y - t.plan.level) < 1.5 && !this.ground!.covered(this.feet) ? t.plan.home(this.feet) : null; }
    const home = t.home ? this.aim(t.home, this.feet).yaw : null; // outside, the building stays in sight
    if (t.turn > 0 && home !== null) { this.wantYaw += wrap(home + Math.sin((6.5 - t.turn) * 0.97) * 0.4 - this.wantYaw) * damp(1.6, dt); this.wantPitch += (0.1 - this.wantPitch) * damp(2, dt); t.turn -= dt; if (t.turn <= 0) { t.leg++; t.at = 0; t.v = 0; } return; }
    if (t.turn > 0) { const s = Math.min(1, t.turn / 0.8, (6.5 - t.turn) / 0.8 + 0.05); this.wantYaw += dt * 0.62 * Math.max(0, s); this.wantPitch *= 1 - damp(2, dt); t.turn -= dt; if (t.turn <= 0) { t.leg++; t.at = 0; t.v = 0; } return; }
    if (!step.gates) { [step.p, step.gates] = this.doorways(leg); return; }
    const wait = this.gate(step.gates, leg, t.at, dt);
    const rest = leg.slice(t.at + 1), left = this.feet.distanceTo(rest[0] ?? this.feet) + rest.slice(1).reduce((s, p, i) => s + p.distanceTo(rest[i]!), 0);
    const target = this.ahead(leg, t.at, 1.4), a = this.aim(target, this.feet); if (home !== null) { const d = wrap(home - a.yaw), most = this.ui.third ? 1 : 0.6; t.side = Math.abs(d) > 2.4 && t.side ? t.side : Math.sign(d); a.yaw += Math.abs(d) < most ? d : most * t.side; }
    const off = Math.abs(wrap(a.yaw - this.wantYaw));
    if (left > 0.4) this.wantYaw += wrap(a.yaw - this.wantYaw) * damp(step.stair ? 3 : 1.9, dt);
    this.wantPitch += (Math.max(-0.42, Math.min(0.3, Math.atan2(target.y - this.feet.y, 1.4) * 0.6)) - this.wantPitch) * damp(2, dt);
    t.v += (Math.min(step.stair ? 0.85 : 1.25, 0.25 + left) * (off > 1.1 ? 0.15 : 1) * (wait ? 0 : 1) - t.v) * damp(wait ? 7 : 2.5, dt); // turns before setting off, and waits for the door to open
    const lift = this.ground!.belt(this.feet.x, this.feet.y, this.feet.z); if (lift) t.v = 0.3; // carried, standing still
    let go = t.v * dt, slope = 0; if (lift) { const d = lift.carry(this.feet.x, this.feet.z, dt, this.by); go = Math.hypot(d.x, d.z); this.sway.x += d.x; this.sway.z += d.z; this.avatar?.drift(d); }
    while (go > 0 && t.at < leg.length - 1) { const q = leg[t.at + 1]!, d = Math.hypot(q.x - this.feet.x, q.z - this.feet.z); if (d <= go + 0.01) { this.feet.x = q.x; this.feet.z = q.z; go -= d; t.at++; } else { this.feet.x += ((q.x - this.feet.x) / d) * go; this.feet.z += ((q.z - this.feet.z) / d) * go; slope = ((q.y - this.feet.y) / d) * go; go = 0; } }
    const y = this.ground!.height(this.feet.x, this.feet.y, this.feet.z, 0.5); if (lift) this.feet.y = lift.top(this.feet.x, this.feet.z); else if (y !== null) this.feet.y = y; else this.feet.y += slope; // over a gap in the stair
    if (t.at < leg.length - 1) return;
    if (!step.pass) { t.turn = 6.5; if (step.see === "stop") { step.see = undefined; see(); this.notes.lend([]); this.roam && this.set({ roam: "Raio X" }); } else this.roam?.room(); return; }
    t.leg++; t.at = 0; if (step.ride) { t.v = 0; if (this.ui.xray) this.xray(false); t.x = 0; this.board(step.ride.lift, step.ride.from, step.ride.lift.stops[step.ride.to]!); }
  }
  /** Every door on the way is walked through straight, down its middle, far enough to clear the open leaf before turning. */
  private doorways(leg: THREE.Vector3[]): [THREE.Vector3[], Gate[]] {
    const g = this.ground!; let l = leg.slice(); const gates: Gate[] = [], met = new Set<Door>(), up = new THREE.Vector3();
    const open = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a).setY(0), L = d.length(); if (L < 0.05) return true; d.divideScalar(L); return [-0.2, 0, 0.2].every((k) => !g.cast(up.set(a.x - d.z * k, Math.max(a.y, b.y) + 1.1, a.z + d.x * k), d, L)); };
    for (let k = 0; k < l.length - 1; k++) for (const x of this.world!.doors) {
      if (!x.leaves.length || x.lift || met.has(x)) continue; const a = l[k]!, b = l[k + 1]!; if (Math.abs(a.y - x.base) > 0.7) continue;
      const n0 = (a.x - x.center.x) * x.normal.x + (a.z - x.center.z) * x.normal.z, n1 = (b.x - x.center.x) * x.normal.x + (b.z - x.center.z) * x.normal.z; if (n0 * n1 > 0 || n0 === n1) continue;
      const c = a.clone().lerp(b, n0 / (n0 - n1)); if (Math.abs((c.x - x.center.x) * x.along.x + (c.z - x.center.z) * x.along.z) > x.width / 2 + 0.1) continue;
      met.add(x); const s = n1 > n0 ? 1 : -1, turns = x.leaves.every((q) => !q.slide && !q.whole && !q.flap && !q.roll), w = turns ? x.width / x.leaves.length : 0, side = x.swing || (x.open > 0 ? x.side : this.side(x, a));
      const post = (sign: number, far: number) => { for (let d = far; d >= 0.3; d -= 0.12) { const q = new THREE.Vector3(x.center.x + x.normal.x * s * sign * d, a.y, x.center.z + x.normal.z * s * sign * d), y = g.height(q.x, q.y, q.z, 0.6); if (y !== null && g.free(q.x, y, q.z, 0.2, true)) { q.y = y; return q; } } return null; };
      const toward = w > 0 && side === -s, p = post(-1, toward ? w + 0.35 : 0.5), q = post(1, w > 0 && !toward ? w + 0.35 : 0.5); if (!p || !q) { gates.push({ x, c, i: k, stop: toward ? w + 0.3 : 0.7 }); continue; }
      const off = (v: THREE.Vector3, sign: number) => ((v.x - x.center.x) * x.normal.x + (v.z - x.center.z) * x.normal.z) * s * sign, dp = off(p, -1), dq = off(q, 1);
      let i = k; while (i > 0 && (off(l[i]!, -1) < dp || !open(l[i]!, p)) && k - i < 40) i--; if (!open(l[i]!, p)) i = k;
      let j = k + 1; while (j < l.length - 1 && (off(l[j]!, 1) < dq || !open(q, l[j]!)) && j - k < 40) j++; if (!open(q, l[j]!)) j = k + 1;
      l = [...l.slice(0, i + 1), p, q, ...l.slice(j)]; for (const o of gates) if (o.i > i) o.i = i; gates.push({ x, c: x.center.clone().setY(a.y), i: i + 1, stop: toward ? w + 0.3 : 0.7 }); k = i + 1;
    }
    return [l, gates];
  }
  /** The next door on the way opens in time; until it does, the visitor stands clear of the leaf. */
  private gate(gates: Gate[], leg: THREE.Vector3[], at: number, dt: number): boolean {
    this.due.clear(); let wait = false;
    for (const o of gates) {
      if (o.i < at || o.done) continue; let d = 0, p = this.feet; for (let i = at + 1; i <= o.i; i++) { d += p.distanceTo(leg[i]!); p = leg[i]!; } d += Math.hypot(p.x - o.c.x, p.z - o.c.z);
      const roll = !!o.x.leaves[0]!.roll; if (d > (roll ? 3.6 : 2.6)) continue; this.due.add(o.x); if (d < 0.12) o.done = true;
      if (d < o.stop + (roll ? 0.3 : 0) && d > 0.35 && o.x.open < (roll ? 0.95 : 0.85) && (o.t = (o.t ?? 0) + dt) < 4) wait = true;
    }
    return wait;
  }
  /** doors the tour is about to go through */ private readonly due = new Set<Door>();
  private ahead(leg: THREE.Vector3[], at: number, d: number) { let p = this.feet; for (let i = at + 1; i < leg.length; i++) { const s = p.distanceTo(leg[i]!); if (s >= d) return p.clone().lerp(leg[i]!, d / s); d -= s; p = leg[i]!; } return p.clone(); }
  private track(dt: number) {
    const L = this.remote!.ride, lf = L && this.lifts[L[0]]; // the presenter is in a lift
    if (L && lf) { const y = L[1] + this.o.origin.y; let here = lf.stops[0]!; for (const q of lf.stops) if (Math.abs(q.y - y) < Math.abs(here.y - y)) here = q; this.cabinFor(lf).set(y, L[2], plain(here.name), L[2] ? 0 : (lf.stops[L[3]]?.y ?? y) > y ? 1 : -1); this.world!.root.visible = L[2] > 0; this.dirty = 3; } else { this.world!.root.visible = true; if (this.cabin) this.cabin.root.visible = false; }
    const s = this.remote!; const e = this.eye(s), up = s.top !== undefined, c = this.head, k = damp(9, dt);
    this.fin.lens.uT.value = s.top === undefined ? 1e9 : s.top + this.o.origin.y; const q = s.cut; if (q) this.fin.lens.uS.value.set(q[0], (this.world?.groundY ?? 0) + 0.12, q[1], q[2] + q[0] * this.o.origin.x + q[1] * this.o.origin.z); else this.fin.lens.uS.value.set(0, 0, 0, NONE);
    if (c.distanceTo(e) > 12 && !this.flight) c.copy(e); else c.lerp(e, k);
    this.yaw += wrap(s.yaw - this.yaw) * k; this.pitch += (s.pitch - this.pitch) * k; this.wantYaw = this.yaw; this.wantPitch = this.pitch;
    this.camera.rotation.set(this.pitch, this.yaw, 0); this.feet.set(c.x, c.y - EYE, c.z); this.eyeY = c.y;
    if (this.ui.third && !up) this.rig(dt); else { this.camera.position.copy(c); if (this.avatar) this.avatar.root.visible = false; }
  }

  /** On touch screens, in the guided tour and when going to a clicked place, doors open by themselves. */
  private get hands() { return !this.touch && !this.sit && !this.move && !this.tour && !this.flight && !this.hop; }
  private reach(x: Door) {
    const c = this.head, dx = c.x - x.center.x, dz = c.z - x.center.z, u = Math.max(0, Math.abs(dx * x.along.x + dz * x.along.z) - x.width / 2), n = dx * x.normal.x + dz * x.normal.z;
    return Math.abs(c.y - EYE - x.base) < 1.3 ? Math.hypot(u, n) : Infinity;
  }
  /** The door within arm's reach that the visitor is looking at. */
  private doorAhead(): Door | null {
    const sn = -Math.sin(this.yaw), cs = -Math.cos(this.yaw); let best: Door | null = null, d = 2.4;
    for (const x of this.world!.doors) {
      if (!x.leaves.length || x.lift) continue;
      const r = this.reach(x), dx = x.center.x - this.head.x, dz = x.center.z - this.head.z;
      const ahead = dx * x.normal.x + dz * x.normal.z, look = sn * x.normal.x + cs * x.normal.z, t = Math.abs(look) > 0.15 ? ahead / look : -1, aimed = t > 0 && t < 2.6 && Math.abs((this.head.x + sn * t - x.center.x) * x.along.x + (this.head.z + cs * t - x.center.z) * x.along.z) < x.width / 2; // the one the eyes point at comes first
      if (aimed && r < 2.4 && r - 3 < d) { d = r - 3; best = x; continue; }
      if (r < d && (dx * sn + dz * cs) / (Math.hypot(dx, dz) || 1) > (r < 0.7 ? -0.2 : 0.35)) { d = r; best = x; }
    }
    return best;
  }
  useDoor() { if (!this.world || this.ui.xray || this.ui.mode === "follow") return; const x = this.doorAhead(); if (!x) return; const open = x.hold || x.auto; const c = x.center; for (const y of this.world.doors) if (y === x || (Math.hypot(y.center.x - c.x, y.center.z - c.z) < 0.4 && Math.abs(y.base - x.base) < 0.5)) { y.hold = !open; y.auto = false; } this.dirty = 3; } // frame and leaf may be two doors in the file
  /** Which way a door swings now: as designed, or away from the visitor unless there is a wall there. */
  private side(x: Door, from: THREE.Vector3 = this.head): number {
    if (x.swing) return x.swing;
    const n = x.normal, away = (x.center.x - from.x) * n.x + (x.center.z - from.z) * n.z >= 0 ? 1 : -1, l = x.leaves[0]; if (!l) return away;
    const room = (s: number) => { const o = l.group.position.clone().addScaledVector(x.along, l.sign * 0.12).setY(x.base + 1.1).addScaledVector(n, s * 0.12); return this.ground!.cast(o, n.clone().multiplyScalar(s), 0.8)?.distance ?? 0.8; };
    return room(away) < 0.45 && room(-away) > 0.6 ? -away : away;
  }
  /** Standing where the leaf comes through: step back, as anyone would. */
  private stepBack(x: Door, dt: number) {
    if (!this.hands || x.open >= 0.8 || !x.leaves.some((l) => !l.slide && !l.whole && !l.flap && !l.roll)) return;
    const rx = this.feet.x - x.center.x, rz = this.feet.z - x.center.z, n = (rx * x.normal.x + rz * x.normal.z) * x.side, u = rx * x.along.x + rz * x.along.z, need = x.width / x.leaves.length + 0.25;
    if (n > 0 && n < need && Math.abs(u) < x.width / 2 + 0.2) for (let i = 0; i < 3; i++) this.ground!.step(this.feet, x.normal.x * x.side * 0.8 * dt, x.normal.z * x.side * 0.8 * dt);
  }
  /** An open door always lets people through, whatever the file has left in the opening. */
  private through(dx: number, dz: number): boolean {
    for (const x of this.world!.doors) {
      if (x.lift || (x.closet && !x.flap) || (x.leaves.length && x.open <= (x.leaves[0]!.roll ? 0.72 : 0.55) && !this.ui.xray) || Math.abs(this.feet.y - x.base) > 0.6) continue;
      const rx = this.feet.x - x.center.x, rz = this.feet.z - x.center.z, n = rx * x.normal.x + rz * x.normal.z, u = rx * x.along.x + rz * x.along.z, lim = Math.max(0.08, x.width / 2 - 0.3);
      if (Math.abs(n) > 0.55 || Math.abs(u) > lim + 0.12) continue;
      const go = dx * x.normal.x + dz * x.normal.z, nu = Math.max(-lim, Math.min(lim, u + dx * x.along.x + dz * x.along.z)), px = x.center.x + x.normal.x * (n + go) + x.along.x * nu, pz = x.center.z + x.normal.z * (n + go) + x.along.z * nu, y = this.ground!.height(px, this.feet.y, pz, 0.6);
      if (y === null) continue;
      this.feet.set(px, y, pz); return true;
    }
    return false;
  }
  /** A closed door stops who is walking; the step keeps only its part along the door. */
  private shut(dx: number, dz: number): [number, number] {
    if (!this.hands || this.ui.xray) return [dx, dz];
    for (const x of this.world!.doors) {
      if (!x.leaves.length || x.open > (x.leaves[0]!.roll ? 0.72 : 0.55) || Math.abs(this.feet.y - x.base) > 1.3) continue;
      const rx = this.feet.x - x.center.x, rz = this.feet.z - x.center.z, n = rx * x.normal.x + rz * x.normal.z, go = dx * x.normal.x + dz * x.normal.z, u = rx * x.along.x + rz * x.along.z;
      if (Math.abs(u) < x.width / 2 + 0.05 && Math.abs(n + go) < 0.3 && n * go < 0) { dx -= go * x.normal.x; dz -= go * x.normal.z; }
    }
    return [dx, dz];
  }
  private doors(dt: number) {
    const c = this.head, d = new THREE.Vector3(), remote = this.remote ? new Set(this.remote.doors ?? []) : null; let moved = false;
    this.world!.doors.forEach((x, i) => {
      const near = d.subVectors(x.center, c), far = near.length(), r = this.reach(x);
      for (const l of x.leaves) l.group.visible = this.xk === 0 && (far < 45 || this.airborne) && !(l.whole && x.open > 0.5);
      const roll = !!x.leaves[0]?.roll;
      x.auto = !remote && !x.lift && this.tour && !this.ui.xray ? this.due.has(x) || (x.auto && r < (roll ? 3.2 : 1.9)) : !remote && !x.lift && r < (roll ? 3.2 : 1.9) && (x.auto || (!this.hands && (!x.closet || (r < 1.1 && this.doorAhead() === x)))); // once open by itself, stays so until the visitor leaves
      const pal = !x.lift && !x.closet && this.pals ? this.pals.at(x.center, x.base, (roll ? 2.4 : 1.4) + x.width * 0.2) : null, guest = this.crowd && !this.ui.xray && !x.lift ? x.guest : undefined, want = (remote?.has(i) || (!remote && (x.hold || x.auto)) || guest || pal) ? 1 : 0;
      if (want === x.open) return;
      if (x.open === 0) x.side = this.side(x, !x.hold && !x.auto ? guest ?? pal ?? undefined : undefined);
      if (this.crowd && !this.ui.xray && !x.lift && (want ? x.open === 0 && guest && !x.hold && !x.auto : true) && this.crowd.inWay(x, want ? guest : undefined)) { x.stuck = (x.stuck ?? 0) + dt; if (x.stuck < (want ? 2 : 20)) return; } else x.stuck = 0; // the leaf does not go through people
      if (want && !x.lift) this.stepBack(x, dt);
      x.open = want ? Math.min(1, x.open + dt * (roll ? 0.62 : 1.9)) : Math.max(0, x.open - dt * (roll ? 0.5 : 1.6)); moved = true;
      this.swing(x);
      if (x.open === 0 || x.open === 1) this.shadowAt.x = 1e9;
    });
    if (moved) this.dirty = 3;
  }
  /** Leaves where `open` and `side` say. */
  private swing(x: Door) { for (const l of x.leaves) { const e = ease(x.open); if (l.slide) { l.home ??= l.group.position.clone(); l.group.position.copy(l.home).addScaledVector(l.slide, e); } else if (l.roll) { for (const p of l.roll.parts) { for (let i = 0; i < p.y.length; i++) p.at.setY(i, Math.min(l.roll.top, p.y[i]! + x.open * l.roll.rise)); p.at.needsUpdate = true; } } else if (l.flap) l.group.quaternion.setFromAxisAngle(l.flap, e * (x.gate ? 1.5 : 1.66)); else if (l.rest !== undefined) l.group.rotation.y = l.rest * (1 - e); else if (!l.whole) l.group.rotation.y = e * 1.5 * l.sign * x.side; } }

  private people3d: PeopleShadows | null = null; private litAt = 0;
  /** People throw their own shadow in the sun, whatever they are doing. */
  private cast() {
    const up = this.sun.intensity > 0.05 && this.sunDir.y > 0.02 && this.xk < 0.5, l = up ? [...(this.crowd?.casters() ?? []), ...(this.pals?.casters() ?? [])] : [], a = this.avatar, mine = up && !!a?.root.visible; if (mine) { a.root.updateMatrixWorld(true); a.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) l.push(o); }); }
    if (!l.length && !this.people3d) return; (this.people3d ??= new PeopleShadows(this.o.renderer, this.scene, this.sun)).draw(l, up);
    const now = performance.now(); if (now - this.litAt < 250) return; this.litAt = now; this.crowd?.contact(up && !this.indoor ? 0.45 : 1); this.pals?.contact(up && !this.indoor ? 0.45 : 1);
    if (a) a.contact(mine && !this.ground!.cast(new THREE.Vector3().copy(this.feet).setY(this.feet.y + 1.1), this.sunDir, 150) ? 0.4 : 1);
  }
  /** Sun shadows follow the visitor; indoors the picture brightens, as an eye would adapt. */
  private light(dt: number) {
    const air = !!this.flight || !!this.orbit, c = air ? this.camera.position : this.head, half = air ? Math.min(Math.max(this.world!.box.getSize(new THREE.Vector3()).length() / 2, 30), 90) : this.hop ? 48 : 26, sh = this.sun.shadow, center = air ? this.world!.box.getCenter(new THREE.Vector3()) : this.hop ? this.hop.now : c;
    if (this.shadowAt.distanceTo(center) > half * 0.2 || sh.camera.right !== half) {
      this.shadowAt.copy(center); this.sun.target.position.copy(center); this.sun.position.copy(center).addScaledVector(this.sunDir, 300);
      if (sh.camera.right !== half) { sh.camera.left = sh.camera.bottom = -half; sh.camera.right = sh.camera.top = half; sh.camera.near = 1; sh.camera.far = 600; sh.camera.updateProjectionMatrix(); }
      this.o.renderer.shadowMap.needsUpdate = true; this.dirty = 3;
      for (const b of this.veiled) if (b.kind === "frame" && !b.mesh.visible) { b.mesh.visible = true; this.lent.push(b); } // window frames out of sight still cast their shadow
    }
    if (!this.hop && this.indoorAt.distanceTo(c) > 0.7) { this.indoorAt.copy(c); this.indoor = this.ground!.cast(c, UP, 14) ? 1 : 0; }
    const want = this.indoor && !air ? 1.05 : 0.78;
    if (Math.abs(want - this.expo) > 0.003) { this.expo += (want - this.expo) * damp(2.4, dt); this.dirty = 3; }
    this.o.renderer.toneMappingExposure = this.expo; this.lamp.position.set(c.x, c.y + 0.55, c.z); this.lamp.intensity = this.indoor ? 1.5 : 0;
  }

  private share(now: number) {
    if (!this.o.onState || this.remote || now - this.sentAt < 100) return;
    const s = this.state(), k = JSON.stringify(s); if (k === this.sent) return;
    this.sent = k; this.sentAt = now; this.o.onState(s);
  }

  dispose() {
    this.lookOff(); this.dead = true; this.notes.dispose(); this.city?.dispose(); this.cabin?.dispose(); this.mirror?.dispose(); this.screens?.dispose(); this.people3d?.dispose(); this.avatar?.dispose(); this.crowd?.dispose(); this.pals?.dispose(); for (const f of this.offs) f();
    const r = this.o.renderer, s = this.saved;
    this.ao?.dispose(); this.composer?.dispose(); this.env?.dispose(); this.pmrem.dispose();
    this.scene.traverse((x) => (x as THREE.Mesh).geometry?.dispose());
    this.sky.material.dispose(); this.sun.dispose(); this.fin.dispose();
    r.toneMapping = s.tone; r.toneMappingExposure = s.expo; r.shadowMap.enabled = s.shadow; r.shadowMap.type = s.type; r.shadowMap.autoUpdate = s.auto; r.clippingPlanes = s.planes; r.autoClear = s.autoClear; r.localClippingEnabled = s.local;
    r.setRenderTarget(null); r.setPixelRatio(s.ratio);
  }
}
