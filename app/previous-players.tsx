import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, Badge, Button, EmptyState, Field, Loading, Screen, StackHeader } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { auth, db } from '@/firebaseConfig';
import { rateTeammate } from '@/services/matchService';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import Animated from 'react-native-reanimated';

interface MatchHistoryItem {
  id: string;
  lobbyId: string;
  leaderId: string;
  playerId: string;
  timestamp: any;
  leaderRated: boolean;
  playerRated: boolean;
}

interface MatchHistoryDetails extends MatchHistoryItem {
  teammateId: string;
  teammateName: string;
  teammatePhoto: string | null;
  teammateRiotId: string;
  isExpired: boolean;
  alreadyRated: boolean;
}

export default function PreviousPlayersScreen() {
  const router = useRouter();

  const [matches, setMatches] = useState<MatchHistoryDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ratingStates, setRatingStates] = useState<Record<string, { rating: number; note: string; submitting: boolean }>>({});

  const fetchMatchHistory = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      // Query 1: current user is the leader
      const qLeader = query(
        collection(db, 'match_history'),
        where('leaderId', '==', user.uid)
      );

      // Query 2: current user is the player
      const qPlayer = query(
        collection(db, 'match_history'),
        where('playerId', '==', user.uid)
      );

      const [snapLeader, snapPlayer] = await Promise.all([
        getDocs(qLeader),
        getDocs(qPlayer)
      ]);

      const rawMatches: MatchHistoryItem[] = [];
      
      snapLeader.forEach((doc) => {
        rawMatches.push({ id: doc.id, ...doc.data() } as MatchHistoryItem);
      });
      snapPlayer.forEach((doc) => {
        // Prevent duplicate push just in case leaderId == playerId (shouldn't happen)
        if (!rawMatches.some(m => m.id === doc.id)) {
          rawMatches.push({ id: doc.id, ...doc.data() } as MatchHistoryItem);
        }
      });

      // Sort by timestamp descending
      rawMatches.sort((a, b) => {
        const tA = a.timestamp?.toMillis() || 0;
        const tB = b.timestamp?.toMillis() || 0;
        return tB - tA;
      });

      // Fetch teammate details and compute metadata
      const enrichedMatchesPromises = rawMatches.map(async (match) => {
        const teammateId = user.uid === match.leaderId ? match.playerId : match.leaderId;
        let teammateName = 'Bilinmeyen Oyuncu';
        let teammatePhoto = null;
        let teammateRiotId = '';

        try {
          const teammateRef = doc(db, 'users', teammateId);
          const teammateSnap = await getDoc(teammateRef);
          if (teammateSnap.exists()) {
            const data = teammateSnap.data();
            teammateName = data.username || 'Bilinmeyen Oyuncu';
            teammatePhoto = data.profilePicBase64 || null;
            teammateRiotId = data.riotId || '';
          }
        } catch (err) {
          console.warn('Error fetching teammate profile:', err);
        }

        const matchTime = match.timestamp?.toMillis() || Date.now();
        const isExpired = Date.now() - matchTime > 24 * 60 * 60 * 1000;
        const alreadyRated = user.uid === match.leaderId ? match.leaderRated : match.playerRated;

        return {
          ...match,
          teammateId,
          teammateName,
          teammatePhoto,
          teammateRiotId,
          isExpired,
          alreadyRated
        };
      });

      const enrichedMatches = await Promise.all(enrichedMatchesPromises);
      setMatches(enrichedMatches);

      // Initialize rating input states
      const initialStates: typeof ratingStates = {};
      enrichedMatches.forEach(m => {
        if (!m.alreadyRated && !m.isExpired) {
          initialStates[m.id] = { rating: 5, note: '', submitting: false };
        }
      });
      setRatingStates(initialStates);

    } catch (error) {
      console.error('Error fetching match history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMatchHistory();
  }, [fetchMatchHistory]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchMatchHistory();
  };

  const handleRateTeammate = async (matchId: string) => {
    const user = auth.currentUser;
    const state = ratingStates[matchId];
    if (!user || !state || state.submitting) return;

    // Set submitting
    setRatingStates(prev => ({
      ...prev,
      [matchId]: { ...prev[matchId], submitting: true }
    }));

    try {
      const match = matches.find(m => m.id === matchId);
      if (!match) return;

      await rateTeammate({
        matchId,
        raterId: user.uid,
        leaderId: match.leaderId,
        teammateId: match.teammateId,
        teammateLabel: match.teammateRiotId || match.teammateName,
        rating: state.rating,
        note: state.note,
      });


      // Update state locally to hide rating inputs
      setMatches(prev => prev.map(m => m.id === matchId ? { ...m, alreadyRated: true } : m));

    } catch (error) {
      console.error('Error submitting teammate rating:', error);
      const msg = error instanceof Error && error.message ? error.message : 'Değerlendirme kaydedilirken bir hata oluştu.';
      notify(msg, 'Hata');
    } finally {
      setRatingStates(prev => ({
        ...prev,
        [matchId]: { ...prev[matchId], submitting: false }
      }));
    }
  };

  const handleStarSelect = (matchId: string, starRating: number) => {
    setRatingStates(prev => ({
      ...prev,
      [matchId]: { ...prev[matchId], rating: starRating }
    }));
  };

  const handleNoteChange = (matchId: string, text: string) => {
    setRatingStates(prev => ({
      ...prev,
      [matchId]: { ...prev[matchId], note: text }
    }));
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  return (
    <View style={styles.root}>
      <StackHeader title="Birlikte oynadıkların" onBack={goBack} />
      {loading ? (
        <Loading />
      ) : (
        <Screen width="narrow" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>
          {matches.length === 0 ? (
            <EmptyState icon="people-outline" title="Henüz maç yok" body="Bir lobide onaylanan maçların burada listelenir." />
          ) : (
            <View style={{ gap: 10 }}>
              {matches.map((item) => {
                const state = ratingStates[item.id] || { rating: 5, note: '', submitting: false };
                const when = item.timestamp?.toDate ? item.timestamp.toDate().toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                return (
                  <Animated.View key={item.id} layout={Motion.layout} style={styles.item}>
                    <View style={styles.head}>
                      <Avatar base64={item.teammatePhoto} size={44} name={item.teammateRiotId || item.teammateName} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>{item.teammateRiotId || item.teammateName}</Text>
                        <Text style={styles.muted}>{when}</Text>
                      </View>
                      {item.alreadyRated && <Badge label="Puanlandı" icon="checkmark" tone="success" />}
                      {!item.alreadyRated && item.isExpired && <Badge label="Süre doldu" />}
                    </View>
                    {!item.alreadyRated && !item.isExpired && (
                      <View style={styles.rate}>
                        <Text style={styles.label}>Bu oyuncuyu puanla</Text>
                        <View style={styles.stars}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <PressableScale key={star} onPress={() => handleStarSelect(item.id, star)} scaleTo={0.85} accessibilityLabel={`${star} yıldız`}>
                              <Ionicons name={star <= state.rating ? 'star' : 'star-outline'} size={30} color={star <= state.rating ? Colors.primary : Colors.gray} />
                            </PressableScale>
                          ))}
                        </View>
                        <Field placeholder="Kısa bir not, isteğe bağlı" value={state.note} onChangeText={(t) => handleNoteChange(item.id, t)} multiline maxLength={150} />
                        <Button title="Puanı gönder" size="sm" loading={state.submitting} onPress={() => handleRateTeammate(item.id)} style={{ alignSelf: 'flex-start' }} />
                      </View>
                    )}
                  </Animated.View>
                );
              })}
            </View>
          )}
        </Screen>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  item: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: Colors.gray, fontSize: 13 },
  rate: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  label: { color: Colors.gray, fontSize: 13, fontWeight: '600' },
  stars: { flexDirection: 'row', gap: 6 },
});
