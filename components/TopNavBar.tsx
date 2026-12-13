import React, { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, useWindowDimensions, Image } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, getThemeMode, subscribeTheme, toggleTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';
import { auth, db } from '@/firebaseConfig';
import { doc, onSnapshot } from 'firebase/firestore';

interface TopNavBarProps {
  onOpenNotifications: () => void;
  onOpenAIChatbot: () => void;
  hasUnread?: boolean;
}

export const TopNavBar = ({ onOpenNotifications, onOpenAIChatbot, hasUnread = false }: TopNavBarProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web' && width >= 768;

  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState(getThemeMode());

  useEffect(() => {
    const unsubTheme = subscribeTheme((newTheme) => {
      setThemeMode(newTheme);
    });
    return () => unsubTheme();
  }, []);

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

  const isActive = (path: string) => pathname === path;

  return (
    <View style={[styles.topNav, { backgroundColor: Colors.background, borderBottomColor: Colors.border }]}>
      <View style={styles.navLeft}>
        <TouchableOpacity onPress={() => router.push('/')}>
          <Text style={styles.logoText}>PreFinder</Text>
        </TouchableOpacity>
      </View>

      {isWeb && (
        <View style={styles.navCenter}>
          <TouchableOpacity 
            style={styles.navLink}
            onPress={() => router.push('/')}
          >
            <Text style={[styles.navLinkText, isActive('/') && styles.navLinkActive]}>Lobiler</Text>
            {isActive('/') && <View style={styles.navLinkBar} />}
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navLink}
            onPress={() => router.push('/report')}
          >
            <Text style={[styles.navLinkText, isActive('/report') && styles.navLinkActive]}>Şikayet</Text>
            {isActive('/report') && <View style={styles.navLinkBar} />}
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navLink}
            onPress={() => router.push('/forum')}
          >
            <Text style={[styles.navLinkText, isActive('/forum') && styles.navLinkActive]}>Forum</Text>
            {isActive('/forum') && <View style={styles.navLinkBar} />}
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.navRight}>
        <TouchableOpacity 
          style={styles.iconButton}
          onPress={toggleTheme}
        >
          <Ionicons 
            name={themeMode === 'light' ? "moon-outline" : "sunny-outline"} 
            size={22} 
            color={Colors.text} 
          />
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.iconButton}
          onPress={onOpenAIChatbot}
        >
          <Ionicons name="sparkles-outline" size={22} color={Colors.primary} />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.iconButton}
          onPress={onOpenNotifications}
        >
          <View>
            <Ionicons name="notifications-outline" size={22} color={Colors.text} />
            {hasUnread && <View style={styles.badge} />}
          </View>
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.profileBox}
          onPress={() => router.push('/profile')}
        >
          <View style={styles.profileAvatarSmall}>
            {profilePic ? (
              <Image 
                source={{ uri: `data:image/jpeg;base64,${profilePic}` }} 
                style={styles.avatarImage} 
              />
            ) : (
              <Ionicons name="person" size={18} color={Colors.gray} />
            )}
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  topNav: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    borderBottomWidth: 1,
    zIndex: 100,
  },
  navLeft: {
    flex: 1,
  },
  navCenter: {
    flex: 2,
    flexDirection: 'row',
    justifyContent: 'center',
    alignSelf: 'stretch',
    gap: 28,
  },
  navRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
  },
  logoText: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.primary,
  },
  navLink: {
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  navLinkText: {
    color: Colors.gray,
    fontSize: 15,
    fontWeight: '500',
  },
  navLinkActive: {
    color: Colors.text,
    fontWeight: '600',
  },
  navLinkBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
    height: 2,
    backgroundColor: Colors.primary,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  profileBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginLeft: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  profileAvatarSmall: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 0,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: Colors.background,
  },
});
