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

/** The address that `shrink` can read. */
export async function photoSource(key: string) {
  const url = await showPhoto(key);
  if (!url) throw new Error('no-photo');
  return url;
}
