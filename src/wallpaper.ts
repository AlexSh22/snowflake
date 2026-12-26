import type { Leg } from './analyse.ts';
import { esc, flake, short, text, trackPath, type Picture } from './card.ts';
import { profile, sample } from './chart.ts';
import type { Point } from './types.ts';

export type Style = 'collage' | 'photo' | 'route';
export type Size = 'phone' | 'story';
export type Wall = {
  place: string; date: string; headline: string; weather?: string; names?: string;
  runs: number; down: number; km: number; top: number | null;
  photos: string[]; points: Point[]; legs: Leg[];
};
export const SIZE: Record<Size, { width: number; height: number }> = { phone: { width: 1080, height: 2400 }, story: { width: 1080, height: 1920 } };
export type Box = { x: number; y: number; w: number; h: number };

/** Boxes for 1 to 6 pictures that fill `area` with even gaps. Larger ones come first. */
export function tiles(n: number, area: Box, gap = 14): Box[] {
  const rows: number[][] = [[], [1], [1, 1], [1, 2], [2, 2], [1, 2, 2], [1, 2, 3]][Math.max(0, Math.min(6, n))].map((c) => Array(c).fill(1));
  const share = rows.map((r) => (r.length === 1 ? 1.35 : r.length === 2 ? 1 : 0.75));
  const sum = share.reduce((a, b) => a + b, 0), free = area.h - gap * (rows.length - 1);
  const out: Box[] = [];
  let y = area.y;
  rows.forEach((r, i) => {
    const h = (free * share[i]) / sum, w = (area.w - gap * (r.length - 1)) / r.length;
    r.forEach((_, k) => out.push({ x: area.x + k * (w + gap), y, w, h }));
    y += h + gap;
  });
  return out;
}

let serial = 0;
const picture = (href: string, b: Box, r: number) => {
  const id = `c${(serial = (serial + 1) % 1e6)}`;
  const at = `x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}"`;
  return `<defs><clipPath id="${id}"><rect ${at} rx="${r}"/></clipPath></defs><image href="${esc(href)}" xlink:href="${esc(href)}" ${at} preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;
};
const snow = (w: number, h: number) => Array.from({ length: 46 }, (_, i) => {
  const r = (k: number) => { const s = Math.sin((i + 1) * 78.233 * k) * 43758.5453; return s - Math.floor(s); };
  return `<circle cx="${(r(1) * w).toFixed(0)}" cy="${(r(2) * h).toFixed(0)}" r="${(3 + r(3) * 6).toFixed(1)}" fill="#fff" fill-opacity="${(0.35 + r(4) * 0.5).toFixed(2)}"/>`;
}).join('');
const mountains = (w: number, base: number) =>
  `<path d="M0 ${base - 150}L190 ${base - 380} 300 ${base - 290} 470 ${base - 560} 640 ${base - 300} 780 ${base - 430} 930 ${base - 260} ${w} ${base - 390}V${base}H0z" fill="#1E68D2"/><path d="M470 ${base - 560}L530 ${base - 468} 494 ${base - 448} 464 ${base - 478} 428 ${base - 444} 412 ${base - 466}zM780 ${base - 430}L823 ${base - 382} 784 ${base - 367} 748 ${base - 398}z" fill="#fff"/>`;

const LIGHT = 'fill="#DCE9FB" font-weight="600"';
function numbers(w: Wall, y: number) {
  const list: [string, string][] = [];
  if (w.runs) list.push([String(w.runs), w.runs === 1 ? 'ירידה' : 'ירידות']);
  if (w.down >= 1) list.push([String(Math.round(w.down)), 'מטר ירידה']);
  if (w.km >= 0.1) list.push([w.km.toFixed(1), 'ק״מ']);
  if (w.top != null) list.push([String(Math.round(w.top)), 'מ׳, הכי גבוה']);
  const step = 960 / Math.max(1, list.length);
  // Right to left: the first number stands on the right.
  return list.map(([v, l], i) => { const x = 1020 - step * (i + 0.5); return text(x, y, list.length > 3 ? 78 : 92, v) + text(x, y + 50, 34, l, LIGHT); }).join('');
}
const graph = (w: Wall, y: number, h: number) => {
  const n = w.points.length;
  if (n && w.points[n - 1].t - w.points[0].t > 20 * 3600000) return '';
  const p = profile(sample(w.points, 220), w.legs, 920, h, 8);
  return p ? `<g transform="translate(80 ${y})"><path d="${p.area}" fill="#fff" fill-opacity="0.16"/>${p.parts.map((x) => `<path d="${x.d}" fill="none" stroke="${x.kind === 'run' ? '#FFC933' : '#BFD9FF'}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</g>` : '';
};
const mark = (y: number) => `${flake(426, y - 11, 1.8)}${text(566, y, 34, 'Snowflake')}`;

/**
 * The day as a tall picture. On a phone wallpaper the top fifth stays calm for the clock and the bottom for icons.
 * It shows the route's shape but no coordinates.
 */
export function wallpaper(w: Wall, style: Style, size: Size): Picture {
  const { width, height } = SIZE[size];
  const top = size === 'phone' ? 470 : 120, end = height - (size === 'phone' ? 190 : 70);
  const under = [w.date, w.weather].filter(Boolean).join(' · ');
  const title = (y: number) => text(540, y, 84, short(w.place, 20)) + text(540, y + 62, 38, short(under, 44), LIGHT);
  let body = '';
  const kind: Style = w.photos.length ? style : 'route';
  if (kind === 'photo') {
    body = `<rect width="${width}" height="${height}" fill="#0D1C30"/>${picture(w.photos[0], { x: 0, y: 0, w: width, h: height }, 0)}
<rect width="${width}" height="${top + 160}" fill="url(#down)"/><rect y="${end - 700}" width="${width}" height="${height - end + 700}" fill="url(#up)"/>
${title(end - 470)}${text(540, end - 340, 46, short(w.headline, 34), 'fill="#FFDD7A" font-weight="700"')}${numbers(w, end - 210)}${w.points.length ? graph(w, end - 125, 80) : ''}${mark(end)}`;
  } else if (kind === 'collage') {
    const box = { x: 40, y: top + 170, w: 1000, h: end - 330 - (top + 170) };
    body = `<rect width="${width}" height="${height}" fill="#0A56C4"/>${snow(width, height)}${mountains(width, height)}
${title(top)}${text(540, top + 128, 46, short(w.headline, 34), 'fill="#FFDD7A" font-weight="700"')}${tiles(w.photos.length, box).map((b, i) => `<rect x="${b.x - 7}" y="${b.y - 7}" width="${b.w + 14}" height="${b.h + 14}" rx="34" fill="#fff"/>${picture(w.photos[i], b, 28)}`).join('')}
<rect x="40" y="${end - 280}" width="1000" height="200" rx="34" fill="#063B8C" fill-opacity="0.92"/>${numbers(w, end - 170)}${mark(end)}`;
  } else {
    const box = { x: 140, y: top + 200, w: 800, h: end - 660 - (top + 200) };
    body = `<rect width="${width}" height="${height}" fill="#0A56C4"/>${snow(width, height)}${mountains(width, end - 440)}<rect y="${end - 440}" width="${width}" height="${height - end + 440}" fill="#083F92"/>
${title(top)}${text(540, top + 138, 46, short(w.headline, 34), 'fill="#FFDD7A" font-weight="700"')}${trackPath(w.points, box.x, box.y, box.w, box.h)}
${numbers(w, end - 320)}${graph(w, end - 235, 150)}${mark(end)}`;
  }
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="up" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04142E" stop-opacity="0"/><stop offset="0.45" stop-color="#04142E" stop-opacity="0.8"/><stop offset="1" stop-color="#04142E" stop-opacity="0.95"/></linearGradient><linearGradient id="down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04142E" stop-opacity="0.45"/><stop offset="1" stop-color="#04142E" stop-opacity="0"/></linearGradient></defs>
${body}
</svg>`;
  return { xml, width, height };
}
