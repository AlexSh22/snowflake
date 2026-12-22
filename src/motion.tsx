import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { tick } from './haptics';
import * as store from './store';

const native = Platform.OS !== 'web';
const KEY = 'motion';
let reduced = false;
let active = true;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

AccessibilityInfo.isReduceMotionEnabled().then((r) => { reduced = r; tell(); }, () => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (r) => { reduced = r; tell(); });
AppState.addEventListener('change', (s) => { active = s === 'active'; tell(); });

// Read each time: on the web the first screen is drawn before the settings have loaded.
const on = () => store.setting(KEY, true);
export function setMotion(value: boolean) { store.saveSetting(KEY, value); tell(); }
/** `on` is the person's choice. `run` also needs the app in view and no "reduce motion" on the phone, to spare the battery. */
export function useMotion() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return { on: on(), run: on() && !reduced && active };
}
const still = () => !on() || reduced;

/** Fades and lifts its content in once, when it first appears. */
export function Enter({ children, style, from = 14 }: { children: ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const v = useRef(new Animated.Value(still() ? 1 : 0)).current;
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start();
    return () => a.stop();
  }, [v]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** A 0 to 1 value that repeats while `run` is true and rests at 0 otherwise. */
export function useLoop(run: boolean, duration: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { v.setValue(0); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: native }),
    ]));
    a.start();
    return () => a.stop();
  }, [run, duration, delay, v]);
  return v;
}

/** Grows a little each time `on` becomes true. */
export function Pop({ on: up, children }: { on: boolean; children: ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!up || still()) return;
    v.setValue(0.75);
    Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: native }).start();
  }, [up, v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

/** A button that sinks slightly under the finger. */
export function Press({ style, children, disabled, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (toValue: number) => { if (!still()) Animated.spring(v, { toValue, friction: 6, tension: 220, useNativeDriver: native }).start(); };
  return (
    <Animated.View style={{ transform: [{ scale: v }] }}>
      <Pressable {...rest} disabled={disabled} onPressIn={() => { to(0.95); tick(); }} onPressOut={() => to(1)} style={({ pressed }) => [style, disabled ? { opacity: 0.55 } : pressed && { opacity: 0.88 }]}>{children}</Pressable>
    </Animated.View>
  );
}

/** Runs `frame` with 0 to 1 over `ms`, once each time `key` changes. Jumps to the end when motion is off. */
export function useSweep(key: unknown, ms: number) {
  const [k, set] = useState(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current && key == null) { first.current = false; return; }
    first.current = false;
    if (still() || key == null) { set(1); return; }
    const t0 = Date.now();
    let id = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      set(1 - (1 - p) ** 3);
      if (p < 1) id = requestAnimationFrame(step);
    };
    set(0);
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [key, ms]);
  return k;
}
