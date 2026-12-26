import { useEffect, useMemo, useState } from 'react';
import { awards, highlights, type DayPhoto } from '../day';
import { compare, phrase, phrases, type Mood } from '../phrases';
import * as store from '../store';
import { weather, type Day } from '../weather';
import { dayOf, daySum, useApp } from './app';
import { useFriends } from './trip-cloud';

/** All photos on this phone and in the shared album, oldest first, each once. */
export function usePhotos(): DayPhoto[] {
  const { photos } = useApp();
  const { shared, user } = useFriends();
  return useMemo(() => {
    const mine: DayPhoto[] = photos.map((p) => ({ key: `m${p.id}`, t: p.t, by: user?.name, mine: true, uri: p.uri, thumb: p.uri, lat: p.lat, lng: p.lng, alt: p.alt }));
    const have = new Set(mine.map((m) => m.t));
    const theirs: DayPhoto[] = (shared?.photos ?? []).filter((p) => !(p.mine && have.has(p.t)))
      .map((p) => ({ key: `s${p.id}`, t: p.t, by: p.by, mine: p.mine, uri: p.url, thumb: p.thumb, lat: p.lat, lng: p.lng, alt: p.alt }));
    return [...mine, ...theirs].sort((a, b) => a.t - b.t);
  }, [photos, shared, user]);
}
/** The days that have something to show, newest first. */
export function useDays(): string[] {
  const { trips } = useApp();
  const all = usePhotos();
  return useMemo(() => [...new Set([...trips.map((x) => dayOf(x.start)), ...all.map((p) => dayOf(p.t))])].sort().reverse(), [trips, all]);
}
export const shortDay = (d: string) => (d === dayOf(Date.now()) ? 'היום' : `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`);

/** Everything the evening summary shows about one local day, from this phone and from the shared trip. */
export function useDay(day: string | null) {
  const { trips, map } = useApp();
  const { shared, group } = useFriends();
  const every = usePhotos();
  const place = map ? `${day} ${map.saved}` : '';
  const [sky, setSky] = useState<Record<string, Day>>(() => store.setting('sky', {}));
  // Kept for each day, so that it can also be shown later and without a connection.
  useEffect(() => {
    if (!day || !map || sky[place]) return;
    let on = true;
    weather(map, day).then((x) => {
      const d = x.days.find((y) => y.date === day);
      if (!d || !on) return;
      const next = { ...store.setting<Record<string, Day>>('sky', {}), [place]: d };
      store.saveSetting('sky', next);
      setSky(next);
    }).catch((e) => console.warn('weather of the day:', e));
    return () => { on = false; };
  }, [place]);
  return useMemo(() => {
    if (!day) return null;
    const sum = daySum(trips, day, map) ?? { points: [], legs: [], km: 0, down: 0, runs: 0 };
    const all = every.filter((p) => dayOf(p.t) === day);
    const w = sky[place] as Day | undefined;
    const more = highlights(sum.points, sum.legs);
    const board = (shared?.days ?? []).filter((x) => x.day === day);
    const mood: Mood = { ...sum, ...more, photos: all.length, snow: w?.snow, cold: w?.min, friends: new Set([...board, ...all].map((x) => x.by).filter(Boolean)).size };
    const [y, m, d] = day.split('-').map(Number);
    return {
      day, ...sum, ...more, photos: all,
      place: map?.name ?? group?.name ?? 'Snowflake',
      date: `${d}.${m}.${y}`,
      weather: w ? `${w.sky}, \u2066${Math.round(w.min)}° / ${Math.round(w.max)}°\u2069` : undefined,
      snow: w?.snow ?? null,
      headline: phrase(mood, day),
      phrases: phrases(mood),
      towers: compare(sum.down),
      awards: awards(board, all),
      group: group?.name,
    };
  }, [day, trips, every, map, shared, group, sky, place]);
}
export type DayData = NonNullable<ReturnType<typeof useDay>>;
/** The most recent day with a recording or a photo. */
export const useLastDay = () => useDays()[0] ?? null;

/** The same numbers for several days together, for a picture made of photos from all of them. */
export function useSpan(from: string, to: string) {
  const { trips, map } = useApp();
  return useMemo(() => {
    const days = [...new Set(trips.map((x) => dayOf(x.start)))].filter((d) => d >= from && d <= to).sort();
    const sums = days.map((d) => daySum(trips, d, map)).filter((x) => x != null);
    const add = (f: (x: (typeof sums)[number]) => number) => sums.reduce((n, x) => n + f(x), 0);
    const points = sums.flatMap((x) => x.points), parts = sums.flatMap((x) => x.legs);
    const [y1, m1, d1] = from.split('-').map(Number), [y2, m2, d2] = to.split('-').map(Number);
    const date = from === to ? `${d2}.${m2}.${y2}` : `\u200E${y1 !== y2 ? `${d1}.${m1}.${y1}` : m1 !== m2 ? `${d1}.${m1}` : d1} - ${d2}.${m2}.${y2}`;
    return { points, legs: parts, km: add((x) => x.km), down: add((x) => x.down), runs: add((x) => x.runs), top: highlights(points, parts).top, date };
  }, [from, to, trips, map]);
}
