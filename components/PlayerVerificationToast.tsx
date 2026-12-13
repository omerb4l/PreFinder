import React, { useState, useEffect, useMemo } from 'react';

import { View, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Button } from '@/components/ui/kit';
import { useLayout } from '@/components/ui/useLayout';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { auth, db } from '@/firebaseConfig';
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { verifyPlayerPresence } from '@/services/matchService';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';

const VERIFY_PROMPT_DELAY_MS = 2 * 60 * 1000;

export const PlayerVerificationToast = () => {
  const { isPhone } = useLayout();
  const insets = useSafeAreaInsets();
  const [acceptedRequests, setAcceptedRequests] = useState<any[]>([]);
  const [now, setNow] = useState(Date.now());
  const [playerName, setPlayerName] = useState('');
  const [loadingName, setLoadingName] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [visibleRequest, setVisibleRequest] = useState<any>(null);
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(50);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    // Listen to requests where current user is receiver (leader) and status is 'accepted'
    const q = query(
      collection(db, 'requests'),
      where('receiverId', '==', user.uid),
      where('status', '==', 'accepted')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAcceptedRequests(
        snapshot.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
      );
    }, (error) => {
      console.error('Error listening to accepted requests for toast:', error);
    });

    return () => unsubscribe();
  }, []);

  // Re-check every 15s so a request becomes due without a new snapshot
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Asking "did they join?" the moment the leader accepts makes no sense: the player
  // hasn't had time to enter the party code. Wait a couple of minutes after acceptance.
  const activeRequest = useMemo(() => {
    return acceptedRequests.find((r) => {
      const acceptedMs = r.acceptedAt?.toMillis?.();
      return acceptedMs === undefined || now - acceptedMs >= VERIFY_PROMPT_DELAY_MS;
    }) ?? null;
  }, [acceptedRequests, now]);

  useEffect(() => {
    if (!activeRequest) setPlayerName('');
  }, [activeRequest]);

  // Sync animation states
  useEffect(() => {
    if (activeRequest) {
      setVisibleRequest(activeRequest);
      opacity.value = withTiming(1, { duration: 300 });
      translateY.value = withTiming(0, { duration: 300 });
    } else {
      opacity.value = withTiming(0, { duration: 300 }, (finished) => {
        if (finished) {
          runOnJS(setVisibleRequest)(null);
        }
      });
      translateY.value = withTiming(50, { duration: 300 });
    }
  }, [activeRequest?.id]);

  // Fetch player details when active request changes
  useEffect(() => {
    if (!visibleRequest) return;

    const fetchPlayerName = async () => {
      setLoadingName(true);
      try {
        const userRef = doc(db, 'users', visibleRequest.requesterId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const data = userSnap.data();
          setPlayerName(data.riotId || data.username || 'Bilinmeyen Oyuncu');
        } else {
          setPlayerName('Bilinmeyen Oyuncu');
        }
      } catch (err) {
        console.error('Error fetching player name for toast:', err);
        setPlayerName('Bilinmeyen Oyuncu');
      } finally {
        setLoadingName(false);
      }
    };

    fetchPlayerName();
  }, [visibleRequest]);

  const handleAction = async (didJoin: boolean) => {
    if (!visibleRequest || processing) return;

    setProcessing(true);
    try {
      await verifyPlayerPresence(
        visibleRequest.lobbyId,
        visibleRequest.receiverId,
        visibleRequest.requesterId,
        didJoin,
        visibleRequest.id
      );
    } catch (err) {
      console.error('Error verifying presence from toast:', err);
      const msg = 'İşlem kaydedilemedi. Lütfen tekrar deneyin.';
      notify(msg, 'Hata');
    } finally {
      setProcessing(false);
    }
  };

  const animatedWrapperStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
      transform: [{ translateY: translateY.value }],
    };
  });

  if (!visibleRequest) return null;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        isPhone ? { top: insets.top + 64, left: 12, right: 12 } : { bottom: 24, left: 24, width: 360 },
        animatedWrapperStyle,
      ]}
    >
      <View style={styles.card}>
        <View style={styles.icon}>
          <Ionicons name="people" size={18} color={Colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <Text style={styles.text}>
            {loadingName ? 'Oyuncu' : <Text style={styles.name}>{playerName}</Text>} lobine geldi mi?
          </Text>
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <Button title="Geldi" variant="success" size="sm" full loading={processing} onPress={() => handleAction(true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Gelmedi" variant="secondary" size="sm" full disabled={processing} onPress={() => handleAction(false)} />
            </View>
          </View>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', zIndex: 60 },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 12px 32px rgba(0,0,0,0.3)' } as any) : { elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } }),
  },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  text: { color: Colors.text, fontSize: 15, lineHeight: 21 },
  name: { color: Colors.text, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
});
