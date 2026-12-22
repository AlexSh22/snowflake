import { createElement, useImperativeHandle, useMemo, type Ref } from 'react';
import type { Picture } from './card';

export type PictureHandle = { toFile(): Promise<string> };
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = src; });
async function jpeg(img: HTMLImageElement, width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  c.getContext('2d')!.drawImage(img, 0, 0, width, height);
  return c;
}
export function PictureView({ picture, width, ref }: { picture: Picture; width: number; ref?: Ref<PictureHandle> }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.xml)}`, [picture]);
  useImperativeHandle(ref, () => ({
    toFile: async () => {
      const c = await jpeg(await load(src), picture.width, picture.height);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
      if (!blob) throw new Error('image');
      return URL.createObjectURL(blob);
    },
  }), [src, picture]);
  return createElement('img', { src, alt: '', 'data-testid': 'card', style: { width, height: (width * picture.height) / picture.width, display: 'block', borderRadius: 14 } });
}
/** A picture inside an SVG file cannot load anything, so the photo is written into it. */
export async function cardImage(uri: string) {
  const blob = await (await fetch(uri)).blob();
  const url = URL.createObjectURL(blob);
  try {
    const img = await load(url), k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    return (await jpeg(img, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k))).toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}
