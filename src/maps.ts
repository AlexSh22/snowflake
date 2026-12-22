import gudauri from '../public/maps/gudauri.json';
import { download } from './osm';
import { RESORTS, slug } from './resorts';
import type { Place, SkiMap } from './types';

const SAVED = 'https://raw.githubusercontent.com/AlexSh22/snowflake/gh-pages/maps/';

/** The copy inside the app, when the saved Gudauri map is older than it. */
export const newer = (m: SkiMap | null) => {
  const inside = gudauri as unknown as SkiMap;
  return m && !m.v && inside.v && m.lat === inside.lat && m.lng === inside.lng ? inside : null;
};

/**
 * The map of a place. Gudauri is inside the app, so it opens without a network. Other major resorts
 * come from copies saved with the site, and anywhere else straight from OpenStreetMap's servers.
 */
export async function getMap(name: string, base: Place): Promise<SkiMap> {
  const known = RESORTS.find((r) => r.lat === base.lat && r.lng === base.lng);
  if (known?.en === 'Gudauri') return gudauri as unknown as SkiMap;
  if (known) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(`${SAVED}${slug(known.en)}.json`, { signal: stop.signal });
      if (r.ok) {
        const m = (await r.json()) as SkiMap;
        if (m.ways?.length) return m;
      }
    } catch {
      // No saved copy within reach: ask OpenStreetMap below.
    } finally {
      clearTimeout(timer);
    }
  }
  return download(name, base);
}
