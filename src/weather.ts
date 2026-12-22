import type { Place } from './types.ts';

export type Day = { date: string; min: number; max: number; snow: number; gust: number; sky: string };
export type Weather = { at: number; temp: number; wind: number; sky: string; height: number; days: Day[] };

const sky = (c: number) =>
  c === 0 ? 'בהיר' : c <= 2 ? 'מעונן חלקית' : c === 3 ? 'מעונן' : c <= 48 ? 'ערפל' : c <= 57 ? 'טפטוף' : c <= 67 ? 'גשם'
  : c <= 77 ? 'שלג' : c <= 82 ? 'ממטרים' : c <= 86 ? 'ממטרי שלג' : 'סופת רעמים';

/** Forecast from Open-Meteo (free, no key). Temperatures in °C, wind in km/h, snow in cm. With `date`, only that day, also a past one. */
export async function weather(p: Place, date?: string): Promise<Weather> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lng.toFixed(3)}` +
        '&current=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max&timezone=auto' +
        (date ? `&start_date=${date}&end_date=${date}` : '&forecast_days=5'),
      { signal: stop.signal },
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const d = j.daily;
    return {
      at: Date.now(), temp: j.current.temperature_2m, wind: j.current.wind_speed_10m, sky: sky(j.current.weather_code), height: j.elevation,
      days: d.time.map((date: string, i: number) => ({
        date, min: d.temperature_2m_min[i], max: d.temperature_2m_max[i], snow: d.snowfall_sum[i], gust: d.wind_gusts_10m_max[i], sky: sky(d.weather_code[i]),
      })),
    };
  } finally {
    clearTimeout(timer);
  }
}
