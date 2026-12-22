import { createElement, useMemo } from 'react';
import { flakes } from './flakes';
import { useMotion } from './motion';

const css = `
.snow{position:absolute;inset:0;overflow:hidden;pointer-events:none;direction:ltr;container-type:size}
.snow i{position:absolute;top:-12px;border-radius:50%;background:#fff;animation:fall linear infinite}
@keyframes fall{25%{transform:translate(var(--s),25cqh)}50%{transform:translate(0,50cqh)}75%{transform:translate(calc(-1*var(--s)),75cqh)}100%{transform:translate(0,calc(100cqh + 24px))}}
@media (prefers-reduced-motion:reduce){.snow{display:none}}`;

/** The browser's own animation, which stops by itself while the page is hidden. */
export function Snow({ count }: { count: number }) {
  const { run } = useMotion();
  const list = useMemo(() => flakes(count), [count]);
  if (!run) return null;
  return createElement('div', { className: 'snow', 'aria-hidden': true },
    createElement('style', null, css),
    list.map((f, i) => createElement('i', {
      key: i,
      style: { left: `${f.x * 100}%`, width: f.size, height: f.size, opacity: f.opacity, '--s': `${f.sway}px`, animationDuration: `${f.seconds}s`, animationDelay: `${-f.start * f.seconds}s` },
    })));
}
