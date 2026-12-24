// Copies a selection of ambientCG materials (CC0) into public/acg when the page is published: other sites may not read ambientCG from a
// browser. For each kind of material, the most popular ones: colour, relief and a small picture, as WebP, plus catalogo.json.
// What was copied before is kept; at the time limit the page goes out with what there is, and the next publication brings the rest.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { unzipSync } from "fflate";
import sharp from "sharp";
const OUT = "public/acg", PER = 24, LIMIT = 9 * 60e3, UA = { "User-Agent": "ifc-visita-3d (github.com/projestrutural/ifc-visita-3d)" }, start = Date.now(), items = new Map();
const GROUPS = { "Concreto": "concrete", "Tijolo": "bricks", "Reboco e pintura": "plaster", "Piso e cerâmica": "tiles", "Madeira": "wood", "Pedra": "rock", "Asfalto": "asphalt", "Grama": "grass", "Terra": "ground", "Areia e brita": "gravel", "Metal": "metal", "Água": "water", "Telhado": "roofing", "Calçamento": "paving stones", "Mármore": "marble", "Revestimento de fachada": "facade", "Tecido": "fabric", "Vegetação": "ground leaves" };
const get = (u) => fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r; });
mkdirSync(OUT, { recursive: true });
const lists = await Promise.all(Object.entries(GROUPS).map(async ([g, q]) => { try { return [g, (await (await get(`https://ambientcg.com/api/v3/assets?type=material&sort=popular&limit=${PER}&q=${encodeURIComponent(q)}&include=title,tags,dimensions,downloads`)).json()).assets ?? []]; } catch (e) { console.warn(`${g}: ${e.message}`); return [g, []]; } }));
// The best of every kind first, so that a publication cut short still has some of each.
const jobs = []; for (let i = 0; i < PER; i++) for (const [g, l] of lists) if (l[i]) jobs.push([g, l[i]]);
const going = new Map();
const copy = (a) => { let p = going.get(a.id); if (!p) going.set(a.id, (p = (async () => {
  const dir = `${OUT}/${a.id}`; if (existsSync(`${dir}/mini.webp`)) return true; if (Date.now() - start > LIMIT) return false;
  const d = (a.downloads ?? []).find((x) => x.attributes === "1K-JPG"); if (!d) return false;
  try {
    const z = unzipSync(new Uint8Array(await (await get(d.url)).arrayBuffer()), { filter: (f) => /_(Color|NormalGL)\.(jpe?g|png)$/i.test(f.name) }), pick = (k) => { const n = Object.keys(z).find((x) => new RegExp(`_${k}\\.`, "i").test(x)); return n ? Buffer.from(z[n]) : null; }, cor = pick("Color"), nor = pick("NormalGL"); if (!cor) return false;
    mkdirSync(dir, { recursive: true }); await sharp(cor).resize(768, 768, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toFile(`${dir}/cor.webp`); if (nor) await sharp(nor).resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toFile(`${dir}/normal.webp`);
    await sharp(cor).resize(128, 128, { fit: "cover" }).webp({ quality: 76 }).toFile(`${dir}/mini.webp`); return true;
  } catch (e) { rmSync(dir, { recursive: true, force: true }); console.warn(`fora: ${a.id} (${e.message})`); return false; }
})())); return p; };
let next = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (next < jobs.length) { const [g, a] = jobs[next++]; if (!(await copy(a))) continue; const it = items.get(a.id) ?? { slug: a.id, name: a.title ?? a.id, text: `${a.id} ${a.title ?? ""} ${(a.tags ?? []).join(" ")}`.toLowerCase(), size: a.dimensions?.width ? Math.round(a.dimensions.width) / 100 : 2, normal: existsSync(`${OUT}/${a.id}/normal.webp`), groups: [] }; if (!it.groups.includes(g)) it.groups.push(g); items.set(a.id, it); } }));
if (items.size) writeFileSync(`${OUT}/catalogo.json`, JSON.stringify({ items: [...items.values()] })); console.log(`ambientCG: ${items.size} materiais, ${Math.round((Date.now() - start) / 1000)} s`);
