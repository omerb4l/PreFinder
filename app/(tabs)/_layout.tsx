import { Tabs } from 'expo-router';
import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, getThemeMode, subscribeTheme } from '@/constants/theme';
import { TopNavBar } from '@/components/TopNavBar';
import { NotificationsModal } from '@/components/NotificationsModal';
import { CreateLobbyModal } from '@/components/CreateLobbyModal';
import { PlayerVerificationToast } from '@/components/PlayerVerificationToast';
import { FloatingChat } from '@/components/FloatingChat';
import { IconButton } from '@/components/ui/kit';
import { useLayout } from '@/components/ui/useLayout';
import { auth, db } from '@/firebaseConfig';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const tabIcon = (name: IconName, active: IconName) => {
  const TabIcon = ({ color, focused }: { color: string; focused: boolean }) => (
    <Ionicons size={23} name={focused ? active : name} color={color} />
  );
  return TabIcon;
};

export default function TabLayout() {
  const { isPhone } = useLayout();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isLobbyModalOpen, setIsLobbyModalOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [, setThemeMode] = useState(getThemeMode());

  useEffect(() => subscribeTheme((t) => setThemeMode(t)), []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const qIncoming = query(collection(db, 'requests'), where('receiverId', '==', user.uid), where('status', '==', 'pending'));
    const qAccepted = query(collection(db, 'requests'), where('requesterId', '==', user.uid), where('status', '==', 'accepted'));

    let incomingCount = 0;
    let acceptedCount = 0;
    const unsubIncoming = onSnapshot(qIncoming, (snapshot) => {
      incomingCount = snapshot.docs.length;
      setUnreadCount(incomingCount + acceptedCount);
    });
    const unsubAccepted = onSnapshot(qAccepted, (snapshot) => {
      acceptedCount = snapshot.docs.length;
      setUnreadCount(incomingCount + acceptedCount);
    });
    return () => {
      unsubIncoming();
      unsubAccepted();
    };
  }, []);

  return (
    <View style={styles.container}>
      {!isPhone && (
        <TopNavBar
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onCreateLobby={() => setIsLobbyModalOpen(true)}
          hasUnread={unreadCount > 0}
        />
      )}

      {isPhone && (
        <SafeAreaView style={styles.mobileHeaderWrapper} edges={['top', 'left', 'right']}>
          <View style={styles.mobileHeader}>
            <Text style={styles.logoText}>PreFinder</Text>
            <IconButton icon="notifications-outline" label="Bildirimler" dot={unreadCount > 0} onPress={() => setIsNotificationsOpen(true)} />
          </View>
        </SafeAreaView>
      )}

      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: Colors.primary,
          tabBarInactiveTintColor: Colors.gray,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          tabBarStyle: {
            display: isPhone ? 'flex' : 'none',
            backgroundColor: Colors.surface,
            borderTopWidth: 1,
            borderTopColor: Colors.border,
            height: Platform.OS === 'ios' ? 86 : 64,
            paddingTop: 6,
            paddingBottom: Platform.OS === 'ios' ? 28 : 8,
          },
          sceneStyle: { backgroundColor: Colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Lobiler', tabBarIcon: tabIcon('people-outline', 'people') }} />
        <Tabs.Screen name="forum" options={{ title: 'Forum', tabBarIcon: tabIcon('chatbubbles-outline', 'chatbubbles') }} />
        <Tabs.Screen
          name="create"
          options={{
            title: 'Lobi kur',
            tabBarLabel: () => null,
            tabBarAccessibilityLabel: 'Lobi kur',
            tabBarIcon: () => (
              <View style={styles.createTab}>
                <Ionicons size={26} name="add" color={Colors.background} />
              </View>
            ),
          }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              setIsLobbyModalOpen(true);
            },
          }}
        />
        <Tabs.Screen name="report" options={{ title: 'Şikayet', tabBarIcon: tabIcon('flag-outline', 'flag') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: tabIcon('person-outline', 'person') }} />
      </Tabs>

      <NotificationsModal isVisible={isNotificationsOpen} onClose={() => setIsNotificationsOpen(false)} />
      <CreateLobbyModal isVisible={isLobbyModalOpen} onClose={() => setIsLobbyModalOpen(false)} />
      <PlayerVerificationToast />
      <FloatingChat />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  mobileHeaderWrapper: { backgroundColor: Colors.background, borderBottomWidth: 1, borderBottomColor: Colors.border },
  mobileHeader: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  logoText: { fontSize: 24, fontWeight: '700', color: Colors.primary },
  createTab: {
    width: 48,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Platform.OS === 'ios' ? 6 : 2,
  },
});
