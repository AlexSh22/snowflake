import { useEffect, useMemo, useState } from 'react';
import { awards, headline, highlights, type DayPhoto } from '../day';
import * as store from '../store';
import { weather, type Day } from '../weather';
import { dayOf, daySum, useApp } from './app';
import { useFriends } from './trip-cloud';

/** Everything the evening summary shows about one local day, from this phone and from the shared trip. */
export function useDay(day: string | null) {
  const { trips, photos, map } = useApp();
  const { shared, user, group } = useFriends();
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
    const mine: DayPhoto[] = photos.filter((p) => dayOf(p.t) === day).map((p) => ({ key: `m${p.id}`, t: p.t, by: user?.name, mine: true, uri: p.uri, thumb: p.uri, lat: p.lat, lng: p.lng, alt: p.alt }));
    const theirs: DayPhoto[] = (shared?.photos ?? []).filter((p) => dayOf(p.t) === day && !(p.mine && mine.some((m) => m.t === p.t)))
      .map((p) => ({ key: `s${p.id}`, t: p.t, by: p.by, mine: p.mine, uri: p.url, thumb: p.thumb, lat: p.lat, lng: p.lng, alt: p.alt }));
    const all = [...mine, ...theirs].sort((a, b) => a.t - b.t);
    const w = sky[place] as Day | undefined;
    const more = highlights(sum.points, sum.legs);
    const [y, m, d] = day.split('-').map(Number);
    return {
      day, ...sum, ...more, photos: all,
      place: map?.name ?? group?.name ?? 'Snowflake',
      date: `${d}.${m}.${y}`,
      weather: w ? `\u200E${Math.round(w.min)}° / ${Math.round(w.max)}°\u200F, ${w.sky}` : undefined,
      snow: w?.snow ?? null,
      headline: headline({ ...sum, snow: w?.snow, photos: all.length }),
      awards: awards((shared?.days ?? []).filter((x) => x.day === day), all),
      group: group?.name,
    };
  }, [day, trips, photos, map, shared, user, group, sky, place]);
}
export type DayData = NonNullable<ReturnType<typeof useDay>>;
/** The most recent day with a recording or a photo. */
export function useLastDay() {
  const { trips, photos } = useApp();
  const { shared } = useFriends();
  return useMemo(() => {
    const t = Math.max(0, ...trips.map((x) => x.start), ...photos.map((p) => p.t), ...(shared?.photos ?? []).map((p) => p.t));
    return t ? dayOf(t) : null;
  }, [trips, photos, shared]);
}
