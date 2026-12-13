import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

/**
 * One motion language for the app: short, eased, never bouncy enough to feel slow.
 * Entrances answer navigation, layout changes answer data changes, springs answer touches.
 */
export const Motion = {
  enter: FadeInDown.duration(320).easing(Easing.out(Easing.cubic)),
  enterDelayed: (step: number) => FadeInDown.delay(Math.min(step, 6) * 45).duration(320).easing(Easing.out(Easing.cubic)),
  fade: FadeIn.duration(220),
  fadeOut: FadeOut.duration(160),
  layout: LinearTransition.duration(240).easing(Easing.out(Easing.cubic)),
  press: { damping: 18, stiffness: 320, mass: 0.6 },
  sheet: { damping: 24, stiffness: 260, mass: 0.9 },
};
