import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useLoop, useMotion } from './motion';
import { Snow } from './Snow';

const tree = (x: number, y: number, h: number) => `M${x} ${y - h}l${h * 0.3} ${h * 0.45}h-${h * 0.12}l${h * 0.24} ${h * 0.4}h-${h * 0.84}l${h * 0.24} -${h * 0.4}h-${h * 0.12}z`;
const TREES = [[18, 268, 44], [44, 274, 32], [70, 272, 50], [330, 262, 38], [356, 266, 56], [382, 264, 40]].map(([x, y, h]) => tree(x, y, h)).join('');

/** Sky, peaks and a slope behind the screens. Pale, so that text on it stays readable. */
export function Scene() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs><LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#A6D0F2" /><Stop offset="0.75" stopColor="#DCEDFA" /></LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#sky)" />
      </Svg>
      <View style={s.land}>
        <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">
          <Path d="M-40 210L40 120 84 160 150 60 214 150 262 104 330 178 380 130 440 200V300H-40z" fill="#BCD8EE" />
          <Path d="M150 60L172 91 158 100 148 90 134 104 127 95zM262 104L278 121 262 128 250 116zM40 120L54 133 40 140 28 134z" fill="#F4FAFE" />
          <Path d="M-40 250Q60 176 160 214T320 200 440 230V300H-40z" fill="#D9EAF7" />
          <Path d="M-40 276Q90 236 210 262T440 250V300H-40z" fill="#F6FBFF" />
          <Path d={TREES} fill="#A9C7DC" />
        </Svg>
      </View>
      <Snow count={34} />
    </View>
  );
}
/** Peaks and snow inside the blue header. */
export function HeaderScene() {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 64" preserveAspectRatio="xMidYMax slice" style={StyleSheet.absoluteFill}>
        <Path d="M-20 64L46 26 78 44 128 10 176 46 214 28 268 56 318 30 420 64z" fill="#1E68D2" />
        <Path d="M128 10L144 22 132 27 122 21 113 27 110 22zM46 26L57 32 46 36 36 32zM318 30L330 35 318 39 309 35z" fill="#7FAEEB" />
      </Svg>
      <Snow count={16} />
    </View>
  );
}

const ARM = 'M12 12V2M12 5.5l-2.4-2M12 5.5l2.4-2M12 8.5L10 6.8M12 8.5l2-1.7';
export function Flake({ size, color, turning = false }: { size: number; color: string; turning?: boolean }) {
  const { run } = useMotion();
  const v = useLoop(run && turning, 7000);
  return (
    <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <G key={a} transform={`rotate(${a} 12 12)`}><Path d={ARM} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></G>
        ))}
      </Svg>
    </Animated.View>
  );
}
const s = StyleSheet.create({ land: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '46%', maxHeight: 380 } });
