export async function shrink(url: string, longest: number, quality: number): Promise<string> {
  const img = await createImageBitmap(await (await fetch(url)).blob(), { imageOrientation: 'from-image' });
  const k = Math.min(1, longest / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', quality));
  if (!blob) throw new Error('image');
  return URL.createObjectURL(blob);
}
export const bytesOf = async (url: string): Promise<ArrayBuffer> => (await fetch(url)).arrayBuffer();
export const forget = (url: string) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); };
