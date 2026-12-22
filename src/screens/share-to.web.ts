import { sharePhotoFile } from './share.web';

export type Target = 'whatsapp' | 'instagram' | 'facebook';
/** A browser cannot hand a picture to a chosen app, only to the phone's share window. */
export const direct = false;
export const pictureTo = async (_: Target, uri: string, _message: string): Promise<'opened' | 'missing'> => { await pictureAnywhere(uri); return 'opened'; };
export const pictureAnywhere = (uri: string) => sharePhotoFile(uri, 'snowflake');
export async function textTo(_: 'whatsapp', text: string) { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); }
