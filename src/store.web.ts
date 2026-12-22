import type { Photo, Pin, Point, SkiMap, Trip } from './types';

/** Browser storage: everything is kept in memory and copied to IndexedDB after each change. */
type Data = { next: number; trips: Trip[]; photos: Photo[]; pins: Pin[]; map: SkiMap | null; settings?: Record<string, unknown> };
let data: Data = { next: 1, trips: [], photos: [], pins: [], map: null };
const tracks = new Map<number, Point[]>();

let db: IDBDatabase | null = null;
let onError: (message: string) => void = () => {};
export const onSaveError = (f: typeof onError) => { onError = f; };

const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function put(key: string, value: unknown) {
  if (!db) throw new Error('no storage');
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, key);
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error); });
}
export const read = async <T>(key: string) => (db ? wait<T | undefined>(db.transaction('kv').objectStore('kv').get(key)) : undefined);
export const drop = (key: string) => { db?.transaction('kv', 'readwrite').objectStore('kv').delete(key); };

const save = () => { put('data', data).catch((e) => onError(String(e))); };

export async function ready() {
  const open = indexedDB.open('snowflake', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  db = await wait(open);
  data = (await read<Data>('data')) ?? data;
  for (const t of data.trips) tracks.set(t.id, (await read<Point[]>(`track-${t.id}`)) ?? []);
  navigator.storage?.persist?.().catch(() => {});
}

const newest = <T extends { t: number }>(a: T[]) => [...a].sort((x, y) => y.t - x.t);
export const trips = () => [...data.trips].sort((a, b) => b.start - a.start);
export const openTrip = () => trips().find((t) => t.stop == null) ?? null;
export function beginTrip() {
  const id = data.next++;
  data.trips.push({ id, start: Date.now(), stop: null });
  tracks.set(id, []);
  save();
  return id;
}
export function endTrips() {
  data.trips = data.trips.map((t) => (t.stop == null ? { ...t, stop: Date.now() } : t));
  save();
}
export const points = (trip: number) => [...(tracks.get(trip) ?? [])];
export const lastPoint = (trip: number) => tracks.get(trip)?.at(-1) ?? null;
export function addPoints(trip: number, list: Point[]) {
  const all = tracks.get(trip);
  if (!all) return;
  for (const p of list) if (p.t > (all.at(-1)?.t ?? 0)) all.push(p);
  put(`track-${trip}`, all).catch((e) => onError(String(e)));
}
export function deleteTrip(id: number) {
  data.trips = data.trips.filter((t) => t.id !== id);
  tracks.delete(id);
  drop(`track-${id}`);
  save();
}

export const photos = () => newest(data.photos);
export function addPhoto(t: number, uri: string) {
  const id = data.next++;
  data.photos.push({ id, t, uri, lat: null, lng: null, alt: null });
  save();
  return id;
}
export function placePhoto(id: number, p: { lat: number; lng: number; alt: number | null }) {
  data.photos = data.photos.map((x) => (x.id === id ? { ...x, lat: p.lat, lng: p.lng, alt: p.alt } : x));
  save();
}
export function deletePhoto(id: number) { data.photos = data.photos.filter((p) => p.id !== id); save(); }

export const pins = () => newest(data.pins);
export function addPin(p: Omit<Pin, 'id'>) { const id = data.next++; data.pins.push({ ...p, id }); save(); return id; }
export function deletePin(id: number) { data.pins = data.pins.filter((p) => p.id !== id); save(); }

export const skiMap = () => data.map;
export function saveSkiMap(m: SkiMap) { data.map = m; save(); }

export const setting = <T>(key: string, fallback: T): T => (data.settings?.[key] as T | undefined) ?? fallback;
export function saveSetting(key: string, value: unknown) { data.settings = { ...data.settings, [key]: value }; save(); }
