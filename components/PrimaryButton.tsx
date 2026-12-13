import React from 'react';
import { StyleSheet, ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors } from '@/constants/theme';
import { AnimatedTouchable } from './AnimatedTouchable';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** 'solid' for the main action, 'outline' for a quieter one. */
  variant?: 'solid' | 'outline';
  style?: StyleProp<ViewStyle>;
}

export const PrimaryButton = ({ title, onPress, loading, disabled, variant = 'solid', style }: PrimaryButtonProps) => {
  const solid = variant === 'solid';
  return (
    <AnimatedTouchable
      style={[styles.button, solid ? styles.solid : styles.outline, (disabled || loading) && styles.dimmed, style]}
      onPress={onPress}
      disabled={loading || disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(loading || disabled), busy: !!loading }}
    >
      {loading ? (
        <ActivityIndicator color={solid ? Colors.background : Colors.primary} />
      ) : (
        <Text style={[styles.text, { color: solid ? Colors.background : Colors.primary }]}>{title}</Text>
      )}
    </AnimatedTouchable>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 6,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  solid: {
    backgroundColor: Colors.primary,
  },
  outline: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: 'transparent',
  },
  dimmed: {
    opacity: 0.6,
  },
  text: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
