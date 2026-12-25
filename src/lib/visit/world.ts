// Visit mode: turns the open Fragments models into a walkable scene. Triangles are grouped by finish inside blocks of the
// building, so only the blocks in view are drawn and collision only looks at the blocks around the visitor.
import { isBed, readBed, type Bed } from "./beds";
import { readScreens, screenKind, type Screen } from "./screens";
import * as THREE from "three";
import { fixtureOf, type Fixture } from "./washrooms";
import type { FragmentsModel, MeshData } from "@thatopen/fragments";
import type { ElementMeta } from "../ifc-categories";
import { lighter, type Raw } from "./simplify";
import type { DoorHint, DoorHints } from "./door-hints";
import { ESCALATOR, Escalator, readSteps } from "./escalators";
import { COLOURED, disciplineOf, kindOf, layerOf, vividOf, SOLID, type Finishes, type Kind, type Layer } from "./finishes";

export interface VisitSource { id: string; /** name of the file */ name?: string; model: FragmentsModel; meta: ElementMeta[]; hidden: Set<number>; /** how the doors open, from the IFC text */ hints?: DoorHints; layer?: Layer }
export interface Block { box: THREE.Box3; geometry: THREE.BufferGeometry; mesh: THREE.Mesh; kind: Kind; solid: boolean; /** glimpses that failed since it was last seen */ miss?: number; /** studs, screws, buttons: only drawn from near, never in the way */ tiny?: boolean; /** never drawn: only stops feet */ barrier?: boolean; /** model it comes from */ src?: string }
/** One moving panel of a door: hinged (turns around a vertical axis) or sliding. */
export interface Leaf { group: THREE.Group; sign: number; slide: THREE.Vector3 | null; /** no panel could be told apart: the whole door gives way */ whole?: boolean; home?: THREE.Vector3; /** drawn standing open: the turn that closes it */ rest?: number; /** counter top that lifts: the axis it turns on */ flap?: THREE.Vector3; /** shutter: where its slats vanish, how far it goes up, and the slats as drawn */ roll?: { top: number; rise: number; parts: { at: THREE.BufferAttribute; y: Float32Array }[] } }
export interface Door { center: THREE.Vector3; normal: THREE.Vector3; along: THREE.Vector3; width: number; base: number; name: string; leaves: Leaf[]; open: number; side: number; /** opened with the space bar */ hold: boolean; /** model it comes from */ src?: string; /** opened by itself */ auto: boolean; /** someone of the building is going through */ guest?: THREE.Vector3; /** seconds the leaf has waited for somebody to get out of its way */ stuck?: number; /** side it opens to, along `normal`; 0 = not known */ swing: -1 | 0 | 1; /** landing door of a lift: only the lift opens it */ lift?: boolean; /** height of the leaves */ tall?: number; /** shaft or panel: a hand opens it, passing by does not */ closet?: boolean; /** lift-up part of a counter */ flap?: boolean; /** arm of a turnstile or of a car park barrier (also a flap) */ gate?: boolean }
/** Where people can sit or wash their hands. `p` = floor under the middle, `front` = where it faces (null: not told by its shape). */
export interface Seat { kind: "seat" | "basin"; p: THREE.Vector3; height: number; front: THREE.Vector3 | null; src: string }
export interface World { /** survey marks, which are not drawn */ marks: THREE.Vector3[]; /** escalators, with their steps apart */ belts: Escalator[]; /** furniture that people use */ seats: Seat[]; /** toilets and urinals */ fixtures: Fixture[]; computers: { p: THREE.Vector3; src: string }[]; /** of televisions and computers */ screens: Screen[]; /** where somebody can lie */ beds: Bed[]; /** beds, stretchers: a health building */ care: number; root: THREE.Group; blocks: Block[]; doors: Door[]; box: THREE.Box3; archBox: THREE.Box3; storeys: { name: string; y: number; doors: number; /** open to the sky: no door leads there, the menu does */ roof?: boolean }[]; groundY: number; triangles: number; bearing: number; dropped: number; /** how the doors were understood */ doorKinds: { leaf: number; ajar: number; whole: number; fixed: number; hardware: number; lift: number; /** drawn open, and closed by the visit */ closed: number }; byKind: Partial<Record<Kind, number>>; fixedNames: string[]; /** triangles in the file, before the dense pieces were lightened */ original: number; /** doors that had a wall layer across them */ cut: number; /** slabs taken for tiled roofs */ roofs: number }

const CELL = 20, CELL_Y = 6;
/** Dense pieces are kept in smaller blocks, one storey high, so that those behind walls can be left out of the picture one room at a time. */
const FINE: Partial<Record<Kind, number>> = { furniture: 6, ceramic: 6, generic: 8, glass: 10, frame: 10, rail: 10 }, FINE_Y = 3;

/** Some programs write solids inside out. A closed one is told by its volume: its faces and normals are turned to look outwards. Returns whether the triangles must be read backwards. */
function outward(p: THREE.Vector3[], n: THREE.Vector3[], idx: ArrayLike<number>, flip: boolean): boolean {
  let vol = 0, X = 0, Y = 0, Z = 0, area = 0, agree = 0; const o = p[0]; if (!o || idx.length < 12) return flip;
  for (let k = 0; k < idx.length; k += 3) {
    const a = p[idx[k]!]!, b = p[idx[k + 1]!]!, c = p[idx[k + 2]!]!, ax = a.x - o.x, ay = a.y - o.y, az = a.z - o.z, bx = b.x - o.x, by = b.y - o.y, bz = b.z - o.z, cx = c.x - o.x, cy = c.y - o.y, cz = c.z - o.z;
    vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, m = n[idx[k]!]!;
    X += fx; Y += fy; Z += fz; area += Math.hypot(fx, fy, fz); agree += fx * m.x + fy * m.y + fz * m.z;
  }
  if (!(area > 0) || Math.hypot(X, Y, Z) > area * 1e-3 || Math.abs(vol) < 1e-9) return flip; // open: there is no outside
  const out = vol < 0; if ((out ? -agree : agree) < 0) for (const m of n) m.negate();
  return out;
}
const span = (p: ArrayLike<number>) => { let m = 0; for (let k = 0; k < 3; k++) { let a = Infinity, b = -Infinity; for (let i = k; i < p.length; i += 3) { a = Math.min(a, p[i]!); b = Math.max(b, p[i]!); } m = Math.max(m, b - a); } return m; };
const extent = (q: Part) => { const b = new THREE.Box3().setFromPoints(q.p), s = b.getSize(new THREE.Vector3()); return Math.max(s.x, s.y, s.z); };

class Bucket {
  pos = new Float32Array(3072); nor = new Float32Array(3072); uv = new Float32Array(2048); col: Uint8Array | null; viv: Uint8Array | null; idx = new Uint32Array(3072); n = 0; ni = 0;
  readonly box = new THREE.Box3();
  constructor(readonly kind: Kind, readonly tiny = false, readonly src?: string) { this.col = COLOURED.has(kind) ? new Uint8Array(3072) : null; this.viv = layerOf(kind) === "arch" ? null : new Uint8Array(3072); }
  private static grow<T extends Float32Array | Uint8Array | Uint32Array>(a: T, need: number): T {
    if (need <= a.length) return a;
    const b = new (a.constructor as new (n: number) => T)(Math.max(need, a.length * 2)); b.set(a as never); return b;
  }
  vertex(p: THREE.Vector3, n: THREE.Vector3, cos: number, sin: number, rgb: readonly number[], vivid?: readonly number[]) {
    const i = this.n++, k = i * 3;
    this.pos = Bucket.grow(this.pos, k + 3); this.nor = Bucket.grow(this.nor, k + 3); this.uv = Bucket.grow(this.uv, i * 2 + 2);
    this.pos[k] = p.x; this.pos[k + 1] = p.y; this.pos[k + 2] = p.z; this.nor[k] = n.x; this.nor[k + 1] = n.y; this.nor[k + 2] = n.z;
    // Finishes are laid in metres: floors along the building's main direction, walls along their own face.
    const lean = Math.hypot(n.x, n.z);
    if ((this.kind === "sheet" || this.kind === "clay") && Math.abs(n.y) > 0.3 && lean > 0.004) { this.uv[i * 2] = (p.x * n.z - p.z * n.x) / lean; this.uv[i * 2 + 1] = -(p.x * n.x + p.z * n.z) / lean; } // tiles run down the slope
    else if (Math.abs(n.y) > 0.6) { this.uv[i * 2] = p.x * cos + p.z * sin; this.uv[i * 2 + 1] = -p.x * sin + p.z * cos; }
    else { const l = Math.hypot(n.x, n.z) || 1; this.uv[i * 2] = (p.x * n.z - p.z * n.x) / l; this.uv[i * 2 + 1] = p.y; }
    if (this.col) { this.col = Bucket.grow(this.col, k + 3); this.col[k] = rgb[0]!; this.col[k + 1] = rgb[1]!; this.col[k + 2] = rgb[2]!; }
    if (this.viv && vivid) { this.viv = Bucket.grow(this.viv, k + 3); this.viv[k] = vivid[0]!; this.viv[k + 1] = vivid[1]!; this.viv[k + 2] = vivid[2]!; }
    this.box.expandByPoint(p);
    return i;
  }
  tri(a: number, b: number, c: number) { this.idx = Bucket.grow(this.idx, this.ni + 3); this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, this.n * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv.slice(0, this.n * 2), 2));
    if (this.col) g.setAttribute("color", new THREE.BufferAttribute(this.col.slice(0, this.n * 3), 3, true));
    if (this.viv) { const v = new THREE.BufferAttribute(this.viv.slice(0, this.n * 3), 3, true); g.userData["vivid"] = v; if (this.col) g.userData["natural"] = g.getAttribute("color"); else g.setAttribute("color", v); }
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    g.boundingBox = this.box.clone(); g.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    return g;
  }
}

/** A mesh of one element, in scene coordinates. */
interface Part { p: THREE.Vector3[]; n: THREE.Vector3[]; i: ArrayLike<number>; flip: boolean; rgb: [number, number, number]; clear: boolean; /** placement of the element: where its own axes stand in the scene */ turn?: THREE.Matrix4 }

const MEP_COLOUR: [RegExp, [number, number, number]][] = [[/DUCT|AIR|FAN|COIL|UNITARY/, [148, 172, 186]], [/CABLE|ELECTRIC|OUTLET|SWITCH|JUNCTION|DISTRIBUTIONBOARD|PROTECTIVE|LIGHT/, [226, 150, 40]], [/FIRE/, [200, 48, 44]], [/./, [52, 116, 196]]];
/** Linear 0–255 of an sRGB colour (vertex colours are read as linear). */
const lin = (v: number) => Math.round(255 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));

export async function buildWorld(sources: VisitSource[], fin: Finishes, maxTriangles: number, progress: (pct: number) => void, alive: () => boolean, /** models added to a visit already open: laid out like the first ones */ with_?: { bearing: number; structured: boolean; dressed: boolean }): Promise<World | null> {
  const buckets = new Map<string, Bucket>(), belts: Escalator[] = [], doors: Door[] = [], root = new THREE.Group();
  const box = new THREE.Box3(), archBox = new THREE.Box3(), levels = new Map<string, number[]>();
  let triangles = 0, done = 0, total = 0, bearing = with_?.bearing ?? 0, dropped = 0, extra = 0;
  const doorKinds = { leaf: 0, ajar: 0, whole: 0, fixed: 0, hardware: 0, lift: 0, closed: 0 }, hung: Hung[] = [], loose = new Map<VisitSource, Set<number>>(), fixedNames = new Set<string>(), byKind: Partial<Record<Kind, number>> = {};

  const jobs: { s: VisitSource; ids: number[]; kinds: Map<number, Kind>; metas: Map<number, ElementMeta>; rank: number }[] = [];
  const structured = !!with_?.structured || sources.some((s) => (s.layer ?? disciplineOf(s.meta)) === "struct");
  const dressed = !!with_?.dressed || sources.some((s) => (s.layer ?? disciplineOf(s.meta)) === "arch");
  for (const s of sources) {
    const d = s.layer ?? disciplineOf(s.meta), by = new Map<number, { ids: number[] }>(), kinds = new Map<number, Kind>(), metas = new Map<number, ElementMeta>();
    for (const m of s.meta) {
      if (s.hidden.has(m.id)) continue;
      let k = kindOf(m, d, structured, dressed);
      if (!k || s.hints?.[m.id]?.mark) continue; if (s.hints?.[m.id]?.mirror || (d !== "mep" && (k === "furniture" || k === "generic" || k === "ceramic" || k === "glass" || k === "trim") && isMirror(`${m.name ?? ""} ${m.family}`))) k = "mirror";
      kinds.set(m.id, k); metas.set(m.id, m);
      const rank = k === "wall" ? 0 : k === "door" ? 1 : layerOf(k) === "arch" ? 3 : layerOf(k) === "struct" ? 4 : 5; // doors before the rest, so that handles find their leaf; // architecture first: it always fits
      const g = by.get(rank); if (g) g.ids.push(m.id); else by.set(rank, { ids: [m.id] });
    }
    if (by.has(1)) jobs.push({ s, ids: [], kinds, metas, rank: 2 }); // door hardware, known once all the doors are read
    for (const [rank, g] of by) { jobs.push({ s, ids: g.ids, kinds, metas, rank }); total += g.ids.length; }
  }
  jobs.sort((a, b) => a.rank - b.rank);

  // Every slab, roof and covering with its place, to know what lies open to the sky.
  const lids: { s: string; id: number; box: THREE.Box3 }[] = [];
  for (const s of sources) {
    const d = s.layer ?? disciplineOf(s.meta), ids = d === "mep" ? [] : s.meta.filter((m) => !s.hidden.has(m.id) && /SLAB|ROOF|COVERING|PLATE/.test(m.type)).map((m) => m.id);
    if (!ids.length) continue;
    const bs = await s.model.getBoxes(ids); bs.forEach((box, i) => { if (!box.isEmpty() && (box.max.x - box.min.x) * (box.max.z - box.min.z) > 1.5) lids.push({ s: s.id, id: ids[i]!, box: box.clone() }); });
  }
  // The survey mark is not drawn, but whoever modelled it set it at a known place of the building, usually the way in.
  const marks: THREE.Vector3[] = [];
  for (const s of sources) { const ids = s.meta.filter((m) => s.hints?.[m.id]?.mark).map((m) => m.id); if (ids.length) for (const b of await s.model.getBoxes(ids)) if (!b.isEmpty()) marks.push(b.getCenter(new THREE.Vector3())); }
  let level0: number | null = null;
  /** Architects often draw the roof with the slab tool. A sloping one, high up and with nothing over it, is a tiled roof. */
  const tiled = (s: VisitSource, m: ElementMeta, parts: Part[], b: THREE.Box3): Kind | null => {
    const n = `${m.name ?? ""} ${m.family}`.toLowerCase(), clay = /cer[âa]mic|colonial|barro|romana|portuguesa|francesa|americana/.test(n), says = /telha|telhado|termoac|sandu[ií]che|trapez|zipad|shingle|fibrocim|galvalum/.test(n);
    if (/rampa|escada|piso|contrapiso|calçada|calcada/.test(n) && !says) return null;
    const c = new THREE.Vector3(), a = new THREE.Vector3(), e = new THREE.Vector3(); let top = 0, lean = 0;
    for (const q of parts) for (let k = 0; k < q.i.length; k += 3) { const p = q.p[q.i[k]!]!; c.subVectors(q.p[q.i[k + 1]!]!, p).cross(a.subVectors(q.p[q.i[k + 2]!]!, p)); const l = c.length(); if (l < 1e-8 || Math.abs(c.y) < l * 0.5) continue; top += l; lean += (Math.hypot(c.x, c.z) / Math.abs(c.y)) * l; }
    if (!top) return null;
    const slope = lean / top, hint = says || /cobert|telhad|platib|roof/i.test(`${m.storey} ${n}`);
    if (slope < (says ? 0 : hint ? 0.01 : 0.03)) return null;
    if (level0 === null) { const l = [...levels].map(([name, ys]) => ({ name, y: [...ys].sort((x, y) => x - y)[ys.length >> 1]! })).sort((x, y) => x.y - y.y); level0 = (l.find((x) => /t[ée]rreo|ground|implanta|pilotis/i.test(x.name)) ?? l.find((x) => !/sub|garag/i.test(x.name)))?.y ?? Infinity; }
    const y = b.getCenter(e).y, own = (b.max.x - b.min.x) * (b.max.z - b.min.z), over = (q: THREE.Box3) => Math.max(0, Math.min(b.max.x, q.max.x) - Math.max(b.min.x, q.min.x)) * Math.max(0, Math.min(b.max.z, q.max.z) - Math.max(b.min.z, q.min.z)) / own;
    let under = b.min.y > level0 + 2;
    for (const q of lids) { if (q.id === m.id && q.s === s.id) continue; const o = over(q.box), h = (q.box.min.y + q.box.max.y) / 2 - y; if (h > 0.5 && o > 0.5) return null; if (h < -1.8 && o > 0.3) under = true; }
    return under ? (clay ? "clay" : "sheet") : null;
  };
  let roofs = 0;

  const looks = new Map<string, { samples: Awaited<ReturnType<FragmentsModel["getSamples"]>>; mats: Awaited<ReturnType<FragmentsModel["getMaterials"]>> }>();
  for (const s of sources) looks.set(s.id, { samples: await s.model.getSamples(), mats: await s.model.getMaterials() });

  // Dense meshes are lightened once per shape: the same chair in forty rooms is worked out a single time.
  const light = new Map<string, Raw>(); let original = 0;
  const thin = (s: VisitSource, md: MeshData, kind: Kind | undefined): Raw => {
    const raw: Raw = { positions: md.positions!, indices: md.indices!, normals: md.normals && md.normals.length === md.positions!.length ? md.normals : null }, tris = raw.indices.length / 3;
    original += tris;
    const small = kind === "door" || kind === "frame" || kind === "generic" || kind === "rail", dense = small || kind === "furniture" || kind === "ceramic" || kind === "mep";
    // Tactile paving comes with every stud as a round solid of its own: hundreds of thousands of triangles a few millimetres wide.
    const speck = kind === "generic" && tris > 14 && tris < 250 && span(raw.positions) < 0.08;
    if ((!dense && !(kind === "glass" && tris >= 250)) || (tris < (kind === "mep" ? 60 : 250) && !speck)) return raw;
    const key = md.representationId === undefined ? "" : `${s.id}|${md.representationId}|${small}`; let r = key ? light.get(key) : undefined;
    if (!r) { r = speck ? lighter(raw, 12, 0.006, 0.02) : kind === "glass" ? lighter(raw, 200, 0.004, 0.02) : kind === "mep" ? tube(raw) : small ? lighter(raw, 300, 0.003, 0.012) : lighter(raw, 900, 0.008, 0.03); if (key) light.set(key, r); }
    return r;
  };
  const fixtures: Fixture[] = [], seats: Seat[] = [], computers: World["computers"] = [], screens: Screen[] = [], beds: Bed[] = []; let care = 0;
  let current = ""; // model whose pieces are being placed: blocks are never shared, so that a model can leave the visit alone
  const partsOf = (s: VisitSource, meshes: MeshData[], mw: THREE.Matrix4, kind?: Kind): Part[] => {
    current = s.id; const out: Part[] = [], t = new THREE.Matrix4(), nm = new THREE.Matrix3(), look = looks.get(s.id)!;
    for (const md of meshes) {
      if (!md.positions || !md.indices?.length) continue;
      t.copy(mw).multiply(md.transform); nm.getNormalMatrix(t);
      const g = thin(s, md, kind), idx = g.indices, count = g.positions.length / 3, p: THREE.Vector3[] = [], n: THREE.Vector3[] = [], own = g.normals;
      for (let i = 0; i < count; i++) {
        p.push(new THREE.Vector3(g.positions[i * 3]!, g.positions[i * 3 + 1]!, g.positions[i * 3 + 2]!).applyMatrix4(t));
        n.push(own ? new THREE.Vector3(own[i * 3]!, own[i * 3 + 1]!, own[i * 3 + 2]!).applyMatrix3(nm).normalize() : new THREE.Vector3());
      }
      if (!own) { const a = new THREE.Vector3(), b = new THREE.Vector3(); for (let k = 0; k < idx.length; k += 3) { const [i, j, l] = [idx[k]!, idx[k + 1]!, idx[k + 2]!]; a.subVectors(p[j]!, p[i]!); b.subVectors(p[l]!, p[i]!); a.cross(b); n[i]!.add(a); n[j]!.add(a); n[l]!.add(a); } n.forEach((x) => x.normalize()); }
      const sm = md.sampleId === undefined ? undefined : look.samples.get(md.sampleId), m = sm ? look.mats.get(sm.material) : undefined;
      const flip = outward(p, n, idx, t.determinant() < 0);
      out.push({ p, n, i: idx, flip, rgb: m ? [m.r, m.g, m.b] : [190, 190, 190], clear: !!m && m.a < 230, turn: md.transform ? t.clone() : undefined });
    }
    return out;
  };

  const bucket = (kind: Kind, c: THREE.Vector3, tiny = false) => {
    const s = FINE[kind] ?? CELL, key = current + (tiny ? "|tiny|" : "|") + `${Math.floor(c.x / s)}|${Math.floor(c.y / (FINE[kind] ? FINE_Y : CELL_Y))}|${Math.floor(c.z / s)}|${kind}`;
    let b = buckets.get(key); if (!b) { b = new Bucket(kind, tiny, current); buckets.set(key, b); }
    return b;
  };
  const colour = (kind: Kind, m: ElementMeta, rgb: readonly number[]): number[] => {
    const grey = Math.max(...rgb) - Math.min(...rgb) < 18;
    if (kind === "mep" && grey && !/OUTLET|SWITCHINGDEVICE|LIGHTFIXTURE|DISTRIBUTIONBOARD|CHAMBER|VALVE|TERMINAL/.test(m.type) && !/pluvial/i.test(m.name ?? "") /* those in sight in a finished room keep their grey or white */) return MEP_COLOUR.find(([re]) => re.test(m.type))![1].map((v) => lin(v / 255));
    return rgb.map((v) => lin(v / 255));
  };
  const cos = () => Math.cos(bearing), sin = () => Math.sin(bearing);
  /** Adds a part; slabs, coverings and stairs become floor on faces looking up, ceiling on faces looking down. */
  const add = (part: Part, kind: Kind, m: ElementMeta, get: (k: Kind) => Bucket) => {
    const viv = layerOf(kind) === "arch" ? undefined : new THREE.Color(vividOf(m, kind)).toArray().map((v) => Math.round(v * 255)), rgb = colour(kind, m, part.rgb), maps = new Map<Kind, Map<number, number>>();
    for (let k = 0; k < part.i.length; k += 3) {
      const a = part.i[k]!, b = part.i[k + (part.flip ? 2 : 1)]!, c = part.i[k + (part.flip ? 1 : 2)]!;
      const ny = part.n[a]!.y, kd: Kind = kind !== "floor" ? kind : ny > 0.5 ? "floor" : ny < -0.5 ? "ceiling" : "wall";
      const bk = get(kd); let mp = maps.get(kd); if (!mp) maps.set(kd, (mp = new Map()));
      const v = (x: number) => { let r = mp!.get(x); if (r === undefined) { r = bk.vertex(part.p[x]!, part.n[x]!, cos(), sin(), rgb, viv); mp!.set(x, r); } return r; };
      bk.tri(v(a), v(b), v(c)); triangles++; byKind[kd] = (byKind[kd] ?? 0) + 1;
    }
  };

  /** Gives a piece to the door leaf it is mounted on: handles, plates, bars and glass move with the leaf. */
  const hang = (h: Hung, part: Part, m: ElementMeta, kind: Kind): boolean => {
    noteJamb(h, part);
    const f = faces(part, h.along, h.normal), um = (f.u0 + f.u1) / 2, ym = (f.y0 + f.y1) / 2, U0 = Math.min(...h.leaves.map((l) => l.u0)), U1 = Math.max(...h.leaves.map((l) => l.u1)), y0 = Math.min(...h.leaves.map((l) => l.y0)), y1 = Math.max(...h.leaves.map((l) => l.y1)), wm = (f.w0 + f.w1) / 2 - h.plane;
    if (Math.abs(wm) > 0.16 || f.thick > 0.4 || um < U0 || um > U1 || f.u0 < U0 - 0.04 || f.u1 > U1 + 0.04 || ym > y1 || f.y1 > y1 + 0.05 || f.y0 < y0 - 0.06 || (f.y1 < y0 + 0.03 && f.u1 - f.u0 > (U1 - U0) * 0.6)) return false;
    if (isFrame(part, f, h, U0, U1, y0, y1)) return false;
    const at = (u: number) => { let k = 0, d = Infinity; h.leaves.forEach((l, i) => { const e = Math.max(l.u0 - u, u - l.u1, 0); if (e < d) { d = e; k = i; } }); return h.leaves[k]!; };
    const put = (l: HungLeaf, q: Part) => add(q, q.clear ? "glass" : kind, m, (k) => { let b = l.buckets.get(k); if (!b) l.buckets.set(k, (b = new Bucket(k))); return b; });
    const own = at(um), size = f.y1 - f.y0, wide = f.u1 - f.u0;
    if (h.leaves.length > 1 && f.u0 < own.u1 - 0.03 && f.u1 > own.u0 + 0.03 && (f.u0 < own.u0 - 0.05 || f.u1 > own.u1 + 0.05)) { // one plate across both leaves: cut between them
      let rest: Part | null = part;
      for (let k = 0; k < h.leaves.length && rest; k++) {
        if (k === h.leaves.length - 1) { put(h.leaves[k]!, rest); break; }
        const [low, high] = cutAt(rest, h.along, (h.leaves[k]!.u1 + h.leaves[k + 1]!.u0) / 2) as [Part | null, Part | null];
        if (low) put(h.leaves[k]!, low); rest = high;
      }
    } else put(own, part);
    // The handle tells where the hinges are: on the other side.
    if (!part.clear && size < 1.6 && wide < 0.4 && ym - h.base > 0.7 && ym - h.base < 1.4 && (f.thick > 0.07 || Math.abs(wm) > 0.028)) { own.grip += um; own.grips++; }
    return true;
  };
  const near = (c: THREE.Vector3) => hung.filter((h) => Math.abs(h.center.x - c.x) + Math.abs(h.center.z - c.z) < h.width + 0.8 && c.y > h.base - 0.2 && c.y < h.base + 3);
  /** Whole element mounted on a leaf? Everything or nothing. */
  const mount = (parts: Part[], c: THREE.Vector3, m: ElementMeta) => near(c).some((h) => {
    const ok = parts.every((q) => { const f = faces(q, h.along, h.normal), um = (f.u0 + f.u1) / 2; return Math.abs((f.w0 + f.w1) / 2 - h.plane) < 0.16 && f.thick < 0.4 && um > h.leaves[0]!.u0 && um < h.leaves[h.leaves.length - 1]!.u1 && f.y1 < Math.max(...h.leaves.map((l) => l.y1)) + 0.05; });
    if (!ok) return false;
    let any = false; for (const q of parts) if (hang(h, q, m, "trim")) any = true; else add(q, q.clear ? "glass" : "trim", m, (k) => bucket(k === "glass" ? "door" : k, c));
    return any;
  });

  let first = !with_, pipes = jobs.filter((j) => j.rank === 5).length; const room = maxTriangles / 2; // structure and services have a budget of their own: X-ray depends on them
  for (const job of jobs) {
    // Services share what the structure left: each model gets its part, the large runs before the small fittings.
    let limit = room;
    if (job.rank === 5) {
      limit = extra + Math.max(0, room - extra) / pipes--;
      const size = new Map<number, number>(), d = new THREE.Vector3();
      for (let i = 0; i < job.ids.length; i += 2000) { if (!alive()) return null; const l = job.ids.slice(i, i + 2000); (await job.s.model.getBoxes(l)).forEach((b, k) => size.set(l[k]!, b.isEmpty() ? 0 : b.getSize(d).length())); }
      job.ids = [...job.ids].sort((a, b) => size.get(b)! - size.get(a)!);
    }
    if (job.rank === 2) job.ids = [...(loose.get(job.s) ?? [])];
    job.s.model.object.updateMatrixWorld(true);
    const mw = job.s.model.object.matrixWorld;
    for (let i = 0; i < job.ids.length; i += 200) {
      if (!alive()) return null;
      if (job.rank >= 4 && extra > limit) { dropped += job.ids.length - i; done += job.ids.length - i; break; }
      const before = triangles, ids = job.ids.slice(i, i + 200), geos = await job.s.model.getItemsGeometry(ids);
      // Read one element at a time, so only one is held in memory.
      const items = { *[Symbol.iterator]() { for (let k = 0; k < geos.length; k++) { const meshes = geos[k]!, id = meshes[0]?.localId ?? ids[k]!; geos[k] = []; yield { id, parts: partsOf(job.s, meshes, mw, job.kinds.get(id)) }; } } };
      if (first && job.rank === 0) { bearing = mainDirection(geos.flatMap((g) => partsOf(job.s, g, mw))); first = false; }
      for (const { id, parts } of items) {
        const m = job.metas.get(id), kind = job.kinds.get(id);
        if (!m || !kind || !parts.length) continue;
        const b = new THREE.Box3(); for (const q of parts) for (const v of q.p) b.expandByPoint(v);
        if (b.isEmpty() || !Number.isFinite(b.min.x)) continue;
        if (kind !== "site") { box.union(b); if (layerOf(kind) === "arch") archBox.union(b); }
        const c = b.getCenter(new THREE.Vector3());
        if (kind === "door") {
          const told = job.s.hints?.[id], full = `${m.name ?? ""} ${m.family}${told?.type && !`${m.name ?? ""} ${m.family}`.includes(told.type) ? ` ${told.type}` : ""}`, roll = /ROLLINGUP/.test(told?.op ?? "") || ROLL.test(full), label = roll ? full.replace(/correr/gi, "") : full, hard = job.rank === 2, H = b.max.y - b.min.y;
          const cab = !hard && H > 1.8 && /elevador|elevator|\blift\b/i.test(label) && !/monta.?carga|prato|shaft|m[áa]quina/i.test(label) ? liftDoor(parts, b, label) : null;
          const service = !cab && /shaft|al[çc]ap[ãa]o|quadro (de |el[ée]t)|porta de visita|inspe[çc][ãa]o|hidrante|medidor/i.test(label), closet = service && H > 1.5 && !/elevador|elevator|\blift\b/i.test(label) && !!splitDoor(parts, b, label)?.spans.length && !splitDoor(parts, b, label)!.whole, lift = !cab && !closet && (service || /elevador|elevator|\blift\b/i.test(label)), open = cab || service || lift || H < 1.2 ? null : readOpen(parts, b), d = cab ?? (lift || H < 1.2 ? null : open ? null : splitDoor(parts, b, label));
          if (open) { // drawn standing open: closed here, and it opens as drawn
            doorKinds.closed++; doorKinds.leaf++; let l = levels.get(m.storey); if (!l) levels.set(m.storey, (l = [])); l.push(b.min.y);
            const h: Hung = { ...open.door, src: current, name: full, plane: open.plane, thick: 0.04, jambs: { left: [], right: [] }, depth: null, whole: false, slides: false, hint: null, turn: mw, lift: false, opens: open.side, leaves: open.leaves.map((x) => ({ ...x.span, buckets: new Map(), grip: 0, grips: 0, hinge: x.hinge })) };
            hung.push(h); open.leaves.forEach((x, k) => { for (const q of x.parts) { const f = faces(q, h.along, h.normal); add(q, q.clear ? "glass" : f.y1 - f.y0 < 0.6 && f.thick < 0.5 ? "trim" : "door", m, (kd) => { const u = h.leaves[k]!; let v = u.buckets.get(kd); if (!v) u.buckets.set(kd, (v = new Bucket(kd))); return v; }); } });
            for (const q of open.frame) add(q, q.clear ? "glass" : "frame", m, (k) => bucket(k, c)); continue;
          }
          if (hard) {
            // Handles, plates and frames exported as doors of their own. Alone in the middle of nowhere, they are left where they are.
            const host = near(c)[0];
            if (host) { doorKinds.hardware++; for (const q of parts.flatMap(pieces)) if (!near(c).some((h) => hang(h, q, m, "trim"))) { const f = faces(q, host.along, host.normal); add(q, q.clear ? "glass" : f.y1 - f.y0 > 1.6 ? "frame" : "trim", m, (k) => bucket(k === "glass" ? "door" : k, c)); } continue; }
            if (!d) { if (H >= 1.2) { doorKinds.fixed++; fixedNames.add(label.trim()); } for (const q of parts) add(q, H < 1.2 ? "trim" : q.clear ? "glass" : "frame", m, (k) => bucket(k, c)); continue; }
          } else if (!d || (d.whole && !lift)) {
            if (lift) { doorKinds.fixed++; fixedNames.add(label.trim()); for (const q of parts) add(q, q.clear ? "glass" : "frame", m, (k) => bucket(k, c)); }
            else { let l = loose.get(job.s); if (!l) loose.set(job.s, (l = new Set())); l.add(id); }
            continue;
          }
          let l = levels.get(m.storey); if (!l) levels.set(m.storey, (l = [])); l.push(b.min.y);
          if (cab) doorKinds.lift++; else if (d.ajar.length) doorKinds.ajar++; else if (d.whole) doorKinds.whole++; else doorKinds.leaf++;
          for (const q of d.ajar) add(q, "door", m, (k) => bucket(k, c));
          const h: Hung = { ...d.door, src: current, name: full, plane: d.plane, thick: d.thick, jambs: { left: [], right: [] }, depth: d.depth, whole: d.whole, slides: d.slides, leaves: d.spans.map((x) => ({ ...x, buckets: new Map(), grip: 0, grips: 0 })), hint: cab ? null : job.s.hints?.[id] ?? null, turn: mw, lift: !!cab, closet, roll: roll && !d.whole };
          if (h.leaves.length) hung.push(h);
          const own = cab?.own; if (own) { h.leaves.forEach((l, k) => add(own[k]!, "trim", m, (kd) => { let u = l.buckets.get(kd); if (!u) l.buckets.set(kd, (u = new Bucket(kd))); return u; })); for (const q of d.rest) add(q, q.clear ? "glass" : "frame", m, (k) => bucket(k, c)); continue; }
          for (const q of d.panels) hang(h, q, m, cab ? "trim" : "door");
          for (const q of d.rest) if (!h.leaves.length || !hang(h, q, m, "trim")) add(q, q.clear ? "glass" : "frame", m, (k) => bucket(k, c));
          if (!h.leaves.length) doors.push({ ...d.door, name: label, src: current, leaves: [], open: 0, side: 1, hold: false, auto: false, swing: 0 });
          continue;
        }
        // Loose hardware of other categories (accessories, generic models, small plates) on a door leaf.
        if (hung.length && (kind === "generic" || kind === "frame" || kind === "glass" || kind === "rail") && b.max.y - b.min.y < 2.3 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 2.4 && mount(parts, c, m)) { doorKinds.hardware++; continue; }
        const sky = (kind === "floor" && /SLAB|COVERING/.test(m.type)) || kind === "roof" ? tiled(job.s, m, parts, b) : null;
        if (sky) { roofs++; for (const q of parts) add(q, sky, m, (k) => bucket(k, c)); continue; }
        const run = (kind === "generic" || kind === "floor" || kind === "furniture") && (/TRANSPORT/.test(m.type) || ESCALATOR.test(`${m.name ?? ""} ${m.family}`)) ? readSteps(parts, pieces) : null;
        if (run) {
          const one = new Bucket("generic"), k = run.steps.length >> 1, o = run.path[k]!; add(run.steps[k]!, "generic", m, () => one);
          const e = new Escalator(run.path, run.side, run.half, one.geometry().translate(-o.x, -o.y, -o.z), fin.mats.generic, current, `${m.name ?? ""} ${m.family}`); belts.push(e); root.add(e.mesh);
          for (const q of run.rest) add(q, q.clear ? "glass" : "generic", m, (kd) => bucket(kd, c)); continue;
        }
        // A window whose file has no transparent colour: its thinnest large piece is taken as the glass.
        const pane = kind === "frame" && /WINDOW/.test(m.type) && !parts.some((q) => q.clear) ? thinnest(parts) : null;
        if (kind === "furniture" || kind === "ceramic" || kind === "generic") {
          const n = `${m.name ?? ""} ${m.family}`.toLowerCase(); if (/\bleito|\bmaca\b|hospital|cir[úu]rgic|mesa exame/.test(n)) care++;
          if (kind !== "ceramic" && isBed(n)) { const bed = readBed(parts, b, current); if (bed) beds.push(bed); }
          const screen = kind === "ceramic" ? null : screenKind(n); if (screen) screens.push(...readScreens(parts, b, screen, current));
          if (/computador|notebook|laptop|\bdesktop\b/.test(n)) computers.push({ p: c.clone(), src: current });
          else if (b.max.y - b.min.y > 0.25 && b.max.y - b.min.y < 1.3 && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) > 0.2 && fixtureOf(n)) { const y = b.min.y, u = fixtureOf(n) === "urinal"; fixtures.push({ p: c.clone().setY(y), urinal: u }); }
          else if (kind !== "ceramic" && (SEAT.test(n) || CODED.test(n)) && !/rodas|beb[eê]|infantil|higi[eê]nic|banho|articul|odonto|suporte|capa\b/.test(n)) seats.push(...readSeats(parts, b, current));
          else if (kind === "ceramic" && /lavat|\bcuba|\bpia\b/.test(n) && !/torneira|sif[ãa]o|misturador|v[áa]lvula|ducha/.test(n) && b.max.y - b.min.y < 1.2) seats.push({ kind: "basin", p: c.clone(), height: b.max.y, front: null, src: current });
        }
        const gate = !/PIPE|DUCT|CABLE/.test(m.type) && /catraca|torniquete|roleta|turnstile|cancela\b|bloqueio (de )?(pedestre|acesso)/i.test(`${m.name ?? ""} ${m.family}`) ? readGate(parts, b) : null, flap = gate ?? (kind === "furniture" ? readFlap(parts, b) : null);
        if (flap) {
          const skin: Kind = layerOf(kind) === "arch" && kind !== "glass" ? kind : "furniture", box = new Bucket(skin), group = new THREE.Group(), at = flap.hinge; for (const q of gate?.arm ?? [flap.top]) add(q, skin, m, () => box);
          const me = new THREE.Mesh(box.geometry().translate(-at.x, -at.y, -at.z), fin.mats[skin]); me.castShadow = me.receiveShadow = true; group.add(me); group.position.copy(at); root.add(group);
          doors.push({ ...flap.door, src: current, name: `${m.name ?? ""} ${m.family}`, leaves: [{ group, sign: 1, slide: null, flap: flap.axis }], open: 0, side: 1, hold: false, auto: false, swing: 0, flap: true, ...(gate ? { gate: true } : { closet: true }) });
        }
        for (const q of flap?.rest ?? parts) add(q, layerOf(kind) === "arch" && kind !== "ceramic" && kind !== "water" && (q.clear || q === pane) ? "glass" : kind, m, (k) => bucket(k, c, k === "generic" && extent(q) < 0.08));
      }
      if (job.rank >= 4) extra += triangles - before;
      done += ids.length; progress(Math.round((done / Math.max(total, 1)) * 100));
    }
  }

  // Finishing layers modelled without the door's opening would leave a wall behind the open door: the opening is cut there.
  const walls = [...buckets.values()].filter((b) => b.kind === "wall" || b.kind === "archConcrete" || b.kind === "ceiling");
  let cut = 0; for (const h of hung) if (!h.closet && carve(h, walls, cos(), sin())) cut++;
  for (const h of hung) doors.push({ ...finishDoor(h, root, fin), src: h.src });

  const blocks: Block[] = [];
  for (const [key, b] of buckets) {
    if (!b.ni) continue;
    const geometry = b.geometry(), mesh = new THREE.Mesh(geometry, fin.mats[b.kind]);
    mesh.castShadow = b.kind !== "glass" && b.kind !== "water" && b.kind !== "site" && !b.tiny; mesh.receiveShadow = b.kind !== "glass"; mesh.matrixAutoUpdate = false;
    root.add(mesh); buckets.delete(key);
    blocks.push({ box: b.box, geometry, mesh, kind: b.kind, solid: SOLID.has(b.kind) && !b.tiny, ...(b.tiny ? { tiny: true } : {}), src: b.src });
  }
  // Under the moving steps, a ramp that is never drawn: it holds the feet and tells the tour the way.
  for (const e of belts) {
    const p: number[] = [], n: number[] = [], ix: number[] = [], bx = new THREE.Box3();
    e.path.forEach((q, i) => { for (const s of [-1, 1]) { const v = q.clone().addScaledVector(e.side, s * e.half); p.push(v.x, v.y, v.z); n.push(0, 1, 0); bx.expandByPoint(v); } if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); });
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); geometry.setIndex(ix);
    const mesh = new THREE.Mesh(geometry, fin.mats.floor); mesh.visible = false; root.add(mesh); blocks.push({ box: bx.expandByScalar(0.02), geometry, mesh, kind: "floor", solid: true, barrier: true, src: e.src });
  }
  // Nobody walks into a lift shaft: its doors are a wall to feet, clicks and tours. The lift itself carries the visitor through.
  // Cupboards and service shafts open to show what they keep, and are never a way through either.
  for (const h of hung) {
    if (!h.lift && !h.closet) continue;
    const [a, b] = opening(h), top = Math.max(...h.leaves.map((l) => l.y1)), p: number[] = [], bx = new THREE.Box3();
    for (const [u, y] of [[a - 0.1, h.base], [b + 0.1, h.base], [b + 0.1, top], [a - 0.1, top]] as const) { const v = h.along.clone().multiplyScalar(u).addScaledVector(h.normal, h.plane).setY(y); p.push(v.x, v.y, v.z); bx.expandByPoint(v); }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => h.normal.toArray()).flat(), 3)); geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(geometry, fin.mats.glass); mesh.visible = false; root.add(mesh); blocks.push({ box: bx.expandByScalar(0.02), geometry, mesh, kind: "glass", solid: true, barrier: true, src: h.src });
  }
  // Levels closer than 1 m are one floor to who walks on it (tanks, sills, steps): it keeps the name with most doors.
  const storeys: { name: string; y: number; doors: number; roof?: boolean }[] = [];
  for (const s of [...levels].flatMap(([name, ys]) => floorsOf(name, ys)).sort((a, b) => a.y - b.y)) {
    const p = storeys[storeys.length - 1]; if (!p || s.y - p.y > 1) storeys.push(s); else if (s.doors > p.doors) storeys[storeys.length - 1] = s;
  }
  // Doors left hundreds of metres above everything (another height reference) are not floors of this building.
  for (let i = 1; i < storeys.length; i++) if (storeys[i]!.y - storeys[i - 1]!.y > 60) { const n = (l: typeof storeys) => l.reduce((s, x) => s + x.doors, 0), low = storeys.slice(0, i), up = storeys.slice(i); storeys.splice(0, storeys.length, ...(n(low) >= n(up) ? low : up)); i = 0; }
  if (!storeys.length) storeys.push(...await slabLevels(sources));
  storeys.push(...await roofLevels(sources, blocks, storeys[storeys.length - 1]?.y ?? -Infinity));
  const named = storeys.find((s) => /t[ée]rreo|ground|implanta|pilotis/i.test(s.name));
  const groundY = (named ?? storeys.find((s) => !/sub|garag|cisterna|funda|po[çc]o/i.test(s.name)) ?? storeys[0] ?? { y: archBox.isEmpty() ? box.min.y : archBox.min.y }).y;
  return { root, marks, belts, blocks, doors, box, archBox: archBox.isEmpty() ? box.clone() : archBox, storeys, groundY, triangles, bearing, dropped, original, cut, roofs, doorKinds, byKind, fixedNames: [...fixedNames], seats, fixtures, computers, screens, beds, care };
}

/** Roofs one can stand on, above the last floor with doors: what the sky sees, gathered by height, with the name the project gives to that level. */
async function roofLevels(sources: VisitSource[], blocks: Block[], last: number): Promise<{ name: string; y: number; doors: number; roof: boolean }[]> {
  if (!Number.isFinite(last)) return [];
  const K = 65536, top = new Map<number, number>();
  for (const b of blocks) {
    if (b.box.max.y < last + 2 || !["floor", "roof", "sheet", "clay", "concrete", "archConcrete"].includes(b.kind)) continue;
    const P = b.geometry.getAttribute("position").array, N = b.geometry.getAttribute("normal").array, I = b.geometry.index!.array;
    for (let i = 0; i < I.length; i += 3) {
      const p = I[i]! * 3, q = I[i + 1]! * 3, r = I[i + 2]! * 3; if (Math.abs(N[p + 1]!) < 0.85 || Math.min(P[p + 1]!, P[q + 1]!, P[r + 1]!) < last + 2) continue;
      const n = Math.min(300, Math.ceil(Math.max(Math.hypot(P[q]! - P[p]!, P[q + 2]! - P[p + 2]!), Math.hypot(P[r]! - P[p]!, P[r + 2]! - P[p + 2]!)) / 0.6) || 1);
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, t = v / n, at = (k: number) => P[p + k]! + (P[q + k]! - P[p + k]!) * s + (P[r + k]! - P[p + k]!) * t, k = (Math.floor(at(0)) + 32768) * K + Math.floor(at(2)) + 32768, y = at(1); if (y > (top.get(k) ?? -Infinity)) top.set(k, y); }
    }
  }
  const bins = new Map<number, number>(); for (const y of top.values()) { const k = Math.round(y / 0.2); bins.set(k, (bins.get(k) ?? 0) + 1); }
  const out: { name: string; y: number; doors: number; roof: boolean }[] = [], left = [...bins].sort((a, b) => b[1] - a[1]);
  for (const [k] of left) {
    const y = k * 0.2, area = [...bins].reduce((n, [j, c]) => n + (Math.abs(j - k) <= 3 ? c : 0), 0); if (area < 30 || out.some((o) => Math.abs(o.y - y) < 1.6)) continue;
    out.push({ name: "", y, doors: 0, roof: true }); if (out.length === 3) break;
  }
  if (!out.length) return out;
  const feet = new Map<string, number[]>(); // height of each level of the project, from where its elements stand
  for (const s of sources) {
    const l = s.meta.filter((m) => !s.hidden.has(m.id) && m.storey && /WALL|ROOF|SLAB|COVERING|FURNI|PROXY/.test(m.type)); if (!l.length) continue;
    const bs = await s.model.getBoxes(l.map((m) => m.id)); bs.forEach((b, i) => { if (b.isEmpty()) return; const k = l[i]!.storey, q = feet.get(k); if (q) q.push(b.min.y); else feet.set(k, [b.min.y]); });
  }
  const levels = [...feet].map(([name, ys]) => ({ name, y: ys.sort((a, b) => a - b)[ys.length >> 1]! })), used = new Set<string>();
  for (const o of out.sort((a, b) => a.y - b.y)) {
    const fit = levels.filter((l) => !used.has(l.name) && Math.abs(l.y - o.y) < 1.1).sort((a, b) => Number(/cob|telhad|roof|terra[çc]o/i.test(b.name)) - Number(/cob|telhad|roof|terra[çc]o/i.test(a.name)) || Math.abs(a.y - o.y) - Math.abs(b.y - o.y))[0];
    o.name = fit?.name ?? (out.length > 1 ? `Cobertura ${out.indexOf(o) + 1}` : "Cobertura"); used.add(o.name);
  }
  return out;
}

/** One name for floors at several heights, as in federated files where every block calls its floor "TIPO": each height is a floor, numbered from below. A few doors out of place do not make one. */
function floorsOf(raw: string, ys: number[]): { name: string; y: number; doors: number }[] {
  const name = raw.replace(/[\s\u3164\u200b]+$/, ""), g: number[][] = []; for (const y of [...ys].sort((a, b) => a - b)) { const l = g[g.length - 1]; if (l && y - l[l.length - 1]! < 1.8) l.push(y); else g.push([y]); }
  const most = Math.max(...g.map((l) => l.length)), mid = (l: number[]) => l[l.length >> 1]!, big = g.filter((l) => l.length >= Math.max(3, most * 0.25));
  return big.length < 2 ? [{ name, y: mid([...ys].sort((a, b) => a - b)), doors: ys.length }] : big.map((l, i) => ({ name: `${name} ${i + 1}`, y: mid(l), doors: l.length }));
}

/** Floors of a model with no doors, a bare structure: the heights where slabs cover a good part of the plan. */
async function slabLevels(sources: VisitSource[]): Promise<{ name: string; y: number; doors: number }[]> {
  const l: { y: number; a: number; name: string }[] = [];
  for (const s of sources) {
    const m = s.meta.filter((x) => !s.hidden.has(x.id) && /SLAB/.test(x.type) && !/escada|stair|landing|patamar|rampa/i.test(`${x.name} ${x.family}`)); if (!m.length) continue;
    const bs = await s.model.getBoxes(m.map((x) => x.id)); bs.forEach((b, i) => { const a = (b.max.x - b.min.x) * (b.max.z - b.min.z); if (!b.isEmpty() && a > 1 && b.max.y - b.min.y < 1.5) l.push({ y: b.max.y, a, name: m[i]!.storey.replace(/[\s\u3164\u200b]+$/, "") }); });
  }
  const g: (typeof l)[] = []; for (const x of l.sort((p, q) => p.y - q.y)) { const k = g[g.length - 1]; if (k && x.y - k[k.length - 1]!.y < 1) k.push(x); else g.push([x]); }
  const area = (k: typeof l) => k.reduce((s, x) => s + x.a, 0), most = Math.max(0, ...g.map(area));
  const out = g.filter((k) => area(k) > most * 0.2).map((k) => { const by = new Map<string, number>(); for (const x of k) by.set(x.name, (by.get(x.name) ?? 0) + x.a * (/funda|estaca|bloco/i.test(x.name) ? 0.1 : 1)); return { name: [...by].sort((p, q) => q[1] - p[1])[0]![0], y: k[k.length - 1]!.y, doors: 0 }; });
  const seen = new Map<string, number>(), same = (n: string) => out.filter((o) => o.name === n).length, names = out.map((o) => { if (!o.name) return ""; const k = (seen.get(o.name) ?? 0) + 1; return seen.set(o.name, k), same(o.name) > 1 ? `${o.name} ${k}` : o.name; });
  return out.map((o, i) => ({ ...o, name: names[i] || `Nível ${i + 1}` }));
}

/** Direction most wall faces follow (radians, modulo a right angle), so floor pieces line up with the walls. */
function mainDirection(parts: Part[]): number {
  const h = new Float64Array(90), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const q of parts) for (let k = 0; k < q.i.length; k += 3) {
    const p = q.p[q.i[k]!]!; a.subVectors(q.p[q.i[k + 1]!]!, p).cross(b.subVectors(q.p[q.i[k + 2]!]!, p));
    const area = a.length(); if (area < 1e-6 || Math.abs(a.y) > area * 0.1) continue;
    h[(((Math.round((Math.atan2(a.z, a.x) * 180) / Math.PI) % 90) + 90) % 90)]! += area;
  }
  let best = 0; for (let i = 1; i < 90; i++) if (h[i]! > h[best]!) best = i;
  return (best * Math.PI) / 180;
}

const thinnest = (parts: Part[]): Part | null => {
  if (parts.length < 2) return null;
  let r: Part | null = null, score = 0;
  for (const q of parts) { const f = faces(q); if (f.fill > 0.6 && f.area / (f.thick + 0.01) > score) { score = f.area / (f.thick + 0.01); r = q; } }
  return r;
};

/** Size of a part seen from its main vertical face: width, height, thickness and how much of the rectangle it fills. */
function faces(q: Part, along?: THREE.Vector3, normal?: THREE.Vector3) {
  if (!along || !normal) { normal = faceNormal([q]); along = new THREE.Vector3(-normal.z, 0, normal.x); }
  let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity, w0 = Infinity, w1 = -Infinity, front = 0;
  for (const v of q.p) { const u = v.dot(along), w = v.dot(normal); u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let k = 0; k < q.i.length; k += 3) { const p = q.p[q.i[k]!]!; a.subVectors(q.p[q.i[k + 1]!]!, p).cross(b.subVectors(q.p[q.i[k + 2]!]!, p)); front += Math.abs(a.dot(normal)) / 4; } // two sides, half a cross product
  const area = (u1 - u0) * (y1 - y0);
  return { u0, u1, y0, y1, w0, w1, area, thick: w1 - w0, fill: area > 0 ? front / area : 0 };
}
function faceNormal(parts: Part[]): THREE.Vector3 {
  const dirs: { n: THREE.Vector3; a: number }[] = [], a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const q of parts) for (let k = 0; k < q.i.length; k += 3) {
    const p = q.p[q.i[k]!]!; a.subVectors(q.p[q.i[k + 1]!]!, p).cross(b.subVectors(q.p[q.i[k + 2]!]!, p));
    const area = a.length(); if (area < 1e-9 || Math.abs(a.y) > area * 0.2) continue;
    const n = a.clone().setY(0).normalize(), d = dirs.find((x) => Math.abs(x.n.dot(n)) > 0.996); if (d) d.a += area; else dirs.push({ n, a: area });
  }
  return dirs.sort((x, y) => y.a - x.a)[0]?.n ?? new THREE.Vector3(0, 0, 1);
}

/** Splits a mesh into its loose pieces (vertices in the same place count as one). */
function pieces(q: Part): Part[] {
  const key = new Map<string, number>(), id = q.p.map((v) => { const k = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`; const r = key.get(k) ?? key.size; key.set(k, r); return r; });
  const up = Array.from({ length: key.size }, (_, i) => i), find = (x: number): number => { while (up[x] !== x) { up[x] = up[up[x]!]!; x = up[x]!; } return x; };
  for (let k = 0; k < q.i.length; k += 3) { const a = find(id[q.i[k]!]!); up[find(id[q.i[k + 1]!]!)] = a; up[find(id[q.i[k + 2]!]!)] = a; }
  const groups = new Map<number, number[]>();
  for (let k = 0; k < q.i.length; k += 3) { const r = find(id[q.i[k]!]!), g = groups.get(r); const t = [q.i[k]!, q.i[k + 1]!, q.i[k + 2]!]; if (g) g.push(...t); else groups.set(r, t); }
  if (groups.size === 1) return [q];
  return [...groups.values()].map((ix) => { const mp = new Map<number, number>(), p: THREE.Vector3[] = [], n: THREE.Vector3[] = []; const i = ix.map((x) => { let r = mp.get(x); if (r === undefined) { r = p.length; mp.set(x, r); p.push(q.p[x]!); n.push(q.n[x]!); } return r; }); return { ...q, p, n, i }; });
}

/** Closed solids that only touch along an edge (leaves against each other or their frame): an edge shared by more than two triangles does not hold them together. */
function shells(q: Part): Part[] {
  const key = new Map<string, number>(), id = q.p.map((v) => { const k = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`; const r = key.get(k) ?? key.size; key.set(k, r); return r; });
  const T = q.i.length / 3, up = Array.from({ length: T }, (_, i) => i), find = (x: number): number => { while (up[x] !== x) { up[x] = up[up[x]!]!; x = up[x]!; } return x; }, edges = new Map<number, number[]>();
  for (let t = 0; t < T; t++) for (let e = 0; e < 3; e++) { const a = id[q.i[t * 3 + e]!]!, b = id[q.i[t * 3 + ((e + 1) % 3)]!]!, k = Math.min(a, b) * key.size + Math.max(a, b), l = edges.get(k); if (l) l.push(t); else edges.set(k, [t]); }
  for (const l of edges.values()) if (l.length === 2) up[find(l[0]!)] = find(l[1]!);
  const groups = new Map<number, number[]>(); for (let t = 0; t < T; t++) { const r = find(t), g = groups.get(r), x = [q.i[t * 3]!, q.i[t * 3 + 1]!, q.i[t * 3 + 2]!]; if (g) g.push(...x); else groups.set(r, x); }
  return groups.size === 1 || groups.size > 60 ? [q] : [...groups.values()].map((i) => { const mp = new Map<number, number>(), p: THREE.Vector3[] = [], n: THREE.Vector3[] = [], j = i.map((x) => { let r = mp.get(x); if (r === undefined) { r = p.length; mp.set(x, r); p.push(q.p[x]!); n.push(q.n[x]!); } return r; }); return { ...q, p, n, i: j }; });
}

interface Span { u0: number; u1: number; y0: number; y1: number }
interface HungLeaf extends Span { buckets: Map<Kind, Bucket>; grip: number; grips: number; /** drawn open: which end it hangs from */ hinge?: 1 | -1 }
/** A door while it is being put together. `plane` = where the leaves stand across the wall; `depth` = the frame, front to back. */
interface Hung { src?: string; center: THREE.Vector3; normal: THREE.Vector3; along: THREE.Vector3; width: number; base: number; name: string; plane: number; depth: [number, number] | null; /** thickness of the leaf */ thick: number; /** inner faces of the jambs */ jambs: { left: number[]; right: number[] }; whole: boolean; slides: boolean; leaves: HungLeaf[]; hint: DoorHint | null; turn: THREE.Matrix4; lift: boolean; closet?: boolean; /** shutter: goes up and winds itself above the opening */ roll?: boolean; /** drawn open towards this side of the wall */ opens?: 1 | -1 }

/** Door frame (jambs and head), as opposed to something mounted on the leaf: it is deeper than the leaf, or an upside-down U with nothing across the bottom. */
function isFrame(q: Part, f: ReturnType<typeof faces>, h: Hung, U0: number, U1: number, y0: number, y1: number): boolean {
  if (h.whole) return false;
  const W = U1 - U0, H = y1 - y0, wide = f.u1 - f.u0, tall = f.y1 - f.y0, deep = f.thick > Math.max(0.065, h.thick + 0.02);
  if (tall < 0.16 && wide > W * 0.6 && f.y1 > y1 - 0.03 && (deep || f.y1 > y1 + 0.005)) return true; // head on its own
  if (tall < H * 0.6) return false;
  if (wide < 0.16) return deep && (f.u0 < U0 + 0.012 || f.u1 > U1 - 0.012); // jamb on its own
  if (wide < W * 0.6 || f.fill > 0.5) return false;
  if (f.thick > 0.1 && f.thick > h.thick + 0.04) return true;
  return !railed(q, f, h.along);
}
/** Something crosses the middle in the lower half: a glazed leaf has a bottom rail, a door frame does not. */
function railed(q: Part, f: ReturnType<typeof faces>, along: THREE.Vector3): boolean {
  const mid = (f.u0 + f.u1) / 2, half = (f.y0 + f.y1) / 2;
  for (let k = 0; k < q.i.length; k += 3) { const t = [q.p[q.i[k]!]!, q.p[q.i[k + 1]!]!, q.p[q.i[k + 2]!]!], u = t.map((v) => v.dot(along)); if (Math.min(...u) < mid && Math.max(...u) > mid && Math.max(...t.map((v) => v.y)) < half) return true; }
  return false;
}

/** Cuts a mesh along a vertical plane, cleanly through the triangles that cross it. */
function cutAt(q: Part, along: THREE.Vector3, cut: number): [Part | null, Part | null] {
  const side = (sgn: number): Part | null => {
    const p = [...q.p], n = [...q.n], i: number[] = [], d = q.p.map((v) => (v.dot(along) - cut) * sgn);
    for (let k = 0; k < q.i.length; k += 3) {
      const t = [q.i[k]!, q.i[k + 1]!, q.i[k + 2]!], poly: number[] = [];
      for (let e = 0; e < 3; e++) {
        const a = t[e]!, b = t[(e + 1) % 3]!, da = d[a]!, db = d[b]!;
        if (da >= 0) poly.push(a);
        if (da >= 0 !== db >= 0) { const w = da / (da - db); poly.push(p.length); p.push(p[a]!.clone().lerp(p[b]!, w)); n.push(n[a]!.clone().lerp(n[b]!, w).normalize()); }
      }
      for (let e = 2; e < poly.length; e++) i.push(poly[0]!, poly[e - 1]!, poly[e]!);
    }
    return i.length ? { ...q, p, n, i } : null;
  };
  return [side(-1), side(1)];
}

/** Finds which pieces of a door are panels (they move), how many leaves they make, and what is left over. */
/** Shutters and sectional doors: they open upwards. */
const ROLL = /enrol(ar|[áa]vel)|roll(ing)?[ -]?(up|shutter|door)|correr vertical|sec[cç]ional|guilhotina|overhead/i;
/** A door whose leaves were drawn standing open, square to the wall. The element's own axes tell the wall apart from the leaf: X runs along the opening, which starts at the origin. */
function readOpen(parts: Part[], b: THREE.Box3) {
  const turn = parts.find((q) => q.turn)?.turn; if (!turn) return null;
  const along = new THREE.Vector3().setFromMatrixColumn(turn, 0), o = new THREE.Vector3().setFromMatrixPosition(turn), size = along.length(); if (size < 1e-6 || Math.abs(along.y) > size * 0.05) return null;
  along.setY(0).normalize(); const normal = new THREE.Vector3(along.z, 0, -along.x), all = parts.flatMap(pieces).map((part) => ({ part, f: faces(part, along, normal) })), H = b.max.y - b.min.y;
  const u0 = Math.min(...all.map((x) => x.f.u0)), u1 = Math.max(...all.map((x) => x.f.u1)), w0 = Math.min(...all.map((x) => x.f.w0)), w1 = Math.max(...all.map((x) => x.f.w1)), W = o.dot(normal), U = o.dot(along);
  if (w1 - w0 < 0.45 || w1 - w0 > 1.6 || H < 1.2) return null; // closed doors are as thick as their wall and handles
  // The frame tells where the wall is; without one (toilet boxes) it is where the origin stands.
  const trims = all.filter((x) => x.f.u1 - x.f.u0 > (u1 - u0) * 0.7 && x.f.u1 - x.f.u0 > 0.5 && x.f.thick < 0.4 && x.f.y1 - x.f.y0 > H * 0.6), grips = all.filter((x) => x.f.y1 - x.f.y0 < 0.4), hand = grips.reduce((n, x) => n + (x.f.w0 + x.f.w1) / 2, 0) / (grips.length || 1);
  // ...or, better, at the end of the leaf away from its handle.
  const bare = !grips.length || Math.abs(hand - (w0 + w1) / 2) < (w1 - w0) * 0.2 ? W : hand > (w0 + w1) / 2 ? w0 : w1, t0 = trims.length ? Math.min(...trims.map((x) => x.f.w0)) : bare, t1 = trims.length ? Math.max(...trims.map((x) => x.f.w1)) : bare;
  const side: 1 | -1 = w1 - t1 > t0 - w0 ? 1 : -1, reach = side > 0 ? w1 - t1 : t0 - w0; if (reach < 0.4 || (side > 0 ? t0 - w0 : w1 - t1) > (trims.length ? 0.15 : 0.45)) return null;
  const edge = side > 0 ? t1 : t0, cut = edge + side * 0.003;
  const frame: Part[] = [], out: { part: Part; f: ReturnType<typeof faces> }[] = [];
  for (const x of all) {
    if (side > 0 ? x.f.w1 <= cut + 0.004 : x.f.w0 >= cut - 0.004) { frame.push(x.part); continue; }
    if (side > 0 ? x.f.w0 >= cut - 0.012 : x.f.w1 <= cut + 0.012) { out.push(x); continue; }
    const [low, high] = cutAt(x.part, normal, cut) as [Part | null, Part | null], a = side > 0 ? high : low, z = side > 0 ? low : high;
    if (z) frame.push(z); if (a) out.push({ part: a, f: faces(a, along, normal) });
  }
  // Leaves: tall, thin along the wall and long across it. One, or two facing each other.
  const slabs = out.filter((x) => x.f.y1 - x.f.y0 > H * 0.6 && x.f.u1 - x.f.u0 < 0.3 && x.f.thick > 0.35); if (!slabs.length) return null;
  const sets: (typeof slabs)[] = []; for (const x of slabs.sort((p, q) => p.f.u0 - q.f.u0)) { const l = sets[sets.length - 1]; if (l && x.f.u0 < Math.max(...l.map((q) => q.f.u1)) + 0.12) l.push(x); else sets.push([x]); }
  if (sets.length > 2) return null;
  const info = sets.map((l) => ({ a: Math.min(...l.map((q) => q.f.u0)), b: Math.max(...l.map((q) => q.f.u1)), len: Math.max(...l.map((q) => q.f.thick)), y0: Math.min(...l.map((q) => q.f.y0)), y1: Math.max(...l.map((q) => q.f.y1)) }));
  const framed = trims.length || frame.length ? { a: Math.min(...frame.map((q) => faces(q, along, normal).u0), Infinity), b: Math.max(...frame.map((q) => faces(q, along, normal).u1), -Infinity) } : null;
  const leaves = info.map((l, i) => {
    // It closes towards the opening: the other leaf, the rest of the frame, or the side the element's X points to.
    const mid = (l.a + l.b) / 2, inward = info.length === 2 ? (i === 0 ? 1 : -1) : framed && framed.b - framed.a > l.len * 0.7 ? ((framed.a + framed.b) / 2 > mid ? 1 : -1) : mid - U > l.len * 0.5 ? -1 : 1;
    const hinge = (inward > 0 ? 1 : -1) as 1 | -1, at = hinge > 0 ? l.a : l.b, len = l.len + 0.003;
    return { hinge, span: hinge > 0 ? { u0: at, u1: at + len, y0: l.y0, y1: l.y1 } : { u0: at - len, u1: at, y0: l.y0, y1: l.y1 }, parts: [] as Part[], mid };
  });
  for (const x of out) { const m = (x.f.u0 + x.f.u1) / 2; leaves.reduce((p, q) => (Math.abs(q.mid - m) < Math.abs(p.mid - m) ? q : p)).parts.push(x.part); }
  const a = Math.min(...leaves.map((l) => l.span.u0)), z = Math.max(...leaves.map((l) => l.span.u1)), center = along.clone().multiplyScalar((a + z) / 2).addScaledVector(normal, edge).setY((b.min.y + b.max.y) / 2);
  return { door: { center, normal, along, width: z - a, base: b.min.y }, plane: edge, side, leaves, frame };
}

/** Pipes, ducts and their fittings: some eight sides around are enough, whatever the bore. */
function tube(m: Raw): Raw {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.positions.length; i++) { const v = m.positions[i]!, k = i % 3; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
  const bore = [0, 1, 2].map((k) => hi[k]! - lo[k]!).sort((a, b) => a - b)[0]!, most = Math.max(0.004, Math.min(0.06, bore / 3.2));
  return lighter(m, 60, most / 2, most);
}
/** Libraries that name furniture by code: MOPM_CAD, MOCD_CDS, MOPM_POL… */
/** A mirror on the wall, by its name. The same word in Portuguese is the riser of a step, the plate of a switch and reflective glazing. */
const isMirror = (n: string) => /(^|[^a-zà-ú])(espelhos?|mirrors?)(?![a-zà-ú])/i.test(n) && !/[áa]gua|water|degrau|escada|stair|tomada|interruptor|4 ?x ?[24]\b|cego|arm[áa]rio|gabinete|cabinet|porta(?![a-z])|cuba|lavat|bacia|lumin[áa]ria|fechadura|ma[çc]aneta/i.test(n);
const CODED = /^\s*mo[a-z]{2}[_-](cad|cd[adesp]|cm[ae]|cpi|pka|pol|ban|sofa|esp)(?![a-z])(?!_inf)/;
const SEAT = /cadeira|poltrona|sof[áa]|\bassento|\bbanco\b|banqueta|longarina|\bchair|\bstool|\bbench|armchair/;
/** Places on a chair, sofa or bench: the seat is the level face at knee height, the back rises on one side of it. */
function readSeats(parts: Part[], b: THREE.Box3, src: string): Seat[] {
  const y0 = b.min.y, H = b.max.y - y0; if (H < 0.35 || H > 1.7) return [];
  const bins = new Float64Array(40), A = new THREE.Vector3(), B = new THREE.Vector3(), tris: { x: number; y: number; z: number; a: number; up: boolean }[] = [];
  for (const q of parts) for (let k = 0; k < q.i.length; k += 3) {
    const a = q.p[q.i[k]!]!, d = q.p[q.i[k + 1]!]!, e = q.p[q.i[k + 2]!]!; A.subVectors(d, a); B.subVectors(e, a); A.cross(B); const s = A.length() / 2; if (!(s > 0)) continue;
    const y = (a.y + d.y + e.y) / 3 - y0, up = Math.abs(A.y) / (2 * s) > 0.75; tris.push({ x: (a.x + d.x + e.x) / 3, y, z: (a.z + d.z + e.z) / 3, a: s, up }); if (up && y > 0.3 && y < 0.62) bins[Math.floor(y / 0.02)]! += s;
  }
  let at = 0; bins.forEach((v, i) => { if (v + (bins[i + 1] ?? 0) > at + 1e-9) at = v + (bins[i + 1] ?? 0); }); if (at < 0.05) return [];
  let top = 0; bins.forEach((v, i) => { if (v + (bins[i + 1] ?? 0) > at * 0.55) top = i; }); const h = (top + 1) * 0.02; // the upper face of the cushion, not its underside
  const face = tris.filter((t) => t.up && Math.abs(t.y - h) < 0.05), area = face.reduce((n, t) => n + t.a, 0); if (area < 0.04) return [];
  const mid = new THREE.Vector3(); for (const t of face) { mid.x += (t.x * t.a) / area; mid.z += (t.z * t.a) / area; }
  const turn = parts.find((q) => q.turn)?.turn, e = turn ? new THREE.Vector3().setFromMatrixColumn(turn, 0).setY(0) : new THREE.Vector3(1, 0, 0); if (e.lengthSq() < 1e-9) e.set(1, 0, 0); e.normalize();
  const back = new THREE.Vector3(); let w = 0; for (const t of tris) if (!t.up && t.y > h + 0.22) { /* nor the writing tablet, which lies flat */ back.x += (t.x - mid.x) * t.a; back.z += (t.z - mid.z) * t.a; w += t.a; }
  let front: THREE.Vector3 | null = null; if (w > 0.02 && back.multiplyScalar(1 / w).length() > 0.05) { front = [e, e.clone().negate(), new THREE.Vector3(-e.z, 0, e.x), new THREE.Vector3(e.z, 0, -e.x)].sort((p, q) => p.dot(back) - q.dot(back))[0]!.clone(); }
  // Turned chairs keep their own angle when no axis fits.
  if (front && front.dot(back) / back.length() > -0.85) front = back.clone().normalize().negate();
  const along = front ? new THREE.Vector3(-front.z, 0, front.x) : null; let u0 = 0, u1 = 0; if (along) { const u = face.flatMap((t) => [(t.x - mid.x) * along.x + (t.z - mid.z) * along.z]); u0 = Math.min(...u); u1 = Math.max(...u); const s = new THREE.Vector3(b.max.x - b.min.x, 0, b.max.z - b.min.z), full = Math.abs(s.x * along.x) + Math.abs(s.z * along.z); if (full > 1 && u1 - u0 < full * 0.7) { u0 = -full / 2; u1 = full / 2; } }
  const W = u1 - u0, n = W > 1 ? Math.min(5, Math.floor((W + 0.1) / 0.6)) : 1;
  return Array.from({ length: n }, (_, i) => ({ kind: "seat" as const, p: (n > 1 ? mid.clone().addScaledVector(along!, u0 + (W * (i + 0.5)) / n) : mid.clone()).setY(y0), height: h, front: front?.clone() ?? null, src }));
}

/** Turnstile or barrier: the bar held at one end that stands across the way. A person's arm drops, a car's barrier rises. */
function readGate(parts: Part[], b: THREE.Box3) {
  const all = parts.flatMap(pieces), turn = parts.find((q) => q.turn)?.turn, e = turn ? new THREE.Vector3().setFromMatrixColumn(turn, 0).setY(0) : new THREE.Vector3(1, 0, 0); if (e.lengthSq() < 1e-9) return null; e.normalize();
  for (const along of [e, new THREE.Vector3(-e.z, 0, e.x)]) {
    const normal = new THREE.Vector3(-along.z, 0, along.x), l = all.map((q) => ({ q, f: faces(q, along, normal) }));
    const bars = l.filter(({ f }) => { const L = f.u1 - f.u0, car = L > 1.5, y = (f.y0 + f.y1) / 2 - b.min.y; return L > 0.28 && f.y1 - f.y0 < (car ? 0.35 : 0.14) && f.thick < (car ? 0.35 : 0.14) && y > 0.45 && y < 1.35 && L > 3 * Math.max(f.y1 - f.y0, f.thick); }).sort((p, q) => q.f.u1 - q.f.u0 - (p.f.u1 - p.f.u0));
    for (const { q: top, f } of bars) {
      const body = l.filter((x) => x.q !== top && x.f.y0 < b.min.y + 0.3 && x.f.y1 > b.min.y + 0.6); if (!body.length) continue;
      const u0 = Math.min(...body.map((x) => x.f.u0)), u1 = Math.max(...body.map((x) => x.f.u1)), out = f.u1 - u1, back = u0 - f.u0, s = out > back ? 1 : -1, L = f.u1 - f.u0; if (Math.max(out, back) < L * 0.5) continue; // it does not reach out over the way
      const car = L > 1.5, w = (f.w0 + f.w1) / 2, edge = s > 0 ? Math.max(f.u0, Math.min(u1, f.u1)) : Math.min(f.u1, Math.max(u0, f.u0)), tip = s > 0 ? f.u1 : f.u0, W = Math.abs(tip - edge) + (car ? 0 : 0.2), spot = (u: number) => along.clone().multiplyScalar(u).addScaledVector(normal, w);
      // Handrail caps and joints that sit on the bar go with it.
      const arm = l.filter((x) => x.q === top || (!body.includes(x) && (s > 0 ? x.f.u0 > edge + 0.02 : x.f.u1 < edge - 0.02) && x.f.w0 > f.w0 - 0.1 && x.f.w1 < f.w1 + 0.1 && x.f.y0 > f.y0 - 0.15 && x.f.y1 < f.y1 + 0.15)).map((x) => x.q);
      const axis = along.clone().multiplyScalar(s).cross(new THREE.Vector3(0, car ? 1 : -1, 0));
      return { top, arm, rest: all.filter((q) => !arm.includes(q)), hinge: spot(s > 0 ? f.u0 : f.u1).setY((f.y0 + f.y1) / 2), axis, door: { center: spot(edge + (s * W) / 2).setY(b.min.y + 1), normal, along, width: W, base: b.min.y } };
    }
  }
  return null;
}

/** The part of a counter that lifts to let staff in: a thin board at counter height, held at one end only, with nothing below it. */
function readFlap(parts: Part[], b: THREE.Box3) {
  const H = b.max.y - b.min.y; if (H < 0.8 || H > 1.6 || Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 1.2 || parts.reduce((n, q) => n + q.i.length, 0) > 3000) return null;
  const all = parts.flatMap(pieces).flatMap(shells); if (all.length < 2) return null;
  for (const top of all) {
    if (top.i.length > 180) continue;
    const y0 = Math.min(...top.p.map((v) => v.y)), y1 = Math.max(...top.p.map((v) => v.y)); if (y1 - y0 > 0.08 || y1 - b.min.y < 0.8 || y1 - b.min.y > 1.3) continue;
    // Its own directions: the longest straight edge that is level.
    let e = new THREE.Vector3(), best = 0; const d = new THREE.Vector3();
    for (let k = 0; k < top.i.length; k += 3) { const t = [top.p[top.i[k]!]!, top.p[top.i[k + 1]!]!, top.p[top.i[k + 2]!]!], s = [0, 1, 2].map((j) => d.subVectors(t[(j + 1) % 3]!, t[j]!).clone()).sort((p, q) => q.length() - p.length()).slice(1); for (const v of s) if (Math.abs(v.y) < 0.002 && v.length() > best) { best = v.length(); e = v; } }
    if (best < 0.45) continue; e.setY(0).normalize();
    for (const along of [e, new THREE.Vector3(-e.z, 0, e.x)]) {
      const normal = new THREE.Vector3(-along.z, 0, along.x), f = faces(top, along, normal), L = f.u1 - f.u0, D = f.thick; if (L < 0.5 || L > 1.3 || D < 0.18 || D > 0.8) continue;
      const others = all.filter((q) => q !== top).map((q) => faces(q, along, normal)).filter((q) => q.w1 > f.w0 + 0.03 && q.w0 < f.w1 - 0.03);
      if (others.some((q) => q.u1 > f.u0 + 0.05 && q.u0 < f.u1 - 0.05)) continue; // something under or over it
      const holds = (u: number) => others.some((q) => q.y1 > y1 - 0.06 && Math.min(Math.abs(q.u0 - u), Math.abs(q.u1 - u)) < 0.03), low = holds(f.u0), high = holds(f.u1); if (!low && !high) continue;
      const s = low ? 1 : -1, w = (f.w0 + f.w1) / 2, spot = (u: number) => along.clone().multiplyScalar(u).addScaledVector(normal, w), hinge = spot(low ? f.u0 : f.u1).setY(y1);
      return { top, rest: all.filter((q) => q !== top), hinge, axis: along.clone().multiplyScalar(s).cross(new THREE.Vector3(0, 1, 0)), door: { center: spot((f.u0 + f.u1) / 2).setY(b.min.y + 1), normal, along, width: L, base: b.min.y } };
    }
  }
  return null;
}

function splitDoor(parts: Part[], b: THREE.Box3, name: string): ReturnType<typeof splitFacing> {
  // Louvred and glazed doors show more jamb than face: when what comes out is too narrow, they were read sideways.
  const n = faceNormal(parts);
  const read = (l: Part[]) => splitFacing(l, b, name, n) ?? splitFacing(l, b, name, new THREE.Vector3(-n.z, 0, n.x)), d = read(parts);
  if (!d?.whole) return d;
  const l = parts.flatMap((q) => shells(q)); if (l.length <= parts.length) return d; const e = read(l); return e && !e.whole ? e : d;
}
function splitFacing(parts: Part[], b: THREE.Box3, name: string, normal: THREE.Vector3) {
  const along = new THREE.Vector3(-normal.z, 0, normal.x), center = b.getCenter(new THREE.Vector3()), all = parts.flatMap(pieces).map((part) => ({ part, f: faces(part, along, normal) }));
  const u0 = Math.min(...all.map((x) => x.f.u0)), u1 = Math.max(...all.map((x) => x.f.u1)), H = b.max.y - b.min.y, W = u1 - u0;
  if (W < 0.4 || H < 1.2) return null;
  const door = { center, normal, along, width: W, base: b.min.y }, slides = /correr|desliz|sliding/i.test(name), mean = (l: typeof all) => (l.length ? l.reduce((n, x) => n + ((x.f.w0 + x.f.w1) / 2) * x.f.area, 0) / l.reduce((n, x) => n + x.f.area, 0) : center.dot(normal));
  const done = (panels: typeof all, spans: Span[], whole = false, ajar: Part[] = []) => {
    const rest = all.filter((x) => !panels.includes(x) && !ajar.includes(x.part)), jamb = rest.filter((x) => x.f.y1 - x.f.y0 > H * 0.6);
    return { door, slides, whole, ajar, spans, plane: mean(panels), thick: Math.min(0.12, ...panels.map((x) => Math.max(x.f.thick, 0.03))), panels: panels.map((x) => x.part), rest: rest.map((x) => x.part), depth: jamb.length ? ([Math.min(...jamb.map((x) => x.f.w0)), Math.max(...jamb.map((x) => x.f.w1))] as [number, number]) : null };
  };
  const box = (l: typeof all): Span => ({ u0: Math.min(...l.map((x) => x.f.u0)), u1: Math.max(...l.map((x) => x.f.u1)), y0: Math.min(...l.map((x) => x.f.y0)), y1: Math.max(...l.map((x) => x.f.y1)) });
  /** Pieces gathered into groups that overlap along the wall. */
  const side = (l: typeof all) => { const out: (typeof all)[] = []; let end = -Infinity; for (const x of [...l].sort((p, q) => p.f.u0 - q.f.u0)) { if (x.f.u0 > end - 0.004) out.push([x]); else out[out.length - 1]!.push(x); end = Math.max(end, x.f.u1); } return out; };
  /** Two leaves whose rims were drawn as a single piece are parted where they meet: between their panes, or in the middle. */
  const twin = (l: typeof all, s: Span): Span[] => {
    const w = s.u1 - s.u0, two = /(^|\D)(2|duas) ?(folhas|fls?\b)|dupla|\bdouble\b/i.test(name), one = /(^|\D)(1|uma) ?(folha|fl\b)/i.test(name); if (one || w < 0.8 || (!two && w < 1.2)) return [s];
    const small = side(l.filter((x) => x.f.u1 - x.f.u0 < w * 0.6)).map(box).filter((x) => x.u1 - x.u0 > w * 0.2); if (small.length !== 2 && !two) return [s];
    const m = small.length === 2 ? (small[0]!.u1 + small[1]!.u0) / 2 : (s.u0 + s.u1) / 2; return [{ ...s, u1: m - 0.001 }, { ...s, u0: m + 0.001 }];
  };
  const panels = all.filter((x) => x.f.fill > 0.5 && x.f.u1 - x.f.u0 > Math.max(0.25, W * 0.2) && x.f.y1 - x.f.y0 > H * 0.6);
  // The metal ring around a glass panel belongs to the leaf (closed at the bottom, unlike a door frame).
  for (const g of panels.filter((x) => x.part.clear)) {
    const ring = all.filter((x) => !panels.includes(x) && x.f.y1 - x.f.y0 > H * 0.6 && x.f.fill < 0.5 && x.f.thick < 0.09 && x.f.u0 < g.f.u0 + 0.02 && x.f.u1 > g.f.u1 - 0.02 && railed(x.part, x.f, along)).sort((x, y) => x.f.u1 - x.f.u0 - (y.f.u1 - y.f.u0))[0];
    if (ring) panels.push(ring);
  }
  // Panels one over the other (two faces, or glass inside a wooden frame) make one leaf.
  const spans: Span[] = [];
  for (const p of panels.sort((x, y) => y.f.area - x.f.area)) if (!spans.some((q) => Math.min(q.u1, p.f.u1) - Math.max(q.u0, p.f.u0) > 0.5 * Math.min(q.u1 - q.u0, p.f.u1 - p.f.u0))) spans.push({ u0: p.f.u0, u1: p.f.u1, y0: p.f.y0, y1: p.f.y1 });
  if (spans.length) return done(panels, spans.length === 1 ? twin(panels, spans[0]!) : spans.sort((x, y) => x.u0 - y.u0));
  // Drawn already open: a panel standing across the opening. It stays as it is and lets people through.
  const ajar = all.filter((x) => { const t = faces(x.part, normal, along); return t.fill > 0.5 && t.u1 - t.u0 > 0.45 && t.thick < 0.15 && t.y1 - t.y0 > H * 0.6; });
  if (ajar.length) return done([], [], false, ajar.map((x) => x.part));
  // Leaf built of several strips; failing that, one piece with its frame: the whole door gives way.
  const inner = all.filter((x) => x.f.u0 > u0 + 0.015 && x.f.u1 < u1 - 0.015 && x.f.y1 < b.max.y - 0.01);
  if (inner.reduce((n, x) => n + x.f.area * Math.min(1, x.f.fill), 0) > W * H * 0.35) {
    // Side lights beside sliding leaves have no rails of their own: they stay.
    const sets = side(inner), framed = sets.filter((l) => l.some((x) => !x.part.clear && x.f.u1 - x.f.u0 > 0.3 && x.f.y1 - x.f.y0 > H * 0.6)), move = slides && framed.length && framed.length < sets.length ? framed.flat() : inner;
    return done(move, twin(move, box(move)));
  }
  return done(all, [box(all)], true);
}

/** Door of a lift: always sliding. When no panel can be told apart, the middle of what was drawn gives place to two steel panels. */
function liftDoor(parts: Part[], b: THREE.Box3, name: string): (NonNullable<ReturnType<typeof splitFacing>> & { own?: Part[] }) | null {
  const d = splitDoor(parts, b, name); if (!d || d.door.width > 3.4) return null;
  if (!d.whole && !d.ajar.length && d.spans.length && d.spans.reduce((n, x) => n + x.u1 - x.u0, 0) > d.door.width * 0.55) return { ...d, slides: true };
  const { along, normal, center } = d.door, all = parts.flatMap(pieces), us = parts.flatMap((q) => q.p.map((v) => v.dot(along))), e = Math.min(0.1, d.door.width * 0.08), U0 = Math.min(...us) + e, U1 = Math.max(...us) - e, top = b.max.y - e, base = b.min.y, w0 = center.dot(normal), rest: Part[] = [];
  for (const q of all) {
    const i: number[] = [];
    for (let k = 0; k < q.i.length; k += 3) { const t = [q.p[q.i[k]!]!, q.p[q.i[k + 1]!]!, q.p[q.i[k + 2]!]!], u = t.reduce((n, v) => n + v.dot(along), 0) / 3, y = (t[0]!.y + t[1]!.y + t[2]!.y) / 3; if (u < U0 || u > U1 || y > top) i.push(q.i[k]!, q.i[k + 1]!, q.i[k + 2]!); }
    if (i.length) rest.push({ ...q, i });
  }
  const mid = (U0 + U1) / 2, spans: Span[] = [{ u0: U0, u1: mid - 0.002, y0: base, y1: top }, { u0: mid + 0.002, u1: U1, y0: base, y1: top }];
  const own = spans.map((s): Part => {
    const p: THREE.Vector3[] = [], n: THREE.Vector3[] = [], i: number[] = [], at = (u: number, y: number, w: number) => along.clone().multiplyScalar(u).addScaledVector(normal, w0 + w).setY(y), T = 0.02;
    const quad = (c: [number, number, number][], nn: THREE.Vector3) => { const o = p.length; for (const x of c) { p.push(at(...x)); n.push(nn); } i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const w of [-T, T]) quad([[s.u0, s.y0, w], [s.u1, s.y0, w], [s.u1, s.y1, w], [s.u0, s.y1, w]], normal.clone().multiplyScalar(Math.sign(w)));
    for (const [u, k] of [[s.u0, -1], [s.u1, 1]] as const) quad([[u, s.y0, -T], [u, s.y0, T], [u, s.y1, T], [u, s.y1, -T]], along.clone().multiplyScalar(k));
    return { p, n, i, flip: false, rgb: [190, 194, 198], clear: false };
  });
  return { ...d, slides: true, whole: false, ajar: [], spans, plane: w0, thick: 0.04, panels: [], rest, own };
}

/** Remembers where the jambs stand, when they reach the floor: between them is the opening. */
function noteJamb(h: Hung, q: Part) {
  const f = faces(q, h.along, h.normal), U0 = h.leaves[0]!.u0, U1 = h.leaves[h.leaves.length - 1]!.u1, H = Math.max(...h.leaves.map((l) => l.y1)) - h.base;
  if (q.clear || h.whole || f.y1 - f.y0 < H * 0.8 || f.y0 > h.base + 0.12 || Math.abs((f.w0 + f.w1) / 2 - h.plane) > 0.35 || f.fill > 0.5 && f.u1 - f.u0 > 0.2) return;
  const mid = (U0 + U1) / 2; let l = -Infinity, r = Infinity;
  for (const v of q.p) if (v.y < h.base + H / 2) { const u = v.dot(h.along); if (u < mid && u > l) l = u; if (u > mid && u < r) r = u; }
  if (l <= U0 + 0.05 && l > U0 - 1.6) h.jambs.left.push(l);
  if (r >= U1 - 0.05 && r < U1 + 1.6) h.jambs.right.push(r);
}
/** From jamb to jamb when both are known, otherwise the width of the leaves. */
function opening(h: Hung): [number, number] {
  const U0 = h.leaves[0]!.u0, U1 = h.leaves[h.leaves.length - 1]!.u1;
  return h.jambs.left.length && h.jambs.right.length ? [Math.min(U0, Math.max(...h.jambs.left)), Math.max(U1, Math.min(...h.jambs.right))] : [U0, U1];
}

/** Opens the wall layers that run across a door. Walls that already have their opening are left as they are. */
function carve(h: Hung, walls: Bucket[], cos: number, sin: number): boolean {
  const [a, b] = opening(h), U0 = h.leaves[0]!.u0, U1 = h.leaves[h.leaves.length - 1]!.u1, y0 = h.base - 0.01, y1 = Math.max(...h.leaves.map((l) => l.y1)) - 0.005, D = 0.4;
  const inset = h.whole ? 0.05 : 0.008, zones: [number, number][] = [[U0 + inset, U1 - inset]];
  if (U0 - a > 0.12) zones.push([a + 0.008, U0 + inset]); if (b - U1 > 0.12) zones.push([U1 - inset, b - 0.008]);
  const near = new THREE.Box3(); for (const u of [a, b]) for (const w of [-D, D]) near.expandByPoint(h.along.clone().multiplyScalar(u).addScaledVector(h.normal, h.plane + w).setY(w < 0 ? y0 : y1));
  const hit = walls.filter((w) => w.ni && w.box.intersectsBox(near)); let any = false;
  type V = { p: THREE.Vector3; n: THREE.Vector3; c: [number, number, number] };
  for (const [z0, z1] of zones) {
    const m = (z1 - z0) * 0.2, core: [number, number][] = [[z0 + m, z1 - m], [y0 + 0.4, y1 - 0.4]], need = (core[0]![1] - core[0]![0]) * (core[1]![1] - core[1]![0]), lim: [number, number][] = [[z0, z1], [y0, y1], [h.plane - D, h.plane + D]];
    const read = (w: Bucket, i: number): V => { const p = new THREE.Vector3(w.pos[i * 3], w.pos[i * 3 + 1], w.pos[i * 3 + 2]); return { p, n: new THREE.Vector3(w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]), c: [p.dot(h.along), p.y, p.dot(h.normal)] }; };
    const split = (poly: V[], ax: number, at: number, sgn: number): [V[], V[]] => { // [outside, inside]
      const out: V[] = [], inn: V[] = [];
      poly.forEach((v, i) => {
        const q = poly[(i + 1) % poly.length]!, dv = (v.c[ax]! - at) * sgn, dq = (q.c[ax]! - at) * sgn; (dv >= 0 ? inn : out).push(v);
        if (dv >= 0 !== dq >= 0) { const t = dv / (dv - dq), x: V = { p: v.p.clone().lerp(q.p, t), n: v.n, c: [0, 1, 2].map((k) => v.c[k]! + (q.c[k]! - v.c[k]!) * t) as V["c"] }; out.push(x); inn.push(x); }
      });
      return [out, inn];
    };
    const area = (poly: V[]) => { let s = 0; for (let i = 1; i < poly.length - 1; i++) { const [p, q, t] = [poly[0]!.c, poly[i]!.c, poly[i + 1]!.c]; s += Math.abs((q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0])) / 2; } return s; };
    const touching = (w: Bucket) => { const l: [number, V[]][] = []; for (let k = 0; k < w.ni; k += 3) { const t = [read(w, w.idx[k]!), read(w, w.idx[k + 1]!), read(w, w.idx[k + 2]!)]; if (lim.every(([lo, hi], ax) => Math.min(t[0]!.c[ax]!, t[1]!.c[ax]!, t[2]!.c[ax]!) < hi - 1e-4 && Math.max(t[0]!.c[ax]!, t[1]!.c[ax]!, t[2]!.c[ax]!) > lo + 1e-4)) l.push([k, t]); } return l; };
    const found = hit.map((w) => [w, touching(w)] as const); let block = 0, n0 = Infinity, n1 = -Infinity;
    for (const [, l] of found) for (const [, t] of l) if (Math.abs(t[0]!.n.dot(h.normal)) > 0.8) { let q: V[] = t; for (const [ax, [lo, hi]] of [...core, lim[2]!].entries()) { q = split(q, ax, lo, 1)[1]; q = split(q, ax, hi, -1)[1]; } if (q.length > 2) { const s = area(q); block += s; if (s > 1e-3) for (const v of q) { n0 = Math.min(n0, v.c[2]); n1 = Math.max(n1, v.c[2]); } } }
    if (block < need * 0.5) continue; // the way is clear
    any = true;
    for (const [w, l] of found) {
      const gone = new Set(l.map(([k]) => k)); if (!gone.size) continue;
      const keep: number[] = []; for (let k = 0; k < w.ni; k += 3) if (!gone.has(k)) keep.push(w.idx[k]!, w.idx[k + 1]!, w.idx[k + 2]!);
      w.idx = new Uint32Array(Math.max(keep.length, 3)); w.idx.set(keep); w.ni = keep.length;
      const emit = (q: V[]) => { if (q.length < 3) return; const ids = q.map((v) => w.vertex(v.p, v.n, cos, sin, [])); for (let i = 1; i < ids.length - 1; i++) w.tri(ids[0]!, ids[i]!, ids[i + 1]!); };
      for (const [, t] of l) { let q: V[] = t; for (const [ax, [lo, hi]] of lim.entries()) for (const [at, sg] of [[lo, 1], [hi, -1]] as const) { if (q.length < 3) break; const [out, inn] = split(q, ax, at, sg); emit(out); q = inn; } }
    }
    const w = hit.find((x) => x.kind === "wall") ?? hit[0]!;
    if (n1 - n0 > 0.008) { // the thickness of the layer, seen at the sides and top of the cut
      const at = (u: number, y: number, n: number) => h.along.clone().multiplyScalar(u).addScaledVector(h.normal, n).setY(y), quad = (c: THREE.Vector3[], n: THREE.Vector3) => { const i = c.map((p) => w.vertex(p, n, cos, sin, [])); w.tri(i[0]!, i[1]!, i[2]!); w.tri(i[0]!, i[2]!, i[3]!); };
      if (Math.abs(z0 - (zones.length > 1 ? Math.min(...zones.map((z) => z[0])) : z0)) < 1e-6) quad([at(z0, y0, n0), at(z0, y0, n1), at(z0, y1, n1), at(z0, y1, n0)], h.along);
      if (Math.abs(z1 - Math.max(...zones.map((z) => z[1]))) < 1e-6) quad([at(z1, y0, n0), at(z1, y0, n1), at(z1, y1, n1), at(z1, y1, n0)], h.along.clone().negate());
      quad([at(z0, y1, n0), at(z1, y1, n0), at(z1, y1, n1), at(z0, y1, n1)], new THREE.Vector3(0, -1, 0));
    }
  }
  return any;
}

/** Decides hinges and opening side, and builds the moving leaves. */
function finishDoor(h: Hung, root: THREE.Group, fin: Finishes): Door {
  const op = h.hint?.op ?? "", [ga, gb] = opening(h), gapL = h.leaves[0]!.u0 - ga, gapR = gb - h.leaves[h.leaves.length - 1]!.u1, part = h.leaves.length === 1 && Math.max(gapL, gapR) > 0.25; // drawn half open: it can only be a sliding door
  const slides = h.slides || part || /SLIDING/.test(op);
  // Axes of the IFC door in the scene: it opens towards its local Y; "left" and "right" are along its local X.
  const X = h.hint ? new THREE.Vector3(h.hint.x[0], 0, -h.hint.x[1]).transformDirection(h.turn) : null, Y = h.hint ? new THREE.Vector3(-h.hint.x[1], 0, -h.hint.x[0]).transformDirection(h.turn) : null;
  let swing: -1 | 0 | 1 = 0;
  const off = h.depth && h.depth[1] - h.depth[0] > 0.07 ? (h.plane - (h.depth[0] + h.depth[1]) / 2) / ((h.depth[1] - h.depth[0]) / 2) : 0;
  if (/DOUBLE_SWING/.test(op) || /vai[ -]?(e[ -]?)?vem/i.test(h.name)) swing = 0; // swing doors go with whoever pushes them
  else if (Math.abs(off) > 0.35) swing = off > 0 ? 1 : -1; // the leaf rests on the side it opens to
  else if (Y && /SWING/.test(op) && Math.abs(Y.dot(h.normal)) > 0.7) swing = Y.dot(h.normal) > 0 ? 1 : -1;
  const leaves = h.leaves.map((l, k): Leaf => {
    if (l.hinge && h.opens) {
      const at = h.along.clone().multiplyScalar(l.hinge > 0 ? l.u0 : l.u1).addScaledVector(h.normal, h.plane).setY(h.base), group = new THREE.Group(), shut = h.along.clone().multiplyScalar(l.hinge), out = h.normal.clone().multiplyScalar(h.opens), a = Math.atan2(shut.x, shut.z) - Math.atan2(out.x, out.z), rest = Math.atan2(Math.sin(a), Math.cos(a));
      for (const [kind, b] of l.buckets) { if (!b.ni) continue; const me = new THREE.Mesh(b.geometry().translate(-at.x, -at.y, -at.z), fin.mats[kind]); me.castShadow = kind !== "glass"; me.receiveShadow = true; group.add(me); }
      group.position.copy(at); group.rotation.y = rest; root.add(group); return { group, sign: l.hinge, slide: null, rest };
    }
    if (h.roll) {
      const at = h.along.clone().multiplyScalar(l.u0).addScaledVector(h.normal, h.plane).setY(h.base), group = new THREE.Group(), parts: NonNullable<Leaf["roll"]>["parts"] = [];
      for (const [kind, b] of l.buckets) { if (!b.ni) continue; const g = b.geometry().translate(-at.x, -at.y, -at.z), p = g.getAttribute("position") as THREE.BufferAttribute, me = new THREE.Mesh(g, fin.mats[kind]); me.castShadow = kind !== "glass"; me.receiveShadow = true; group.add(me); parts.push({ at: p, y: Float32Array.from({ length: p.count }, (_, i) => p.getY(i)) }); }
      group.position.copy(at); root.add(group); const top = l.y1 - h.base; return { group, sign: 1, slide: null, roll: { top, rise: top - 0.14, parts } };
    }
    const mid = (l.u0 + l.u1) / 2, w = l.u1 - l.u0; let low = h.leaves.length === 1 ? true : k < h.leaves.length / 2;
    if (h.leaves.length === 1) {
      const g = l.grips ? l.grip / l.grips - mid : 0;
      if (part) low = gapR > gapL; // slides away from the gap
      else if (Math.abs(g) > w * 0.15) low = g > 0;
      else if (X && /SINGLE_SWING_(LEFT|RIGHT)/.test(op)) low = /LEFT/.test(op) === X.dot(h.along) > 0;
    }
    const hinge = h.along.clone().multiplyScalar(low ? l.u0 : l.u1).addScaledVector(h.normal, h.plane).setY(h.base), group = new THREE.Group();
    for (const [kind, b] of l.buckets) { if (!b.ni) continue; const me = new THREE.Mesh(b.geometry().translate(-hinge.x, -hinge.y, -hinge.z), fin.mats[kind]); me.castShadow = kind !== "glass"; me.receiveShadow = true; group.add(me); }
    group.position.copy(hinge); root.add(group);
    return { group, sign: low ? 1 : -1, slide: slides ? h.along.clone().multiplyScalar((low ? -1 : 1) * w * 0.94) : null, whole: h.whole };
  });
  return { center: h.center, normal: h.normal, along: h.along, width: h.width, base: h.base, name: h.name, leaves, open: 0, side: h.opens ?? 1, hold: false, auto: false, swing: h.opens ?? swing, ...(h.closet ? { closet: true } : {}), ...(h.lift ? { lift: true, tall: Math.max(...h.leaves.map((l) => l.y1)) - h.base } : {}) };
}

/** One building of the site, seen from above: connected roofed squares of 1 m. */
export interface Mass { box: THREE.Box3; bulk: number; has: (x: number, z: number) => boolean }
/** Buildings of the model, bulkiest first (roofed area × height), so the main one is told apart from annexes and gatehouses. */
/** Height of the modelled terrain by squares of 1 m, also under the buildings, where files cut it away. Null without a terrain. */
export function terrain(w: World): ((x: number, z: number) => number) | null {
  const site = w.blocks.filter((b) => b.kind === "site"); if (!site.length) return null;
  const K = 65536, key = (i: number, j: number) => (i + 32768) * K + j + 32768, h = new Map<number, number>(), p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const, [a, b, c] = p;
  for (const bl of site) {
    const P = bl.geometry.getAttribute("position"), I = bl.geometry.index!;
    for (let i = 0; i < I.count; i += 3) {
      p.forEach((v, k) => v.fromBufferAttribute(P, I.getX(i + k))); if (Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) < 0.02) continue;
      const n = Math.min(600, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / 0.7));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, t = v / n, r = 1 - s - t, k = key(Math.floor(a.x * r + b.x * s + c.x * t), Math.floor(a.z * r + b.z * s + c.z * t)), y = a.y * r + b.y * s + c.y * t; if (y > (h.get(k) ?? -Infinity)) h.set(k, y); }
    }
  }
  if (h.size < 25) return null;
  const x0 = Math.floor(w.box.min.x), x1 = Math.floor(w.box.max.x), z0 = Math.floor(w.box.min.z), z1 = Math.floor(w.box.max.z); let q = [...h.keys()];
  while (q.length) { const n: number[] = []; for (const k of q) { const i = Math.floor(k / K) - 32768, j = (k % K) - 32768; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const x = i + di, z = j + dj; if (x < x0 || x > x1 || z < z0 || z > z1) continue; const m = key(x, z); if (!h.has(m)) { h.set(m, h.get(k)!); n.push(m); } } } q = n; }
  return (x, z) => h.get(key(Math.floor(x), Math.floor(z))) ?? w.groundY;
}
export function masses(w: World, level: number, land: ((x: number, z: number) => number) | null = null): Mass[] {
  const at = (x: number, z: number) => (land ? land(x, z) : level);
  const K = 65536, key = (x: number, z: number) => (Math.floor(x) + 32768) * K + Math.floor(z) + 32768, top = new Map<number, number>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const put = (x: number, z: number, y: number) => { const k = key(x, z); if (y > (top.get(k) ?? -Infinity)) top.set(k, y); };
  for (const bl of w.blocks) {
    if (!["floor", "ceiling", "roof", "sheet", "clay", "concrete", "archConcrete"].includes(bl.kind) || (!land && bl.box.max.y < level + 2.2)) continue;
    const p = bl.geometry.getAttribute("position"), ix = bl.geometry.index!;
    for (let i = 0; i < ix.count; i += 3) {
      a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2));
      const y = Math.min(a.y, b.y, c.y), flat = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      if (flat < 0.02 || y < at((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3) + 2.2) continue; // paving and plinths do not join buildings
      const n = Math.min(400, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / 0.7));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, t = v / n, r = 1 - s - t; put(a.x * r + b.x * s + c.x * t, a.z * r + b.z * s + c.z * t, y); }
    }
  }
  const seen = new Set<number>(), out: Mass[] = [];
  for (const k0 of top.keys()) {
    if (seen.has(k0)) continue;
    const cells = new Set([k0]), box = new THREE.Box3(); let bulk = 0; seen.add(k0);
    for (const k of cells) { // grows while it is read
      const x = Math.floor(k / K) - 32768, z = (k % K) - 32768, y = top.get(k)!;
      const base = at(x + 0.5, z + 0.5); bulk += y - base; box.expandByPoint(a.set(x, base, z)); box.expandByPoint(a.set(x + 1, y, z + 1));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = key(x + dx!, z + dz!); if (top.has(q) && !seen.has(q)) { seen.add(q); cells.add(q); } }
    }
    out.push({ box, bulk, has: (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cells.has(key(x + i, z + j))) return true; return false; } });
  }
  return out.sort((p, q) => q.bulk - p.bulk);
}
