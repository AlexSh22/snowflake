import { Asset, requestPermissionsAsync } from 'expo-media-library';
/** Puts a picture into the phone's gallery. False when the person did not allow it. */
export async function saveToGallery(uri: string, _name: string): Promise<boolean> {
  if (!(await requestPermissionsAsync(true)).granted) return false;
  await Asset.create(uri);
  return true;
}
