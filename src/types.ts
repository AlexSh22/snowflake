export type Place = { lat: number; lng: number };
export type Point = Place & { t: number; alt: number | null; acc: number | null };
export type Trip = { id: number; start: number; stop: number | null };
export type Photo = { id: number; t: number; uri: string; lat: number | null; lng: number | null; alt: number | null };
export type PinKind = 'meet' | 'food' | 'run' | 'park' | 'warn';
export type Pin = Place & { id: number; t: number; kind: PinKind; note: string };

export type Level = 'easy' | 'blue' | 'red' | 'black' | 'other';
/** One run or lift. `line` holds [lat, lng] pairs. */
export type Way = { name: string; level: Level | 'lift'; area: boolean; line: [number, number][] };
export type SpotInfo = { /** What kind of place exactly, when there are several. */ type?: 'restaurant' | 'cafe' | 'bar' | 'hut' | 'fast'; /** The name on the sign, when `name` is a translation. */ local?: string; cuisine?: string; hours?: string; phone?: string; web?: string; about?: string };
export type Spot = Place & SpotInfo & { name: string; kind: 'food' | 'parking' | 'toilets' | 'aid' };
/** `v` 2 has details of the places; maps without it are older. */
export type SkiMap = Place & { v?: 2; name: string; saved: number; ways: Way[]; spots: Spot[] };
