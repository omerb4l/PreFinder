import React from 'react';
import { StyleSheet, View, Image, useWindowDimensions } from 'react-native';
import Animated, { FadeInLeft } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/AppText';
import { Colors } from '@/constants/theme';
import { VALORANT_RANKS } from '@/constants/ranks';
import { RANK_ORDER } from './RankLadder';

interface AuthBackgroundProps {
  children: React.ReactNode;
}

/**
 * Sign-in frame. On wide screens a brand column sits beside the form: the rank ladder,
 * Iron at the bottom to Radiant at the top, which is the whole idea of the app in one image.
 */
export default function AuthBackground({ children }: AuthBackgroundProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 960;

  return (
    <View style={styles.container}>
      {wide && (
        <View style={styles.brand}>
          <Text style={styles.wordmark}>PreFinder</Text>
          <View style={styles.ladder}>
            {[...RANK_ORDER].reverse().map((key, i) => (
              <Animated.View
                key={key}
                entering={FadeInLeft.delay(120 + (RANK_ORDER.length - 1 - i) * 60).duration(420)}
                style={[styles.rung, { marginLeft: (RANK_ORDER.length - 1 - i) * 14 }]}
              >
                <Image source={VALORANT_RANKS[key].icon} style={styles.rungIcon} />
                <Text style={styles.rungName}>{VALORANT_RANKS[key].name}</Text>
              </Animated.View>
            ))}
          </View>
          <Text style={styles.pitch}>
            Kendi rütbene uygun takım arkadaşını bul, lobiye katıl, maçtan sonra birbirinizi puanlayın.
          </Text>
        </View>
      )}
      <SafeAreaView style={styles.content} edges={['top', 'bottom']}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    minHeight: '100%' as any,
    backgroundColor: Colors.background,
  },
  brand: {
    width: '42%',
    maxWidth: 560,
    paddingHorizontal: 56,
    paddingVertical: 48,
    justifyContent: 'space-between',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  wordmark: {
    fontSize: 40,
    fontWeight: '700',
    color: Colors.text,
  },
  ladder: {
    gap: 6,
    marginVertical: 32,
  },
  rung: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rungIcon: {
    width: 30,
    height: 30,
  },
  rungName: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.gray,
  },
  pitch: {
    fontSize: 17,
    lineHeight: 26,
    color: Colors.text,
    maxWidth: 380,
  },
  content: {
    flex: 1,
  },
});
