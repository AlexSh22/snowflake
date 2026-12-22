import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { flakes, type Flake } from './flakes';
import { useMotion } from './motion';

function Falling({ f, width, height }: { f: Flake; width: number; height: number }) {
  const v = useRef(new Animated.Value(f.start)).current;
  useEffect(() => {
    const full = { toValue: 1, easing: Easing.linear, useNativeDriver: true };
    let loop: Animated.CompositeAnimation | null = null;
    const first = Animated.timing(v, { ...full, duration: f.seconds * 1000 * (1 - f.start) });
    first.start(({ finished }) => {
      if (!finished) return;
      v.setValue(0);
      loop = Animated.loop(Animated.timing(v, { ...full, duration: f.seconds * 1000 }));
      loop.start();
    });
    return () => { first.stop(); loop?.stop(); };
  }, [f, v]);
  const x = f.x * width;
  return (
    <Animated.View
      style={[s.flake, {
        width: f.size, height: f.size, borderRadius: f.size / 2, opacity: f.opacity,
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [x, x + f.sway, x, x - f.sway, x] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-12, height + 12] }) },
        ],
      }]}
    />
  );
}

/** Snow falling behind whatever is drawn after it. Android moves it without the app's own thread. */
export function Snow({ count }: { count: number }) {
  const { run } = useMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const list = useMemo(() => flakes(count), [count]);
  return (
    <View style={s.box} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {run && box.height > 0 && list.map((f, i) => <Falling key={i} f={f} width={box.width} height={box.height} />)}
    </View>
  );
}
const s = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, overflow: 'hidden', direction: 'ltr' },
  flake: { position: 'absolute', left: 0, top: 0, backgroundColor: '#fff' },
});
