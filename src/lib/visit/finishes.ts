// Visit mode: which finish each IFC element gets, and the finishes themselves.
// IFC files usually carry flat colours only, so textures are drawn here (nothing is downloaded).
import { looking } from "./mirror";
import * as THREE from "three";
import type { ElementMeta } from "../ifc-categories";
import { concreteMaps } from "./concrete";
import type { Cloth, Slot } from "./textures";

export type Kind =
  | "wall" | "floor" | "ceiling" | "archConcrete" | "door" | "frame" | "rail" | "glass" | "roof" | "sheet" | "clay" | "furniture" | "ceramic" | "generic" | "site" | "trim" | "mirror" | "water"
  | "concrete" | "steel" | "mep";
export type Layer = "arch" | "struct" | "mep";
export type FloorFinish = "porcelain" | "porcelainGrey" | "marble" | "granite" | "wood" | "woodDark" | "herringbone" | "cement" | "vinyl" | "carpet";
export type WallFinish = "white" | "sand" | "grey" | "green" | "blue" | "terracotta" | "graphite" | "brick" | "slats" | "tile" | "cementWall" | "marbleWall";
export type DoorFinish = "veneer" | "oak" | "walnut" | "white" | "grey" | "graphite" | "blue" | "green" | "wine" | "steel" | "slats";
export type CeilingFinish = "plaster" | "modular" | "woodSlats" | "concrete" | "grey" | "black";

/** `dot` = colour of the sample in the menu; `tex` = picture used, white plaster when there is none; `gloss` = roughness */
interface Finish { label: string; dot: string; tex?: TexName; color?: string; gloss?: number }
export const FLOORS: Record<FloorFinish, Finish> = {
  porcelain: { label: "Porcelanato claro", dot: "#dcd8d1", tex: "porcelain", gloss: 0.22 }, porcelainGrey: { label: "Porcelanato cinza", dot: "#8d8f90", tex: "porcelainGrey", gloss: 0.3 },
  marble: { label: "Mármore", dot: "#efeeea", tex: "marble", gloss: 0.14 }, granite: { label: "Granito", dot: "#77736e", tex: "granite", gloss: 0.2 },
  wood: { label: "Madeira clara", dot: "#a9835f", tex: "wood", gloss: 0.48 }, woodDark: { label: "Madeira escura", dot: "#5d4230", tex: "wood", color: "#7d6353", gloss: 0.45 }, herringbone: { label: "Espinha de peixe", dot: "#b08c62", tex: "herringbone", gloss: 0.46 },
  cement: { label: "Cimento queimado", dot: "#a9a7a2", tex: "cement", gloss: 0.4 }, vinyl: { label: "Manta vinílica", dot: "#bcc9cc", tex: "vinyl", gloss: 0.36 }, carpet: { label: "Carpete", dot: "#5f6670", tex: "carpet", gloss: 1 },
};
export const WALLS: Record<WallFinish, Finish> = {
  white: { label: "Branco", dot: "#f4f2ee", color: "#f4f2ee" }, sand: { label: "Areia", dot: "#e6dccb", color: "#e6dccb" }, grey: { label: "Cinza claro", dot: "#d3d5d6", color: "#d3d5d6" }, green: { label: "Verde suave", dot: "#cbd6c9", color: "#cbd6c9" },
  blue: { label: "Azul suave", dot: "#c5d3de", color: "#c5d3de" }, terracotta: { label: "Terracota", dot: "#c07c5e", color: "#c07c5e" }, graphite: { label: "Grafite", dot: "#55595e", color: "#55595e" },
  brick: { label: "Tijolinho", dot: "#a4573d", tex: "brick" }, slats: { label: "Ripado de madeira", dot: "#8f6a48", tex: "slats", gloss: 0.6 }, tile: { label: "Azulejo branco", dot: "#fafafa", tex: "tile", gloss: 0.14 },
  cementWall: { label: "Cimento queimado", dot: "#a9a7a2", tex: "cement", gloss: 0.7 }, marbleWall: { label: "Mármore", dot: "#efeeea", tex: "marble", gloss: 0.16 },
};
export const CEILINGS: Record<CeilingFinish, Finish> = {
  plaster: { label: "Gesso branco", dot: "#f7f6f3", color: "#f7f6f3" }, modular: { label: "Forro modular", dot: "#e9e9e5", tex: "modular" }, woodSlats: { label: "Ripado de madeira", dot: "#8f6a48", tex: "slats", gloss: 0.6 },
  concrete: { label: "Concreto aparente", dot: "#9b9993", tex: "cement", color: "#d9d7d2" }, grey: { label: "Cinza", dot: "#b9bcbe", color: "#b9bcbe" }, black: { label: "Preto", dot: "#2b2d30", color: "#2b2d30" },
};

export const DOORS: Record<DoorFinish, Finish & { metal?: number }> = {
  veneer: { label: "Madeira natural", dot: "#a9835f", tex: "veneer", gloss: 0.55 }, oak: { label: "Carvalho claro", dot: "#cdb18a", tex: "oak", gloss: 0.6 }, walnut: { label: "Nogueira", dot: "#5b3f2c", tex: "walnut", gloss: 0.5 },
  white: { label: "Branco", dot: "#f1f0ed", color: "#f1f0ed", gloss: 0.42 }, grey: { label: "Cinza", dot: "#a4a8ab", color: "#a4a8ab", gloss: 0.42 }, graphite: { label: "Grafite", dot: "#3b3e42", color: "#3b3e42", gloss: 0.4 },
  blue: { label: "Azul", dot: "#3d5a78", color: "#3d5a78", gloss: 0.42 }, green: { label: "Verde", dot: "#5f7d68", color: "#5f7d68", gloss: 0.42 }, wine: { label: "Vinho", dot: "#6d2c34", color: "#6d2c34", gloss: 0.42 },
  steel: { label: "Aço escovado", dot: "#a9b1b8", tex: "brushed", gloss: 0.34, metal: 0.8 }, slats: { label: "Ripado de madeira", dot: "#8f6a48", tex: "slats", gloss: 0.6 },
};

export type ConcreteFinish = "form" | "light" | "dark" | "warm" | "white"; export type SteelFinish = "primer" | "galvanized" | "white" | "black" | "graphite" | "oxide" | "corten" | "blue" | "yellow";
export const CONCRETES: Record<ConcreteFinish, Finish> = {
  form: { label: "Aparente", dot: "#a3a19c" }, light: { label: "Claro", dot: "#c9c8c4", color: "#ffffff" }, dark: { label: "Escuro", dot: "#73726f", color: "#a5a5a5" }, warm: { label: "Pigmentado", dot: "#b08a6c", color: "#e0b494" }, white: { label: "Pintado de branco", dot: "#f1f0ed", tex: "plaster", color: "#f1f0ed", gloss: 0.8 },
};
export const STEELS: Record<SteelFinish, Finish & { metal?: number }> = {
  primer: { label: "Escovado", dot: "#8494a3", tex: "steel", gloss: 0.38, metal: 0.75 }, galvanized: { label: "Galvanizado", dot: "#b9c0c5", tex: "brushed", gloss: 0.42, metal: 0.7 }, white: { label: "Pintado de branco", dot: "#eeeeec", color: "#eeeeec", gloss: 0.45 }, black: { label: "Preto fosco", dot: "#25272a", color: "#25272a", gloss: 0.7 },
  graphite: { label: "Grafite", dot: "#4b5056", color: "#4b5056", gloss: 0.5 }, oxide: { label: "Zarcão", dot: "#a2442f", color: "#a2442f", gloss: 0.75 }, corten: { label: "Corten", dot: "#8a4b2a", tex: "cement", color: "#a65a34", gloss: 0.95 }, blue: { label: "Azul", dot: "#2f5f94", color: "#2f5f94", gloss: 0.45 }, yellow: { label: "Amarelo", dot: "#e2ab1e", color: "#e2ab1e", gloss: 0.45 },
};
/** Parts of the structure, in the order of the colours of a palette. */
export const PARTS = ["Pilares", "Vigas", "Lajes", "Fundações", "Escadas", "Paredes", "Outros"] as const;
export type PaletteName = "vivid" | "safe" | "neon" | "warm" | "cool" | "pastel" | "earth" | "greens" | "greys" | "focus";
export const PALETTES: Record<PaletteName, { label: string; c: readonly string[] }> = {
  vivid: { label: "Vivas", c: ["#ee2b36", "#ff8a14", "#ffd21f", "#8b3df0", "#12c9a4", "#ff4fa0", "#2aa6ff"] },
  safe: { label: "Seguras para daltônicos", c: ["#d55e00", "#e69f00", "#f0e442", "#0072b2", "#009e73", "#cc79a7", "#56b4e9"] },
  neon: { label: "Neon", c: ["#ff1744", "#ffea00", "#00e5ff", "#d500f9", "#76ff03", "#ff4081", "#ff9100"] },
  warm: { label: "Quentes", c: ["#b3121d", "#ef5b1c", "#ffc247", "#6d1b3b", "#ff8f6b", "#d93a6a", "#ffe08a"] },
  cool: { label: "Frias", c: ["#1238a8", "#1f8fe0", "#9bdcf5", "#4a2a9c", "#14b8a6", "#7c86f0", "#c3cfe8"] },
  pastel: { label: "Pastel", c: ["#f2a3a3", "#f7c59f", "#f8e9a1", "#c3b1e1", "#a8dcc5", "#f3b6d3", "#a9cdec"] },
  earth: { label: "Terrosas", c: ["#8f3b22", "#c97b3d", "#e3c08a", "#54382a", "#7c8c4e", "#b26a55", "#cdbba5"] },
  greens: { label: "Verdes", c: ["#0b5d3b", "#38a169", "#c2e59c", "#2b3f2f", "#8fce3f", "#4f9d8f", "#dcebc9"] },
  greys: { label: "Tons de cinza", c: ["#3b3f44", "#6f757b", "#d3d6d8", "#23262a", "#9aa0a5", "#858b90", "#b8bcc0"] },
  focus: { label: "Pilares em destaque", c: ["#ee2b36", "#8f979e", "#d9dcde", "#5b636b", "#b4babf", "#a2a9af", "#c8ccd0"] },
};

export const layerOf = (k: Kind): Layer => (k === "mep" ? "mep" : k === "concrete" || k === "steel" ? "struct" : "arch");
/** Kinds drawn with the element's own IFC colour (per vertex). */
export const COLOURED = new Set<Kind>(["furniture", "generic", "mep"]);
/** Vivid colours for structure and services: by role, as in coordination drawings. */
export function vividOf(m: ElementMeta, kind: Kind): string {
  const t = m.type, n = `${m.name ?? ""} ${m.family} ${m.type}`.toLowerCase();
  if (kind === "mep") return /inc[êe]ndio|hidrante|sprinkler|fire/.test(n) ? "#ff1f3d" : /esgoto|pluvial|ventila[çc][ãa]o san|dreno|waste/.test(n) ? "#a85a14" : /\bg[áa]s\b|glp/.test(n) ? "#ffe100" : /quente/.test(n) ? "#ff5a2a" : /DUCT|AIRTERMINAL|FAN|COIL|UNITARY|CHILLER/.test(t) ? "#00c8d2" : /CABLE|ELECTRIC|OUTLET|SWITCH|JUNCTION|DISTRIBUTIONBOARD|PROTECTIVE|LIGHT/.test(t) || /eletrod|eletrocalha|el[ée]tric/.test(n) ? "#ffa800" : /PIPE|VALVE|PUMP|TANK|FLOW/.test(t) ? "#1668ff" : "#35d873";
  return /COLUMN/.test(t) || /pilar/.test(n) ? "#ee2b36" : /FOOTING|PILE/.test(t) || /bloco|sapata|estaca|funda/.test(n) ? "#8b3df0" : /BEAM/.test(t) || /\bviga/.test(n) ? "#ff8a14" : /SLAB/.test(t) || /\blaje/.test(n) ? "#ffd21f" : /STAIR|RAMP/.test(t) ? "#12c9a4" : /WALL/.test(t) ? "#ff4fa0" : "#2aa6ff";
}
/** Gives the vivid colours of a block another palette. The part each point belongs to is read once, from the original colours. */
export function repaint(g: THREE.BufferGeometry, name: PaletteName) {
  const v = g.userData["vivid"] as THREE.BufferAttribute | undefined; if (!v) return; const a = v.array as Uint8Array, rgb = (l: readonly string[]) => l.map((x) => new THREE.Color(x).toArray().map((q) => Math.round(q * 255)));
  let part = g.userData["part"] as Uint8Array | undefined; if (!part) { const base = new Map(rgb(PALETTES.vivid.c).map((c, i) => [(c[0]! << 16) | (c[1]! << 8) | c[2]!, i])); part = new Uint8Array(v.count); for (let i = 0; i < v.count; i++) part[i] = base.get((a[i * 3]! << 16) | (a[i * 3 + 1]! << 8) | a[i * 3 + 2]!) ?? 6; g.userData["part"] = part; }
  const c = rgb(PALETTES[name].c); for (let i = 0; i < v.count; i++) a.set(c[part[i]!]!, i * 3); v.needsUpdate = true;
}
/** Kinds the visitor cannot walk through. Doors open by themselves, pipes and ducts are ignored. */
export const SOLID = new Set<Kind>(["wall", "floor", "ceiling", "archConcrete", "frame", "rail", "glass", "roof", "sheet", "clay", "furniture", "ceramic", "generic", "site", "concrete", "steel", "mirror"]);

const MEP = /PIPE|DUCT|FLOW(?!TERMINAL$)|CABLE|VALVE|PUMP|TANK|ELECTRIC|LIGHTFIXTURE|OUTLET|FIRESUPP|AIRTERMINAL|SWITCHINGDEVICE|DISTRIBUTION|BOILER|^IFCFAN|COIL|CHILLER|JUNCTIONBOX|PROTECTIVEDEVICE|ALARM|SENSOR|ACTUATOR|CONTROLLER|COMMUNICATIONS|AUDIOVISUAL|HEATEXCHANGER|UNITARY|WASTETERMINAL|INTERCEPTOR/;
const STRUCT = /COLUMN|BEAM|FOOTING|PILE|REINFORC|TENDON/;
/** Never part of a visit: rooms, holes, axes, and steel bars inside the concrete. */
const SKIP = /SPACE|OPENING|ANNOTATION|GRID|VIRTUAL|REINFORC|TENDON|FASTENER/;
/** Off by default in the working view, but a visit needs them unless the user hid them one by one. */
export const SHOW_ANYWAY = new Set(["IFCFURNITURE", "IFCFURNISHINGELEMENT", "IFCSYSTEMFURNITUREELEMENT", "IFCSANITARYTERMINAL", "IFCFLOWTERMINAL"]);

/** Architecture, structure or services: by the file name when it says so, otherwise by what the model holds. */
export function disciplineOf(meta: ElementMeta[], name = ""): Layer {
  const n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/estrut|struct|concreto|fundac|\btqs\b|eberick|(^|[-_ .])(est|str)([-_ .\d]|$)/i.test(n)) return "struct";
  if (/hidr|sanit|eletr|mecanic|hvac|climat|incend|instala|esgoto|(^|[-_ .])(mep|inst?|hid|ele|avac|spda|inc|gas)([-_ .\d]|$)/i.test(n)) return "mep";
  if (/arquit|archit|(^|[-_ .])(arq|arc)([-_ .\d]|$)/i.test(n)) return "arch";
  let mep = 0, open = 0, st = 0;
  for (const m of meta) { if (MEP.test(m.type)) mep++; else if (/DOOR|WINDOW|COVERING|FURNI|CURTAIN/.test(m.type)) open++; else if (STRUCT.test(m.type)) st++; }
  if (mep > meta.length * 0.5) return "mep";
  return st && st > open * 5 ? "struct" : "arch";
}
/** Types switched off in the working view that a visit shows all the same. Generic elements count when the model is structure or services. */
export const visitShows = (type: string, layer: Layer) => SHOW_ANYWAY.has(type) || (layer !== "arch" && type === "IFCBUILDINGELEMENTPROXY");

/** null = not shown in the visit. Floors and ceilings are told apart later, by which way each face looks. */
export function kindOf(m: ElementMeta, model: Layer, structured = false, /** an architectural model is there too: it brings the real doors and windows */ dressed = false): Kind | null {
  const t = m.type, n = `${m.name ?? ""} ${m.family}`.toLowerCase();
  if (SKIP.test(t)) return null;
  if (model !== "mep" && !MEP.test(t) && /[áa]gua (da|de) (piscina|lago|espelho)|l[âa]mina d.? ?[áa]gua|\bpool water|\bwater surface/.test(n)) return "water";
  if (model === "struct") {
    if (/PLATE|MEMBER|PROXY/.test(t) && /\bbarras? (vertica|horizonta|longitudina|de a[çc]o)|vergalh|armadura|\bestribo|\brebar\b/.test(n)) return null; // reinforcement drawn as plates
    // What marks an opening in the structure must not close it as if it were concrete.
    if (/DOOR/.test(t)) return dressed ? null : "door"; if (/WINDOW/.test(t)) return dressed ? null : "glass";
  }
  const steel = /\ba[çc]o\b|steel|met[áa]lic|\bperfil\b|treli[çc]a|ter[çc]a|\b(w|hp|ipe|ipn|hea|heb|ue|cs|vs) ?\d{2,3}\b/.test(n);
  if (/SANITARYTERMINAL|IFCFLOWTERMINAL$/.test(t)) return "ceramic";
  if (MEP.test(t)) return "mep";
  if (STRUCT.test(t)) return model === "arch" && structured ? "archConcrete" : steel ? "steel" : "concrete"; // with a structural model at hand, the columns drawn by the architect are only a finish
  if (model === "struct") return steel ? "steel" : "concrete";
  if (model === "mep") return "mep";
  if (/DOOR/.test(t)) return "door";
  if (/WINDOW|CURTAINWALL|PLATE|MEMBER/.test(t)) return t === "IFCPLATE" ? "glass" : "frame";
  if (/WALL/.test(t)) return /vidro|glass/.test(n) ? "glass" : /concreto/.test(n) ? "archConcrete" : "wall";
  if (/SLAB|COVERING|STAIR|RAMP/.test(t)) return "floor";
  if (/ROOF/.test(t)) return "roof";
  if (/RAILING/.test(t)) return "rail";
  if (/FURNI/.test(t)) return "furniture";
  if (/SITE|GEOGRAPHIC/.test(t)) return "site";
  return "generic";
}

/** The drawing kept as plain numbers: when the graphics card resets, canvases come back empty and everything painted from them would turn black. */
export function lasting(g: CanvasRenderingContext2D): THREE.DataTexture {
  const { width: w, height: h } = g.canvas, t = new THREE.DataTexture(new Uint8Array(g.getImageData(0, 0, w, h).data.buffer), w, h, THREE.RGBAFormat);
  t.flipY = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; g.canvas.width = g.canvas.height = 0; return t;
}
function canvas(size: number, paint: (g: CanvasRenderingContext2D, s: number, rnd: () => number) => void): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = size;
  let a = 1234567; const rnd = () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646; // same picture on every device
  const g = c.getContext("2d", { willReadFrequently: true })!; paint(g, size, rnd);
  const t = lasting(g);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const cloud = (g: CanvasRenderingContext2D, s: number, rnd: () => number, n: number, dark: string, light: string, rMax: number) => {
  for (let i = 0; i < n; i++) {
    const x = rnd() * s, y = rnd() * s, r = (0.15 + rnd() * 0.85) * rMax, col = rnd() < 0.5 ? dark : light;
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { // wraps around, so the tile has no seams
      if (x + dx + r < 0 || x + dx - r > s || y + dy + r < 0 || y + dy - r > s) continue;
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
};
type TexName = "porcelain" | "porcelainGrey" | "marble" | "granite" | "wood" | "herringbone" | "cement" | "vinyl" | "carpet" | "brick" | "slats" | "tile" | "modular" | "plaster" | "grass" | "veneer" | "oak" | "walnut" | "brushed" | "steel" | "sheet" | "clay";
const speck = (g: CanvasRenderingContext2D, s: number, r: () => number, n: number, cols: string[], size: number) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]!; const k = size * (0.4 + r()); g.fillRect(r() * s, r() * s, k, k * (0.6 + r() * 0.8)); } };
const veins = (g: CanvasRenderingContext2D, s: number, r: () => number, n: number, col: (a: number) => string) => { for (let i = 0; i < n; i++) { const y0 = r() * s, slope = Math.round(r() * 2 - 1) * s, a = 12 + r() * 40, f = 1 + Math.floor(r() * 3), ph = r() * 6.28, w = 0.6 + r() * r() * 5; g.strokeStyle = col(0.08 + r() * 0.24); g.lineWidth = w; for (const d of [-s, 0, s]) { g.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 60; g.lineTo(u * s, y0 + d + slope * u + Math.sin(u * 6.2832 * f + ph) * a + Math.sin(u * 6.2832 * (f + 4) + ph * 2) * a * 0.22); } g.stroke(); } } };
const grid = (g: CanvasRenderingContext2D, s: number, n: number, col: string, w: number) => { g.strokeStyle = col; g.lineWidth = w; for (let i = 0; i <= n; i++) { const p = (i / n) * s; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, s); g.moveTo(0, p); g.lineTo(s, p); g.stroke(); } };
/** Continuous vertical grain, for doors. */
const grain = (base: string, dark: string, light: string) => canvas(512, (g, s, r) => { g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) { const x = r() * s, a = r() * 9, f = 1 + Math.floor(r() * 2), ph = r() * 6.28; g.strokeStyle = r() < 0.6 ? `rgba(${dark},${0.04 + r() * 0.13})` : `rgba(${light},${0.05 + r() * 0.1})`; g.lineWidth = 0.8 + r() * 2.4; for (const d of [-s, 0, s]) { g.beginPath(); for (let k = 0; k <= 32; k++) g.lineTo(x + d + Math.sin((k / 32) * 6.2832 * f + ph) * a, (k / 32) * s); g.stroke(); } }
});
/** Texture and the metres one tile covers. */
const TEX: Record<TexName, () => [THREE.Texture, number]> = {
  porcelainGrey: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#8b8d8e"; g.fillRect(0, 0, s, s); cloud(g, s, r, 120, "rgba(82,86,88,0.12)", "rgba(190,192,192,0.10)", 220); grid(g, s, 2, "rgba(60,62,64,0.6)", 3); }), 1.8],
  marble: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#efeeeb"; g.fillRect(0, 0, s, s); cloud(g, s, r, 70, "rgba(176,178,182,0.13)", "rgba(255,255,255,0.18)", 280); veins(g, s, r, 16, (a) => `rgba(120,124,130,${a})`); grid(g, s, 1, "rgba(130,128,124,0.55)", 3); }), 1.2],
  granite: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#7d7a76"; g.fillRect(0, 0, s, s); speck(g, s, r, 52000, ["rgba(38,36,35,0.55)", "rgba(214,208,200,0.5)", "rgba(150,132,118,0.5)", "rgba(96,94,92,0.6)"], 5); grid(g, s, 2, "rgba(48,46,44,0.6)", 2.5); }), 1.2],
  herringbone: () => [canvas(1024, (g, s, r) => { // pieces of 60 × 15 cm at right angles; the pattern repeats every eight widths
    const w = s / 8, L = 4;
    const board = (x: number, y: number, bw: number, bh: number) => { const l = 47 + r() * 14, along = bw > bh, h = 29 + r() * 6, lines = Array.from({ length: 10 }, () => [r(), 0.05 + r() * 0.13] as const); for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { const X = x + dx, Y = y + dy; if (X + bw < 0 || X > s || Y + bh < 0 || Y > s) continue; g.fillStyle = `hsl(${h} 38% ${l}%)`; g.fillRect(X, Y, bw, bh); for (const [q, al] of lines) { g.fillStyle = `rgba(66,38,16,${al})`; if (along) g.fillRect(X, Y + q * bh, bw, 1.6); else g.fillRect(X + q * bw, Y, 1.6, bh); } g.strokeStyle = "rgba(44,26,12,0.6)"; g.lineWidth = 2; g.strokeRect(X, Y, bw, bh); } };
    for (let j = 0; j < 8; j++) { board(j * w, j * w, L * w, w); board(((j + 7) % 8) * w, j * w, w, L * w); }
  }), 1.2],
  vinyl: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#bdc9cb"; g.fillRect(0, 0, s, s); speck(g, s, r, 16000, ["rgba(240,245,246,0.5)", "rgba(128,146,152,0.35)", "rgba(92,112,120,0.25)"], 4); }), 2],
  carpet: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#5c636d"; g.fillRect(0, 0, s, s); speck(g, s, r, 60000, ["rgba(38,42,48,0.35)", "rgba(136,144,154,0.28)", "rgba(84,92,104,0.4)"], 4); for (const [x, y] of [[0, 0], [1, 1]] as const) { g.fillStyle = "rgba(20,24,30,0.07)"; g.fillRect((x * s) / 2, (y * s) / 2, s / 2, s / 2); } }), 1],
  brick: () => [canvas(1024, (g, s, r) => { // small bricks of 24 × 6 cm in running bond
    const nx = 4, ny = 16, w = s / nx, h = s / ny, m = 7; g.fillStyle = "#b9aea2"; g.fillRect(0, 0, s, s); speck(g, s, r, 6000, ["rgba(120,110,100,0.25)", "rgba(225,218,208,0.3)"], 4);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * w + (j % 2 ? w / 2 : 0), col = `hsl(${12 + r() * 8} ${40 + r() * 14}% ${33 + r() * 13}%)`; for (const d of [0, -s]) { g.fillStyle = col; g.fillRect(x + d + m / 2, j * h + m / 2, w - m, h - m); g.fillStyle = "rgba(255,220,190,0.13)"; g.fillRect(x + d + m / 2, j * h + m / 2, w - m, 4); g.fillStyle = "rgba(30,10,4,0.28)"; g.fillRect(x + d + m / 2, (j + 1) * h - m / 2 - 5, w - m, 5); } }
    cloud(g, s, r, 160, "rgba(50,20,10,0.10)", "rgba(240,190,160,0.08)", 60);
  }), 1.04],
  slats: () => [canvas(1024, (g, s, r) => { // slats of 4 cm, 2 cm apart, over a dark back
    const n = 16, w = s / n; g.fillStyle = "#1d1713"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++) { const x = i * w, b = w * 0.67, l = 40 + r() * 9, gr = g.createLinearGradient(x, 0, x + b, 0); gr.addColorStop(0, `hsl(27 38% ${l + 9}%)`); gr.addColorStop(0.12, `hsl(27 36% ${l}%)`); gr.addColorStop(0.88, `hsl(26 36% ${l - 2}%)`); gr.addColorStop(1, `hsl(25 36% ${l - 14}%)`); g.fillStyle = gr; g.fillRect(x, 0, b, s); for (let k = 0; k < 7; k++) { const q = x + r() * b, ph = r() * 6.28; g.strokeStyle = `rgba(60,34,14,${0.08 + r() * 0.2})`; g.lineWidth = 0.8 + r() * 1.4; g.beginPath(); for (let u = 0; u <= 24; u++) g.lineTo(Math.min(x + b, Math.max(x, q + Math.sin((u / 24) * 6.2832 + ph) * 3)), (u / 24) * s); g.stroke(); } }
  }), 0.96],
  tile: () => [canvas(1024, (g, s, r) => { // glazed tiles of 20 × 10 cm in running bond
    const nx = 4, ny = 8, w = s / nx, h = s / ny, m = 5; g.fillStyle = "#c9c8c4"; g.fillRect(0, 0, s, s); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * w + (j % 2 ? w / 2 : 0), l = 95 + r() * 4; for (const d of [0, -s]) { g.fillStyle = `hsl(48 12% ${l}%)`; g.fillRect(x + d + m / 2, j * h + m / 2, w - m, h - m); g.strokeStyle = "rgba(120,120,116,0.18)"; g.lineWidth = 5; g.strokeRect(x + d + m, j * h + m, w - 2 * m, h - 2 * m); } }
  }), 0.8],
  modular: () => [canvas(1024, (g, s, r) => { // mineral fibre boards of 62.5 cm on a white grid
    g.fillStyle = "#ecebe7"; g.fillRect(0, 0, s, s); speck(g, s, r, 9000, ["rgba(110,108,102,0.32)", "rgba(150,148,142,0.3)"], 3.2); const b = 20;
    for (const p of [0, s / 2, s]) for (const v of [true, false]) { const at = (o: number, w: number, c: string) => { g.fillStyle = c; if (v) g.fillRect(p + o, 0, w, s); else g.fillRect(0, p + o, s, w); }; at(-b / 2 - 5, b + 10, "rgba(70,70,66,0.28)"); }
    for (const p of [0, s / 2, s]) { g.fillStyle = "#f8f8f6"; g.fillRect(p - b / 2, 0, b, s); g.fillRect(0, p - b / 2, s, b); }
  }), 1.25],
  porcelain: () => [canvas(1024, (g, s, r) => { // 2 × 2 pieces of 90 cm
    g.fillStyle = "#dcd8d1"; g.fillRect(0, 0, s, s); cloud(g, s, r, 90, "rgba(168,160,148,0.10)", "rgba(255,255,255,0.13)", 260);
    g.strokeStyle = "rgba(120,114,104,0.55)"; g.lineWidth = 3;
    for (const p of [0, s / 2, s]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, s); g.moveTo(0, p); g.lineTo(s, p); g.stroke(); }
  }), 1.8],
  wood: () => [canvas(1024, (g, s, r) => { // boards of 20 cm, joints staggered
    const n = 8, h = s / n;
    for (let i = 0; i < n; i++) {
      const cut = r() * s;
      for (const [x0, w] of [[cut, s / 2], [cut + s / 2, s / 2]] as const) {
        const l = 44 + r() * 13, col = `hsl(${27 + r() * 5} ${34 + r() * 9}% ${l}%)`, grain = Array.from({ length: 16 }, () => [r() * h, 0.05 + r() * 0.12, r() * 6] as const);
        for (const dx of [0, -s]) {
          const x = x0 + dx; g.save(); g.beginPath(); g.rect(x, i * h, w, h); g.clip();
          g.fillStyle = col; g.fillRect(x, i * h, w, h);
          for (const [y, al, am] of grain) { g.strokeStyle = `rgba(60,34,14,${al})`; g.lineWidth = 1.6; g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(x + (w * k) / 12, i * h + y + Math.sin(k * 0.7 + am) * am); g.stroke(); }
          g.strokeStyle = "rgba(40,22,10,0.55)"; g.lineWidth = 2; g.strokeRect(x, i * h, w, h); g.restore();
        }
      }
    }
  }), 1.6],
  veneer: () => [canvas(512, (g, s, r) => { // continuous vertical grain, for doors
    g.fillStyle = "#a9835f"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { const x = r() * s, a = r() * 9, f = 1 + Math.floor(r() * 2), ph = r() * 6.28; g.strokeStyle = r() < 0.6 ? `rgba(74,46,24,${0.04 + r() * 0.13})` : `rgba(224,190,150,${0.05 + r() * 0.1})`; g.lineWidth = 0.8 + r() * 2.4; for (const d of [-s, 0, s]) { g.beginPath(); for (let k = 0; k <= 32; k++) g.lineTo(x + d + Math.sin((k / 32) * 6.2832 * f + ph) * a, (k / 32) * s); g.stroke(); } }
  }), 1.3],
  oak: () => [grain("#cdb18a", "128,92,54", "244,226,196"), 1.3], walnut: () => [grain("#5f4330", "30,17,9", "150,110,78"), 1.3],
  brushed: () => [canvas(512, (g, s, r) => { g.fillStyle = "#c3c9ce"; g.fillRect(0, 0, s, s); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "96,104,112" : "246,249,252"},${0.03 + r() * 0.07})`; g.fillRect(r() * s, 0, 0.6 + r() * 1.6, s); } }), 0.8],
  cement: () => [canvas(1024, (g, s, r) => { g.fillStyle = "#a9a7a2"; g.fillRect(0, 0, s, s); cloud(g, s, r, 240, "rgba(96,94,90,0.10)", "rgba(214,212,206,0.12)", 230); }), 4],
  sheet: () => [canvas(512, (g, s, r) => { // trapezoidal metal sheet, ribs every 25 cm running down the slope
    const n = 4, w = s / n; g.fillStyle = "#c3c9cd"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++) { const x = i * w, rib = w * 0.16; for (const [a, b, c0, c1] of [[0, rib, "#a3abb1", "#e6eaec"], [rib, rib * 2.2, "#e9edef", "#dfe4e7"], [rib * 2.2, rib * 3.2, "#8f989f", "#868f96"], [rib * 3.2, rib * 3.9, "#9da6ac", "#c3c9cd"]] as const) { const gr = g.createLinearGradient(x + a, 0, x + b, 0); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x + a, 0, b - a + 0.5, s); } }
    cloud(g, s, r, 60, "rgba(110,118,124,0.06)", "rgba(255,255,255,0.06)", 110); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(80,86,90,${0.03 + r() * 0.05})`; g.fillRect(r() * s, r() * s, 1.2, 40 + r() * 160); }
  }), 1],
  clay: () => [canvas(512, (g, s, r) => { // clay tiles: 5 columns by 4 courses in 1.1 m
    const nx = 5, ny = 4, w = s / nx, h = s / ny; g.fillStyle = "#8c4a30"; g.fillRect(0, 0, s, s);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * w, y = j * h, l = 40 + r() * 12, gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, `hsl(15 46% ${l * 0.55}%)`); gr.addColorStop(0.3, `hsl(17 50% ${l + 9}%)`); gr.addColorStop(0.62, `hsl(16 48% ${l}%)`); gr.addColorStop(1, `hsl(14 45% ${l * 0.45}%)`); g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = "rgba(38,16,8,0.5)"; g.fillRect(x, y + h - 7, w, 7); g.fillStyle = "rgba(255,214,180,0.16)"; g.fillRect(x, y, w, 4); }
    cloud(g, s, r, 70, "rgba(50,30,22,0.09)", "rgba(230,170,130,0.07)", 90);
  }), 1.1],
  steel: () => [canvas(512, (g, s, r) => { // brushed, with a light primer
    g.fillStyle = "#8494a3"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "40,54,68" : "214,226,238"},${0.03 + r() * 0.07})`; g.fillRect(r() * s, 0, 0.6 + r() * 1.6, s); }
  }), 0.6],
  plaster: () => [canvas(512, (g, s, r) => { g.fillStyle = "#fbfbfb"; g.fillRect(0, 0, s, s); cloud(g, s, r, 160, "rgba(222,222,220,0.05)", "rgba(255,255,255,0.10)", 60); }), 1.5],
  grass: () => [canvas(512, (g, s, r) => { g.fillStyle = "#77875c"; g.fillRect(0, 0, s, s); cloud(g, s, r, 420, "rgba(70,92,48,0.05)", "rgba(158,172,120,0.05)", 60); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${60 + r() * 60},${85 + r() * 60},${40 + r() * 30},0.35)`; g.fillRect(r() * s, r() * s, 1.5, 3); } }), 11],
};

/** Kinds the X-ray lens opens: everything of the architecture that hides structure and services. Doors, furniture and sanitary ware are put away altogether. */
const LENS: Kind[] = ["mirror", "wall", "archConcrete", "ceiling", "floor", "roof", "sheet", "clay", "frame", "trim", "generic", "site"];

/** Who shows when two faces share the same plane (a finish drawn over a concrete wall, say): lower numbers win, always. */
const RANK: Record<Kind, number> = { mirror: 0, water: 0, trim: 0, door: 0, frame: 0, rail: 0, glass: 0, furniture: 0, ceramic: 0, generic: 0.5, floor: 1, wall: 1.5, ceiling: 2, mep: 2.5, archConcrete: 3.5, roof: 4, sheet: 4, clay: 4, steel: 6, concrete: 6.5, site: 9 };

/** Everything that gives the building its looks, at one moment. */
export interface Look { floor: FloorFinish; wall: WallFinish; ceiling: CeilingFinish; door: DoorFinish; concrete: ConcreteFinish; steel: SteelFinish; palette: PaletteName; vivid: boolean; skin: Partial<Record<Slot, string>> }
export class Finishes {
  /** X-ray lens: a ball in front of the eyes, in scene coordinates. Inside it walls, floors and ceilings are a faint veil; outside, nothing changes. */
  /** For the sun: what the section takes away throws no shadow. */
  readonly shade = (() => { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (sh) => { sh.uniforms["uT"] = this.lens.uT; sh.uniforms["uS"] = this.lens.uS; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLens;").replace("#include <project_vertex>", "#include <project_vertex>\nvLens = (modelMatrix * vec4(transformed, 1.0)).xyz;"); sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying vec3 vLens; uniform float uT; uniform vec4 uS;\nvoid main() {\nif (vLens.y > uT || (dot(vLens.xz, uS.xz) > uS.w && vLens.y > uS.y)) discard;"); }; return m; })();
  readonly lens = { uC: { value: new THREE.Vector3() }, uR: { value: 0 }, /** nothing above this height is drawn (open view of a storey while moving across the plan) */ uT: { value: 1e9 }, /** nor beyond this upright plane: x and z = normal, w = distance, and y = height of the ground, which stays (section box of the guided tour) */ uS: { value: new THREE.Vector4(0, 0, 0, 1e9) } };
  private readonly cast = concreteMaps();
  readonly veil = new Map<Kind, THREE.MeshStandardMaterial>();
  readonly mats: Record<Kind, THREE.MeshStandardMaterial>;
  readonly ground: THREE.MeshStandardMaterial;
  floor: FloorFinish = "porcelain"; concrete: ConcreteFinish = "form"; steel: SteelFinish = "primer"; private bright = false;
  /** Photographed textures in use; they win over the drawn finishes. */
  private readonly worn: Partial<Record<Slot, Cloth>> = {};
  wall: WallFinish = "white"; ceiling: CeilingFinish = "plaster"; door: DoorFinish = "veneer";
  /** What a horizontal face shows when seen from the other side: from below it is always ceiling, however the file drew it. */
  private readonly under = { cMap: { value: null as THREE.Texture | null }, cCol: { value: new THREE.Color() }, cRep: { value: 1 }, cRough: { value: 1 } };
  private readonly cache = new Map<string, THREE.Texture>();

  constructor() {
    const mk = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 0.9, ...p });
    this.mats = {
      wall: mk({ map: this.tex("plaster"), roughness: 0.94 }), floor: mk({}), ceiling: mk({ map: this.tex("plaster"), roughness: 0.97 }),
      archConcrete: mk({ map: this.cast.map, bumpMap: this.cast.bump, bumpScale: 1.6, roughness: 0.86 }), door: mk({ map: this.tex("veneer"), roughness: 0.55 }),
      frame: mk({ color: "#34373b", metalness: 0.55, roughness: 0.42 }), rail: mk({ color: "#54585d", metalness: 0.6, roughness: 0.4 }),
      glass: mk({ color: "#dcebf0", transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1, depthWrite: false, envMapIntensity: 1.6 }),
      roof: mk({ color: "#8d8a85" }), sheet: mk({ map: this.tex("sheet"), metalness: 0.35, roughness: 0.42 }), clay: mk({ map: this.tex("clay"), roughness: 0.88 }), furniture: mk({ vertexColors: true, roughness: 0.75 }), ceramic: mk({ color: "#fafafa", roughness: 0.16 }),
      water: mk({ color: "#3f9fc4", transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.15, depthWrite: false, envMapIntensity: 1.8 }), // seen through, and never walked on: it is not in SOLID
      generic: mk({ vertexColors: true }), site: mk({ map: this.tex("grass"), roughness: 1 }),
      trim: mk({ color: "#8b9096", metalness: 0.65, roughness: 0.35 }),
      concrete: mk({ map: this.cast.map, bumpMap: this.cast.bump, bumpScale: 1.6, roughness: 0.86 }), steel: mk({ map: this.tex("steel"), metalness: 0.75, roughness: 0.38 }),
      mirror: mk({ color: "#dfe6e8", metalness: 1, roughness: 0.05 }),
      mep: mk({ vertexColors: true, roughness: 0.45, metalness: 0.15 }),
    };
    for (const [k, m] of Object.entries(this.mats) as [Kind, THREE.MeshStandardMaterial][]) { m.polygonOffset = RANK[k] > 0; m.polygonOffsetFactor = RANK[k] * 0.15; m.polygonOffsetUnits = RANK[k] * 8; }
    const cut = (m: THREE.MeshStandardMaterial, body: string, poche = false, floor = false, ceiling = false, land = false) => { // poche: cut walls look solid from above, as on a plan
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.lens, floor ? this.under : {});
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLens;").replace("#include <project_vertex>", "#include <project_vertex>\n#ifdef USE_INSTANCING\nvLens = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvLens = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vLens; uniform vec3 uC; uniform float uR; uniform float uT; uniform vec4 uS;").replace("#include <color_fragment>", `#include <color_fragment>\nif (vLens.y > uT${land ? "" : " || (dot(vLens.xz, uS.xz) > uS.w && vLens.y > uS.y)"}) discard;\n${poche ? "if (min(uT, uS.w) < 1.0e8 && !gl_FrontFacing) diffuseColor.rgb = vec3(0.035, 0.04, 0.05);\n" : floor ? "if (uS.w < 1.0e8 && !gl_FrontFacing) diffuseColor.rgb = vec3(0.035, 0.04, 0.05);\n" : ""}float lens = distance(vLens, uC);\n${floor ? "bool below = cameraPosition.y < vLens.y; if (below) diffuseColor.rgb = texture2D(cMap, vMapUv * cRep).rgb * cCol;\n" : ""}${body}`);
        // A surface is lit from the side it is seen, however the file drew it.
        sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${floor ? "if (below) normal = nonPerturbedNormal;\n" : ""}if (dot(normal, vViewPosition) < 0.0) normal = -normal;`);
        if (floor) sh.fragmentShader = sh.fragmentShader.replace("uniform float uT;", "uniform float uT; uniform sampler2D cMap; uniform vec3 cCol; uniform float cRep; uniform float cRough;").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (below) roughnessFactor = cRough;");
        // Ceilings get the light that floors and walls send back up, which is not computed otherwise.
        if (floor || ceiling) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${floor ? "if (below) " : ""}totalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.15, 0.19);`);
      };
      if (m === this.mats.mirror) { const was = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, looking); sh.fragmentShader = sh.fragmentShader.replace("uniform float uT;", "uniform float uT; uniform float mOn; uniform sampler2D mMap; uniform mat4 mAt; uniform vec4 mPlane;").replace("#include <opaque_fragment>", "if (mOn > 0.5 && abs(dot(vLens, mPlane.xyz) + mPlane.w) < 0.05 && dot(cameraPosition, mPlane.xyz) + mPlane.w > 0.0) { vec4 mq = mAt * vec4(vLens, 1.0); outgoingLight = min(texture2D(mMap, mq.xy / mq.w).rgb, vec3(40.0)) * vec3(0.9, 0.94, 0.93) + min(reflectedLight.directSpecular, vec3(12.0)); }\n#include <opaque_fragment>"); }; }
      m.customProgramCacheKey = () => `${m === this.mats.mirror ? "mirror:" : ""}visit:${poche}:${floor}:${ceiling}:${land}:${body}`;
    };
    for (const [k, m] of Object.entries(this.mats) as [Kind, THREE.MeshStandardMaterial][]) if (!LENS.includes(k)) cut(m, "", k === "concrete" || k === "roof", false, false, k === "site");
    for (const k of LENS) {
      const v = this.mats[k].clone(); v.transparent = true; v.depthWrite = false;
      cut(this.mats[k], "if (lens < uR) discard;", k === "wall" || k === "archConcrete", k === "floor", k === "ceiling");
      cut(v, `if (lens >= uR) discard;\ndiffuseColor.a = mix(${k === "floor" ? "0.2" : "0.07"}, 1.0, smoothstep(uR * 0.8, uR, lens));`, false, k === "floor", k === "ceiling");
      this.veil.set(k, v);
    }
    this.ground = mk({ map: this.tex("grass"), roughness: 1 });
    cut(this.ground, "if (lens < uR) discard;", false, false, false, true); // foundations and buried pipes
    this.set(this.floor, this.wall, this.ceiling);
  }
  private tex(k: keyof typeof TEX) {
    let t = this.cache.get(k);
    if (!t) { const [x, m] = TEX[k](); x.repeat.set(1 / m, 1 / m); t = x; this.cache.set(k, t); }
    return t;
  }
  setDoor(door: DoorFinish = this.door) { this.door = door; const f = DOORS[door], m = this.mats.door; m.map = this.tex(f.tex ?? "plaster"); m.color.set(f.color ?? "#ffffff"); m.roughness = f.gloss ?? 0.5; m.metalness = f.metal ?? 0; m.normalMap = null; m.needsUpdate = true; this.dress("door"); }
  set(floor: FloorFinish, wall: WallFinish, ceiling: CeilingFinish) {
    this.floor = floor; this.wall = wall; this.ceiling = ceiling;
    const put = (k: "floor" | "wall" | "ceiling", f: Finish, rough: number) => { for (const m of [this.mats[k], this.veil.get(k)]) if (m) { m.map = this.tex(f.tex ?? "plaster"); m.color.set(f.color ?? "#ffffff"); m.roughness = f.gloss ?? rough; m.normalMap = null; m.needsUpdate = true; } this.dress(k); };
    put("floor", FLOORS[floor], 0.5); put("wall", WALLS[wall], 0.94); put("ceiling", CEILINGS[ceiling], 0.97);
    const c = this.mats.ceiling, u = this.under; u.cMap.value = c.map; u.cCol.value.copy(c.color); u.cRough.value = c.roughness; u.cRep.value = c.map!.repeat.x / this.mats.floor.map!.repeat.x;
  }
  private at(s: Slot): THREE.MeshStandardMaterial[] {
    const k: Record<Slot, Kind[]> = { floor: ["floor"], wall: ["wall"], ceiling: ["ceiling"], door: ["door"], concrete: ["concrete", "archConcrete"], steel: ["steel"], roof: ["roof", "sheet", "clay"], ground: ["site"] };
    return [...k[s].flatMap((x) => [this.mats[x], this.veil.get(x)]).filter((x): x is THREE.MeshStandardMaterial => !!x), ...(s === "ground" ? [this.ground] : [])];
  }
  private dress(s: Slot) {
    const c = this.worn[s]; if (!c) return;
    for (const m of this.at(s)) { if (this.bright && (m === this.mats.concrete || m === this.mats.steel)) continue; m.map = c.map; m.bumpMap = null; m.normalMap = c.normal; m.normalScale.setScalar(s === "ground" ? 0.8 : 1); m.color.set("#ffffff"); m.roughness = Math.max(0.12, c.skin.brilho ?? 0.6); m.metalness = c.skin.metal ?? 0; m.needsUpdate = true; }
  }
  /** Puts a photographed texture on, or takes it off (null). */
  wear(s: Slot, c: Cloth | null) {
    const old = this.worn[s]; if (c) this.worn[s] = c; else delete this.worn[s];
    if (s === "door") this.setDoor(); else if (s === "floor" || s === "wall" || s === "ceiling") this.set(this.floor, this.wall, this.ceiling); else if (s === "concrete" || s === "steel") this.structure(); else this.outside(s);
    if (old && old !== c) { old.map.dispose(); old.normal?.dispose(); }
  }
  /** What each surface wears, by name, and which ones have a photographed texture. */
  names() {
    const worn = new Set(Object.keys(this.worn).flatMap((s) => ({ floor: ["floor"], wall: ["wall"], ceiling: ["ceiling"], door: ["door"], concrete: ["concrete", "archConcrete"], steel: ["steel"], roof: ["roof", "sheet", "clay"], ground: ["site"] })[s as Slot]));
    return { kinds: new Map<THREE.Material, string>([...Object.entries(this.mats).map(([k, m]): [THREE.Material, string] => [m, k]), [this.ground, "site"]]), worn, finishes: { floor: this.floor, wall: this.wall, ceiling: this.ceiling, door: this.door, concrete: this.concrete, archConcrete: this.concrete, steel: this.steel } as Record<string, string> };
  }
  private outside(s: "roof" | "ground") {
    if (this.worn[s]) { this.dress(s); return; }
    for (const m of this.at(s)) m.normalMap = null;
    const put = (k: Kind, p: Partial<THREE.MeshStandardMaterial>, col = "#ffffff") => { for (const m of [this.mats[k], this.veil.get(k)]) if (m) { Object.assign(m, p); m.color.set(col); m.needsUpdate = true; } };
    if (s === "ground") { put("site", { map: this.tex("grass"), roughness: 1, metalness: 0 }); Object.assign(this.ground, { map: this.tex("grass"), roughness: 1, metalness: 0, needsUpdate: true }); }
    else { put("roof", { map: null, roughness: 0.9, metalness: 0 }, "#8d8a85"); put("sheet", { map: this.tex("sheet"), metalness: 0.35, roughness: 0.42 }); put("clay", { map: this.tex("clay"), metalness: 0, roughness: 0.88 }); }
  }
  /** Concrete and steel as they are, or painted by function. */
  structure(concrete: ConcreteFinish = this.concrete, steel: SteelFinish = this.steel) {
    this.concrete = concrete; this.steel = steel; const c = CONCRETES[concrete], s = STEELS[steel];
    for (const m of [this.mats.concrete, ...this.at("concrete")]) { const on = this.bright && m === this.mats.concrete; m.map = on ? null : c.tex ? this.tex(c.tex) : this.cast.map; m.bumpMap = on || c.tex ? null : this.cast.bump; m.normalMap = null; m.color.set(on ? "#ffffff" : c.color ?? "#ffffff"); m.vertexColors = on; m.roughness = on ? 0.6 : c.gloss ?? 0.86; m.metalness = 0; m.needsUpdate = true; }
    const m = this.mats.steel, on = this.bright; m.map = on ? null : this.tex(s.tex ?? "plaster"); m.normalMap = null; m.color.set(on ? "#ffffff" : s.color ?? "#ffffff"); m.vertexColors = on; m.roughness = on ? 0.6 : s.gloss ?? 0.5; m.metalness = on ? 0 : s.metal ?? 0.1; m.needsUpdate = true;
    this.dress("concrete"); this.dress("steel");
  }
  /** Structure in flat vivid colours (per vertex) instead of concrete and steel. Pipes and ducts swap their colours in the scene. */
  vivid(on: boolean) {
    this.bright = on; this.structure();
    this.mats.mep.roughness = on ? 0.6 : 0.45; this.mats.mep.metalness = on ? 0 : 0.15;
  }
  /** 0 = finished building, 1 = lens fully open; `eye` and `ahead` put it right in front of the visitor. */
  xray(k: number, eye: THREE.Vector3, ahead: THREE.Vector3) {
    this.lens.uR.value = 5 * k; this.lens.uC.value.copy(eye).addScaledVector(ahead, 3.4); // reaches a little over 8 m ahead
    this.mats.mep.emissive.set("#ffffff"); this.mats.mep.emissiveIntensity = 0.06 * k;
  }
  dispose() { for (const c of Object.values(this.worn)) { c.map.dispose(); c.normal?.dispose(); } for (const m of [...Object.values(this.mats), ...this.veil.values(), this.ground]) m.dispose(); for (const t of [...this.cache.values(), this.cast.map, this.cast.bump]) t.dispose(); }
}
