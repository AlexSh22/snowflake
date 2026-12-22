import { metres } from './track.ts';
import type { Place } from './types.ts';

export type Resort = Place & { name: string; en: string; country: string; status?: string };
/** Other names people search for: areas, valleys and older spellings. */
const ALSO: Record<string, string[]> = {
  'Mount Hermon': ['הר חרמון', 'מונט הרמון', 'נווה אטיב'], 'Val Thorens': ['שלושת העמקים', 'Three Valleys', '3 Vallees'], 'Méribel': ['שלושת העמקים', 'Three Valleys', '3 Vallees'], 'Courchevel': ['שלושת העמקים', 'Three Valleys', '3 Vallees'], 'Les Menuires': ['שלושת העמקים', 'Three Valleys', '3 Vallees'],
  'Val Gardena': ['דולומיטים', 'Dolomiti', 'סלה רונדה', 'Sella Ronda'], 'Cortina d\'Ampezzo': ['דולומיטים', 'Dolomiti'], 'Alta Badia': ['דולומיטים', 'Dolomiti', 'סלה רונדה', 'Corvara'], 'Canazei': ['דולומיטים', 'Dolomiti', 'סלה רונדה', 'Val di Fassa'], 'Kronplatz': ['דולומיטים', 'Dolomiti', 'Plan de Corones'],
  'Avoriaz': ['פורט דו סוליי', 'Portes du Soleil'], 'Morzine': ['פורט דו סוליי', 'Portes du Soleil'], 'Les Arcs': ['פרדיסקי', 'Paradiski'], 'La Plagne': ['פרדיסקי', 'Paradiski'], 'Alpe d\'Huez': ['אלפ דואז'], 'Grandvalira': ['סולדאו', 'Soldeu', 'אל טרטר'], 'Vallnord': ['ארינסל', 'Arinsal', 'פאל'],
  'Mayrhofen': ['צילרטל', 'Zillertal'], 'Söll': ['וילדר קייזר', 'Wilder Kaiser', 'SkiWelt'], 'Verbier': ['ארבעת העמקים', '4 Vallees'], 'Queenstown': ['Coronet Peak', 'Remarkables'], 'Stubai Glacier': ['אינסברוק', 'Innsbruck'], 'Axamer Lizum': ['אינסברוק', 'Innsbruck'], 'Bariloche': ['Cerro Catedral'], 'Uludağ': ['בורסה', 'Bursa'],
};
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
  r('לה מנואר', 'Les Menuires', 'צרפת', 45.32, 6.53),
  r('מורזין', 'Morzine', 'צרפת', 46.17, 6.7),
  r('לה ז׳ה', 'Les Gets', 'צרפת', 46.15, 6.66),
  r('מז׳ב', 'Megève', 'צרפת', 45.86, 6.62),
  r('פליין', 'Flaine', 'צרפת', 46.0, 6.69),
  r('לה רוזייר', 'La Rosière', 'צרפת', 45.63, 6.86),
  r('לה קלוזה', 'La Clusaz', 'צרפת', 45.89, 6.44),
  r('איזולה 2000', 'Isola 2000', 'צרפת', 44.19, 7.16),
  r('ריזול', 'Risoul', 'צרפת', 44.62, 6.65),
  r('לה טוסואיר', 'La Toussuire', 'צרפת', 45.25, 6.27),
  r('גרינדלוולד', 'Grindelwald', 'שווייץ', 46.65, 8.02),
  r('ונגן', 'Wengen', 'שווייץ', 46.6, 7.95),
  r('אנגלברג', 'Engelberg', 'שווייץ', 46.79, 8.42),
  r('אנדרמאט', 'Andermatt', 'שווייץ', 46.64, 8.62),
  r('קראן מונטנה', 'Crans-Montana', 'שווייץ', 46.34, 7.5),
  r('סאס פה', 'Saas-Fee', 'שווייץ', 46.09, 7.91),
  r('ארוסה', 'Arosa', 'שווייץ', 46.78, 9.66),
  r('לנצרהיידה', 'Lenzerheide', 'שווייץ', 46.73, 9.56),
  r('נאנדה', 'Nendaz', 'שווייץ', 46.15, 7.3),
  r('צל אם זי', 'Zell am See', 'אוסטריה', 47.33, 12.77),
  r('קפרון', 'Kaprun', 'אוסטריה', 47.2, 12.69),
  r('באד גסטיין', 'Bad Gastein', 'אוסטריה', 47.11, 13.11),
  r('שלאדמינג', 'Schladming', 'אוסטריה', 47.37, 13.69),
  r('לך', 'Lech', 'אוסטריה', 47.2, 10.12),
  r('שטובאי', 'Stubai Glacier', 'אוסטריה', 46.99, 11.12),
  r('הינטרטוקס', 'Hintertux', 'אוסטריה', 47.07, 11.67),
  r('סרפאוס', 'Serfaus-Fiss-Ladis', 'אוסטריה', 47.05, 10.59),
  r('פלאכאו', 'Flachau', 'אוסטריה', 47.33, 13.38),
  r('סול', 'Söll', 'אוסטריה', 47.49, 12.2),
  r('אלפבאך', 'Alpbach', 'אוסטריה', 47.38, 11.93),
  r('גורגל', 'Obergurgl', 'אוסטריה', 46.87, 11.03),
  r('צל אם צילר', 'Zell am Ziller', 'אוסטריה', 47.22, 11.93),
  r('אקסאמר ליצום', 'Axamer Lizum', 'אוסטריה', 47.2, 11.3),
  r('פאסו טונאלה', 'Passo Tonale', 'איטליה', 46.26, 10.59),
  r('בורמיו', 'Bormio', 'איטליה', 46.45, 10.38),
  r('קנאצאי', 'Canazei', 'איטליה', 46.48, 11.77),
  r('אלטה באדיה', 'Alta Badia', 'איטליה', 46.55, 11.88),
  r('קרונפלאץ', 'Kronplatz', 'איטליה', 46.74, 11.96),
  r('קורמאייר', 'Courmayeur', 'איטליה', 45.79, 6.93),
  r('לה טואיל', 'La Thuile', 'איטליה', 45.7, 6.93),
  r('גרסוניי', 'Gressoney', 'איטליה', 45.86, 7.8),
  r('ברדונקיה', 'Bardonecchia', 'איטליה', 45.07, 6.69),
  r('אנדאלו', 'Andalo', 'איטליה', 46.15, 11.02),
  r('פולגרידה', 'Folgarida', 'איטליה', 46.29, 10.85),
  r('פאס דה לה קאזה', 'Pas de la Casa', 'אנדורה', 42.54, 1.72),
  r('ואלנורד', 'Vallnord', 'אנדורה', 42.58, 1.48),
  r('פורמיגל', 'Formigal', 'ספרד', 42.79, -0.39),
  r('גרמיש פרטנקירכן', 'Garmisch-Partenkirchen', 'גרמניה', 47.46, 11.06),
  r('זקופנה', 'Zakopane', 'פולין', 49.25, 19.97),
  r('שפינדלרוב מלין', 'Špindlerův Mlýn', 'צ׳כיה', 50.73, 15.61),
  r('טטרנסקה לומניצה', 'Tatranská Lomnica', 'סלובקיה', 49.18, 20.24),
  r('קראניסקה גורה', 'Kranjska Gora', 'סלובניה', 46.48, 13.78),
  r('סינאיה', 'Sinaia', 'רומניה', 45.36, 25.52),
  r('קופאוניק', 'Kopaonik', 'סרביה', 43.29, 20.81),
  r('יהורינה', 'Jahorina', 'בוסניה', 43.73, 18.57),
  r('מסטיה', 'Hatsvali Mestia', 'גאורגיה', 43.03, 42.74),
  r('טטנולדי', 'Tetnuldi', 'גאורגיה', 43.03, 42.92),
  r('גודרדזי', 'Goderdzi', 'גאורגיה', 41.63, 42.52),
  r('אולודאג', 'Uludağ', 'טורקיה', 40.1, 29.14),
  r('פלנדוקן', 'Palandöken', 'טורקיה', 39.85, 41.28),
  r('ארג׳ייס', 'Erciyes', 'טורקיה', 38.54, 35.51),
  r('אורה', 'Åre', 'שוודיה', 63.41, 13.07),
  r('טריסיל', 'Trysil', 'נורבגיה', 61.3, 12.21),
  r('המסדל', 'Hemsedal', 'נורבגיה', 60.86, 8.51),
  r('לוי', 'Levi', 'פינלנד', 67.8, 24.81),
  r('אספן', 'Aspen Snowmass', 'ארצות הברית', 39.2, -106.95),
  r('ברקנרידג׳', 'Breckenridge', 'ארצות הברית', 39.48, -106.08),
  r('קיסטון', 'Keystone', 'ארצות הברית', 39.58, -105.94),
  r('ג׳קסון הול', 'Jackson Hole', 'ארצות הברית', 43.59, -110.85),
  r('מאמות׳', 'Mammoth Mountain', 'ארצות הברית', 37.64, -119.02),
  r('הבנלי', 'Heavenly', 'ארצות הברית', 38.93, -119.91),
  r('פליסיידס טאהו', 'Palisades Tahoe', 'ארצות הברית', 39.19, -120.25),
  r('קילינגטון', 'Killington', 'ארצות הברית', 43.62, -72.8),
  r('סטו', 'Stowe', 'ארצות הברית', 44.53, -72.78),
  r('ביג סקיי', 'Big Sky', 'ארצות הברית', 45.28, -111.43),
  r('סנובירד', 'Snowbird', 'ארצות הברית', 40.57, -111.65),
  r('טלורייד', 'Telluride', 'ארצות הברית', 37.92, -107.83),
  r('סטימבוט', 'Steamboat', 'ארצות הברית', 40.45, -106.77),
  r('בנף סאנשיין', 'Banff Sunshine', 'קנדה', 51.08, -115.77),
  r('לייק לואיז', 'Lake Louise', 'קנדה', 51.45, -116.13),
  r('מון טרמבלאן', 'Mont-Tremblant', 'קנדה', 46.21, -74.56),
  r('הקובה', 'Hakuba', 'יפן', 36.7, 137.84),
  r('פוראנו', 'Furano', 'יפן', 43.33, 142.35),
  r('נוזאווה אונסן', 'Nozawa Onsen', 'יפן', 36.92, 138.46),
  r('רוסוצו', 'Rusutsu', 'יפן', 42.75, 140.57),
  r('ואיה נבאדו', 'Valle Nevado', 'צ׳ילה', -33.35, -70.25),
  r('ברילוצ׳ה', 'Bariloche', 'ארגנטינה', -41.17, -71.46),
  r('קווינסטאון', 'Queenstown', 'ניו זילנד', -44.92, 168.74),
];

/** Major resorts within `km`, closest first. The first one is most likely where you are. */
export const resortsNear = (p: Place, km = 20) =>
  RESORTS.map((resort) => ({ resort, km: metres(p, resort) / 1000 })).filter((x) => x.km <= km).sort((a, b) => a.km - b.km);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u05b0-\u05c7]/g, '').replace(/[^a-z0-9\u05d0-\u05ea]/g, '')
  .replace(/[ךםןףץ]/g, (c) => 'כמנפצ'['ךםןףץ'.indexOf(c)]);
/** Foreign names have many Hebrew spellings, so letters that sound alike become one and vowel letters go away: "צרמט" and "זרמאט" match. */
const sound = (s: string) => plain(s)
  .replace(/[אהעוי]/g, '').replace(/ט/g, 'ת').replace(/ק/g, 'כ').replace(/ח/g, 'כ').replace(/[זצש]/g, 'ס')
  .replace(/sch|sh|z/g, 's').replace(/ph/g, 'f').replace(/[ckq]+/g, 'k').replace(/[aeiouyhw]/g, '')
  .replace(/(.)\1+/g, '$1');
/** Letters to add, drop, change or swap to turn `a` into the start of `b`. */
function typos(a: string, b: string): number {
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row; row = next;
  }
  return Math.min(...row.slice(Math.max(1, a.length - 1)));
}
/** 0 is the best match; null is none. */
function rank(q: string, qs: string, x: Resort): number | null {
  let best: number | null = null;
  const is = (n: number) => { if (best == null || n < best) best = n; };
  for (const name of [x.name, x.en, ...(ALSO[x.en] ?? [])]) {
    const p = plain(name), s = sound(name);
    if (p.startsWith(q)) is(0);
    else if (p.includes(q)) is(1);
    if (qs.length > 1 && (s === qs || (qs.length > 2 && s.startsWith(qs)))) is(2);
    else if (qs.length > 2 && s.includes(qs)) is(3);
    const wrong = q.length < 4 ? 9 : typos(q, p);
    if (wrong <= (q.length < 7 ? 1 : 2)) is(3 + wrong);
  }
  if (q.length > 2 && plain(x.country).startsWith(q)) is(1);
  return best;
}
/** Finds a resort by its Hebrew or English name or country, best match first, also when it is spelled differently. Works offline. */
export const findResorts = (text: string): Resort[] => {
  const q = plain(text), qs = sound(text);
  if (!q) return RESORTS;
  const found = RESORTS.map((x) => ({ x, n: rank(q, qs, x) })).filter((y): y is { x: Resort; n: number } => y.n != null).sort((a, b) => a.n - b.n);
  // Guesses are shown only when nothing really matches.
  return found.filter((y) => y.n <= Math.max(1, found[0].n)).map((y) => y.x);
};

/** File name of a resort's saved map. */
export const slug = (en: string) => en.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^a-z0-9]+/g, '-');
