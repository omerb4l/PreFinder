import React from 'react';
import { View, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { Colors } from '@/constants/theme';

interface AuthCardProps {
  children: React.ReactNode;
}

export const AuthCard = ({ children }: AuthCardProps) => {
  const { width } = useWindowDimensions();
  const cardWidth = Platform.OS === 'web' ? Math.min(width - 32, 420) : '100%';

  return (
    <View style={styles.container}>
      <View style={[styles.card, { width: cardWidth as any }]}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    width: '100%',
  },
  card: {
    padding: Platform.OS === 'web' ? 36 : 24,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    // A spike-red edge on top: the one accent on the screen.
    borderTopWidth: 3,
    borderTopColor: Colors.primary,
  },
});
