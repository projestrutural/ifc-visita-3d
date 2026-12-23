// Fair-faced concrete: cloudy grey without formwork joints, with tie holes, air bubbles
// and faint runs of water. Worked out pixel by pixel from noise that repeats without seams; nothing is downloaded.
import * as THREE from "three";
import { lasting } from "./finishes";

export const CONCRETE_TILE = 2.44;
const S = 1024;

/** Smooth noise that wraps around, `fx` × `fy` cells over the tile. */
function noise(fx: number, fy: number, rnd: () => number): (x: number, y: number) => number {
  const g = new Float32Array(fx * fy); for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
  return (x, y) => {
    const u = (x / S) * fx, v = (y / S) * fy, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), i0 = i % fx, i1 = (i + 1) % fx, j0 = (j % fy) * fx, j1 = ((j + 1) % fy) * fx;
    const t = g[j0 + i0]! + (g[j0 + i1]! - g[j0 + i0]!) * p, w = g[j1 + i0]! + (g[j1 + i1]! - g[j1 + i0]!) * p; return t + (w - t) * q;
  };
}

export function concreteMaps(): { map: THREE.Texture; bump: THREE.Texture } {
  let seed = 90210; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const tone = new Float32Array(S * S), high = new Float32Array(S * S);
  const cloud = [noise(3, 2, rnd), noise(6, 5, rnd), noise(13, 11, rnd), noise(29, 27, rnd)], amp = [0.026, 0.03, 0.024, 0.016];
  const runs = noise(70, 3, rnd), wet = noise(5, 4, rnd), grain = noise(256, 256, rnd), sand = noise(512, 512, rnd), warp = noise(9, 9, rnd);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = y * S + x, wx = (x + warp(x, y) * 26 + S) % S; let t = 0;
    for (let i = 0; i < 4; i++) t += cloud[i]!(wx, y) * amp[i]!;
    t += runs(wx, y) * 0.014 * Math.max(0, 0.4 + wet(x, y)); // water runs, stronger in some patches
    const f = grain(x, y) * 0.6 + sand(x, y) * 0.6; t += f * 0.022;
    tone[k] = t; high[k] = f * 0.09 + cloud[3]!(x, y) * 0.05;
  }
  const pit = (cx: number, cy: number, r: number, dark: number, deep: number) => {
    const R = Math.ceil(r + 1.5); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const c = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(i, j * (0.85 + (cx % 7) * 0.05)))); if (!c) continue; const k = ((Math.round(cy) + j + S) % S) * S + ((Math.round(cx) + i + S) % S); tone[k]! -= dark * c * (j < 0 ? 1.15 : 0.7); high[k]! -= deep * c; }
  };
  const crowd = noise(7, 6, rnd); // bubbles gather in patches
  for (let i = 0; i < 5200; i++) { const x = rnd() * S, y = rnd() * S; if (crowd(x, y) < rnd() * 1.5 - 0.75) continue; const b = rnd() ** 5; pit(x, y, 0.35 + b * 2.7, 0.07 + b * 0.13, 0.25 + b * 0.6); }
  for (const x of [0.12, 0.38, 0.62, 0.88]) for (const y of [0.17, 0.5, 0.83]) { const cx = x * S, cy = y * S; for (let r = 11; r > 5; r--) pit(cx, cy, r, 0.004, 0); pit(cx, cy, 4.6, 0.2, 1); } // tie holes, 2.5 cm
  const make = (px: (k: number) => [number, number, number], srgb: boolean) => {
    const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true })!, im = g.createImageData(S, S);
    for (let k = 0; k < S * S; k++) { const [r, q, b] = px(k); im.data[k * 4] = r; im.data[k * 4 + 1] = q; im.data[k * 4 + 2] = b; im.data[k * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); const t = lasting(g); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / CONCRETE_TILE, 1 / CONCRETE_TILE); return t;
  };
  return { map: make((k) => { const l = 0.525 + tone[k]! * 1.1; return [l * 251, l * 255, l * 254]; }, true), bump: make((k) => { const h = 175 + high[k]! * 95; return [h, h, h]; }, false) };
}
