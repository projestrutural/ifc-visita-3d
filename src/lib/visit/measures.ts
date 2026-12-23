// The three measures of IFC Merger's "Medir" tool, with the same texts and colours; here they are born as saved measures.
import * as THREE from "three";
import { newSketchId, type P3, type Sketch } from "../sketch";

export type MeasureMode = "dist" | "planes" | "area";
export const MEASURES: { k: MeasureMode; label: string; hint: string }[] = [
  { k: "dist", label: "Distância", hint: "Clique em dois pontos." },
  { k: "planes", label: "Entre planos", hint: "Clique numa face e depois numa face paralela: a distância é medida na perpendicular." },
  { k: "area", label: "Área e perímetro", hint: "Clique nos cantos do contorno; clique no 1º ponto ou em Concluir para fechar." },
];
export const MEASURE_COLOR: Record<MeasureMode, string> = { dist: "#f59e0b", planes: "#a855f7", area: "#10b981" };
export interface Spot { p: THREE.Vector3; n: THREE.Vector3 | null; /** model under it */ src?: string }
export const f2 = (v: number, d = 3) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const V3 = THREE.Vector3, deg = THREE.MathUtils.radToDeg;

/** Polygon area (any plane, Newell's method) and perimeter, closed. */
export function areaPerimeter(pts: THREE.Vector3[]) {
  const n = new V3(); let per = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); per += a.distanceTo(b); }
  return { area: n.length() / 2, per, normal: n.normalize() };
}

/** Points from the shared origin, three axes. `model` is the owner when every point is on the same one. */
export function measure(mode: MeasureMode, spots: Spot[]): Sketch | null {
  const P = spots.map((s) => s.p); let pts = P, text = "", detail = "", closed = false;
  if (mode === "dist") {
    const [a, b] = P as [THREE.Vector3, THREE.Vector3], d = b.clone().sub(a), L = d.length(); if (L < 0.001) return null;
    const n = spots[0]!.n?.clone() ?? new V3(0, 1, 0); if (n.dot(d) < 0) n.negate();
    const perp = d.dot(n), corner = a.clone().addScaledVector(n, perp), along = b.distanceTo(corner), ang = deg(Math.atan2(along, perp)), slanted = L > 0.005 && along > 0.01 && perp > 0.01 && ang > 1;
    const leg = Math.abs(n.y) > 0.9 ? "vertical" : Math.abs(n.y) < 0.1 ? "horizontal" : "perpendicular";
    text = `${f2(L)} m`; detail = `${slanted ? `Ortogonal à face (${leg}) ${f2(perp)} m · ao longo da face ${f2(along)} m · ângulo ${f2(ang, 1)}° · ` : ""}ΔZ ${f2(d.y)} m · ΔX ${f2(d.x)} · ΔY ${f2(-d.z)} m`;
    if (slanted) { pts = [a, b, corner]; closed = true; }
  } else if (mode === "planes") {
    const [A, B] = spots as [Spot, Spot], nA = A.n ?? new V3(0, 1, 0), nB = B.n ?? nA, ang = deg(Math.acos(Math.min(1, Math.abs(nA.dot(nB))))), s = B.p.clone().sub(A.p).dot(nA), dir = Math.abs(nA.y) > 0.9 ? "vertical" : Math.abs(nA.y) < 0.1 ? "horizontal" : "inclinada";
    if (Math.abs(s) < 0.001) return null; pts = [B.p.clone().addScaledVector(nA, -s), B.p]; text = `${f2(Math.abs(s))} m`;
    detail = `Distância ${dir} entre os planos${ang > 1 ? ` · atenção: faces não paralelas (${f2(ang, 1)}°), medida do 2º ponto ao 1º plano` : ""}`;
  } else {
    if (P.length < 3) return null; const { area, per, normal } = areaPerimeter(P), flat = Math.abs(normal.y) > 0.98 ? "horizontal" : Math.abs(normal.y) < 0.05 ? "vertical" : `inclinada ${f2(deg(Math.acos(Math.abs(normal.y))), 1)}°`;
    text = `${f2(area, 2)} m²`; detail = `Perímetro ${f2(per, 2)} m · ${P.length} pontos · superfície ${flat}`; closed = true;
  }
  const own = new Set(spots.map((s) => s.src)), model = own.size === 1 ? [...own][0] : undefined;
  return { id: newSketchId(), kind: "measure", color: MEASURE_COLOR[mode], points: pts.map((p) => p.toArray() as P3), text, comment: `${MEASURES.find((m) => m.k === mode)!.label}: ${text} — ${detail}`, created: new Date().toISOString(), ...(closed ? { closed: true } : {}), ...(model ? { model } : {}) };
}
