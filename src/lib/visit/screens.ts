// Screens in use: an afternoon programme on the televisions (cartoons in houses and flats), spreadsheets and documents on the computers, which move when somebody sits in front.
import * as THREE from "three";
import type { PeopleFile } from "./avatar";
import type { Ground } from "./ground";
import type { World } from "./world";
import type { Bed } from "./beds";

export type ScreenKind = "tv" | "pc" | "vital";
/** A flat screen found in a piece of furniture. `a` and `b` are its two faces: `n` leaves from `a`; the side people look at is worked out later. */
export interface Screen { kind: ScreenKind; n: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; w: number; h: number; /** which side the rest of the piece (keyboard, laptop base) is on; 0 = nothing tells */ lean: number; src: string }
interface Piece { p: THREE.Vector3[]; i: ArrayLike<number> }

/** What a name says: a television, a computer, the monitor of a patient or none. */
export const screenKind = (n: string): ScreenKind | null => (/monitor[^:]{0,12}\b(paciente|uti|multipar|card[íi]ac|sinais)|multipar[âa]m|patient monitor/i.test(n) && !/suporte|painel|r[ée]gua|ponto|tomada/i.test(n) ? "vital" : /suporte|painel|rack|ponto|tomada|antena|cabo|c[âa]mera|cftv|arm[áa]rio|lumin/i.test(n) ? null : /\btv\b|televis|television/i.test(n) ? "tv" : /computador|notebook|laptop|\bdesktop\b|monitoramento|\bmonitor (pc|lcd|led|de v[íi]deo|\d)|\bcomputer\b|\bimac\b/i.test(n) ? "pc" : null);

const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
interface Face { n: THREE.Vector3; d: number; area: number; c: THREE.Vector3; w: number; h: number }
export function readScreens(parts: Piece[], box: THREE.Box3, kind: ScreenKind, src: string): Screen[] {
  const m = new Map<string, { n: THREE.Vector3; d: number; area: number; pts: THREE.Vector3[] }>();
  for (const q of parts) for (let k = 0; k < q.i.length; k += 3) {
    const a = q.p[q.i[k]!]!, b = q.p[q.i[k + 1]!]!, c = q.p[q.i[k + 2]!]!, n = V.subVectors(b, a).cross(A.subVectors(c, a)), area = n.length() / 2; if (area < 2e-4) continue; n.normalize(); if (Math.abs(n.y) > 0.35) continue;
    const d = n.dot(a), key = `${Math.round(n.x * 20)},${Math.round(n.y * 20)},${Math.round(n.z * 20)},${Math.round(d * 200)}`; let e = m.get(key); if (!e) m.set(key, (e = { n: n.clone(), d, area: 0, pts: [] })); e.area += area; e.pts.push(a, b, c);
  }
  const [w0, w1, r0, r1] = kind === "tv" ? [0.4, 4, 1.2, 2.7] : kind === "vital" ? [0.16, 0.8, 0.9, 2.2] : [0.22, 1.2, 1, 2.8], faces: Face[] = [];
  for (const e of m.values()) {
    const right = new THREE.Vector3().crossVectors(UP, e.n).normalize(), up = new THREE.Vector3().crossVectors(e.n, right); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of e.pts) { const x = p.dot(right), y = p.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0; if (w < w0 || w > w1 || w / h < r0 || w / h > r1 || e.area < w * h * 0.75) continue; // a frame, a side, a curved shell
    faces.push({ n: e.n, d: e.d, area: w * h, c: right.multiplyScalar((x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2).addScaledVector(e.n, e.d), w, h });
  }
  faces.sort((a, b) => b.area - a.area); const out: Screen[] = [], /** keyboards: thin, flat and long */ keys = parts.flatMap((q) => { const e = new THREE.Box3().setFromPoints(q.p), z = e.getSize(V); return z.y < 0.05 && Math.hypot(z.x, z.z) > 0.25 && Math.hypot(z.x, z.z) < 0.7 && Math.min(z.x, z.z) < 0.45 && z.x * z.z > 0.02 ? [e.getCenter(new THREE.Vector3())] : []; }), mid = box.getCenter(new THREE.Vector3());
  for (const f of faces) {
    if (out.some((s) => Math.min(s.a.distanceTo(f.c), s.b.distanceTo(f.c)) < Math.max(0.2, s.w * 0.5))) continue; // part of one already found
    const same = (g: Face, s: number) => g.n.dot(f.n) * s > 0.97 && g.c.distanceTo(f.c) < 0.15 && g.area > f.area * 0.8, side = (s: number) => faces.filter((g) => same(g, s)).sort((x, y) => (Math.abs(x.area - y.area) > f.area * 0.03 ? y.area - x.area : s * (f.n.dot(y.c) - f.n.dot(x.c))))[0];
    // The glass may stand in front of the plate that holds it.
    const outer = (g: Face | undefined, s: number) => g && faces.filter((x) => x.n.dot(f.n) * s > 0.97 && x.area > g.area * 0.6 && x.c.distanceTo(g.c) < 0.12 && s * (f.n.dot(x.c) - f.n.dot(g.c)) > 0.001).sort((x, y) => s * (f.n.dot(y.c) - f.n.dot(x.c)))[0] || g;
    const a = outer(side(1) ?? f, 1)!, b = outer(side(-1), -1), key = keys.filter((k) => k.distanceTo(f.c) < 0.75).sort((x, y) => x.distanceTo(f.c) - y.distanceTo(f.c))[0], off = V.subVectors(key ?? mid, a.c).dot(f.n) + (b ? a.c.distanceTo(b.c) / 2 : 0);
    out.push({ kind, n: f.n.clone(), a: a.c.clone(), b: (b ?? a).c.clone(), w: Math.min(a.w, b?.w ?? 9), h: Math.min(a.h, b?.h ?? 9), lean: kind === "pc" && Math.abs(off) > (key ? 0.04 : 0.02) ? Math.sign(off) : kind === "vital" && Math.abs(off) > 0.015 ? -Math.sign(off) /* the case is behind the screen */ : 0, src }); if (out.length > 5) break;
  }
  return out;
}

const W = 800, H = 500, KINDS = 6, START = 9.3, FONT = "'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif", PC_FAR = 16, TV_FAR = 32;
type G = CanvasRenderingContext2D;
const money = (v: number) => v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."), seedless = (k: number) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
function text(g: G, s: string, x: number, y: number, size = 13, colour = "#333", weight = 400, align: CanvasTextAlign = "left") { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = colour; g.textAlign = align; g.fillText(s, x, y); }
/** Window of a program, without any brand: title, a row of buttons and the bar at the bottom with the time. */
function chrome(g: G, title: string, colour: string) {
  g.fillStyle = "#e9ecef"; g.fillRect(0, 0, W, H); g.fillStyle = colour; g.fillRect(0, 0, W, 30); text(g, title, 14, 20, 13, "#fff", 600); for (let k = 0; k < 3; k++) { g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 1.5; g.strokeRect(W - 24 - k * 28, 11, 9, 8); }
  g.fillStyle = "#f7f8f9"; g.fillRect(0, 30, W, 44); ["Arquivo", "Início", "Inserir", "Exibir"].forEach((s, k) => text(g, s, 14 + k * 62, 45, 11, k === 1 ? colour : "#555", k === 1 ? 700 : 400)); for (let k = 0; k < 16; k++) { g.fillStyle = k % 5 === 4 ? "#f7f8f9" : k % 5 === 1 ? colour : "#a9b2ba"; g.fillRect(14 + k * 26, 54, 15, 13); }
  g.fillStyle = "#1f2933"; g.fillRect(0, H - 26, W, 26); for (let k = 0; k < 6; k++) { g.fillStyle = ["#4aa3ff", "#ffd166", "#56c596", "#ef6f6c", "#b39ddb", "#9fb3c8"][k]!; g.beginPath(); g.roundRect(14 + k * 28, H - 20, 14, 14, 3); g.fill(); } text(g, new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), W - 14, H - 8, 12, "#fff", 500, "right");
}
function sheet(g: G, cols: number[], rows: number, y0 = 96, rh = 24) {
  g.fillStyle = "#fff"; g.fillRect(0, 74, W, H - 100); g.fillStyle = "#eef1f3"; g.fillRect(0, y0 - 20, W, 20); g.fillRect(0, y0 - 20, 30, H - 6 - y0); g.strokeStyle = "#d5dade"; g.lineWidth = 1; let x = 30; g.beginPath();
  cols.forEach((c, k) => { text(g, String.fromCharCode(65 + k), x + c / 2, y0 - 6, 11, "#666", 400, "center"); x += c; g.moveTo(x + 0.5, y0 - 20); g.lineTo(x + 0.5, H - 26); }); for (let r = 0; r <= rows; r++) { g.moveTo(0, y0 + r * rh + 0.5); g.lineTo(W, y0 + r * rh + 0.5); text(g, String(r + 1), 15, y0 + r * rh + 16, 10.5, "#777", 400, "center"); } g.stroke();
}
const pick = (g: G, x: number, y: number, w: number, h: number, colour: string) => { g.strokeStyle = colour; g.lineWidth = 2.5; g.strokeRect(x + 1, y + 1, w - 1, h - 1); g.fillStyle = colour; g.fillRect(x + w - 3, y + h - 3, 6, 6); };
const typed = (s: string, k: number) => s.slice(0, Math.max(0, Math.floor(k))), caret = (t: number) => (t * 1.6) % 1 < 0.6;

const ITEMS: [string, string, number, number][] = [["Limpeza do terreno", "m²", 420, 6.8], ["Locação da obra", "m²", 380, 12.5], ["Estaca hélice Ø 40 cm", "m", 612, 148], ["Concreto fck 30 MPa", "m³", 186, 612.4], ["Aço CA-50", "kg", 15840, 9.75], ["Forma de madeira", "m²", 1240, 84.3], ["Alvenaria de blocos", "m²", 960, 92.6], ["Chapisco e reboco", "m²", 1820, 47.2], ["Contrapiso", "m²", 740, 58.9], ["Porcelanato 60 × 60", "m²", 690, 134], ["Forro de gesso", "m²", 655, 76.5], ["Pintura acrílica", "m²", 2380, 28.4], ["Portas de madeira", "un", 48, 890], ["Esquadrias de alumínio", "m²", 132, 742]];
function budget(g: G, t: number) {
  chrome(g, "Orçamento da obra – planilha", "#1d7a4d"); const cols = [250, 60, 110, 130, 160, 60]; sheet(g, cols, 15); const x = [30, 280, 340, 450, 580, 740], n = ITEMS.length, step = 2.4, at = Math.floor(t / step) % (n + 3), part = (t % step) / step;
  g.fillStyle = "#d9efe3"; g.fillRect(31, 97, 709, 23); ["Serviço", "Un.", "Quantidade", "Preço unit.", "Total (R$)"].forEach((s, k) => text(g, s, k < 2 ? x[k]! + 8 : x[k + 1]! - 8, 113, 12.5, "#14532d", 700, k < 2 ? "left" : "right")); let sum = 0;
  ITEMS.slice(0, 13).forEach(([s, u, q, p], r) => { const y = 137 + r * 24, now = r === at, done = r < at; text(g, s, x[0]! + 8, y, 12.5); text(g, u, x[1]! + 8, y, 12.5, "#666"); if (done || (now && part > 0.42)) text(g, q.toLocaleString("pt-BR"), x[3]! - 8, y, 12.5, "#333", 400, "right"); else if (now) text(g, typed(String(q), part * 14) + (caret(t) ? "|" : ""), x[3]! - 8, y, 12.5, "#111", 500, "right"); if (done || (now && part > 0.9)) { text(g, money(p), x[4]! - 8, y, 12.5, "#333", 400, "right"); text(g, money(p * q), x[5]! - 8, y, 12.5, "#333", 500, "right"); sum += p * q; } else if (now && part > 0.42) text(g, typed(money(p), (part - 0.42) * 16) + (caret(t) ? "|" : ""), x[4]! - 8, y, 12.5, "#111", 500, "right"); if (now) { const c = part > 0.42 ? 3 : 2; pick(g, x[c]!, 120 + r * 24, cols[c]!, 24, "#1d7a4d"); } });
  g.fillStyle = "#1d7a4d"; g.fillRect(31, 433, 709, 23); text(g, "TOTAL GERAL", 38, 449, 12.5, "#fff", 700); text(g, money(sum), 732, 449, 12.5, "#fff", 700, "right");
}
function chart(g: G, t: number) {
  chrome(g, "Custos por mês – planilha", "#1d7a4d"); const cols = [90, 100, 100, 80]; sheet(g, [...cols, 90, 90, 90, 90, 40], 15); const month = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"], x = [30, 120, 220, 320, 400], at = Math.floor(t / 1.6) % 14, part = (t % 1.6) / 1.6;
  g.fillStyle = "#d9efe3"; g.fillRect(31, 97, 369, 23); ["Mês", "Previsto", "Realizado", "%"].forEach((s, k) => text(g, s, k ? x[k + 1]! - 8 : 38, 113, 12.5, "#14532d", 700, k ? "right" : "left")); const plan = month.map((_, k) => 60 + Math.round(70 * Math.sin(((k + 1) / 13) * Math.PI) + seedless(k) * 16)), real = plan.map((v, k) => Math.round(v * (0.86 + seedless(k + 40) * 0.26)));
  g.fillStyle = "#fff"; g.fillRect(420, 104, 360, 300); g.strokeStyle = "#c9d1d8"; g.lineWidth = 1; g.strokeRect(420.5, 104.5, 360, 300); text(g, "Previsto × realizado (mil R$)", 600, 126, 13.5, "#333", 600, "center"); for (let k = 0; k < 5; k++) { g.strokeStyle = "#e6eaed"; g.beginPath(); g.moveTo(450, 370 - k * 55); g.lineTo(770, 370 - k * 55); g.stroke(); text(g, String(k * 40), 445, 374 - k * 55, 9.5, "#888", 400, "right"); }
  month.forEach((s, k) => { const y = 137 + k * 24, k1 = k < at ? 1 : k === at ? part : 0; text(g, s, 38, y, 12.5); text(g, money(plan[k]! * 1000).slice(0, -3), 212, y, 12.5, "#333", 400, "right"); if (k1) { text(g, k1 < 1 ? typed(String(real[k]! * 1000), k1 * 8) + (caret(t) ? "|" : "") : money(real[k]! * 1000).slice(0, -3), 312, y, 12.5, "#333", 400, "right"); if (k1 === 1) { const c = (real[k]! / plan[k]!) * 100; text(g, `${c.toFixed(0)}%`, 392, y, 12.5, c > 100 ? "#c0392b" : "#1d7a4d", 600, "right"); } } const X = 456 + k * 26, u = 55 / 40; g.fillStyle = "#b9d8c8"; g.fillRect(X, 370 - plan[k]! * u, 9, plan[k]! * u); g.fillStyle = "#1d7a4d"; g.fillRect(X + 10, 370 - real[k]! * u * k1, 9, real[k]! * u * k1); text(g, s, X + 10, 384, 9.5, "#666", 400, "center"); });
  if (at < 12) pick(g, 220, 120 + at * 24, 100, 24, "#1d7a4d");
}
const JOBS = ["Serviços preliminares", "Fundações", "Estrutura do térreo", "Estrutura dos pavimentos", "Alvenaria", "Instalações elétricas", "Instalações hidráulicas", "Revestimentos", "Esquadrias", "Pintura", "Limpeza e entrega"], SPAN: [number, number][] = [[0, 2], [1, 4], [3, 6], [5, 12], [8, 14], [9, 17], [9, 16], [13, 19], [15, 19], [17, 21], [20, 22]];
function plan(g: G, t: number) {
  chrome(g, "Cronograma físico – planilha", "#2b5fa8"); sheet(g, [210, 60, 498], 15); const X = 302, u = 21.6, at = Math.floor(t / 2.2) % 13, part = Math.min(1, ((t % 2.2) / 2.2) * 1.4); g.fillStyle = "#dbe7f7"; g.fillRect(31, 97, 768, 23); text(g, "Etapa", 38, 113, 12.5, "#1e3a6e", 700); text(g, "%", 288, 113, 12.5, "#1e3a6e", 700, "right"); for (let k = 0; k < 22; k++) text(g, `S${k + 1}`, X + (k + 0.5) * u, 112, 9.5, "#1e3a6e", 600, "center");
  g.strokeStyle = "#edf0f3"; g.beginPath(); for (let k = 1; k < 23; k++) { g.moveTo(X + k * u, 121); g.lineTo(X + k * u, 385); } g.stroke();
  JOBS.forEach((s, k) => { const y = 120 + k * 24, [a, b] = SPAN[k]!, done = k < at ? 1 : k === at ? part : 0, full = [1, 1, 1, 0.8, 0.65, 0.5, 0.45, 0.2, 0.1, 0, 0][k]!; text(g, s, 38, y + 17, 12.5); text(g, `${Math.round(done * full * 100)}%`, 288, y + 17, 12, "#555", 400, "right"); g.fillStyle = "#c5d6ee"; g.beginPath(); g.roundRect(X + a * u + 1, y + 5, (b - a) * u - 2, 14, 3); g.fill(); if (done * full) { g.fillStyle = "#2b5fa8"; g.beginPath(); g.roundRect(X + a * u + 1, y + 5, ((b - a) * u - 2) * done * full, 14, 3); g.fill(); } if (k === at) pick(g, 240, y, 60, 24, "#2b5fa8"); });
  g.strokeStyle = "#e05a47"; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 11.4 * u, 121); g.lineTo(X + 11.4 * u, 385); g.stroke(); text(g, "hoje", X + 11.4 * u, 398, 10.5, "#e05a47", 600, "center");
}
const PAGE = ["1. Objetivo", "Este memorial descreve os serviços e os materiais previstos para a execução da obra, de acordo com os projetos e com as normas técnicas em vigor.", "2. Fundações", "As fundações serão executadas em estacas moldadas no local, com comprimento definido pelas sondagens. O arrasamento e o preparo da cabeça das estacas devem seguir o detalhe do projeto.", "3. Estrutura", "A estrutura será de concreto armado, com resistência característica de 30 MPa. A retirada do escoramento depende do resultado dos ensaios.", "4. Vedações", "As paredes externas serão de blocos assentados com argamassa industrializada, com vergas e contravergas em todos os vãos.", "5. Revestimentos", "Os pisos das áreas molhadas terão caimento para os ralos e impermeabilização com proteção mecânica."];
let lines: { s: string; head: boolean }[] | null = null;
function memo(g: G, t: number) {
  chrome(g, "Memorial descritivo – documento", "#2b5fa8"); g.font = `400 14px ${FONT}`; const L = (lines ??= PAGE.flatMap((p, k) => { if (k % 2 === 0) return [{ s: p, head: true }]; const r: { s: string; head: boolean }[] = []; let l = ""; for (const w of p.split(" ")) { if (g.measureText(`${l} ${w}`).width > 440) { r.push({ s: l, head: false }); l = w; } else l = l ? `${l} ${w}` : w; } r.push({ s: l, head: false }, { s: "", head: false }); return r; }));
  const all = L.reduce((n, l) => n + l.s.length, 0), base = Math.round(all * 0.3), n = base + ((t * 13) % (all - base + 60)); let left = n, y = 176, last = 0; const row: [string, boolean, number][] = []; for (const l of L) { if (left <= 0) break; row.push([typed(l.s, left), l.head, y]); left -= l.s.length; last = y; y += l.head ? 24 : 21; }
  const up = Math.max(0, last - 400); g.save(); g.beginPath(); g.rect(0, 74, W, H - 100); g.clip(); g.translate(0, -up); g.fillStyle = "#cfd5da"; g.fillRect(118, 92, 566, 900); g.fillStyle = "#fff"; g.fillRect(116, 88, 566, 900); text(g, "MEMORIAL DESCRITIVO", 399, 134, 18, "#1e3a6e", 700, "center"); g.fillStyle = "#2b5fa8"; g.fillRect(176, 146, 446, 2); row.forEach(([s, head, Y], k) => { text(g, s, 178, Y, 14, head ? "#1e3a6e" : "#333", head ? 700 : 400); if (k === row.length - 1 && caret(t)) { g.fillStyle = "#111"; g.fillRect(180 + g.measureText(s).width, Y - 13, 1.6, 17); } }); g.restore();
}
function report(g: G, t: number) {
  chrome(g, "Relatório mensal – documento", "#a4483a"); const go = (t * 0.045) % 2, up = (go < 1 ? go : 2 - go) * 430, k = Math.floor(up / 40) * 40 + Math.min(40, Math.max(0, (up % 40) * 4)); g.save(); g.beginPath(); g.rect(0, 74, W, H - 100); g.clip(); g.translate(0, -k); g.fillStyle = "#fff"; g.fillRect(110, 88, 580, 900); text(g, "RELATÓRIO MENSAL", 150, 134, 20, "#7c2d22", 700); text(g, "Acompanhamento das atividades", 150, 156, 13, "#777"); g.fillStyle = "#a4483a"; g.fillRect(150, 168, 500, 2);
  const para = (y: number, n: number, s: number) => { for (let i = 0; i < n; i++) { let x = 150; const end = i === n - 1 ? 420 : 650; for (let j = 0; x < end - 12; j++) { const w = Math.min(end - x, 18 + seedless(s + i * 17 + j) * 46); g.fillStyle = "#8b9299"; g.fillRect(x, y + i * 17, w, 6); x += w + 6; } } }; text(g, "Resumo", 150, 196, 15, "#333", 700); para(210, 5, 1);
  g.fillStyle = "#f3e4e1"; g.fillRect(150, 312, 500, 22); ["Atividade", "Meta", "Feito", "Situação"].forEach((s, i) => text(g, s, 160 + [0, 230, 310, 390][i]!, 328, 12, "#7c2d22", 700)); [["Atendimentos", "1.200", "1.254", 1], ["Prazo médio (dias)", "5", "4", 1], ["Pendências", "10", "14", 0], ["Satisfação", "90%", "93%", 1]].forEach((r, i) => { const y = 352 + i * 24; g.fillStyle = i % 2 ? "#faf6f5" : "#fff"; g.fillRect(150, y - 16, 500, 24); [0, 230, 310].forEach((x, j) => text(g, String(r[j]), 160 + x, y, 12.5)); g.fillStyle = r[3] ? "#2e9e62" : "#e0a100"; g.beginPath(); g.arc(556, y - 4, 5, 0, 7); g.fill(); text(g, r[3] ? "no prazo" : "atenção", 568, y, 12, "#555"); });
  text(g, "Evolução", 150, 470, 15, "#333", 700); g.strokeStyle = "#dfe3e6"; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(150, 490 + i * 34); g.lineTo(650, 490 + i * 34); g.stroke(); } g.strokeStyle = "#a4483a"; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 12; i++) g.lineTo(160 + i * 43, 610 - i * 7 - seedless(i + 9) * 34); g.stroke(); text(g, "Conclusões", 150, 660, 15, "#333", 700); para(674, 6, 90); para(796, 5, 190); g.restore(); const bar = 100 + (k / 430) * 250; g.fillStyle = "#b8bfc5"; g.beginPath(); g.roundRect(W - 12, bar, 7, 90, 4); g.fill();
}
function drawing(g: G, t: number) {
  chrome(g, "Planta baixa – pavimento tipo", "#3d4a57"); g.save(); g.beginPath(); g.rect(0, 74, W, H - 100); g.clip(); g.fillStyle = "#2a323a"; g.fillRect(0, 74, W, H); const z = 1 + 0.22 * (1 - Math.cos(t * 0.25)); g.translate(400 + Math.sin(t * 0.17) * 60, 272 + Math.sin(t * 0.13) * 30); g.scale(z, z); g.translate(-400, -272);
  g.strokeStyle = "#5d6b78"; g.setLineDash([12, 4, 2, 4]); g.lineWidth = 1; [150, 290, 400, 510, 650].forEach((x, k) => { g.beginPath(); g.moveTo(x, 110); g.lineTo(x, 440); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(x, 101, 10, 0, 7); g.stroke(); text(g, String(k + 1), x, 105, 11, "#c7d2dc", 600, "center"); g.setLineDash([12, 4, 2, 4]); }); g.setLineDash([]);
  g.strokeStyle = "#f4f7fa"; g.lineWidth = 5; g.strokeRect(150, 140, 500, 270); g.lineWidth = 4; const wall = (a: number, b: number, c: number, d: number) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }; wall(290, 140, 290, 235); wall(290, 270, 290, 410); wall(510, 140, 510, 235); wall(510, 270, 510, 410); wall(150, 275, 250, 275); wall(290, 275, 360, 275); wall(395, 275, 510, 275); wall(550, 275, 650, 275); wall(400, 140, 400, 275);
  g.strokeStyle = "#4fc3f7"; g.lineWidth = 1.5; for (const [x, y, a] of [[290, 235, 0], [510, 235, 0], [360, 275, -1.57], [250, 275, -1.57]] as const) { g.beginPath(); g.arc(x, y, 35, a, a + 1.57); g.lineTo(x, y); g.stroke(); } g.strokeStyle = "#81c784"; for (const [x, y, w, h] of [[170, 160, 60, 44], [320, 160, 50, 60], [430, 165, 55, 40], [560, 160, 65, 50], [180, 330, 80, 50], [330, 330, 130, 40], [550, 330, 70, 55]] as const) g.strokeRect(x, y, w, h); [["DORMITÓRIO", 220, 232], ["BANHO", 345, 245], ["COZINHA", 457, 245], ["ESCRITÓRIO", 582, 240], ["SALA", 220, 310], ["ESTAR", 400, 312], ["VARANDA", 585, 312]].forEach(([s, x, y]) => text(g, String(s), Number(x), Number(y), 10.5, "#ffd54f", 600, "center"));
  g.strokeStyle = "#ef9a9a"; g.lineWidth = 1; wall(150, 432, 650, 432); text(g, "12,40", 400, 428, 11, "#ef9a9a", 500, "center"); g.restore(); const X = 400 + Math.sin(t * 0.9) * 170 + Math.sin(t * 2.1) * 30, Y = 270 + Math.cos(t * 0.7) * 95; g.strokeStyle = "#fff"; g.lineWidth = 1; g.beginPath(); g.moveTo(X - 26, Y); g.lineTo(X + 26, Y); g.moveTo(X, Y - 26); g.lineTo(X, Y + 26); g.stroke(); g.strokeRect(X - 4, Y - 4, 8, 8);
}
const VITAL = KINDS, BEATS = [74, 88, 63], VW = 640, VH = 480;
/** Heart: P, QRS and T of one beat, by its share of the time. */
const ecg = (p: number) => { const b = (m: number, w: number, h: number) => h * Math.exp(-(((p - m) / w) ** 2)); return b(0.16, 0.03, 0.13) + b(0.275, 0.008, -0.12) + b(0.3, 0.011, 1) + b(0.327, 0.01, -0.24) + b(0.52, 0.045, 0.26); };
const pulse = (p: number) => { const q = (p + 0.55) % 1; return q < 0.16 ? Math.sin((q / 0.16) * Math.PI * 0.5) : Math.exp(-(q - 0.16) * 3.4) + 0.16 * Math.exp(-(((q - 0.42) / 0.06) ** 2)); };
/** Monitor beside a bed. Nobody in it: waiting, without readings. */
function vital(g: G, t: number, v: number, on: boolean) {
  const hr = BEATS[v]! + (on ? Math.round(Math.sin(t * 0.21 + v) * 2) : 0), sweep = 5, bps = BEATS[v]! / 60, X0 = 14, X1 = 452, rows: [string, string, number, (p: number, s: number) => number, string, string, string][] = [
    ["ECG  II", "#3dfc6b", 1, (p) => ecg(p), "FC", String(hr), "bpm"], ["SpO₂", "#35d6ff", 1, (p) => pulse(p) * 0.8, "SpO₂", String(98 - v + (Math.sin(t * 0.13) > 0.7 ? 1 : 0)), "%"], ["PA", "#ff5a4f", 1, (p) => pulse(p + 0.04) * 0.85, "PA", ["118/76", "126/81", "112/70"][v]!, "mmHg"], ["RESP", "#ffd83d", 0, (_, s) => 0.45 + 0.4 * Math.sin(s * 2 * Math.PI * 0.27), "FR", String(16 + v), "rpm"]];
  g.fillStyle = "#05080b"; g.fillRect(0, 0, VW, VH); g.fillStyle = "#14202b"; g.fillRect(0, 0, VW, 34); text(g, `LEITO ${String(v * 3 + 4).padStart(2, "0")}`, 14, 23, 17, "#dfe9f2", 600); text(g, on ? "ADULTO" : "EM ESPERA", 120, 23, 15, on ? "#8fa6b8" : "#ffd83d", 600); text(g, new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), VW - 14, 23, 17, "#dfe9f2", 500, "right");
  g.strokeStyle = "#0f1b24"; g.lineWidth = 1; g.beginPath(); for (let x = X0; x <= X1; x += 27.4) { g.moveTo(x, 40); g.lineTo(x, 430); } for (let y = 40; y <= 430; y += 26) { g.moveTo(X0, y); g.lineTo(X1, y); } g.stroke();
  rows.forEach(([name, colour, beat, f, label, value, unit], i) => {
    const y = 42 + i * 98, base = y + 82, h = i ? 58 : 66; text(g, name, X0 + 2, y + 13, 13, colour, 600); g.strokeStyle = colour; g.lineWidth = 2.6; g.lineJoin = "round";
    if (!on) { g.globalAlpha = 0.45; g.setLineDash([10, 10]); g.beginPath(); g.moveTo(X0, base - 10); g.lineTo(X1, base - 10); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    else { const now = (t / sweep) % 1, turn = Math.floor(t / sweep); g.beginPath(); let pen = false; for (let k = 0; k <= 438; k += 1.5) { const u = k / 438; if (u > now && u < now + 0.045) { pen = false; continue; } const s = (u <= now ? turn : turn - 1) * sweep + u * sweep, q = base - h * f((((s * bps) % 1) + 1) % 1, s) * (beat ? 1 : 0.9); if (pen) g.lineTo(X0 + k, q); else g.moveTo(X0 + k, q); pen = true; } g.stroke(); const s = turn * sweep + now * sweep; g.fillStyle = "#fff"; g.beginPath(); g.arc(X0 + now * 438, base - h * f((s * bps) % 1, s) * (beat ? 1 : 0.9), 3.4, 0, 7); g.fill(); }
    g.fillStyle = "#0b1218"; g.fillRect(462, y, 166, 92); text(g, label, 472, y + 19, 15, colour, 600); text(g, unit, 620, y + 19, 12, colour, 400, "right"); text(g, on ? value : "– –", 545, y + (i === 2 ? 66 : 74), i === 2 ? 38 : 56, on ? colour : "#5b6b78", 700, "center"); if (on && !i && (t * bps) % 1 > 0.28 && (t * bps) % 1 < 0.45) { g.fillStyle = colour; g.beginPath(); g.arc(512, y + 14, 5, 0, 7); g.fill(); }
  });
  g.fillStyle = "#14202b"; g.fillRect(0, 440, VW, 40); if (on) { text(g, "TEMP", 14, 466, 14, "#c9a6ff", 600); text(g, `${(36.4 + v * 0.2).toFixed(1).replace(".", ",")} °C`, 62, 467, 19, "#c9a6ff", 600); text(g, "Alarmes ativos", VW - 14, 466, 14, "#8fa6b8", 500, "right"); } else text(g, "SEM PACIENTE CONECTADO", VW / 2, 466, 17, "#ffd83d", 600, "center");
}
const DRAW: ((g: G, t: number) => void)[] = [budget, memo, chart, report, plan, drawing, ...BEATS.map((_, v) => (g: G, t: number) => vital(g, t, v, true))], WAIT: ((g: G, t: number) => void)[] = [...DRAW.slice(0, KINDS), ...BEATS.map((_, v) => (g: G, t: number) => vital(g, t, v, false))], size = (k: number): [number, number] => (k < VITAL ? [W, H] : [VW, VH]);

/** Card shown while the programme arrives, or where it cannot be played. */
function card(g: G) {
  const q = g.createLinearGradient(0, 0, 640, 360); q.addColorStop(0, "#e0523d"); q.addColorStop(1, "#f58d3c"); g.fillStyle = q; g.fillRect(0, 0, 640, 360); g.fillStyle = "#ffb71c"; g.beginPath(); g.arc(320, 165, 62, Math.PI, 0); g.fill(); g.strokeStyle = "#ffb71c"; g.lineWidth = 12; g.lineCap = "round"; for (let k = 1; k < 6; k++) { const a = Math.PI + (k * Math.PI) / 6; g.beginPath(); g.moveTo(320 + Math.cos(a) * 80, 165 + Math.sin(a) * 80); g.lineTo(320 + Math.cos(a) * 100, 165 + Math.sin(a) * 100); g.stroke(); } text(g, "TARDE DE SOL", 320, 245, 60, "#fff", 800, "center"); text(g, "JÁ VOLTAMOS", 320, 290, 24, "#fff", 600, "center");
}

/** The same for the children's channel of the homes. */
function cartoon(g: G) {
  const q = g.createLinearGradient(0, 0, 0, 360); q.addColorStop(0, "#ff9fbc"); q.addColorStop(1, "#ffd98a"); g.fillStyle = q; g.fillRect(0, 0, 640, 360); for (const [x, y, r, c] of [[276, 112, 32, "#ff6f91"], [320, 78, 41, "#ffd34d"], [366, 110, 34, "#4cc7e8"]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.lineJoin = "round"; g.textAlign = "center"; g.strokeStyle = "#fff"; g.lineWidth = 14; g.font = `800 74px ${FONT}`; g.strokeText("BOLHINHA", 320, 236); text(g, "BOLHINHA", 320, 236, 74, "#e4633f", 800, "center"); text(g, "hora do desenho!", 320, 288, 30, "#3b2a4a", 700, "center");
}

export interface Lit { /** 4 corners of each screen: x, y, z, u, v */ onde: number[][]; foto: Promise<Blob | null> }
interface Shown { s: Screen; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; c: THREE.Vector3; n: THREE.Vector3; look: number; d: number; seen: number; busy: boolean; /** the one this monitor is for */ bed: Bed | null }
export class Screens {
  readonly root = new THREE.Group();
  private readonly list: Shown[] = []; private readonly still: (THREE.MeshBasicMaterial | undefined)[] = []; private readonly live: ({ m: THREE.MeshBasicMaterial; g: G; t: number; at: number } | undefined)[] = []; private readonly tv: THREE.MeshBasicMaterial;
  private film: HTMLVideoElement | null = null; /** the programme, until its first picture is there */ private reel: THREE.VideoTexture | null = null; private url = ""; private asked = false; private bad = false; private clock = 0; private turn = 0; private frame = 0; private next = 0; private dead = false;
  constructor(world: World, private readonly ground: Ground, private readonly file: PeopleFile, private readonly changed: () => void, /** a house or a flat: cartoons on the televisions */ private readonly home = false) {
    this.tv = this.material(640, 360, home ? cartoon : card).m; const used = new Map<string, number>();
    for (const s of world.screens) {
      const k = this.side(s, world); if (!k) continue; const n = s.n.clone().multiplyScalar(k), c = (k > 0 ? s.a : s.b).clone().addScaledVector(n, 0.005), w = s.w * 0.965, h = s.h * 0.945, geo = new THREE.PlaneGeometry(w, h), uv = geo.getAttribute("uv"), want = 16 / 9, r = w / h, kx = Math.min(1, r / want), ky = Math.min(1, want / r);
      if (s.kind === "tv") for (let i = 0; i < 4; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * kx, 0.5 + (uv.getY(i) - 0.5) * ky); // the picture fills the screen without stretching
      let bed: Bed | null = null, near = 3.6; if (s.kind === "vital") for (const b of world.beds) { const v = B.subVectors(b.p, c).setY(0), l = v.length() + (v.dot(n) < 0 ? 1.2 : 0); if (Math.abs(b.p.y + 1.1 - c.y) < 1.7 && l < near) { near = l; bed = b; } }
      const spot = `${Math.round(c.x / 6)},${Math.round(c.y / 3)},${Math.round(c.z / 6)}`, look = s.kind === "tv" ? 0 : s.kind === "vital" ? VITAL + Math.floor(seedless(c.x * 1.7 + c.z) * 3) : ((used.get(spot) ?? Math.floor(seedless(c.x + c.z * 3.1) * KINDS)) + 1) % KINDS; used.set(spot, look);
      const mesh = new THREE.Mesh(geo, this.tv); mesh.position.copy(c); mesh.lookAt(A.copy(c).add(n)); mesh.visible = false; mesh.userData["noAO"] = true; this.root.add(mesh); this.list.push({ s, mesh, c, n, look, d: 1e9, seen: 0, busy: false, bed });
    }
  }
  /** The side people look at: +1, the one `n` points to; −1, the other. */
  private side(s: Screen, w: World) {
    if (s.lean) return s.lean; if (s.kind === "vital") { let v = 0, best = 3.6; for (const b of w.beds) { B.subVectors(b.p, s.a).setY(0); const l = B.length(); if (l < best && Math.abs(b.p.y + 1.1 - s.a.y) < 1.7) { best = l; v = Math.sign(B.dot(s.n)); } } if (v) return v; } const g = this.ground, room = (k: number) => { const n = V.copy(s.n).multiplyScalar(k), o = A.copy(k > 0 ? s.a : s.b).addScaledVector(n, 0.03); return g.cast(o, n, 6)?.distance ?? 6; }, a = room(1), b = room(-1); if (Math.max(a, b) < 0.3) return 0; // closed in
    if (Math.min(a, b) > (s.kind === "tv" ? 0.6 : 0.35)) { let sum = 0; for (const q of w.seats) { if (q.kind !== "seat" || Math.abs(q.p.y - s.a.y) > 2.2) continue; B.subVectors(q.p, s.a).setY(0); const l = B.length(); if (l < (s.kind === "tv" ? 8 : 1.6) && l > 0.1) sum += (B.dot(s.n) / l) / (0.5 + l); } if (Math.abs(sum) > 0.05) return Math.sign(sum); }
    return a >= b ? 1 : -1;
  }
  private material(w: number, h: number, draw: (g: G) => void) { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true })! /* kept in ordinary memory: it survives a reset of the graphics card */; draw(g); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return { g, m: new THREE.MeshBasicMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }) }; }
  private async load() {
    this.asked = true;
    try {
      const raw = await this.file(this.home ? "desenho.bin" : "tv.bin"); if (this.dead) return; const v = document.createElement("video"); v.muted = v.loop = v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.preload = "auto"; v.src = this.url = URL.createObjectURL(new Blob([raw], { type: "video/mp4" }));
      await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error("video")); setTimeout(() => no(new Error("late")), 60000); }); if (this.dead) return;
      v.currentTime = (Date.now() / 1000) % v.duration; const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; this.reel = t; this.film = v;
    } catch { if (this.dead) return; this.bad = true; setTimeout(() => { this.asked = this.bad = false; }, 60000); } // the card stays, and it is tried again
  }
  /** Returns whether something on a screen in sight changed. `exposure`: screens give their own light, whatever the room is like. */
  tick(dt: number, camera: THREE.Camera, view: THREE.Frustum, exposure: number, hide: boolean, high: boolean, sitting: () => { p: THREE.Vector3 }[], taken: () => Bed[]): boolean {
    this.root.visible = !hide; if (hide) { this.film?.pause(); return false; }
    const eye = camera.position; let news = false; this.clock -= dt;
    if (this.clock <= 0) { // who is near, and who sits in front
      this.clock = 0.25; const at = sitting(), ill = taken();
      for (const x of this.list) {
        x.d = x.c.distanceTo(eye); const tv = x.s.kind === "tv", near = x.d < (high ? 14 : tv ? TV_FAR : PC_FAR); if (x.mesh.visible !== near) { x.mesh.visible = near; news = true; } if (!near) continue;
        if (!tv) { const busy = x.s.kind === "vital" ? !!x.bed && ill.includes(x.bed) : at.some((h) => { B.subVectors(h.p, x.c).setY(0); const l = B.length(); return l < 1.35 && Math.abs(h.p.y - x.c.y) < 1.6 && B.dot(x.n) > l * 0.55; }), m = busy ? this.moving(x.look) : (this.still[x.look] ??= this.material(...size(x.look), (g) => WAIT[x.look]!(g, START)).m); x.busy = busy; if (x.mesh.material !== m) { x.mesh.material = m; news = true; } }
      }
    }
    // In sight: in front of the eyes, seen from its good side and with nothing between.
    const sight = this.list.filter((x) => x.mesh.visible && (x.s.kind === "tv" || (x.busy && x.d < 12)) && B.subVectors(eye, x.c).dot(x.n) > 0.02 && view.containsPoint(x.c)); for (const x of this.list) x.seen -= dt;
    for (let k = 0; k < Math.min(4, sight.length); k++) { const x = sight[this.turn++ % sight.length]!; if (x.seen < 0.6 && this.ground.sees(eye, A.copy(x.c).addScaledVector(x.n, 0.06))) x.seen = 1.6; }
    const lit = 1.25 / Math.max(0.05, exposure); for (const m of [this.tv, ...this.still, ...this.live.map((l) => l?.m)]) if (m && Math.abs(m.color.r - lit) > 0.01) m.color.setScalar(lit);
    const on = sight.some((x) => x.s.kind === "tv" && x.seen > 0); if (!this.asked && this.list.some((x) => x.s.kind === "tv" && x.mesh.visible)) void this.load();
    if (this.film) { const v = this.film; if (on && v.paused && !this.bad) v.play().catch(() => { this.bad = true; setTimeout(() => { this.bad = false; }, 4000); }); else if (!on && !v.paused) v.pause(); const f = Math.floor(v.currentTime * 15); if (on && f !== this.frame && v.readyState > 1 && !v.seeking && !v.paused) { if (this.reel && this.frame) { this.tv.map?.dispose(); this.tv.map = this.reel; this.tv.needsUpdate = true; this.reel = null; } this.frame = f; if (!this.reel) this.tv.map!.needsUpdate = true; news = true; } }
    // One computer picture at a time, a dozen a second between all of them.
    this.next -= dt; const now = new Set(sight.filter((x) => x.s.kind !== "tv" && x.seen > 0).map((x) => x.look)); for (const k of now) this.live[k]!.t += dt;
    if (this.next <= 0 && now.size) { this.next = 0.07; const k = [...now].sort((a, b) => this.live[a]!.at - this.live[b]!.at)[0]!, l = this.live[k]!; l.at = ++this.turn; DRAW[k]!(l.g, l.t); l.m.map!.needsUpdate = true; news = true; }
    return news;
  }
  /** What the screens near a place show now, to go along in a picture: the corners of each, with the part of the image it shows. */
  now(p: THREE.Vector3): Lit[] {
    if (!this.root.visible) return []; this.root.updateMatrixWorld(true); const by = new Map<THREE.MeshBasicMaterial, number[][]>();
    for (const x of this.list) {
      if (x.c.distanceTo(p) > 40) continue; const P = x.mesh.geometry.getAttribute("position"), U = x.mesh.geometry.getAttribute("uv"), l: number[] = []; for (let i = 0; i < 4; i++) { A.fromBufferAttribute(P, i).applyMatrix4(x.mesh.matrixWorld); l.push(...[A.x, A.y, A.z, U.getX(i), U.getY(i)].map((v) => Math.round(v * 1e4) / 1e4)); }
      by.set(x.mesh.material, [...(by.get(x.mesh.material) ?? []), l]);
    }
    return [...by].map(([m, onde]) => { const from = m.map!.image as HTMLCanvasElement | HTMLVideoElement, w = from instanceof HTMLVideoElement ? from.videoWidth : from.width, h = from instanceof HTMLVideoElement ? from.videoHeight : from.height, c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); c.getContext("2d")!.drawImage(from, 0, 0); return { onde, foto: new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88)) }; });
  }
  private moving(k: number) { return (this.live[k] ??= { ...this.material(...size(k), (g) => DRAW[k]!(g, START)), t: START, at: 0 }).m; }
  get tally() { return { home: this.home, vital: this.list.filter((x) => x.s.kind === "vital").length, withBed: this.list.filter((x) => x.bed).length, alive: this.list.filter((x) => x.bed && x.busy).length, tv: this.list.filter((x) => x.s.kind === "tv").length, pc: this.list.filter((x) => x.s.kind === "pc").length, near: this.list.filter((x) => x.mesh.visible).length, busy: this.list.filter((x) => x.mesh.visible && x.busy).length, film: this.film ? this.film.currentTime : this.bad ? "bad" : null }; }
  dispose() { this.dead = true; this.film?.pause(); this.reel?.dispose(); if (this.film) this.film.src = ""; if (this.url) URL.revokeObjectURL(this.url); for (const x of this.list) x.mesh.geometry.dispose(); for (const m of [this.tv, ...this.still, ...this.live.map((l) => l?.m)]) { m?.map?.dispose(); m?.dispose(); } this.root.removeFromParent(); }
}
