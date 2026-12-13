import React from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle, Platform } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Motion } from './motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** How far the element sinks when pressed. */
  scaleTo?: number;
  children?: React.ReactNode;
}

/** Pressable that sinks slightly under the finger and dims on web hover. */
export const PressableScale = ({ style, scaleTo = 0.97, onPressIn, onPressOut, onHoverIn, onHoverOut, disabled, children, ...rest }: PressableScaleProps) => {
  const scale = useSharedValue(1);
  const hover = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: disabled ? 0.5 : 1 - hover.value * 0.08,
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      onPressIn={(e) => { scale.value = withSpring(scaleTo, Motion.press); onPressIn?.(e); }}
      onPressOut={(e) => { scale.value = withSpring(1, Motion.press); onPressOut?.(e); }}
      onHoverIn={(e) => { hover.value = withTiming(1, { duration: 120 }); onHoverIn?.(e); }}
      onHoverOut={(e) => { hover.value = withTiming(0, { duration: 160 }); onHoverOut?.(e); }}
      style={[Platform.OS === 'web' ? ({ cursor: disabled ? 'default' : 'pointer' } as any) : null, style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
};
