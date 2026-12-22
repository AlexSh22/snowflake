import { useImperativeHandle, useRef, type Ref } from 'react';
import { View, type HostInstance } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import type { Picture } from './card';

export type PictureHandle = { toFile(): Promise<string> };
/** Shows a card, and turns what is shown into a JPEG in the cache folder. */
export function PictureView({ picture, width, ref }: { picture: Picture; width: number; ref?: Ref<PictureHandle> }) {
  const box = useRef<HostInstance>(null);
  const height = (width * picture.height) / picture.width;
  useImperativeHandle(ref, () => ({
    toFile: () => captureRef(box as never, { format: 'jpg', quality: 0.92, width: picture.width, height: picture.height, result: 'tmpfile' }),
  }), [picture]);
  return <View ref={box} collapsable={false} style={{ width, height, direction: 'ltr' }}><SvgXml xml={picture.xml} width={width} height={height} /></View>;
}
/** The address a card can load a photo from. */
export const cardImage = async (uri: string) => uri;
