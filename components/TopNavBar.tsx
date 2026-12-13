import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Platform, LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useRouter, usePathname } from 'expo-router';
import { doc, onSnapshot } from 'firebase/firestore';
import { Text } from '@/components/ui/AppText';
import { Colors, MaxWidth, getThemeMode, subscribeTheme, toggleTheme } from '@/constants/theme';
import { auth, db } from '@/firebaseConfig';
import { PressableScale } from '@/components/ui/PressableScale';
import { Avatar, Button, IconButton } from '@/components/ui/kit';

interface TopNavBarProps {
  onOpenNotifications: () => void;
  onCreateLobby: () => void;
  hasUnread?: boolean;
}

const LINKS = [
  { path: '/', label: 'Lobiler' },
  { path: '/forum', label: 'Forum' },
  { path: '/report', label: 'Şikayet' },
];

export const TopNavBar = ({ onOpenNotifications, onCreateLobby, hasUnread = false }: TopNavBarProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [username, setUsername] = useState<string>('');
  const [themeMode, setThemeMode] = useState(getThemeMode());
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const barX = useSharedValue(0);
  const barW = useSharedValue(0);

  useEffect(() => subscribeTheme(setThemeMode), []);

  useEffect(() => {
    // The auth callback's return value is ignored by Firebase, so the profile listener has to
    // be tracked here; otherwise every sign-in left one more snapshot listener running.
    let unsubUser: (() => void) | null = null;
    const unsubscribeAuth = auth.onAuthStateChanged((user: any) => {
      unsubUser?.();
      unsubUser = null;
      if (user) {
        unsubUser = onSnapshot(doc(db, 'users', user.uid), (snap) => {
          if (snap.exists()) {
            setProfilePic(snap.data().profilePicBase64 || null);
            setUsername(snap.data().username || '');
          }
        });
      } else {
        setProfilePic(null);
      }
    });
    return () => {
      unsubUser?.();
      unsubscribeAuth();
    };
  }, []);

  const active = LINKS.find((l) => l.path === pathname)?.path;

  // Slide the underline to the active link.
  useEffect(() => {
    const l = active ? layouts[active] : undefined;
    const cfg = { duration: 260, easing: Easing.out(Easing.cubic) };
    barX.value = withTiming(l ? l.x : barX.value, cfg);
    barW.value = withTiming(l ? l.width : 0, cfg);
  }, [active, layouts, barX, barW]);

  const bar = useAnimatedStyle(() => ({ left: barX.value, width: barW.value }));

  const onLinkLayout = (path: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => (prev[path]?.x === x && prev[path]?.width === width ? prev : { ...prev, [path]: { x, width } }));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.inner}>
        <PressableScale onPress={() => router.push('/')} accessibilityRole="link" scaleTo={0.98}>
          <Text style={styles.logo}>PreFinder</Text>
        </PressableScale>

        <View style={styles.links}>
          {LINKS.map((l) => (
            <PressableScale key={l.path} onPress={() => router.push(l.path as any)} onLayout={onLinkLayout(l.path)} accessibilityRole="link" style={styles.link} scaleTo={0.98}>
              <Text style={[styles.linkText, active === l.path && styles.linkActive]}>{l.label}</Text>
            </PressableScale>
          ))}
          <Animated.View style={[styles.bar, bar]} />
        </View>

        <View style={styles.right}>
          <Button title="Lobi kur" icon="add" size="sm" onPress={onCreateLobby} />
          {Platform.OS === 'web' && (
            <IconButton icon={themeMode === 'light' ? 'moon-outline' : 'sunny-outline'} label="Temayı değiştir" onPress={toggleTheme} />
          )}
          <IconButton icon="notifications-outline" label="Bildirimler" dot={hasUnread} onPress={onOpenNotifications} />
          <PressableScale onPress={() => router.push('/profile')} accessibilityLabel="Profil" scaleTo={0.94} style={[styles.avatarRing, pathname === '/profile' && { borderColor: Colors.primary }]}>
            <Avatar base64={profilePic} name={username} size={34} />
          </PressableScale>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { backgroundColor: Colors.background, borderBottomWidth: 1, borderBottomColor: Colors.border, zIndex: 100 },
  inner: { height: 64, width: '100%', maxWidth: MaxWidth.page + 64, alignSelf: 'center', paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', gap: 32 },
  logo: { fontSize: 26, fontWeight: '700', color: Colors.primary },
  links: { flex: 1, flexDirection: 'row', alignSelf: 'stretch', gap: 24 },
  link: { justifyContent: 'center', paddingHorizontal: 2 },
  linkText: { color: Colors.gray, fontSize: 15, fontWeight: '500' },
  linkActive: { color: Colors.text, fontWeight: '600' },
  bar: { position: 'absolute', bottom: -1, height: 2, borderRadius: 1, backgroundColor: Colors.primary },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarRing: { borderRadius: 20, borderWidth: 2, borderColor: 'transparent', padding: 1 },
});
