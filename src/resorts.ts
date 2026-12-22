import { metres } from './track.ts';
import type { Place } from './types.ts';

export type Resort = Place & { name: string; en: string; country: string; status?: string };
const r = (name: string, en: string, country: string, lat: number, lng: number): Resort => ({ name, en, country, lat, lng });

/** Major resorts, for quick choice and for recognising where you are. Positions are the middle of the ski area, to within a few km. */
export const RESORTS: Resort[] = [
  // The operator's own page; it has no data feed, so the app links to it instead of copying it.
  { ...r('גודאורי', 'Gudauri', 'גאורגיה', 42.49, 44.49), status: 'https://mta.ski/ka/resorts/gudauri-kobi' },
  r('בקוריאני', 'Bakuriani', 'גאורגיה', 41.74, 43.52),
  r('חרמון', 'Mount Hermon', 'ישראל', 33.31, 35.78),
  r('בנסקו', 'Bansko', 'בולגריה', 41.78, 23.45),
  r('בורובץ', 'Borovets', 'בולגריה', 42.25, 23.59),
  r('פמפורובו', 'Pamporovo', 'בולגריה', 41.64, 24.69),
  r('ואל טורנס', 'Val Thorens', 'צרפת', 45.3, 6.58),
  r('מריבל', 'Méribel', 'צרפת', 45.38, 6.57),
  r('קורשבל', 'Courchevel', 'צרפת', 45.4, 6.63),
  r('טיניה', 'Tignes', 'צרפת', 45.46, 6.89),
  r('ואל ד׳איזר', "Val d'Isère", 'צרפת', 45.45, 6.99),
  r('לה פלאן', 'La Plagne', 'צרפת', 45.51, 6.69),
  r('לז ארק', 'Les Arcs', 'צרפת', 45.57, 6.82),
  r('שאמוני', 'Chamonix', 'צרפת', 45.95, 6.86),
  r('אבוריאז', 'Avoriaz', 'צרפת', 46.19, 6.77),
  r('אלפ ד׳הואז', "Alpe d'Huez", 'צרפת', 45.1, 6.08),
  r('לה דז אלפ', 'Les Deux Alpes', 'צרפת', 45.01, 6.14),
  r('סר שבלייה', 'Serre Chevalier', 'צרפת', 44.93, 6.56),
  r('צרמט', 'Zermatt', 'שווייץ', 46.0, 7.75),
  r('ורבייה', 'Verbier', 'שווייץ', 46.09, 7.26),
  r('סנט מוריץ', 'St. Moritz', 'שווייץ', 46.5, 9.81),
  r('דאבוס', 'Davos', 'שווייץ', 46.82, 9.82),
  r('לאקס', 'Laax', 'שווייץ', 46.86, 9.23),
  r('סנט אנטון', 'St. Anton', 'אוסטריה', 47.14, 10.26),
  r('אישגל', 'Ischgl', 'אוסטריה', 46.98, 10.32),
  r('זלדן', 'Sölden', 'אוסטריה', 46.96, 10.96),
  r('מאיירהופן', 'Mayrhofen', 'אוסטריה', 47.17, 11.83),
  r('קיצביהל', 'Kitzbühel', 'אוסטריה', 47.41, 12.37),
  r('זאלבך', 'Saalbach', 'אוסטריה', 47.38, 12.64),
  r('אוברטאורן', 'Obertauern', 'אוסטריה', 47.25, 13.56),
  r('ליביניו', 'Livigno', 'איטליה', 46.53, 10.14),
  r('ואל גרדנה', 'Val Gardena', 'איטליה', 46.55, 11.76),
  r('קורטינה', "Cortina d'Ampezzo", 'איטליה', 46.54, 12.1),
  r('צ׳רביניה', 'Cervinia', 'איטליה', 45.94, 7.65),
  r('ססטרייר', 'Sestriere', 'איטליה', 44.96, 6.87),
  r('מדונה די קמפיליו', 'Madonna di Campiglio', 'איטליה', 46.23, 10.82),
  r('גרנדוואלירה', 'Grandvalira', 'אנדורה', 42.55, 1.69),
  r('בקיירה', 'Baqueira-Beret', 'ספרד', 42.69, 0.97),
  r('סיירה נבאדה', 'Sierra Nevada', 'ספרד', 37.08, -3.39),
  r('פויאנה ברשוב', 'Poiana Brașov', 'רומניה', 45.58, 25.56),
  r('יאסנה', 'Jasná', 'סלובקיה', 48.96, 19.59),
  r('ויסלר', 'Whistler Blackcomb', 'קנדה', 50.09, -122.93),
  r('וייל', 'Vail', 'ארצות הברית', 39.61, -106.36),
  r('פארק סיטי', 'Park City', 'ארצות הברית', 40.65, -111.53),
  r('ניסקו', 'Niseko', 'יפן', 42.86, 140.67),
];

/** Major resorts within `km`, closest first. The first one is most likely where you are. */
export const resortsNear = (p: Place, km = 20) =>
  RESORTS.map((resort) => ({ resort, km: metres(p, resort) / 1000 })).filter((x) => x.km <= km).sort((a, b) => a.km - b.km);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’׳.\-\s]/g, '');
/** Matches Hebrew or English, ignoring accents, spaces and punctuation. Works offline. */
export const findResorts = (text: string) => {
  const q = plain(text);
  return q ? RESORTS.filter((x) => plain(x.name).includes(q) || plain(x.en).includes(q)) : RESORTS;
};

/** File name of a resort's saved map. */
export const slug = (en: string) => en.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^a-z0-9]+/g, '-');
