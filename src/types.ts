export type Place = { lat: number; lng: number };
export type Point = Place & { t: number; alt: number | null; acc: number | null };
export type Trip = { id: number; start: number; stop: number | null };
export type Photo = { id: number; t: number; uri: string; lat: number | null; lng: number | null; alt: number | null };
export type PinKind = 'meet' | 'food' | 'run' | 'park' | 'warn';
export type Pin = Place & { id: number; t: number; kind: PinKind; note: string };

export type Level = 'easy' | 'blue' | 'red' | 'black' | 'other';
/** One run or lift. `line` holds [lat, lng] pairs. */
export type Way = { name: string; level: Level | 'lift'; area: boolean; line: [number, number][] };
export type Spot = Place & { name: string; kind: 'food' | 'parking' | 'toilets' | 'aid' };
export type SkiMap = Place & { name: string; saved: number; ways: Way[]; spots: Spot[] };
