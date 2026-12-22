import { File, Paths } from 'expo-file-system';
import { Linking } from 'react-native';
import Share, { Social } from 'react-native-share';
import { shareMessage, sharePhotoFile } from './share';

export type Target = 'whatsapp' | 'instagram' | 'facebook';
export const direct = true;
const APP: Record<Target, { id: string; social: Social }> = {
  whatsapp: { id: 'com.whatsapp', social: Social.Whatsapp },
  instagram: { id: 'com.instagram.android', social: Social.Instagram },
  facebook: { id: 'com.facebook.katana', social: Social.Facebook },
};

/** The sharing library can only hand over files from the cache folder. */
async function cached(uri: string) {
  if (uri.startsWith(Paths.cache.uri)) return uri;
  const to = new File(Paths.cache, `share-${Date.now()}.jpg`);
  if (uri.startsWith('http')) return (await File.downloadFileAsync(uri, to)).uri;
  await new File(uri).copy(to);
  return to.uri;
}
/** Opens the chosen app with the picture ready. 'missing' when that app is not on the phone. */
export async function pictureTo(target: Target, uri: string, message: string): Promise<'opened' | 'missing'> {
  const { id, social } = APP[target];
  if (!(await Share.isPackageInstalled(id)).isInstalled) return 'missing';
  // Instagram and Facebook drop texts that come with a picture, so only WhatsApp gets one.
  await Share.shareSingle({ social: social as never, url: await cached(uri), type: 'image/jpeg', ...(target === 'whatsapp' && message ? { message } : {}) });
  return 'opened';
}
export const pictureAnywhere = async (uri: string) => sharePhotoFile(await cached(uri), 'snowflake');
export async function textTo(target: 'whatsapp', text: string) {
  try { await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(text)}`); } catch { await shareMessage(text); }
}
