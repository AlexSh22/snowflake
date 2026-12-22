import { drop, put, read } from './store.web';

const urls = new Map<string, string>();

export async function keepPhoto(from: string, t: number) {
  const blob = await (await fetch(from)).blob();
  const key = `photo-${t}`;
  await put(key, blob);
  urls.set(key, URL.createObjectURL(blob));
  return key;
}
export async function showPhoto(key: string) {
  if (!urls.has(key)) {
    const blob = await read<Blob>(key);
    if (blob) urls.set(key, URL.createObjectURL(blob));
  }
  return urls.get(key) ?? '';
}
export function dropPhoto(key: string) {
  const url = urls.get(key);
  if (url) URL.revokeObjectURL(url);
  urls.delete(key);
  drop(key);
}
export async function shareText(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
