import { showPhoto } from './files.web';

export const web = true;
export const storage = {
  getItem: async (k: string) => localStorage.getItem(k),
  setItem: async (k: string, v: string) => localStorage.setItem(k, v),
  removeItem: async (k: string) => localStorage.removeItem(k),
};
export const uuid = () => crypto.randomUUID();
/** This page without query or hash, so it also works under /snowflake/. */
export const redirect = () => location.origin + location.pathname;
export function prepare() {}
export const openLogin = async (_url: string, _back: string): Promise<string | null> => null;
export const startLink = async (): Promise<string | null> => null;
export function onActive(_f: (active: boolean) => void) {}

const LONG = 2048;
/** Shrinks big photos, which also drops the camera's hidden data (such as GPS). */
export async function photoBytes(key: string): Promise<ArrayBuffer> {
  const url = await showPhoto(key);
  if (!url) throw new Error('no-photo');
  const blob = await (await fetch(url)).blob();
  try {
    const img = await createImageBitmap(blob);
    const k = Math.min(1, LONG / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    const small = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
    if (small) return small.arrayBuffer();
  } catch {
    // A format this browser can't decode: send it as it is.
  }
  return blob.arrayBuffer();
}
