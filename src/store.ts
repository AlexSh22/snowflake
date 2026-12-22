import * as SQLite from 'expo-sqlite';
import type { Photo, Pin, Point, SkiMap, Trip } from './types';

const db = SQLite.openDatabaseSync('snowflake.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS trips (id INTEGER PRIMARY KEY, start INTEGER NOT NULL, stop INTEGER);
  CREATE TABLE IF NOT EXISTS points (trip INTEGER NOT NULL, t INTEGER NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, alt REAL, acc REAL, PRIMARY KEY (trip, t)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, uri TEXT NOT NULL, lat REAL, lng REAL, alt REAL);
  CREATE TABLE IF NOT EXISTS pins (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL);
  CREATE TABLE IF NOT EXISTS maps (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, json TEXT NOT NULL);
`);

/** The web version loads its data first; here it is ready at once. */
export const ready = () => Promise.resolve();

export const trips = () => db.getAllSync<Trip>('SELECT * FROM trips ORDER BY start DESC');
export const openTrip = () => db.getFirstSync<Trip>('SELECT * FROM trips WHERE stop IS NULL ORDER BY start DESC LIMIT 1');
export const beginTrip = () => db.runSync('INSERT INTO trips (start) VALUES (?)', Date.now()).lastInsertRowId;
export const endTrips = () => db.runSync('UPDATE trips SET stop = ? WHERE stop IS NULL', Date.now());
export const points = (trip: number) =>
  db.getAllSync<Point>('SELECT t, lat, lng, alt, acc FROM points WHERE trip = ? ORDER BY t', trip);
export const lastPoint = (trip: number) =>
  db.getFirstSync<Point>('SELECT t, lat, lng, alt, acc FROM points WHERE trip = ? ORDER BY t DESC LIMIT 1', trip);

export function addPoints(trip: number, list: Point[]) {
  db.withTransactionSync(() => {
    for (const p of list)
      db.runSync('INSERT OR IGNORE INTO points (trip, t, lat, lng, alt, acc) VALUES (?, ?, ?, ?, ?, ?)', trip, p.t, p.lat, p.lng, p.alt, p.acc);
  });
}
export function deleteTrip(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM points WHERE trip = ?', id);
    db.runSync('DELETE FROM trips WHERE id = ?', id);
  });
}

export const photos = () => db.getAllSync<Photo>('SELECT * FROM photos ORDER BY t DESC');
export const addPhoto = (t: number, uri: string) => db.runSync('INSERT INTO photos (t, uri) VALUES (?, ?)', t, uri).lastInsertRowId;
export const placePhoto = (id: number, p: { lat: number; lng: number; alt: number | null }) =>
  db.runSync('UPDATE photos SET lat = ?, lng = ?, alt = ? WHERE id = ?', p.lat, p.lng, p.alt, id);
export const deletePhoto = (id: number) => db.runSync('DELETE FROM photos WHERE id = ?', id);

export const pins = () => db.getAllSync<Pin>('SELECT * FROM pins ORDER BY t DESC');
export const addPin = (p: Omit<Pin, 'id'>) =>
  db.runSync('INSERT INTO pins (t, kind, note, lat, lng) VALUES (?, ?, ?, ?, ?)', p.t, p.kind, p.note, p.lat, p.lng).lastInsertRowId;
export const deletePin = (id: number) => db.runSync('DELETE FROM pins WHERE id = ?', id);

export function skiMap(): SkiMap | null {
  const r = db.getFirstSync<{ json: string }>('SELECT json FROM maps WHERE id = 1');
  return r ? JSON.parse(r.json) : null;
}
export const saveSkiMap = (m: SkiMap) => db.runSync('INSERT OR REPLACE INTO maps (id, json) VALUES (1, ?)', JSON.stringify(m));

/** Small saved values, such as the packing list and the ski patrol's number. */
export function setting<T>(key: string, fallback: T): T {
  const r = db.getFirstSync<{ json: string }>('SELECT json FROM settings WHERE key = ?', key);
  return r ? JSON.parse(r.json) : fallback;
}
export const saveSetting = (key: string, value: unknown) =>
  db.runSync('INSERT OR REPLACE INTO settings (key, json) VALUES (?, ?)', key, JSON.stringify(value));
