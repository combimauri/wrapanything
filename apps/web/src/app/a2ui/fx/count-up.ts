import { signal, type Signal } from '@angular/core';

/** Animates a number from 0 to `target` (ease-out cubic). Returns the live value. */
export function countUp(target: number, ms = 1400): Signal<number> {
  const value = signal(0);
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    value.set(target);
    return value;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min((now - start) / ms, 1);
    value.set(target * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return value;
}
