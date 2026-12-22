import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'react-native';

/** Writes a smaller JPEG to the cache folder. This also turns the picture upright and drops the camera's hidden data, such as GPS. */
export async function shrink(uri: string, longest: number, quality: number): Promise<string> {
  const size = await new Promise<{ w: number; h: number }>((ok, no) => Image.getSize(uri, (w, h) => ok({ w, h }), no));
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(size.w, size.h) > longest) context.resize(size.w >= size.h ? { width: longest } : { height: longest });
  const image = await context.renderAsync();
  try { return (await image.saveAsync({ format: SaveFormat.JPEG, compress: quality })).uri; } finally {
    // Pictures are large, and many are handled in a row.
    image.release();
    context.release();
  }
}
export const bytesOf = (uri: string): Promise<ArrayBuffer> => new File(uri).arrayBuffer();
export function forget(uri: string) { try { const f = new File(uri); if (f.exists) f.delete(); } catch {} }
