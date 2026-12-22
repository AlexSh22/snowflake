export type Flake = { x: number; size: number; seconds: number; start: number; sway: number; opacity: number };
/** The same flakes every time: `x` is a share of the width, `start` a share of the fall already done. */
export const flakes = (count: number): Flake[] =>
  Array.from({ length: count }, (_, i) => {
    const r = (k: number) => { const n = Math.sin((i + 1) * 12.9898 * k) * 43758.5453; return n - Math.floor(n); };
    const near = r(1); // Near flakes are larger, faster and clearer.
    return { x: (i + r(2)) / count, size: 3 + near * 6, seconds: 15 - near * 7, start: r(3), sway: 10 + r(4) * 22, opacity: 0.55 + near * 0.45 };
  });
