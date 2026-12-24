// Retratos do menu de personagens (people.webp), na ordem de PEOPLE. window.tira(corpo) devolve a imagem; corpo = true mostra a pessoa inteira.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { lookOf, movesOf, SCALE } from "../../src/lib/visit/avatar";
import { PEOPLE } from "../../src/lib/visit/people";
const files = import.meta.glob("../../src/lib/visit/people/*.bin", { query: "?url", import: "default", eager: true }) as Record<string, string>, get = async (n: string) => (await fetch(files[`../../src/lib/visit/people/${n}`]!)).arrayBuffer();
const W = 108, H = 144, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setSize(W * 3, H * 3, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.setClearColor("#d3dde4", 1);
const s = new THREE.Scene(); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.75; const k = new THREE.DirectionalLight(0xfff3e4, 1.9); k.position.set(1.5, 3, 3); s.add(k);
const tira = async (body = false, ids?: string[]) => {
  const l = ids ? PEOPLE.filter((p) => ids.includes(p.id)) : PEOPLE, c = document.createElement("canvas"); c.width = W * l.length; c.height = H; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; const cam = new THREE.PerspectiveCamera(18, W / H, 0.1, 20);
  for (const [i, p] of l.entries()) {
    const look = await lookOf(await get(`${p.id}.bin`)), moves = movesOf(await get(`moves_${p.moves}.bin`), look), { mesh } = look.make(), o = new THREE.Group(); o.scale.setScalar(SCALE); o.add(mesh); s.add(o); const m = new THREE.AnimationMixer(mesh); m.clipAction(moves.get("idle")!.clip).play(); m.setTime(1); o.rotation.y = 0.28;
    if (body) { cam.position.set(0, 0.95, 6.6); cam.lookAt(0, 0.88, 0); } else { cam.position.set(0, 1.55, 2.35); cam.lookAt(0, p.moves === "m" ? 1.52 : 1.47, 0); } r.render(s, cam); g.drawImage(r.domElement, i * W, 0, W, H); s.remove(o); look.dispose();
  }
  return c.toDataURL("image/webp", 0.86);
};
Object.assign(window, { tira });
