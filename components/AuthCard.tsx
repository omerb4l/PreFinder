import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Colors, MaxWidth, Radius } from '@/constants/theme';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';

interface AuthCardProps {
  children: React.ReactNode;
}

export const AuthCard = ({ children }: AuthCardProps) => {
  const { isPhone } = useLayout();
  return (
    <View style={[styles.container, isPhone && styles.containerPhone]}>
      <Animated.View entering={Motion.enter} style={[styles.card, isPhone && styles.cardPhone]}>
        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, width: '100%' },
  containerPhone: { padding: 16, justifyContent: 'flex-start', paddingTop: 8 },
  card: {
    width: '100%',
    maxWidth: MaxWidth.form,
    padding: 32,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardPhone: { padding: 20, borderRadius: Radius.lg },
});
