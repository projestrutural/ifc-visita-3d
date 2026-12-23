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
  const load = async (f: string, colour: boolean) => { const t = await new THREE.TextureLoader().loadAsync(at(s.id, f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.repeat.set(1 / s.m, 1 / (s.m * (s.prop ?? 1))); if (s.gira) t.rotation = Math.PI / 2; return t; };
  const [map, normal] = await Promise.all([load("cor.webp", true), s.normal ? load("normal.webp", false).catch(() => null) : null]); return { skin: s, map, normal };
}
