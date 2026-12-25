// Programação de desenhos infantis para os televisores das casas e apartamentos: personagens e canal inventados para o tour.
// Como em programa.ts, window.quadro(t) desenha o instante t (segundos) e gerar.cjs monta o vídeo.
const g = (document.getElementById("out") as HTMLCanvasElement).getContext("2d")!, W = 640, H = 360, PI = Math.PI, FONT = "'Poppins','Liberation Sans',Arial,sans-serif", INK = "#3b2a4a";
const rnd = (k: number) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }, ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const pop = (k: number) => { if (k <= 0) return 0; if (k >= 1) return 1; return 1 - Math.pow(2, -9 * k) * Math.cos(k * 9.5); };
const at = (x: number, y: number, s: number, r: number, f: () => void, sx = 1) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s * sx, s); f(); g.restore(); };
const fill = (c: string | CanvasGradient, line = 0) => { g.fillStyle = c; g.fill(); if (line) { g.strokeStyle = INK; g.lineWidth = line; g.lineJoin = "round"; g.stroke(); } };
const oval = (x: number, y: number, a: number, b: number, c: string | CanvasGradient, line = 0, r = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.01, a), Math.max(0.01, b), r, 0, 7); fill(c, line); };
const slab = (x: number, y: number, w: number, h: number, r: number, c: string | CanvasGradient, line = 0) => { g.beginPath(); g.roundRect(x, y, w, h, r); fill(c, line); };
const path = (d: string, c: string, line = 0) => { const p = new Path2D(d); g.fillStyle = c; g.fill(p); if (line) { g.strokeStyle = INK; g.lineWidth = line; g.lineJoin = g.lineCap = "round"; g.stroke(p); } };
const wire = (d: string, w: number, c = INK) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.stroke(new Path2D(d)); };
const fade = (a: string, b: string, y0 = 0, y1 = H) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
const sky = (a: string, b: string) => { g.fillStyle = fade(a, b); g.fillRect(0, 0, W, H); };
function word(s: string, x: number, y: number, size: number, c: string, edge = 6, colour = "#fff") { g.font = `800 ${size}px ${FONT}`; g.textAlign = "center"; g.lineJoin = "round"; if (edge) { g.strokeStyle = colour; g.lineWidth = edge * 2; g.strokeText(s, x, y); } g.fillStyle = c; g.fillText(s, x, y); }
/** olho com brilho; pisca de vez em quando */
function eye(x: number, y: number, r: number, t: number, k = 0, dx = 0) { const b = (t + k) % 3.1; if (b < 0.13) { wire(`M${x - r} ${y}Q${x} ${y + r * 0.7} ${x + r} ${y}`, r * 0.45); return; } oval(x, y, r, r * 1.18, INK); oval(x + r * 0.3 + dx, y - r * 0.42, r * 0.36, r * 0.36, "#fff"); }
const cloud = (x: number, y: number, s: number, c = "#fff") => at(x, y, s, 0, () => { g.beginPath(); g.arc(-30, 0, 18, 0, 7); g.arc(-8, -13, 24, 0, 7); g.arc(20, -5, 20, 0, 7); g.arc(38, 4, 13, 0, 7); g.rect(-36, 0, 76, 18); g.fillStyle = c; g.fill(); });
const star = (x: number, y: number, r: number, c: string, a = 0, line = 0) => { g.beginPath(); for (let k = 0; k < 10; k++) { const q = a - PI / 2 + (k * PI) / 5, u = k % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(q) * u, y + Math.sin(q) * u); } g.closePath(); fill(c, line); };
const wrap = (x: number, span: number) => ((x % span) + span) % span;

// ---------- personagens
/** Juju, a capivara maquinista (origem: queixo) */
function capivara(t: number, wave = 0) {
  path("M-34 60C-40 20 -30 2 0 2C30 2 42 20 38 60Z", "#e4633f", 3); // camisa
  path("M-20 -2C-22 26 26 26 26 -2Z", "#ffd34d", 2.5); // lenço
  oval(-27, -61, 9, 10, "#8f5a35", 3); oval(-27, -61, 4, 5, "#c98f63");
  path("M-34 -30C-36 -62 -14 -70 6 -66C34 -64 58 -48 58 -26C58 -4 36 4 8 4C-18 4 -33 -8 -34 -30Z", "#b87a4b", 3);
  path("M26 -44C44 -46 58 -38 58 -24C58 -8 44 -1 28 -2C18 -14 18 -34 26 -44Z", "#8f5a35"); oval(47, -33, 3, 4, INK); oval(36, -35, 3, 4, INK);
  wire("M34 -13Q44 -5 54 -15", 3); eye(10, -40, 6, t); oval(3, -21, 8, 5, "#e88f6d");
  path("M-32 -62C-30 -84 24 -88 30 -66C10 -72 -14 -70 -32 -62Z", "#2f6fbf", 3); path("M22 -72C36 -74 44 -68 46 -62C38 -66 30 -66 24 -64Z", "#1f4f92", 3); star(0, -76, 6, "#ffd34d");
  at(-24, 26, 1, wave ? -2.35 + Math.sin(t * 9) * 0.3 : -0.2, () => { slab(-7, -4, 14, 34, 7, "#e4633f", 3); oval(0, 33, 8, 8, "#b87a4b", 3); });
}
function peixe(t: number, c = "#ffcf3f", c2 = "#ff8fb1") { // Pingo
  const w = Math.sin(t * 9) * 7; path(`M-24 0C-34 ${-6 + w} -46 ${-20 + w} -48 ${-17 + w}C-44 ${-4 + w} -44 ${6 + w} -48 ${18 + w}C-40 ${18 + w} -32 ${8 + w} -24 0Z`, c2, 2.5); path("M-10 -18C-6 -34 12 -34 16 -18Z", c2, 2.5);
  oval(0, 0, 30, 22, c, 2.5); for (const [x, y] of [[-14, -6], [-16, 6], [-4, 11], [-5, -11]] as const) oval(x, y, 3, 3, c2); at(-2, 6, 1, 0.4 + Math.sin(t * 7) * 0.3, () => oval(-6, 3, 9, 5, c2, 2)); eye(14, -5, 5, t, 1.2); wire("M16 7Q22 11 26 5", 2.5);
}
function baleia(t: number, happy: number) { // Lola
  const w = Math.sin(t * 2.4) * 9; path(`M-92 6C-120 ${-2 + w} -140 ${-34 + w} -160 ${-40 + w}C-156 ${-24 + w} -158 ${-16 + w} -170 ${-6 + w}C-150 ${2 + w} -120 24 -88 32Z`, "#5b8fe8", 3.5);
  path("M-104 14C-98 -52 -40 -74 22 -72C92 -70 122 -28 116 14C110 54 50 70 -8 66C-58 64 -98 50 -104 14Z", "#6fa5f5", 3.5);
  path("M-80 44C-20 32 60 32 113 22C104 56 48 70 -8 66C-38 65 -62 58 -80 44Z", "#eaf4ff", 3); for (let k = 0; k < 5; k++) wire(`M${-34 + k * 30} ${43 - k * 1.5}Q${-31 + k * 30} ${52 - k} ${-36 + k * 30} ${60 - k * 1.4}`, 2.2, "#a9c8ef");
  eye(70, -10, 8, t, 2); oval(56, 8, 11, 7, "#ff9fbc"); wire(`M80 9Q95 ${16 + happy * 7} 108 4`, 3.2); at(6, 40, 1, 0.5 + Math.sin(t * 2.4) * 0.22, () => path("M-14 0C-20 26 -30 42 -44 50C-20 56 14 36 14 2Z", "#5b8fe8", 3)); for (const [x, y, r] of [[-50, -28, 6], [-28, -44, 4], [-62, -8, 4]] as const) oval(x, y, r, r, "#8fbcff");
}
function tucano(t: number, wave = 0) { // Tuca, de capacete
  path("M-32 66C-36 24 -26 4 0 4C26 4 36 24 32 66Z", "#f4f6fb", 3); slab(-13, 28, 26, 18, 5, "#ff7a45", 2.5); oval(-5, 37, 3, 3, "#ffd34d"); oval(5, 37, 3, 3, "#7be0c3");
  oval(0, -26, 28, 30, "#2b2440", 3); path("M-10 -8C-14 -34 0 -44 14 -38C24 -30 20 -6 4 2Z", "#fff"); path("M14 -40C44 -52 70 -36 68 -16C58 -24 40 -20 16 -16C10 -24 10 -34 14 -40Z", "#ff9a2e", 3); path("M56 -39C66 -34 70 -26 68 -16C62 -20 56 -22 50 -22C54 -28 56 -34 56 -39Z", "#2b2440"); wire("M17 -26C36 -32 52 -29 64 -24", 2);
  oval(5, -31, 8, 9, "#58b7ff"); eye(5, -31, 5, t, 0.7);
  g.globalAlpha = 0.22; oval(10, -26, 64, 48, "#bfe9ff"); g.globalAlpha = 1; g.beginPath(); g.ellipse(10, -26, 64, 48, 0, 0, 7); g.strokeStyle = "#dfe8f5"; g.lineWidth = 5; g.stroke(); wire("M-34 -46Q-24 -62 -4 -65", 5, "rgba(255,255,255,.85)");
  for (const k of [-1, 1]) at(k * 28, 24, 1, k === 1 && wave ? -2.4 + Math.sin(t * 9) * 0.35 : -k * 0.35, () => { slab(-7, -4, 14, 32, 7, "#f4f6fb", 3); oval(0, 30, 8, 8, "#ff7a45", 3); });
}
function lunar(t: number, c: string, k = 0) { // morador da lua
  const q = Math.sin(t * 6 + k) * 0.06; at(0, 0, 1, 0, () => { g.scale(1 + q, 1 - q); wire("M-9 -50Q-16 -66 -22 -68M9 -50Q16 -66 22 -68", 3); oval(-23, -70, 6, 6, "#ffd34d", 2.5); oval(23, -70, 6, 6, "#ffd34d", 2.5); path("M-30 0C-34 -40 -20 -56 0 -56C20 -56 34 -40 30 0C22 8 14 -2 8 4C2 10 -4 -2 -10 4C-16 10 -24 6 -30 0Z", c, 3); oval(0, -32, 13, 14, "#fff", 2.5); eye(1, -31, 6.5, t, k); wire("M-9 -11Q0 -3 9 -11", 3); }); }
function joaninha(t: number, walk: number) { for (const x of [-16, 0, 16]) wire(`M${x} 8L${x + Math.sin(walk * 14 + x) * 6} 20`, 3.5); oval(24, -4, 13, 13, INK); wire("M28 -14Q32 -26 38 -27M20 -16Q20 -28 26 -32", 2.5); oval(38, -27, 3, 3, INK); oval(26, -32, 3, 3, INK); g.beginPath(); g.ellipse(0, 6, 28, 28, 0, PI, 0); g.closePath(); fill("#f0483e", 3); wire("M2 -21L0 5", 2.5); for (const [x, y, r] of [[-14, -7, 5], [11, -9, 4.5], [-6, -15, 3.5], [16, 0, 3.5], [-19, 1, 3]] as const) oval(x, y, r, r, INK); oval(28, -7, 4.6, 5.4, "#fff"); oval(29.5, -6.5, 2.2, 2.8, INK); wire("M25 1Q30 4 33 0", 2, "#fff"); void t; }
function flor(x: number, y: number, s: number, c: string, sway: number) { at(x, y, s, sway, () => { wire("M0 0Q3 -24 0 -46", 4, "#3f9b4b"); path("M0 -14C10 -26 20 -24 22 -20C16 -12 8 -10 0 -12Z", "#55b85c"); for (let k = 0; k < 6; k++) { const a = (k * PI) / 3; oval(Math.cos(a) * 12, -56 + Math.sin(a) * 12, 9, 9, c); } oval(0, -56, 8, 8, "#ffd34d"); }); }

// ---------- quadros
const wheel = (x: number, y: number, r: number, a: number) => { oval(x, y, r, r, "#4a3a5e", 3); oval(x, y, r * 0.62, r * 0.62, "#ffd34d"); at(x, y, 1, a, () => { for (let k = 0; k < 4; k++) { g.rotate(PI / 4); wire(`M${-r * 0.6} 0L${r * 0.6} 0`, 2.5, "#4a3a5e"); } }); oval(x, y, 3.5, 3.5, "#4a3a5e"); };
function trem(t: number, title: number) {
  sky("#7fd0f7", "#dff6ff"); oval(540, 74, 34, 34, "#ffd84a"); at(540, 74, 1, t * 0.25, () => { for (let k = 0; k < 10; k++) { g.rotate(PI / 5); slab(43, -4, 16, 8, 4, "#ffd84a"); } });
  for (let k = 0; k < 5; k++) cloud(wrap(k * 190 - t * 14, 900) - 100, 56 + (k % 3) * 28, 0.8 + (k % 2) * 0.35);
  for (const [v, y, h, c, n] of [[22, 250, 95, "#a8dd8c", 260], [48, 282, 78, "#7fcb6b", 330]] as const) for (let k = -1; k < 5; k++) oval(wrap(k * n - t * v, n * 5) - n, y + 40, n * 0.62, h, c);
  g.fillStyle = "#5fb558"; g.fillRect(0, 286, W, 80); // árvores e casinhas passam ao fundo
  for (let k = 0; k < 7; k++) { const x = wrap(k * 175 - t * 95, 1225) - 150, q = rnd(k); if (k % 3 === 2) { slab(x - 26, 232, 52, 46, 4, "#fff3dd", 2.5); path(`M${x - 34} 234L${x} 202L${x + 34} 234Z`, "#e4633f", 2.5); slab(x - 7, 254, 14, 24, 3, "#7a5cc0", 2); } else { slab(x - 5, 240, 10, 42, 4, "#9a6a43", 2.5); oval(x, 222, 26 + q * 8, 30, q > 0.5 ? "#3f9b4b" : "#58b04f", 2.5); if (q > 0.35) for (const [a, b] of [[-9, -8], [10, 0], [-3, 11]] as const) oval(x + a, 222 + b, 4, 4, "#f0483e"); } }
  g.fillStyle = "#b98f62"; g.fillRect(0, 312, W, 22); for (let k = 0; k < 22; k++) slab(wrap(k * 34 - t * 150, 748) - 50, 312, 13, 14, 2, "#8a6240"); g.fillStyle = "#5f5470"; g.fillRect(0, 308, W, 5); g.fillStyle = "#4fa34b"; g.fillRect(0, 332, W, 30);
  const x = mix(-430, 200, ease(t / 2.6)) + Math.sin(t * 1.3) * 5, y = Math.sin(t * 13) * 1.4, a = (t * 150 + x) / 17;
  for (let k = 0; k < 6; k++) { const p = wrap(t * 0.8 + k / 6, 1); g.globalAlpha = (1 - p) * 0.95; oval(x + 214 - p * 170, 176 - p * 96 + Math.sin(k * 5) * 6, 9 + p * 24, 9 + p * 22, "#fff"); } g.globalAlpha = 1;
  // vagão com os passageiros
  slab(x - 40, 284, 60, 8, 3, "#4a3a5e"); at(x - 142, 230 + y - Math.abs(Math.sin(t * 5)) * 5, 0.78, 0, () => { oval(-22, -42, 9, 22, "#fff", 3, -0.15); oval(8, -44, 9, 22, "#fff", 3, 0.15); oval(-22, -40, 4, 14, "#ffb3c7", 0, -0.15); oval(8, -42, 4, 14, "#ffb3c7", 0, 0.15); oval(-6, 0, 31, 28, "#fff", 3); eye(2, -4, 5, t, 1); eye(-16, -4, 5, t, 1); oval(-7, 4, 4, 3, "#ff8fb1"); wire("M-13 10Q-7 16 -1 10", 2.5); });
  at(x - 76, 232 - y - Math.abs(Math.sin(t * 5 + 1)) * 5, 0.78, 0, () => { oval(0, 0, 30, 28, "#7ed067", 3); oval(-15, -26, 12, 12, "#7ed067", 3); oval(15, -26, 12, 12, "#7ed067", 3); eye(-15, -27, 6, t, 2); eye(15, -27, 6, t, 2); wire("M-16 2Q0 18 16 2", 3); oval(-20, 4, 5, 3, "#ffb3a0"); oval(20, 4, 5, 3, "#ffb3a0"); });
  slab(x - 186, 246 + y, 152, 44, 10, "#7a5cc0", 3); for (let k = 0; k < 4; k++) star(x - 164 + k * 36, 268 + y, 9, "#ffd34d", Math.sin(t * 3 + k) * 0.3);
  // locomotiva
  at(x + 58, 238 + y, 0.82, 0, () => capivara(t, t > 3.2 && t < 7.5 ? 1 : 0)); slab(x + 8, 238 + y, 98, 52, 6, "#e4633f", 3); slab(x + 100, 214 + y, 118, 70, 30, "#2fa59b", 3); slab(x + 130, 214 + y, 10, 70, 2, "#ffd34d", 2.5); oval(x + 214, 248 + y, 15, 30, "#ffd34d", 3); path(`M${x + 188} ${216 + y}L${x + 184} ${186 + y}L${x + 218} ${186 + y}L${x + 212} ${216 + y}Z`, "#7a5cc0", 3); slab(x + 178, 178 + y, 46, 11, 5, "#ffd34d", 3); oval(x + 158, 211 + y, 12, 10, "#ffd34d", 3);
  for (const u of [16, 94]) slab(x + u, 150 + y, 8, 92, 3, "#e4633f", 2.5); slab(x + 2, 138 + y, 114, 15, 7, "#e4633f", 3); path(`M${x + 206} ${288 + y}L${x + 246} ${306}L${x + 206} 306Z`, "#ffd34d", 3); slab(x, 284 + y, 214, 10, 4, "#4a3a5e");
  wheel(x + 44, 290, 20, a); wheel(x + 118, 296, 14, a * 1.4); wheel(x + 166, 296, 14, a * 1.4); wheel(x - 156, 296, 14, a * 1.4); wheel(x - 64, 296, 14, a * 1.4);
  for (let k = 0; k < 6; k++) flor(wrap(k * 150 - t * 190, 900) - 80, 366, 0.8 + rnd(k) * 0.3, ["#ff8fb1", "#fff", "#b79cf2"][k % 3]!, Math.sin(t * 3 + k) * 0.1);
  name(title, "O Trem da Juju", "#e4633f");
}
function mar(t: number, title: number) {
  sky("#4cc7e8", "#125a9c"); g.globalAlpha = 0.13; for (let k = 0; k < 6; k++) { const x = 40 + k * 120 + Math.sin(t * 0.5 + k) * 24; g.beginPath(); g.moveTo(x, -10); g.lineTo(x + 46, -10); g.lineTo(x - 40, H); g.lineTo(x - 150, H); g.fillStyle = "#fff"; g.fill(); } g.globalAlpha = 1;
  for (let k = 0; k < 7; k++) { g.globalAlpha = 0.4; at(wrap(k * 110 + t * 26, 820) - 80, 90 + rnd(k) * 120, 0.32, 0, () => peixe(t + k, "#a6e3f2", "#7fcbe6")); } g.globalAlpha = 1;
  g.fillStyle = "#1b6aa5"; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 20) g.lineTo(x, 286 + Math.sin(x * 0.013 + 1) * 20); g.lineTo(W, H); g.fill(); g.fillStyle = "#f0d79a"; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 20) g.lineTo(x, 318 + Math.sin(x * 0.02) * 9); g.lineTo(W, H); g.fill();
  for (let k = 0; k < 9; k++) { const x = 24 + k * 76 + rnd(k) * 20, h = 46 + rnd(k + 9) * 60, s = Math.sin(t * 1.6 + k) * 12; if (k % 3 === 1) { for (const [a, b, r] of [[0, 0, 9], [-15, -14, 7], [14, -18, 7], [-4, -30, 7], [-22, -34, 5], [20, -40, 5]] as const) { wire(`M${x} 334L${x + a} ${320 + b}`, r * 1.4, "#ff7d8f"); oval(x + a, 320 + b, r, r, "#ff7d8f"); } } else for (const q of [-9, 0, 9]) wire(`M${x + q} 334Q${x + q + s} ${334 - h * 0.5} ${x + q + s * 0.6 - q * 0.4} ${334 - h + Math.abs(q) * 2}`, 7, k % 2 ? "#37b57f" : "#8b6fe0"); }
  at(92, 326, 1, Math.sin(t * 2) * 0.1, () => { star(0, 0, 20, "#ff9a2e", 0, 2.5); oval(-5, -3, 2.4, 3, INK); oval(5, -3, 2.4, 3, INK); wire("M-4 4Q0 8 4 4", 2); });
  const lx = mix(-190, 270, ease(t / 3.6)) + Math.sin(t * 0.8) * 10, ly = 182 + Math.sin(t * 1.4) * 12, meet = ease((t - 4.6) / 1.2);
  at(lx, ly, 1, Math.sin(t * 1.4 + 1) * 0.04, () => baleia(t, meet)); const px = mix(700, lx + 196, ease((t - 2.4) / 2.6)), py = ly + 4 + Math.sin(t * 3) * 12; at(px, py, 1.15, Math.sin(t * 3) * 0.1, () => peixe(t), -1);
  if (meet > 0) for (let k = 0; k < 5; k++) { const p = wrap((t - 4.6) * 0.42 + k / 5, 1), x = (lx + 118 + px) / 2 + Math.sin(k * 4 + t * 2) * 22, y = ly - 26 - p * 110, s = 0.8 * meet * Math.sin(p * PI); at(x, y, s, 0, () => path("M0 12C-26 -6 -16 -24 -3 -16Q0 -14 0 -10Q0 -14 3 -16C16 -24 26 -6 0 12Z", "#ff6f91", 2.5)); }
  for (let k = 0; k < 16; k++) { const p = wrap(t * (0.12 + rnd(k) * 0.12) + rnd(k + 3), 1), r = 3 + rnd(k + 6) * 8; g.globalAlpha = 0.75; g.beginPath(); g.arc(rnd(k + 20) * W + Math.sin(t * 2 + k) * 8, H + 10 - p * 380, r, 0, 7); g.strokeStyle = "#e8fbff"; g.lineWidth = 2; g.stroke(); oval(rnd(k + 20) * W + Math.sin(t * 2 + k) * 8 - r * 0.3, H + 10 - p * 380 - r * 0.35, r * 0.22, r * 0.22, "#fff"); g.globalAlpha = 1; }
  name(title, "Lola e Pingo no Mar", "#2a7de1");
}
function lua(t: number, title: number) {
  sky("#1b1550", "#5a3f9e"); for (let k = 0; k < 60; k++) { g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + k)); oval(rnd(k) * W, rnd(k + 70) * 250, 1 + rnd(k + 140) * 1.6, 1 + rnd(k + 140) * 1.6, "#fff"); } g.globalAlpha = 1;
  at(112, 82, 1, 0, () => { oval(0, 0, 34, 34, "#ff9f6e"); g.save(); g.beginPath(); g.arc(0, 0, 34, 0, 7); g.clip(); g.fillStyle = "#ffc48a"; g.fillRect(-40, -14, 80, 9); g.fillRect(-40, 8, 80, 12); g.restore(); g.beginPath(); g.ellipse(0, 0, 58, 13, -0.3, -0.35, PI + 0.35); g.strokeStyle = "#ffe08a"; g.lineWidth = 6; g.stroke(); }); oval(520, 62, 20, 20, "#7be0c3"); oval(513, 56, 6, 5, "#58c4a6"); oval(528, 68, 5, 4, "#58c4a6");
  const c = wrap(t, 4.5) / 1.1; if (c < 1) { g.globalAlpha = 1 - c; wire(`M${470 - c * 260} ${30 + c * 90}l70 -24`, 4, "#fff6c4"); star(470 - c * 260, 30 + c * 90, 9, "#fff6c4", t * 4); g.globalAlpha = 1; }
  oval(320, 470, 520, 190, "#efe3ff"); oval(320, 474, 520, 188, "#dccbf7"); for (const [x, y, a] of [[120, 322, 34], [330, 344, 46], [560, 326, 30], [226, 306, 16], [470, 304, 18]] as const) { oval(x, y, a, a * 0.28, "#b9a3e3"); oval(x, y + 3, a * 0.86, a * 0.2, "#c9b6ee"); }
  const land = ease(t / 3.4), fy = mix(-150, 218, land), fire = 1 - ease((t - 3) / 0.5), fx = 230 + Math.sin(t * 3) * 5 * (1 - land), out = pop((t - 4.3) / 1);
  if (land > 0.75) for (let k = 0; k < 8; k++) { const p = Math.min(1, Math.max(0, (t - 2.7) / 1.5)), s = k < 4 ? -1 : 1; g.globalAlpha = (1 - p) * 0.8; oval(230 + s * (20 + p * (60 + (k % 4) * 18)), 296 - (k % 4) * 5 * p, 10 + p * 14, 8 + p * 9, "#fff"); g.globalAlpha = 1; }
  at(fx, fy, 1, Math.sin(t * 4) * 0.04 * (1 - land), () => {
    if (fire > 0) { const q = fire * (1 + Math.sin(t * 40) * 0.2); path(`M-20 62Q0 ${70 + 80 * q} 20 62Z`, "#ff7a45"); path(`M-11 62Q0 ${66 + 46 * q} 11 62Z`, "#ffd34d"); }
    path("M-30 24C-58 34 -62 62 -58 80L-26 58Z", "#ff5f6d", 3); path("M30 24C58 34 62 62 58 80L26 58Z", "#ff5f6d", 3); path("M-34 58C-46 0 -30 -58 0 -88C30 -58 46 0 34 58Z", "#fff", 3); path("M-23 -52C-16 -68 -8 -80 0 -88C8 -80 16 -68 23 -52Z", "#ff5f6d", 3); slab(-22, 54, 44, 13, 5, "#7a5cc0", 3); oval(0, -14, 20, 20, "#ffd34d", 3); oval(0, -14, 14, 14, "#8fdcff", 2.5); if (out < 0.05) { eye(3, -17, 3.4, t); path("M6 -16C14 -18 14 -10 9 -8C6 -10 5 -13 6 -16Z", "#ff9a2e"); } g.fillStyle = "#ff5f6d"; g.fillRect(-37, 28, 74, 9);
  });
  if (out > 0) { const hop = Math.abs(Math.sin((t - 4.3) * 3.2)) * 26 * (t < 8.3 ? 1 : 0.35), x = mix(250, 372, ease((t - 4.4) / 2.4)); oval(x, 318, 30, 6, "#b9a3e3"); at(x, 262 - hop, 0.8 * out, 0, () => tucano(t, 1)); }
  [["#7be0c3", 478, 0], ["#ffb35c", 552, 1.5]].forEach(([col, x, k], i) => { const q = pop((t - 5.6 - i * 0.5) / 0.9); if (q > 0) at(x as number, 330 + i * 8 - Math.abs(Math.sin(t * 4 + (k as number))) * 12, 0.95 * q, 0, () => lunar(t, col as string, k as number)); });
  name(title, "Tuca no Espaço", "#7a3fd0");
}
function conta(t: number, title: number) {
  sky("#bdeeff", "#f3fff0"); cloud(120, 66, 1); cloud(500, 48, 1.2); cloud(330, 96, 0.7);
  oval(110, 350, 270, 110, "#9bdc84"); oval(560, 356, 300, 120, "#86cf74"); g.fillStyle = "#6cc063"; g.fillRect(0, 300, W, 70); for (let k = 0; k < 40; k++) { const x = k * 17 + rnd(k) * 8, s = Math.sin(t * 2 + k) * 2; path(`M${x - 4} 304L${x + s} ${290 - rnd(k + 4) * 7}L${x + 4} 304Z`, "#6cc063"); }
  [[52, "#ff8fb1", 1.25], [588, "#b79cf2", 1.35], [534, "#fff", 0.95], [104, "#ffb35c", 0.9]].forEach(([x, c, s], k) => flor(x as number, 318, s as number, c as string, Math.sin(t * 2 + k * 2) * 0.1));
  const q = t - 3.4, step = 1.5, n = Math.min(5, Math.floor(q / step) + 1), colour = ["#f0483e", "#2a7de1", "#2f9e58", "#7a3fd0", "#f0861e"], names = ["um", "dois", "três", "quatro", "cinco"];
  for (let k = 0; k < 5; k++) { const s = q - k * step; if (s < 0) continue; const go = ease(s / 1.15), x = mix(-60, 520 - k * 100, go), hop = q > 5 * step - 0.3 ? Math.abs(Math.sin((t + k * 0.13) * 6)) * 24 : Math.max(0, Math.sin((s - 1.1) * 8)) * 10 * (s < 1.6 ? 1 : 0); oval(x, 326, 26, 5, "#4fa34b"); at(x, 304 - hop, 1.12, 0, () => joaninha(t, go < 1 ? t : 0)); }
  if (n > 0 && q > 0) { const s = pop((q - (n - 1) * step) / 0.7), end = q > 5 * step - 0.3; at(320, 176, s, Math.sin(t * 2) * 0.04, () => { word(String(n), 0, 22, 136, colour[n - 1]!, 9); }); at(320, 238, s, 0, () => word(end ? "Muito bem!" : names[n - 1]!, 0, 0, 32, INK, 5)); if (end) for (let k = 0; k < 36; k++) { const p = wrap(q * 0.55 + rnd(k), 1); g.save(); g.translate(rnd(k + 50) * W, -10 + p * 330); g.rotate(t * 5 + k); g.fillStyle = colour[k % 5]!; g.fillRect(-5, -3, 10, 6); g.restore(); } }
  name(title, "Conte com a Gente", "#2f9e58");
}
/** nome do desenho, no começo de cada um */
function name(t: number, s: string, c: string) { const k = Math.min(pop((t - 0.5) / 0.8), 1 - ease((t - 3.1) / 0.35)); if (k <= 0) return; g.font = `800 40px ${FONT}`; const w = g.measureText(s).width + 64; at(320, 62, k, -0.02, () => { slab(-w / 2 + 4, -33, w, 70, 35, "rgba(40,20,70,.25)"); slab(-w / 2, -38, w, 70, 35, "#fff"); g.lineWidth = 5; g.strokeStyle = c; g.stroke(); word(s, 0, 12, 40, c, 0); }); }
const mark = (x: number, y: number, s: number, t: number) => at(x, y, s, 0, () => { for (const [a, b, r, c, k] of [[-26, 6, 19, "#ff6f91", 0], [0, -14, 24, "#ffd34d", 1], [27, 5, 20, "#4cc7e8", 2]] as const) { const q = Math.sin(t * 3 + k * 2) * 2; oval(a, b + q, r, r, c); oval(a - r * 0.35, b + q - r * 0.4, r * 0.24, r * 0.18, "rgba(255,255,255,.9)", 0, -0.6); } });
function canal(t: number) { // vinheta do canal
  sky("#ff9fbc", "#ffd98a"); at(320, 190, 1, t * 0.35, () => { for (let k = 0; k < 12; k++) { g.rotate(PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(520, -68); g.lineTo(520, 68); g.fillStyle = "rgba(255,255,255,.2)"; if (k % 2) g.fill(); } });
  for (let k = 0; k < 22; k++) { const p = wrap(t * 0.28 + rnd(k), 1), r = 8 + rnd(k + 5) * 20; g.globalAlpha = 0.8; oval(rnd(k + 9) * W, 390 - p * 440, r, r, ["#ff6f91", "#ffd34d", "#4cc7e8", "#7be0c3", "#b79cf2"][k % 5]!); oval(rnd(k + 9) * W - r * 0.35, 390 - p * 440 - r * 0.4, r * 0.25, r * 0.18, "#fff", 0, -0.6); g.globalAlpha = 1; }
  const k = pop((t - 0.3) / 0.9); at(320, 118, k * 1.7, 0, () => mark(0, 0, 1, t)); [..."BOLHINHA"].forEach((c, i) => { const q = pop((t - 0.6 - i * 0.08) / 0.7); if (q > 0) at(136 + i * 52.5, 236 + Math.sin(t * 4 + i * 0.7) * 4, q, Math.sin(t * 3 + i) * 0.06, () => word(c, 0, 0, 74, ["#e4633f", "#2a7de1", "#2f9e58", "#7a3fd0"][i % 4]!, 7)); }); at(320, 288, pop((t - 1.5) / 0.7), 0, () => word("hora do desenho!", 0, 0, 30, INK, 5));
}
const LIST: [number, (t: number, title: number) => void][] = [[4, canal], [12, trem], [12, mar], [12, lua], [12.5, conta]], STARTS = LIST.map((_, k) => LIST.slice(0, k).reduce((s, x) => s + x[0], 0)), DURA = LIST.reduce((s, x) => s + x[0], 0);
function quadro(t: number) {
  let k = LIST.length - 1; while (k && t < STARTS[k]!) k--; g.clearRect(0, 0, W, H); LIST[k]![1](t - STARTS[k]!, t - STARTS[k]!);
  if (k) { mark(598, 28, 0.42, t); word("BOLHINHA", 598, 53, 11, INK, 2.5); }
  for (const c of [...STARTS, DURA]) { const d = t - c; if (Math.abs(d) < 0.5) for (let i = 0; i < 26; i++) { const p = Math.max(0, 1 - Math.abs(d - (rnd(i + 3) - 0.5) * 0.12) / 0.42), x = (i % 7) * 107, y = Math.floor(i / 7) * 118; oval(x, y, 98 * ease(p), 98 * ease(p), ["#ff6f91", "#ffd34d", "#4cc7e8", "#7be0c3", "#b79cf2"][(i * 3) % 5]!); } } // bolhas cobrem a troca
}
Object.assign(window, { quadro, DURA, clipes: ["desenho"] });
