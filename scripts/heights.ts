// Heights in metres from Terrain Tiles on AWS (Mapzen/Tilezen). No key and no request limits.
import { PNG } from 'pngjs';

const Z = 13, n = 256 * 2 ** Z;
const tiles = new Map<string, PNG>();
async function tile(x: number, y: number) {
  const key = `${x}/${y}`;
  if (!tiles.has(key)) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${key}.png`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`${key}: HTTP ${r.status}`);
    if (tiles.size > 400) tiles.clear();
    tiles.set(key, PNG.sync.read(Buffer.from(await r.arrayBuffer())));
  }
  return tiles.get(key)!;
}
async function pixel(px: number, py: number) {
  const t = await tile(Math.floor(px / 256), Math.floor(py / 256)), i = ((py % 256) * 256 + (px % 256)) * 4;
  return t.data[i] * 256 + t.data[i + 1] + t.data[i + 2] / 256 - 32768;
}
export async function heightAt(lat: number, lng: number) {
  const r = (lat * Math.PI) / 180;
  const fx = ((lng + 180) / 360) * n - 0.5, fy = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n - 0.5;
  const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, w = fy - iy;
  return (await pixel(ix, iy)) * (1 - u) * (1 - w) + (await pixel(ix + 1, iy)) * u * (1 - w) + (await pixel(ix, iy + 1)) * (1 - u) * w + (await pixel(ix + 1, iy + 1)) * u * w;
}
