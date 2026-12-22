import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function keepPhoto(from: string, t: number) {
  const dir = new Directory(Paths.document, 'photos');
  dir.create({ idempotent: true, intermediates: true });
  const file = new File(dir, `${t}.jpg`);
  await new File(from).copy(file);
  return file.uri;
}
export const showPhoto = (uri: string) => Promise.resolve(uri);
export function dropPhoto(uri: string) {
  const f = new File(uri);
  if (f.exists) f.delete();
}
export async function shareText(name: string, text: string, mimeType: string) {
  const f = new File(Paths.cache, name);
  await f.write(text);
  await Sharing.shareAsync(f.uri, { mimeType });
}
