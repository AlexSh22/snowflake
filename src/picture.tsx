import { useImperativeHandle, useRef, type Ref } from 'react';
import { PixelRatio, StyleSheet, View, type HostInstance } from 'react-native';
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
  // The saved picture is taken from a full-size copy. Enlarging the small one on the screen would blur it.
  const w = picture.width / PixelRatio.get(), h = picture.height / PixelRatio.get();
  return (
    <View style={{ width, height, direction: 'ltr' }}>
      <SvgXml xml={picture.xml} width={width} height={height} />
      <View style={s.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View ref={box} collapsable={false} style={{ width: w, height: h }}><SvgXml xml={picture.xml} width={w} height={h} /></View>
      </View>
    </View>
  );
}
/** The address a card can load a photo from. */
export const cardImage = async (uri: string) => uri;
// Not fully transparent: Android would skip drawing it, and the photos inside would never load.
const s = StyleSheet.create({ hidden: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'hidden', opacity: 0.01 } });
