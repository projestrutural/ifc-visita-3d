// Position of the sun for a place, a day and a clock time (NOAA equations; good to a few hundredths of a degree).
export interface SunPlace {
  name: string; lat: number; lon: number;
  /** hours from UTC */ tz: number;
  /** yyyy-mm-dd */ date: string;
  /** true north, degrees clockwise from the project's Y axis */ north: number;
}
const R = Math.PI / 180;
/** Altitude above the horizon and azimuth clockwise from true north, in degrees. `hour` is local clock time. */
export function sunAt(p: SunPlace, hour: number): { alt: number; az: number } {
  const [y, m, d] = p.date.split("-").map(Number) as [number, number, number], jd = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5 + (hour - p.tz) / 24, t = (jd - 2451545) / 36525;
  const { dec, eot } = equation(t), ha = ((((hour * 60 + eot + 4 * p.lon - 60 * p.tz) % 1440) + 1440) % 1440) / 4 - 180;
  const s = Math.sin(p.lat * R) * Math.sin(dec) + Math.cos(p.lat * R) * Math.cos(dec) * Math.cos(ha * R), alt = Math.asin(Math.max(-1, Math.min(1, s))) / R;
  const az = Math.atan2(-Math.cos(dec) * Math.sin(ha * R), Math.sin(dec) * Math.cos(p.lat * R) - Math.cos(dec) * Math.sin(p.lat * R) * Math.cos(ha * R)) / R;
  // Bending of light near the horizon.
  const lift = alt > 85 || alt < -1 ? 0 : 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * R) / 60;
  return { alt: alt + lift, az: (az + 360) % 360 };
}
function equation(t: number) {
  const L = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360, M = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * R, e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C = Math.sin(M) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * M) * (0.019993 - 0.000101 * t) + Math.sin(3 * M) * 0.000289, om = (125.04 - 1934.136 * t) * R;
  const lam = (L + C - 0.00569 - 0.00478 * Math.sin(om)) * R, ob = (23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * R, dec = Math.asin(Math.sin(ob) * Math.sin(lam)), v = Math.tan(ob / 2) ** 2, l = L * R;
  const eot = (4 * (v * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * v * Math.sin(M) * Math.cos(2 * l) - 0.5 * v * v * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M))) / R;
  return { dec, eot };
}
/** Clock times of sunrise and sunset; null when the sun does not cross the horizon that day. */
export function daylight(p: SunPlace): { rise: number; set: number } | null {
  let noon = 12, top = -90; for (let h = 0; h < 24; h += 0.25) { const a = sunAt(p, h).alt; if (a > top) { top = a; noon = h; } }
  if (top <= 0) return null;
  const edge = (a: number, b: number) => { if (sunAt(p, b).alt > 0) return null; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (sunAt(p, m).alt > -0.27) a = m; else b = m; } return (a + b) / 2; };
  const rise = edge(noon, noon - 12), set = edge(noon, noon + 12); return rise === null || set === null ? null : { rise, set };
}
/** Unit vector to the sun in scene axes (Y up; the file's Y axis is −Z). */
export function sunVector(p: SunPlace, hour: number): [number, number, number] {
  const { alt, az } = sunAt(p, hour), a = (az + p.north) * R, c = Math.cos(alt * R); return [Math.sin(a) * c, Math.sin(alt * R), -Math.cos(a) * c];
}
/** Direction of true north on the ground, in scene axes. */
export const northVector = (north: number): [number, number] => [Math.sin(north * R), -Math.cos(north * R)];
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** What programs write when nobody set the place: Boston (Revit) and Brasília (Revit in Portuguese). */
const unset = (lat?: number, lon?: number) => lat === undefined || lon === undefined || Math.hypot(lat - 42.36, lon + 71.06) < 0.4 || Math.hypot(lat + 15.8667, lon + 47.9167) < 0.002;
/** One place for models that disagree: the first that somebody really set, architecture before the others. Its north comes along. */
export function placeOf<T extends { lat?: number; lon?: number; north?: number }>(l: { site?: T; arch: boolean }[]): { lat?: number; lon?: number; north?: number } {
  const s = [...l.filter((x) => x.arch), ...l.filter((x) => !x.arch)].flatMap((x) => (x.site ? [x.site] : [])), real = s.find((x) => !unset(x.lat, x.lon));
  return real ? { ...real, north: real.north ?? s.find((x) => x.north)?.north } : { north: s.find((x) => x.north)?.north };
}
