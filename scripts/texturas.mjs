// Copies the textures of texturas/lista.json from Poly Haven and ambientCG (both CC0: free for any use) into the site,
// smaller and as WebP. Runs on GitHub when the page is published; nothing is asked of those sites while someone visits a model.
// What cannot be downloaded is left out of the list that the page reads, so the menu never offers a texture that is not there.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { unzipSync } from "fflate";
import sharp from "sharp";
const OUT = "public/texturas", SIZE = 1024, list = JSON.parse(readFileSync("texturas/lista.json", "utf8")).texturas, UA = { "User-Agent": "ifc-visita-3d (github.com/projestrutural/ifc-visita-3d)" };
const get = async (u) => { for (let i = 0; ; i++) { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(90000) }).catch((e) => ({ ok: false, status: String(e) })); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (r.status === 404 || i > 1) throw new Error(`${r.status} ${u}`); await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))); } };
const from = {
  async ph(id) { const f = (m) => get(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_${m}_1k.jpg`), any = async (...l) => { let e; for (const m of l) try { return await f(m); } catch (x) { e = x; } throw e; }; return { cor: await any("diff", "col", "col_01", "col_1", "diffuse", "coll1"), normal: await any("nor_gl").catch(() => null), rug: await any("rough").catch(() => null) }; },
  async acg(id) { const z = unzipSync(await get(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`)), pick = (k) => { const n = Object.keys(z).find((x) => x.endsWith(`_${k}.jpg`)); return n ? Buffer.from(z[n]) : null; }; const cor = pick("Color"); if (!cor) throw new Error("sem cor"); return { cor, normal: pick("NormalGL"), rug: pick("Roughness") }; },
};
mkdirSync(OUT, { recursive: true }); const done = [];
async function one(t) {
  const dir = `${OUT}/${t.id}`, tag = `${dir}/ok.json`;
  if (existsSync(tag)) return { ...t, ...JSON.parse(readFileSync(tag, "utf8")) };
  mkdirSync(dir, { recursive: true });
  try {
    const f = await from[t.de](t.id), web = (b, q) => sharp(b).resize(SIZE, SIZE, { fit: "inside", withoutEnlargement: true }).webp({ quality: q });
    const { width: w, height: h } = await sharp(f.cor).metadata(), mean = f.rug ? (await sharp(f.rug).greyscale().stats()).channels[0].mean / 255 : null;
    await web(f.cor, 80).toFile(`${dir}/cor.webp`); if (f.normal) await web(f.normal, 88).toFile(`${dir}/normal.webp`);
    await sharp(f.cor).resize(144, 144, { fit: "cover" }).webp({ quality: 78 }).toFile(`${dir}/mini.webp`);
    const x = { normal: !!f.normal, brilho: mean === null ? 0.6 : Math.round(mean * 100) / 100, prop: Math.round((h / w) * 1000) / 1000 }; writeFileSync(tag, JSON.stringify(x)); return { ...t, ...x };
  } catch (e) { rmSync(dir, { recursive: true, force: true }); console.warn(`fora: ${t.id} (${e.message})`); return null; }
}
for (let i = 0; i < list.length; i += 6) done.push(...await Promise.all(list.slice(i, i + 6).map(one)));
const ok = done.filter(Boolean); writeFileSync(`${OUT}/lista.json`, JSON.stringify({ texturas: ok })); const NAMES = { floor: "Piso", wall: "Paredes", ceiling: "Teto", door: "Portas", concrete: "Concreto", steel: "Aço", roof: "Cobertura", ground: "Terreno" };
writeFileSync(`${OUT}/index.html`, `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Texturas do Tour virtual IFC 3D</title><style>body{font:14px system-ui;margin:16px;color:#14181f}h2{font-size:17px;margin:18px 0 8px}div{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}figure{margin:0;font-size:11px;line-height:1.25}img{width:100%;aspect-ratio:1;border-radius:6px}</style><h1 style="font-size:20px">Texturas do Tour virtual IFC 3D</h1>${Object.entries(NAMES).map(([k, n]) => `<h2>${n}</h2><div>${ok.filter((t) => t.para[0] === k).map((t) => `<figure><img src="${t.id}/mini.webp" alt="">${t.nome}</figure>`).join("")}</div>`).join("")}<p>Poly Haven e ambientCG, uso livre (CC0).</p></html>`);
console.log(`texturas: ${ok.length} de ${list.length}`);
