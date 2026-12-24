// Photographed textures (Poly Haven and ambientCG, both CC0) that the site keeps next to the page: the list, and the maps of the one chosen.
import * as THREE from "three";
export type Slot = "floor" | "wall" | "ceiling" | "door" | "concrete" | "steel" | "roof" | "ground";
export interface Skin { id: string; /** Portuguese name */ nome: string; /** ph = Poly Haven, acg = ambientCG */ de: "ph" | "acg"; para: Slot[]; /** metres across one tile */ m: number; /** height over width */ prop?: number; /** has relief */ normal?: boolean; /** mean roughness */ brilho?: number; metal?: number; /** the grain runs across the picture: turned, it runs up doors and walls */ gira?: boolean }
export interface Cloth { skin: Skin; map: THREE.Texture; normal: THREE.Texture | null }
const at = (id: string, f: string) => new URL(`texturas/${id}/${f}`, document.baseURI).href;
export const sample = (s: Skin) => at(s.id, "mini.webp");
let asked: Promise<Skin[]> | null = null;
/** Empty where the site has no textures (the test page, or a copy built without them). */
export const skins = () => (asked ??= fetch(new URL("texturas/lista.json", document.baseURI)).then(async (r) => (r.ok ? ((await r.json()) as { texturas: Skin[] }).texturas : [])).catch(() => []));
export async function weave(s: Skin): Promise<Cloth> {
  const far = /^(ph|acg):/.test(s.id) ? await maps(s) : null;
  const load = async (f: string, colour: boolean) => { const t = await new THREE.TextureLoader().loadAsync(far ? (colour ? far.colour : far.normal!) : at(s.id, f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; const i = t.image as { width: number; height: number }; t.repeat.set(1 / s.m, 1 / (s.m * (s.prop ?? (far && i.width ? i.height / i.width : 1)))); if (s.gira) t.rotation = Math.PI / 2; return t; };
  const [map, normal] = await Promise.all([load("cor.webp", true), (far ? far.normal : s.normal) ? load("normal.webp", false).catch(() => null) : null]); return { skin: s, map, normal };
}

// The wide catalogue, the same as in the IFC Merger: Poly Haven is read from its public service when the gallery opens; ambientCG,
// which pages of other sites may not read, is copied with this site when it is published (scripts/acg.mjs).
export type Source = "ph" | "acg";
export const SOURCES: Record<Source, string> = { ph: "Poly Haven", acg: "AmbientCG" };
/** Kinds of material shown as buttons, matched on the name, categories and tags. */
export const GROUPS: [string, RegExp][] = [
  ["Concreto", /concrete|cement/], ["Tijolo", /brick/], ["Reboco e pintura", /plaster|stucco|painted|wall_paint/], ["Piso e cerâmica", /tile|tiles|floor|parquet|terrazzo/],
  ["Madeira", /wood|plank|timber|bark/], ["Pedra", /rock|stone|cobble|marble|granite|slate/], ["Asfalto", /asphalt|road|tarmac/], ["Grama", /grass|lawn|moss/],
  ["Terra", /dirt|soil|mud|ground|forest|leaves/], ["Areia e brita", /sand|gravel|pebble/], ["Metal", /metal|rust|steel|iron|corrugated/], ["Água", /water|ocean|sea|pool|lake|river|puddle/],
  ["Telhado", /roof|shingle|clay_tile/], ["Calçamento", /paving|pavement|cobble|sidewalk|brick_floor/], ["Mármore", /marble|terrazzo/], ["Revestimento de fachada", /facade|cladding|panel|siding/],
  ["Tecido", /fabric|cloth|carpet|leather/], ["Vegetação", /leaves|forest|moss|foliage|bark|hedge/],
];

/** Where each part of the building starts looking. */
export const FIRST: Record<Slot, string> = { floor: "Piso e cerâmica", wall: "Reboco e pintura", ceiling: "Reboco e pintura", door: "Madeira", concrete: "Concreto", steel: "Metal", roof: "Telhado", ground: "Grama" };
export interface Wide { id: string; name: string; text: string; size: number; thumb: string; groups?: string[]; normal?: boolean }
const API = "https://api.polyhaven.com", cats: Partial<Record<Source, Promise<Wide[]>>> = {};
const json = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return (await r.json()) as unknown; };
const read: Record<Source, () => Promise<Wide[]>> = {
  async ph() {
    const j = (await json(`${API}/assets?t=textures`)) as Record<string, { name?: string; categories?: string[]; tags?: string[]; dimensions?: number[] }>;
    return Object.entries(j).map(([k, a]) => ({ id: `ph:${k}`, name: a.name ?? k, text: `${k} ${a.name ?? ""} ${(a.categories ?? []).join(" ")} ${(a.tags ?? []).join(" ")}`.toLowerCase(), size: a.dimensions?.[0] ? Math.round(a.dimensions[0] / 10) / 100 : 2, thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${k}.png?width=128&height=128` })).sort((a, b) => a.name.localeCompare(b.name));
  },
  async acg() {
    const j = (await json(new URL("acg/catalogo.json", document.baseURI).href)) as { items: { slug: string; name: string; text: string; size: number; groups: string[]; normal?: boolean }[] };
    return j.items.map((a) => ({ id: `acg:${a.slug}`, name: a.name, text: a.text, size: a.size, groups: a.groups, normal: !!a.normal, thumb: new URL(`acg/${a.slug}/mini.webp`, document.baseURI).href }));
  },
};
export const wide = (s: Source) => (cats[s] ??= read[s]().catch((e) => { delete cats[s]; throw e; }));
export const pick = (l: Wide[], group: string, search: string) => { const q = search.trim().toLowerCase(), re = GROUPS.find(([g]) => g === group)?.[1]; return l.filter((t) => (q ? t.text.includes(q) : t.groups ? t.groups.includes(group) : !re || re.test(t.text))); };
/** The texture with that name, from the short list or from the wide catalogue. */
export async function skinOf(id: string): Promise<Skin | undefined> {
  const s = /^(ph|acg):/.exec(id)?.[1] as Source | undefined; if (!s) return (await skins()).find((x) => x.id === id);
  const t = (await wide(s).catch(() => [])).find((x) => x.id === id); return t && { id, nome: t.name, de: s, para: [], m: t.size > 0 ? t.size : 2, normal: t.normal, ...(GROUPS.find(([g]) => g === "Metal")![1].test(t.text) && !/paint|wood/.test(t.text) ? { metal: 0.5, brilho: 0.45 } : /marble|polished|tiles/.test(t.text) ? { brilho: 0.35 } : { brilho: 0.75 }) };
}
async function maps(s: Skin): Promise<{ colour: string; normal: string | null }> {
  const k = s.id.slice(s.id.indexOf(":") + 1); if (s.de === "acg") return { colour: new URL(`acg/${k}/cor.webp`, document.baseURI).href, normal: s.normal ? new URL(`acg/${k}/normal.webp`, document.baseURI).href : null };
  const f = (await json(`${API}/files/${k}`)) as Record<string, Record<string, Record<string, { url: string }>>>, url = (m?: (typeof f)[string]) => m?.["1k"]?.["jpg"]?.url ?? m?.["2k"]?.["jpg"]?.url ?? null;
  const colour = url(f["Diffuse"] ?? f["diffuse"] ?? f["diff"] ?? f["Color"] ?? Object.entries(f).find(([n]) => /diff|col/i.test(n))?.[1]); if (!colour) throw new Error("no colour"); return { colour, normal: url(f["nor_gl"]) };
}
