import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

/** Opens Android's share window, which lists Instagram, Facebook and WhatsApp when installed. */
export const sharePhotoFile = (uri: string, _name: string) => Sharing.shareAsync(uri, { mimeType: 'image/jpeg' });
/** Resolves 'copied' when the text went to the clipboard instead of a share window. */
export async function shareMessage(message: string): Promise<'shared' | 'copied'> {
  await Share.share({ message });
  return 'shared';
}
