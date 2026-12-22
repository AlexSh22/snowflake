/** Builds a small JPEG header with the given EXIF values, in either byte order. */
export function jpeg(o: { time?: string; offset?: string; lat?: [number, string]; lng?: [number, string]; alt?: number; le?: boolean }) {
  const le = o.le ?? false, data: number[] = [];
  const n16 = (n: number) => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const n32 = (n: number) => { const b = [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]; return le ? b.reverse() : b; };
  type E = [number, number, number, number[]];
  const text = (id: number, s: string): E => [id, 2, s.length + 1, [...s].map((c) => c.charCodeAt(0)).concat(0)];
  const ratio = (id: number, r: number[]): E => [id, 5, r.length, r.flatMap((x) => [...n32(Math.round(x * 10000)), ...n32(10000)])];
  const dms = (x: number) => [Math.floor(x), Math.floor((x % 1) * 60), (((x % 1) * 60) % 1) * 60];
  const ifd = (at: number, list: E[]) => {
    const head: number[] = [...n16(list.length)], tail: number[] = [], free = at + 2 + list.length * 12 + 4;
    for (const [id, type, n, bytes] of list) {
      head.push(...n16(id), ...n16(type), ...n32(n));
      if (bytes.length <= 4) head.push(...bytes, ...Array(4 - bytes.length).fill(0));
      else { head.push(...n32(free + tail.length)); tail.push(...bytes); }
    }
    return [...head, 0, 0, 0, 0, ...tail];
  };
  const exif: E[] = [], gps: E[] = [];
  if (o.time) exif.push(text(0x9003, o.time));
  if (o.offset) exif.push(text(0x9011, o.offset));
  if (o.lat && o.lng) gps.push(text(1, o.lat[1]), ratio(2, dms(o.lat[0])), text(3, o.lng[1]), ratio(4, dms(o.lng[0])));
  if (o.alt != null) gps.push([5, 1, 1, [0]], ratio(6, [o.alt]));
  const mainSize = 2 + 2 * 12 + 4, exifAt = 8 + mainSize, e = ifd(exifAt, exif), gpsAt = exifAt + e.length;
  data.push(...(le ? [0x49, 0x49, 42, 0] : [0x4d, 0x4d, 0, 42]), ...n32(8), ...ifd(8, [[0x8769, 4, 1, n32(exifAt)], [0x8825, 4, 1, n32(gpsAt)]]), ...e, ...ifd(gpsAt, gps));
  const size = data.length + 8;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, size >> 8, size & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...data, 0xff, 0xda]);
}
