import type { Leg } from './analyse.ts';
import { sample, profile } from './chart.ts';
import type { Point } from './types.ts';

export type DayCard = { place: string; date: string; name?: string; runs: number; down: number; km: number; points: Point[]; legs: Leg[] };
export type PhotoCard = { href: string; width: number; height: number; title: string; detail: string };
export type Picture = { xml: string; width: number; height: number };

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b-\u001f]/g, '');
/** Every text is centred, so Hebrew and English sit right without measuring them. */
export const text = (x: number, y: number, size: number, value: string, more = 'fill="#fff" font-weight="700"') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="sans-serif" ${more}>${esc(value)}</text>`;
export const short = (s: string, n: number) => { const c = [...s]; return c.length > n ? `${c.slice(0, n - 1).join('')}…` : s; };
const ARM = 'M0 0V-10M0 -6.5l-2.4 -2M0 -6.5l2.4 -2M0 -3.5l-2 -1.7M0 -3.5l2 -1.7';
export const flake = (x: number, y: number, k: number) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${[0, 60, 120, 180, 240, 300].map((a) => `<path d="${ARM}" transform="rotate(${a})" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>`).join('')}</g>`;
const PEAKS = '<path d="M0 1010L190 800 300 890 470 640 640 880 780 760 930 920 1080 800V1350H0z" fill="#1E68D2"/><path d="M470 640L528 722 492 746 462 716 424 752 409 730z" fill="#fff"/><path d="M780 760L822 807 782 822 748 791z" fill="#fff"/>';
const dots = [[90, 130, 5], [210, 330, 4], [350, 90, 6], [560, 250, 4], [700, 110, 5], [860, 300, 6], [990, 160, 4], [130, 560, 5], [960, 540, 5], [620, 520, 4]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="0.8"/>`).join('');

/** The route's shape, north up, inside a box. */
export function trackPath(points: Point[], x: number, y: number, w: number, h: number) {
  const p = sample(points, 300);
  if (p.length < 2) return '';
  const k = Math.cos((p[0].lat * Math.PI) / 180), xs = p.map((q) => q.lng * k), ys = p.map((q) => -q.lat);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
  const s = Math.min(w / Math.max(dx, 1e-4), h / Math.max(dy, 1e-4));
  // A night between two days is not a line across the mountain.
  const d = p.map((q, i) => `${i && q.t - p[i - 1].t < 4 * 3600000 ? 'L' : 'M'}${(x + (w - dx * s) / 2 + (xs[i] - x0) * s).toFixed(1)} ${(y + (h - dy * s) / 2 + (ys[i] - y0) * s).toFixed(1)}`).join('');
  return `<path d="${d}" fill="none" stroke="#063B8C" stroke-width="20" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#FFC933" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>`;
}

/** A day on the mountain as a 1080 by 1350 picture, the tallest shape Instagram shows whole. No exact location in it. */
export function dayCard(c: DayCard): Picture {
  const chart = profile(sample(c.points, 200), c.legs, 920, 170, 8);
  const figure = (x: number, value: string, label: string) => text(x, 1000, 92, value) + text(x, 1052, 36, label, 'fill="#D6E7FF" font-weight="600"');
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
<rect width="1080" height="1350" fill="#0A56C4"/>${dots}${PEAKS}<rect y="905" width="1080" height="445" fill="#083F92"/>
${text(540, 118, 76, short(c.place, 22))}${text(540, 176, 38, short([c.name, c.date].filter(Boolean).join(', '), 40), 'fill="#D6E7FF" font-weight="600"')}
${trackPath(c.points, 190, 230, 700, 600)}
${figure(200, String(c.runs), c.runs === 1 ? 'ירידה' : 'ירידות')}${figure(540, String(Math.round(c.down)), 'מטר ירידה')}${figure(880, c.km.toFixed(1), 'ק״מ')}
${chart ? `<g transform="translate(80 1085)"><path d="${chart.area}" fill="#fff" fill-opacity="0.14"/>${chart.parts.map((p) => `<path d="${p.d}" fill="none" stroke="${p.kind === 'run' ? '#FFC933' : '#BFD9FF'}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</g>` : ''}
${flake(418, 1307, 1.8)}${text(562, 1318, 34, 'Snowflake')}
</svg>`;
  return { xml, width: 1080, height: 1350 };
}

/** The photo itself with a strip of details. Its shape is kept, within what Instagram shows without cutting. */
export function photoCard(c: PhotoCard): Picture {
  const ratio = Math.max(0.8, Math.min(1.91, c.width / Math.max(1, c.height)));
  const width = 1080, height = Math.round(width / ratio);
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04142E" stop-opacity="0"/><stop offset="1" stop-color="#04142E" stop-opacity="0.85"/></linearGradient></defs>
<rect width="${width}" height="${height}" fill="#0D1C30"/><image href="${esc(c.href)}" xlink:href="${esc(c.href)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>
<rect y="${height - 260}" width="${width}" height="260" fill="url(#fade)"/>
${text(540, height - 96, 58, short(c.title, 30))}${text(540, height - 42, 36, short(c.detail, 46), 'fill="#E4EEFB" font-weight="600"')}${flake(70, 70, 3)}
</svg>`;
  return { xml, width, height };
}
