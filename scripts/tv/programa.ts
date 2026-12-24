// O programa de tarde que passa nos televisores do tour: um cenário 3D com os personagens do próprio tour, sem marcas nem pessoas reais.
// Gera quadro a quadro: window.quadro(t) desenha o instante t (segundos). O script gerar.cjs monta o vídeo.
import * as THREE from "three";
import { lookOf, movesOf, SCALE } from "../../src/lib/visit/avatar";
const files = import.meta.glob("../../src/lib/visit/people/*.bin", { query: "?url", import: "default", eager: true }) as Record<string, string>;
const get = async (n: string) => (await fetch(files[`../../src/lib/visit/people/${n}`]!)).arrayBuffer();
const W = 640, H = 360, out = (document.getElementById("out") as HTMLCanvasElement).getContext("2d")!;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(960, 540, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 60);
const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }), glow = (color: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
const put = (s: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = shadow; o.receiveShadow = true; s.add(o); return o; };
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), cyl = (a: number, b: number, h: number) => new THREE.CylinderGeometry(a, b, h, 40);
const paint = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = "'Poppins','Montserrat','Liberation Sans',Arial,sans-serif";
const logo = (g: CanvasRenderingContext2D, x: number, y: number, s: number, light = true) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = "#ffb71c"; g.beginPath(); g.arc(0, 0, 30, Math.PI, 0); g.fill(); g.strokeStyle = "#ffb71c"; g.lineWidth = 6; g.lineCap = "round"; for (let k = 1; k < 6; k++) { const a = Math.PI + (k * Math.PI) / 6; g.beginPath(); g.moveTo(Math.cos(a) * 39, Math.sin(a) * 39); g.lineTo(Math.cos(a) * 49, Math.sin(a) * 49); g.stroke(); } g.textAlign = "center"; g.fillStyle = light ? "#fff" : "#b8322a"; g.font = `800 36px ${FONT}`; g.fillText("TARDE DE SOL", 0, 40); g.font = `600 15px ${FONT}`; g.fillText("SUA COMPANHIA", 0, 61); g.restore(); };

function lights(s: THREE.Scene, warm = 1) {
  s.add(new THREE.HemisphereLight(0xfff4e6, 0xb08a74, 1.5)); const k = new THREE.DirectionalLight(0xfff1df, 2.4 * warm); k.position.set(3.5, 6, 6); k.castShadow = true; k.shadow.mapSize.setScalar(2048); Object.assign(k.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 25 }); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.02; k.shadow.radius = 5; s.add(k);
  const f = new THREE.DirectionalLight(0xdfe9ff, 0.9); f.position.set(-5, 4, 4); s.add(f); const b = new THREE.DirectionalLight(0xffd9b0, 1.3); b.position.set(-2, 5, -5); s.add(b);
}
function studio(kitchen: boolean) {
  const s = new THREE.Scene(); s.background = new THREE.Color("#e9c9a8"); lights(s);
  put(s, new THREE.CircleGeometry(14, 64).rotateX(-Math.PI / 2), mat("#d8b48c", { roughness: 0.35 }), 0, 0, 0);
  put(s, new THREE.CylinderGeometry(3.6, 3.7, 0.06, 64), mat("#f5e8d6", { roughness: 0.4 }), 0, 0.0, 0.2);
  // painel de fundo: ripas, faixas coloridas e a tela com o nome do programa
  const colours = ["#f08a4b", "#f3a45e", "#e9684a", "#f6bd6b"];
  for (let k = -14; k <= 14; k++) { const a = k * 0.085, R = 6.2; put(s, box(0.44, 4.2, 0.12), mat(colours[(k + 28) % 4]!), Math.sin(a) * R, 2.1, 3 - Math.cos(a) * R, -a); if (k % 4 === 0) put(s, box(0.05, 4.2, 0.05), glow("#ffe9b8", 1.1), Math.sin(a) * (R - 0.12) + 0.2, 2.1, 3 - Math.cos(a) * (R - 0.12), -a, false); }
  const face = paint(1024, 560, (g) => { const q = g.createLinearGradient(0, 0, 1024, 560); q.addColorStop(0, "#e0523d"); q.addColorStop(1, "#f58d3c"); g.fillStyle = q; g.fillRect(0, 0, 1024, 560); g.globalAlpha = 0.16; g.fillStyle = "#fff"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(900 - k * 30, 620, 160 + k * 90, 0, 7); g.lineWidth = 22; g.strokeStyle = "#fff"; g.stroke(); } g.globalAlpha = 1; logo(g, 512, 285, 3.1); });
  if (!kitchen) { put(s, box(2.75, 1.55, 0.08), mat("#5b3324"), 0, 2.05, -2.98); put(s, new THREE.PlaneGeometry(2.6, 1.42), new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), 0, 2.05, -2.93, 0, false); }
  const plant = (x: number, z: number, k = 1) => { put(s, cyl(0.2 * k, 0.15 * k, 0.4 * k), mat("#f7f1e8"), x, 0.2 * k, z); for (let i = 0; i < 26; i++) { const g = new THREE.SphereGeometry(0.5, 10, 6).scale(0.13, 0.03, 1).translate(0, 0, 0.42), l = put(s, g, mat(i % 3 ? "#3f8a4d" : "#57a55c"), x, 0.45 * k, z); l.scale.setScalar(k); l.rotation.set(-0.35 - (i % 5) * 0.24, i * 2.4, 0, "YXZ"); } };
  plant(-2.9, -1.6, 1.25); plant(2.95, -1.7, 1.25);
  return s;
}
function sofa(s: THREE.Object3D, x: number, z: number, ry: number, w: number, colour: string) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; const m = mat(colour, { roughness: 0.9 }); put(g, box(w, 0.3, 0.72), m, 0, 0.27, 0); put(g, box(w - 0.3, 0.1, 0.62), mat(colour, { roughness: 1 }), 0, 0.43, 0.04); put(g, box(w, 0.55, 0.16), m, 0, 0.62, -0.32); for (const k of [-1, 1]) put(g, box(0.16, 0.5, 0.72), m, k * (w / 2), 0.38, 0); for (const k of [-1, 1]) put(g, cyl(0.02, 0.02, 0.13), mat("#7a5230"), k * (w / 2 - 0.1), 0.065, 0.25); s.add(g); }

interface P { root: THREE.Group; mixer: THREE.AnimationMixer; acts: Map<string, THREE.AnimationAction> }
const looks = new Map<string, Awaited<ReturnType<typeof lookOf>> & { moves: ReturnType<typeof movesOf> }>();
async function person(id: string, g: "m" | "f"): Promise<P> {
  let l = looks.get(id); if (!l) { const [b, m, n] = await Promise.all([get(`${id}.bin`), get(`moves_${g}.bin`), get(`npc_${g}.bin`)]), k = await lookOf(b); l = { ...k, moves: new Map([...movesOf(m, k), ...movesOf(n, k)]) }; looks.set(id, l); }
  const { mesh } = l.make(), root = new THREE.Group(), sc = new THREE.Group(); mesh.castShadow = true; sc.rotation.y = Math.PI; sc.scale.setScalar(SCALE); sc.add(mesh); root.add(sc); const mixer = new THREE.AnimationMixer(mesh), acts = new Map<string, THREE.AnimationAction>();
  for (const [k, c] of l.moves) acts.set(k, mixer.clipAction(c.clip)); return { root, mixer, acts };
}
/** yaw: 0 = de frente para a câmera (+z) */
const pose = (p: P, x: number, y: number, z: number, yaw: number, clip: string, t: number) => { p.root.position.set(x, y, z); p.root.rotation.y = Math.PI + yaw; for (const [k, a] of p.acts) if (k !== clip) a.stop(); const a = p.acts.get(clip)!; a.play(); a.setEffectiveWeight(1); const d = a.getClip().duration; p.mixer.setTime(((t % d) + d) % d); };

const A = studio(false), B = studio(false), C = studio(true), D = new THREE.Scene();
sofa(B, -0.75, -0.7, 0.22, 1.9, "#2f8f8b"); sofa(B, 1.25, -0.45, -0.5, 0.95, "#f2c14b");
put(B, cyl(0.42, 0.42, 0.04), mat("#fbf7f0", { roughness: 0.3 }), 0.2, 0.4, 0.45); put(B, cyl(0.04, 0.04, 0.4), mat("#8a6240"), 0.2, 0.2, 0.45); put(B, cyl(0.045, 0.06, 0.16), mat("#3aa0a8"), 0.3, 0.5, 0.4); for (let k = 0; k < 9; k++) put(B, new THREE.SphereGeometry(0.04, 12, 8), mat(["#e8505b", "#ffd166", "#ffffff"][k % 3]!), 0.3 + Math.cos(k * 2.4) * 0.07, 0.63 + (k % 3) * 0.035, 0.4 + Math.sin(k * 2.4) * 0.07); for (const k of [-0.02, 0.17]) put(B, cyl(0.04, 0.03, 0.09), mat("#ffffff"), k, 0.465, 0.6);
{ // cozinha
  for (const x of [-1.9, 0, 1.9]) { put(C, box(1.8, 0.9, 0.42), mat("#fbf4ea"), x, 0.45, -2.75); put(C, box(1.86, 0.05, 0.5), mat("#8a5a37"), x, 0.92, -2.72); }
  for (const y of [1.55, 2.05]) put(C, box(3.6, 0.05, 0.3), mat("#8a5a37"), 0, y, -2.85); const jar = ["#e8505b", "#ffd166", "#2f8f8b", "#fbf7f0", "#f08a4b"]; for (let k = 0; k < 12; k++) put(C, cyl(0.08, 0.08, 0.16 + (k % 3) * 0.06), mat(jar[k % 5]!, { roughness: 0.3 }), -1.6 + k * 0.29, 1.67 + (k % 3) * 0.03, -2.83); for (let k = 0; k < 9; k++) put(C, k % 2 ? cyl(0.11, 0.06, 0.12) : box(0.05, 0.28, 0.22), mat(jar[(k + 2) % 5]!), -1.5 + k * 0.37, k % 2 ? 2.14 : 2.21, -2.83);
  put(C, box(2.9, 0.86, 0.7), mat("#2f8f8b"), 0, 0.43, 0.35); put(C, box(3.05, 0.06, 0.85), mat("#fffaf2", { roughness: 0.25 }), 0, 0.89, 0.35);
  put(C, cyl(0.17, 0.12, 0.13), mat("#fbf7f0", { roughness: 0.3 }), -0.55, 0.985, 0.4); put(C, cyl(0.15, 0.15, 0.03), mat("#f7dfa2"), -0.55, 1.045, 0.4);
  const cake = new THREE.TorusGeometry(0.15, 0.085, 18, 40).rotateX(Math.PI / 2).scale(1, 1.15, 1); put(C, cyl(0.29, 0.29, 0.02), mat("#ffffff"), 0.35, 0.94, 0.5); put(C, cake, mat("#d9962f", { roughness: 0.85 }), 0.35, 1.03, 0.5); put(C, new THREE.TorusGeometry(0.15, 0.06, 14, 40).rotateX(Math.PI / 2).scale(1, 0.6, 1), mat("#a62a2a", { roughness: 0.25 }), 0.35, 1.09, 0.5);
  for (let k = 0; k < 4; k++) put(C, new THREE.SphereGeometry(0.055, 16, 12), mat("#f3a13b"), 0.95 + (k % 2) * 0.1, 0.975, 0.4 + (k >> 1) * 0.1); put(C, cyl(0.05, 0.05, 0.22), mat("#ffffff", { roughness: 0.3 }), -1.0, 1.03, 0.3); put(C, cyl(0.045, 0.06, 0.2), mat("#ffd166"), -1.18, 1.02, 0.45);
}
{ // previsão do tempo
  D.background = new THREE.Color("#0c4f86"); lights(D, 0.9);
  const map = paint(1280, 720, (g) => {
    const q = g.createLinearGradient(0, 0, 0, 720); q.addColorStop(0, "#1c86c9"); q.addColorStop(1, "#0b3f70"); g.fillStyle = q; g.fillRect(0, 0, 1280, 720); g.fillStyle = "rgba(255,255,255,.07)"; for (let k = 0; k < 9; k++) g.fillRect(k * 160, 0, 80, 720);
    g.fillStyle = "#fff"; g.font = `800 50px ${FONT}`; g.fillText("PREVISÃO DO TEMPO", 72, 108); g.font = `500 28px ${FONT}`; g.fillStyle = "#cfe8fb"; g.fillText("Amanhã nas capitais", 72, 148);
    const l: [string, string, string, number][] = [["São Paulo", "19°", "28°", 1], ["Rio de Janeiro", "22°", "33°", 0], ["Belo Horizonte", "18°", "29°", 1], ["Salvador", "24°", "31°", 0], ["Porto Alegre", "17°", "25°", 2], ["Brasília", "18°", "28°", 2]];
    l.forEach(([c, a, b, k], i) => { const x = 72, y = 180 + i * 86; g.fillStyle = "rgba(255,255,255,.14)"; g.beginPath(); g.roundRect(x, y, 700, 74, 14); g.fill(); const X = x + 52, Y = y + 37; if (k < 2) { g.fillStyle = "#ffcf33"; g.beginPath(); g.arc(X - (k ? 8 : 0), Y - (k ? 6 : 0), 20, 0, 7); g.fill(); } if (k) { g.fillStyle = "#fff"; for (const [u, v, s] of [[-12, 8, 13], [4, 2, 17], [18, 9, 12]] as const) { g.beginPath(); g.arc(X + u, Y + v, s, 0, 7); g.fill(); } } if (k === 2) { g.strokeStyle = "#8fd0ff"; g.lineWidth = 4; for (const u of [-10, 4, 18]) { g.beginPath(); g.moveTo(X + u, Y + 22); g.lineTo(X + u - 5, Y + 34); g.stroke(); } } g.fillStyle = "#fff"; g.font = `600 34px ${FONT}`; g.fillText(c, x + 110, y + 49); g.font = `700 36px ${FONT}`; g.fillStyle = "#9fd6ff"; g.fillText(a, x + 500, y + 50); g.fillStyle = "#ffd65c"; g.fillText(b, x + 600, y + 50); });
  });
  put(D, new THREE.PlaneGeometry(5.2, 2.925), new THREE.MeshBasicMaterial({ map, toneMapped: false }), 0, 1.4, -1.1, 0, false); put(D, new THREE.CircleGeometry(8, 40).rotateX(-Math.PI / 2), mat("#0d3d66", { roughness: 0.3 }), 0, 0, 0);
}
const [ana, leo, bia, caio, dora, rui] = await Promise.all([person("casual_f2", "f"), person("terno_m", "m"), person("casual_f1", "f"), person("casual_m3", "m"), person("casual_f3", "f"), person("casual_m1", "m")]);
const at = (p: [number, number, number], q: [number, number, number], fov: number) => { cam.position.set(...p); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(...q); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k, ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
function third(t: number, from: number, to: number, a: string, b: string) { // tarja
  const k = ease((t - from) / 0.45) * ease((to - t) / 0.35); if (k <= 0) return; out.save(); out.beginPath(); out.rect(0, 285, 28 + 440 * k, 60); out.clip(); out.fillStyle = "#d9412f"; out.fillRect(28, 290, 430, 30); out.fillStyle = "rgba(255,255,255,.95)"; out.fillRect(28, 320, 430, 22); out.fillStyle = "#ffb71c"; out.fillRect(28, 290, 7, 52); out.fillStyle = "#fff"; out.font = `700 19px ${FONT}`; out.fillText(a, 45, 312); out.fillStyle = "#5a2a1d"; out.font = `500 13.5px ${FONT}`; out.fillText(b, 45, 336); out.restore();
}
export const DURA = 32;
function quadro(t: number) {
  let s: THREE.Scene;
  if (t < 9) { s = A; s.add(ana.root, leo.root); pose(ana, -0.42, 0.03, 0.3, 0.32, t < 5 ? "talk" : "listen", t + 1); pose(leo, 0.45, 0.03, 0.25, -0.35, t < 5 ? "listen" : "talk", t + 2); if (t < 5) at([mix(-1.1, 0.5, ease(t / 5)), 1.55, 5.2], [0.05, 1.12, 0], mix(27, 24, t / 5)); else at([-0.5, 1.5, 3.3], [0.32, 1.42, 0.2], 21); }
  else if (t < 19) { s = B; s.add(bia.root, caio.root, dora.root); const q = t - 9; pose(bia, -1.12, 0, -0.62, 0.42, "sittalk", q + 3); pose(caio, -0.38, 0, -0.78, 0.36, "sit", q + 6); pose(dora, 1.25, 0, -0.42, -0.62, q < 6 ? "sit" : "sittalk", q); if (q < 3.5) at([mix(0.9, 0.2, q / 3.5), 1.45, 4.9], [0.05, 0.85, -0.4], 32); else if (q < 6.6) at([0.9, 1.15, 2.2], [-0.95, 0.98, -0.6], 24); else at([-0.6, 1.15, 2.3], [1.2, 0.98, -0.4], 22); }
  else if (t < 26.5) { s = C; const q = t - 19; s.add(rui.root, ana.root); pose(rui, -0.42, 0, -0.25, 0.15, "wash", q); pose(ana, 0.5, 0, -0.25, -0.3, q < 4 ? "listen" : "talk", q + 4); if (q < 4.4) at([mix(1.0, 0.3, q / 4.4), 1.6, 4.4], [0, 1.2, 0], 27); else at([mix(0.7, 0.5, (q - 4.4) / 3), 1.62, 2.35], [0.3, 1.02, 0.45], 24); }
  else { s = D; const q = t - 26.5; s.add(dora.root); pose(dora, 1.35, 0, 0.1, -0.35, "talk", q + 2); at([0.05, 1.45, 5.1], [0.05, 1.4, 0], 27.5); }
  r.render(s, cam); out.imageSmoothingQuality = "high"; out.drawImage(r.domElement, 0, 0, W, H);
  // passagem rápida entre os quadros do programa
  for (const c of [9, 19, 26.5, DURA, 0]) { const d = t - c; if (Math.abs(d) < 0.4) { const x = (d / 0.4) * (W + 260); out.save(); out.translate(x, 0); out.transform(1, 0, -0.35, 1, 60, 0); for (const [u, w, col] of [[-130, 900, "#e0523d"], [-170, 50, "#ffb71c"], [770, 50, "#ffb71c"]] as const) { out.fillStyle = col; out.fillRect(u, 0, w, H); } out.restore(); } }
  third(t, 0.9, 4.8, "Tarde de Sol", "Informação, receitas e boa conversa"); third(t, 5.4, 8.5, "Hoje no programa", "Dicas para economizar na conta de luz"); third(t, 10, 15, "Bem-estar", "Como organizar a rotina e dormir melhor"); third(t, 20, 25.8, "Receita do dia", "Bolo de fubá com goiabada");
  out.save(); out.shadowColor = "rgba(0,0,0,.5)"; out.shadowBlur = 5; logo(out, 588, 34, 0.42); out.restore(); out.fillStyle = "#d22"; out.beginPath(); out.roundRect(22, 18, 66, 18, 4); out.fill(); out.fillStyle = "#fff"; out.font = `700 11px ${FONT}`; out.fillText("AO VIVO", 31, 31);
}
Object.assign(window, { quadro, DURA, clipes: [...ana.acts.keys()] }); quadro(2);
