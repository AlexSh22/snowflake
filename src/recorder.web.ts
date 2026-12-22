import * as store from './store.web';
import type { Point } from './types';

export type StartResult = 'ok' | 'denied' | 'approximate' | 'gps-off';

let watch: number | null = null;
let lock: { release(): Promise<void> } | null = null;
const options: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 };
const toPoint = (g: GeolocationPosition): Point => ({
  t: Math.round(g.timestamp), lat: g.coords.latitude, lng: g.coords.longitude, alt: g.coords.altitude, acc: g.coords.accuracy,
});
const now = () =>
  new Promise<Point | StartResult>((ok) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition((g) => ok(toPoint(g)), (e) => ok(e.code === 1 ? 'denied' : 'gps-off'), options)
      : ok('gps-off'));

// A browser records only while its page is on screen, so the screen is kept on.
async function keepAwake() {
  try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (watch != null && document.visibilityState === 'visible') keepAwake(); });

export async function start(): Promise<StartResult> {
  const first = await now();
  if (typeof first === 'string') return first;
  store.endTrips();
  const trip = store.beginTrip();
  store.addPoints(trip, [first]);
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition((g) => store.addPoints(trip, [toPoint(g)]), () => {}, options);
  keepAwake();
  return 'ok';
}
export async function stop() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null;
  lock?.release().catch(() => {});
  lock = null;
  store.endTrips();
}
export const interrupted = async () => !!store.openTrip() && watch == null;
export async function here(): Promise<Point | null> {
  const p = await now();
  return typeof p === 'string' ? null : p;
}
export async function follow(onPoint: (p: Point) => void): Promise<{ result: StartResult; stop: () => void }> {
  const first = await now();
  if (typeof first === 'string') return { result: first, stop: () => {} };
  onPoint(first);
  const id = navigator.geolocation.watchPosition((g) => onPoint(toPoint(g)), () => {}, options);
  return { result: 'ok', stop: () => navigator.geolocation.clearWatch(id) };
}
