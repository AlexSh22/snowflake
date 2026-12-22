import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import type { Point } from './types';

/** The shape of the route, north up. A stand-in until the real map arrives. */
export function TrackLine({ points, height = 170 }: { points: Point[]; height?: number }) {
  const [width, setWidth] = useState(0);
  const good = points.filter((p) => p.acc == null || p.acc <= 30);
  let body = null;
  if (width && good.length > 1) {
    const step = Math.ceil(good.length / 800);
    const list = good.filter((_, i) => i % step === 0 || i === good.length - 1);
    const k = Math.cos((list[0].lat * Math.PI) / 180);
    const xs = list.map((p) => p.lng * k);
    const ys = list.map((p) => -p.lat);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const s = Math.min((width - 32) / Math.max(w, 1e-4), (height - 32) / Math.max(h, 1e-4));
    const at = (i: number) => [(width - w * s) / 2 + (xs[i] - x0) * s, (height - h * s) / 2 + (ys[i] - y0) * s];
    const end = at(list.length - 1);
    body = (
      <Svg width={width} height={height}>
        <Polyline points={list.map((_, i) => at(i).join(',')).join(' ')} fill="none" stroke="#D3202F" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={end[0]} cy={end[1]} r={7} fill="#0A56C4" stroke="#fff" strokeWidth={3} />
      </Svg>
    );
  }
  return (
    <View style={{ height, direction: 'ltr' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {body}
    </View>
  );
}
