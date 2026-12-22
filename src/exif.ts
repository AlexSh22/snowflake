import type { Place } from './types.ts';

export type Taken = { t: number | null; place: (Place & { alt: number | null }) | null };
const NOTHING: Taken = { t: null, place: null };

/** "2026:12:23 10:15:00", with an offset such as "+04:00" when the camera wrote one. Otherwise this phone's own zone. */
export function cameraTime(text: string | undefined, offset?: string): number | null {
  const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(text ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (y < 1990 || !mo || !d) return null;
  const o = /^([+-])(\d\d):(\d\d)$/.exec((offset ?? '').trim());
  if (!o) return new Date(y, mo - 1, d, h, mi, s).getTime();
  return Date.UTC(y, mo - 1, d, h, mi, s) - (o[1] === '-' ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3])) * 60000;
}
/** Many phones put the time in the name: IMG_20261223_101500.jpg, PXL_20261223_061500123.jpg (UTC), Screenshot_2026-12-23-10-15-00. */
export function nameTime(name: string | null | undefined): number | null {
  const m = /(20\d\d)-?(\d\d)-?(\d\d)[_\- ](\d\d)-?(\d\d)-?(\d\d)/.exec(name ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  return /^PXL_/.test(name!) ? Date.UTC(y, mo - 1, d, h, mi, s) : new Date(y, mo - 1, d, h, mi, s).getTime();
}

/** Reads when and where a JPEG was taken. Anything unexpected gives "unknown", never an error. */
export function readExif(bytes: Uint8Array): Taken {
  try { return parse(bytes); } catch { return NOTHING; }
}
function parse(b: Uint8Array): Taken {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (v.getUint16(0) !== 0xffd8) return NOTHING;
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff && b[p + 1] !== 0xda) {
    const size = v.getUint16(p + 2);
    if (b[p + 1] === 0xe1 && v.getUint32(p + 4) === 0x45786966) return tiff(new DataView(b.buffer, b.byteOffset + p + 10, Math.min(size - 8, b.length - p - 10)));
    p += 2 + size;
  }
  return NOTHING;
}
function tiff(v: DataView): Taken {
  const le = v.getUint16(0) === 0x4949;
  const u16 = (o: number) => v.getUint16(o, le), u32 = (o: number) => v.getUint32(o, le);
  const UNIT = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8];
  const read = (at: number) => {
    const out = new Map<number, { type: number; n: number; o: number }>();
    if (!at) return out;
    const n = u16(at);
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12, type = u16(e + 2), count = u32(e + 4);
      out.set(u16(e), { type, n: count, o: (UNIT[type] ?? 1) * count > 4 ? u32(e + 8) : e + 8 });
    }
    return out;
  };
  type Tags = ReturnType<typeof read>;
  const str = (t: Tags, id: number) => { const e = t.get(id); if (!e || e.type !== 2) return undefined; let s = ''; for (let i = 0; i < e.n; i++) { const c = v.getUint8(e.o + i); if (!c) break; s += String.fromCharCode(c); } return s; };
  const ratios = (t: Tags, id: number) => { const e = t.get(id); return e ? Array.from({ length: e.n }, (_, i) => u32(e.o + i * 8) / u32(e.o + i * 8 + 4)) : []; };
  const main = read(u32(4));
  const sub = main.get(0x8769), gpsAt = main.get(0x8825);
  const exif = read(sub ? u32(sub.o) : 0), gps = read(gpsAt ? u32(gpsAt.o) : 0);
  const t = cameraTime(str(exif, 0x9003) ?? str(exif, 0x9004) ?? str(main, 0x0132), str(exif, 0x9011) ?? str(exif, 0x9010));
  const turn = (r: number[]) => r[0] + (r[1] || 0) / 60 + (r[2] || 0) / 3600;
  const la = ratios(gps, 2), lo = ratios(gps, 4);
  let place: Taken['place'] = null;
  if (la.length && lo.length) {
    const lat = turn(la) * (str(gps, 1) === 'S' ? -1 : 1), lng = turn(lo) * (str(gps, 3) === 'W' ? -1 : 1);
    // Android blanks the position to 0, 0 when an app may not see it.
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)) {
      const h = ratios(gps, 6)[0], below = gps.get(5) && v.getUint8(gps.get(5)!.o) === 1;
      place = { lat, lng, alt: Number.isFinite(h) ? h * (below ? -1 : 1) : null };
    }
  }
  return { t, place };
}
