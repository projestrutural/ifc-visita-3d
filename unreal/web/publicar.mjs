// Prepara a pasta que vai para o GitHub Pages: inclui a leitura da cena na página do Unreal e avisa o IFC Merger de que o motor existe.
// Uso: node publicar.mjs <pasta Wasm gerada pelo Unreal> <pasta do repositório ifc-tour-unreal>
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [de, para] = process.argv.slice(2), aqui = dirname(fileURLToPath(import.meta.url));
if (!de || !para || !existsSync(join(de, "index.html"))) { console.error("Uso: node publicar.mjs <pasta Wasm> <pasta do repositório>. A pasta Wasm precisa ter um index.html."); process.exit(1); }
if (!existsSync(join(para, ".git"))) { console.error(`${para} não é um repositório do Git. Clone o ifc-tour-unreal ali primeiro.`); process.exit(1); }
for (const f of readdirSync(para)) if (f !== ".git" && f !== "README.md") rmSync(join(para, f), { recursive: true });
cpSync(de, para, { recursive: true }); cpSync(join(aqui, "cena.js"), join(para, "cena.js"));
const pagina = join(para, "index.html"), html = readFileSync(pagina, "utf8"), novo = html.replace(/<head[^>]*>/i, (h) => `${h}\n<script src="cena.js"></script>`);
if (novo === html) { console.error("O index.html do Unreal não tem <head>; a leitura da cena não foi incluída."); process.exit(1); }
writeFileSync(pagina, novo); writeFileSync(join(para, ".nojekyll"), "");
writeFileSync(join(para, "ifc-tour.json"), JSON.stringify({ cena: 1, pagina: "index.html", motor: "5.9", feito: new Date().toISOString() }));
const grandes = []; let total = 0; const ver = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { if (f.name === ".git") continue; const p = join(d, f.name); if (f.isDirectory()) ver(p); else { const n = statSync(p).size; total += n; if (n > 100 * 1048576) grandes.push(`${p}: ${(n / 1048576).toFixed(0)} MB`); } } }; ver(para);
console.log(`Pasta pronta: ${(total / 1e6).toFixed(0)} MB.`);
if (grandes.length) console.warn(`O GitHub recusa arquivos acima de 100 MB:\n${grandes.join("\n")}`);
