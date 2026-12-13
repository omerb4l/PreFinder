import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { Button } from '@/components/ui/kit';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** 'solid' for the main action, 'outline' for a quieter one. */
  variant?: 'solid' | 'outline';
  style?: StyleProp<ViewStyle>;
}

/** Full-width form button, kept for the auth and profile forms. */
export const PrimaryButton = ({ title, onPress, loading, disabled, variant = 'solid', style }: PrimaryButtonProps) => (
  <Button
    title={title}
    onPress={onPress}
    loading={loading}
    disabled={disabled}
    variant={variant === 'solid' ? 'primary' : 'secondary'}
    size="lg"
    full
    style={[{ marginTop: 20 }, style]}
  />
);
