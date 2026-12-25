// node scripts/tv/gerar.cjs programa|desenho [instantes]  (com "npx vite --port 4555" aberto) -> src/lib/visit/people/tv.bin ou desenho.bin (vídeos MP4)
const { chromium } = require("playwright"), fs = require("fs"), { execFileSync } = require("child_process");
(async () => {
  const kids = process.argv[2] === "desenho", some = process.argv[3]?.split(",").map(Number), dir = "/tmp/tv"; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log("ERRO", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 500)));
  await p.goto(`http://localhost:4555/scripts/tv/${kids ? "desenho" : "index"}.html`); await p.waitForFunction(() => window.quadro, null, { timeout: 120000 }); console.log(await p.evaluate(() => window.clipes.join()));
  const FPS = 15, D = await p.evaluate(() => window.DURA), list = some ?? Array.from({ length: Math.round(D * FPS) }, (_, k) => k / FPS), t0 = Date.now();
  for (let k = 0; k < list.length; k++) { const u = await p.evaluate((t) => { window.quadro(t); return document.getElementById("out").toDataURL("image/jpeg", 0.95); }, list[k]); fs.writeFileSync(`${dir}/${String(k).padStart(4, "0")}.jpg`, Buffer.from(u.slice(23), "base64")); }
  console.log(list.length, "quadros", (Date.now() - t0) / 1000); await b.close();
  if (!some) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "15", "-i", `${dir}/%04d.jpg`, "-c:v", "libx264", "-profile:v", "main", "-preset", "veryslow", "-crf", "25", "-g", "45", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-f", "mp4", `src/lib/visit/people/${kids ? "desenho" : "tv"}.bin`]);
})();
