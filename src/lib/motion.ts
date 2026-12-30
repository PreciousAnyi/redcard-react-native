import { cubicBezier, Easing, FadeInDown } from 'react-native-reanimated';

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
export const SETTLE = { duration: 400, dampingRatio: 1 };
export const SNAP_BACK = { duration: 400, dampingRatio: 0.8 };
export const SHEET = { duration: 320, dampingRatio: 0.9 };

/** Where a finger would come to rest if it kept slowing down. */
export function project(velocity: number, rate = 0.998): number {
  'worklet';
  return ((velocity / 1000) * rate) / (1 - rate);
}
export function rubberband(over: number, size: number): number {
  'worklet';
  return (over * size * 0.55) / (size + 0.55 * Math.abs(over));
}
// Built once: making these during render would restart them.
const steps = Array.from({ length: 7 }, (_, index) => FadeInDown.duration(280).easing(EASE_OUT).delay(index * 45));
export const rise = (index: number): (typeof steps)[number] => steps[Math.min(index, steps.length - 1)];
