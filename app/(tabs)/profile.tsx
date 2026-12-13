import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, Badge, Button, Card, EmptyState, Field, Loading, Screen, Segmented, StackHeader } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { confirmAsync, notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { VALORANT_RANKS } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { rateTeammate } from '@/services/matchService';
import { signOut } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where, getDocs, getDoc } from 'firebase/firestore';
import { EditProfileModal } from '@/components/EditProfileModal';
import Animated from 'react-native-reanimated';

interface ReviewItem {
  id: string;
  rating: number;
  note: string;
  timestamp: any;
  reviewerId: string;
  reviewerName: string;
  reviewerPhoto: string | null;
}

export default function ProfileScreen() {
  const { isDesktop, isPhone } = useLayout();
  const router = useRouter();
  const { targetUserId } = useLocalSearchParams<{ targetUserId?: string }>();


  // Determine if viewing own profile
  const isOwnProfile = !targetUserId || targetUserId === auth.currentUser?.uid;
  const displayUserId = isOwnProfile ? auth.currentUser?.uid : targetUserId;

  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);

  // Reviews states
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [calculatedAverage, setCalculatedAverage] = useState<number | null>(null);

  // Profile primary tab state
  const [profileTab, setProfileTab] = useState<'genel' | 'matches'>('genel');

  // Sub-tabs states (Inside "Genel" tab)
  const [activeTab, setActiveTab] = useState<'reviews' | 'posts' | 'comments'>('reviews');
  const [userPosts, setUserPosts] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [userComments, setUserComments] = useState<any[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);

  // Match History states
  const [matches, setMatches] = useState<any[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [ratingStates, setRatingStates] = useState<Record<string, { rating: number; note: string; submitting: boolean }>>({});

  const handleLogout = async () => {
    const performSignOut = async () => {
      try {
        await signOut(auth);
        router.replace('/login');
      } catch (error) {
        console.error("Logout error:", error);
      }
    };

    if (await confirmAsync('Çıkış yap', 'Hesabından çıkış yapmak istediğine emin misin?', 'Çıkış yap', true)) {
      await performSignOut();
    }
  };

  // 1. Listen for user document changes
  useEffect(() => {
    if (!displayUserId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubDoc = onSnapshot(doc(db, 'users', displayUserId), (docSnap) => {
      if (docSnap.exists()) {
        setUserData(docSnap.data());
      }
      setLoading(false);
    }, (error) => {
      console.error("Snapshot error:", error);
      setLoading(false);
    });

    return () => unsubDoc();
  }, [displayUserId]);

  // 2. Fetch match_history reviews for target user
  useEffect(() => {
    if (!displayUserId) return;

    const fetchReviews = async () => {
      setLoadingReviews(true);
      try {
        const q1 = query(
          collection(db, 'match_history'),
          where('playerId', '==', displayUserId),
          where('leaderRated', '==', true)
        );

        const q2 = query(
          collection(db, 'match_history'),
          where('leaderId', '==', displayUserId),
          where('playerRated', '==', true)
        );

        const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

        const rawReviews: any[] = [];
        
        snap1.forEach((dSnap) => {
          const data = dSnap.data();
          if (data && data.leaderRating !== undefined && data.leaderRating !== null) {
            rawReviews.push({
              id: dSnap.id,
              rating: Number(data.leaderRating),
              note: data.leaderNote || '',
              timestamp: data.timestamp,
              reviewerId: data.leaderId
            });
          }
        });

        snap2.forEach((dSnap) => {
          const data = dSnap.data();
          if (data && data.playerRating !== undefined && data.playerRating !== null) {
            rawReviews.push({
              id: dSnap.id,
              rating: Number(data.playerRating),
              note: data.playerNote || '',
              timestamp: data.timestamp,
              reviewerId: data.playerId
            });
          }
        });

        rawReviews.sort((a, b) => {
          const tA = a.timestamp?.toMillis() || 0;
          const tB = b.timestamp?.toMillis() || 0;
          return tB - tA;
        });

        const enrichedReviewsPromises = rawReviews.map(async (rev) => {
          let reviewerName = 'Bilinmeyen Oyuncu';
          let reviewerPhoto = null;

          try {
            const revSnap = await getDoc(doc(db, 'users', rev.reviewerId));
            if (revSnap.exists()) {
              const rData = revSnap.data();
              reviewerName = rData.username || 'Bilinmeyen Oyuncu';
              reviewerPhoto = rData.profilePicBase64 || null;
            }
          } catch (err) {
            console.warn('Error fetching reviewer data:', err);
          }

          return {
            ...rev,
            reviewerName,
            reviewerPhoto
          };
        });

        const enrichedReviews = await Promise.all(enrichedReviewsPromises);
        setReviews(enrichedReviews);

        if (enrichedReviews.length > 0) {
          const total = enrichedReviews.reduce((sum, r) => sum + r.rating, 0);
          setCalculatedAverage(parseFloat((total / enrichedReviews.length).toFixed(1)));
        } else {
          setCalculatedAverage(null);
        }

      } catch (err) {
        console.error('Error fetching player reviews:', err);
      } finally {
        setLoadingReviews(false);
      }
    };

    fetchReviews();
  }, [displayUserId]);

  // 3. Fetch forum posts for target user
  useEffect(() => {
    if (!displayUserId) return;

    const fetchUserPosts = async () => {
      setLoadingPosts(true);
      try {
        const postsRef = collection(db, 'forum_posts');
        const qPosts = query(postsRef, where('authorId', '==', displayUserId));
        const snapPosts = await getDocs(qPosts);
        
        const fetchedPosts: any[] = [];
        snapPosts.forEach((docSnap) => {
          fetchedPosts.push({ id: docSnap.id, ...docSnap.data() });
        });

        fetchedPosts.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return tB - tA;
        });

        setUserPosts(fetchedPosts);
      } catch (err) {
        console.error('Error fetching user forum posts:', err);
      } finally {
        setLoadingPosts(false);
      }
    };

    fetchUserPosts();
  }, [displayUserId]);

  // 4. Fetch forum comments/replies for target user
  useEffect(() => {
    if (!displayUserId) return;

    const fetchUserComments = async () => {
      setLoadingComments(true);
      try {
        const commentsRef = collection(db, 'forum_comments');
        const qComments = query(commentsRef, where('authorId', '==', displayUserId));
        const snapComments = await getDocs(qComments);
        
        const rawComments: any[] = [];
        snapComments.forEach((docSnap) => {
          rawComments.push({ id: docSnap.id, ...docSnap.data() });
        });

        rawComments.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return tB - tA;
        });

        const enrichedCommentsPromises = rawComments.slice(0, 20).map(async (comm) => {
          let postTitle = 'Silinmiş Konu';
          try {
            const postDoc = await getDoc(doc(db, 'forum_posts', comm.postId));
            if (postDoc.exists()) {
              postTitle = postDoc.data().title || 'Başlıksız Konu';
            }
          } catch (e) {
            console.warn('Error fetching parent post title:', e);
          }
          return {
            ...comm,
            postTitle
          };
        });

        const enrichedComments = await Promise.all(enrichedCommentsPromises);
        setUserComments(enrichedComments);
      } catch (err) {
        console.error('Error fetching user forum comments:', err);
      } finally {
        setLoadingComments(false);
      }
    };

    fetchUserComments();
  }, [displayUserId]);

  // 5. Fetch Match History when tab selected
  useEffect(() => {
    if (profileTab === 'matches') {
      fetchMatchHistory();
    }
  }, [profileTab, displayUserId]);

  const fetchMatchHistory = async () => {
    if (!displayUserId) return;
    setLoadingMatches(true);
    try {
      const qLeader = query(
        collection(db, 'match_history'),
        where('leaderId', '==', displayUserId)
      );

      const qPlayer = query(
        collection(db, 'match_history'),
        where('playerId', '==', displayUserId)
      );

      const [snapLeader, snapPlayer] = await Promise.all([
        getDocs(qLeader),
        getDocs(qPlayer)
      ]);

      const rawMatches: any[] = [];
      snapLeader.forEach((doc) => {
        rawMatches.push({ id: doc.id, ...doc.data() });
      });
      snapPlayer.forEach((doc) => {
        if (!rawMatches.some(m => m.id === doc.id)) {
          rawMatches.push({ id: doc.id, ...doc.data() });
        }
      });

      rawMatches.sort((a, b) => {
        const tA = a.timestamp?.toMillis() || 0;
        const tB = b.timestamp?.toMillis() || 0;
        return tB - tA;
      });

      const enrichedMatchesPromises = rawMatches.map(async (match) => {
        const teammateId = displayUserId === match.leaderId ? match.playerId : match.leaderId;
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
        const loggedInUser = auth.currentUser?.uid;
        const alreadyRated = loggedInUser === match.leaderId ? match.leaderRated : match.playerRated;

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

      const initialStates: typeof ratingStates = {};
      enrichedMatches.forEach(m => {
        const loggedInUser = auth.currentUser?.uid;
        const alreadyRated = loggedInUser === m.leaderId ? m.leaderRated : m.playerRated;
        if (!alreadyRated && !m.isExpired && isOwnProfile) {
          initialStates[m.id] = { rating: 5, note: '', submitting: false };
        }
      });
      setRatingStates(initialStates);
    } catch (err) {
      console.error('Error fetching match history:', err);
    } finally {
      setLoadingMatches(false);
    }
  };

  const handleRateTeammate = async (matchId: string) => {
    const user = auth.currentUser;
    const state = ratingStates[matchId];
    if (!user || !state || state.submitting) return;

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


      setMatches(prev => prev.map(m => m.id === matchId ? { ...m, alreadyRated: true } : m));

    } catch (error) {
      console.error('Error submitting teammate rating:', error);
      notify('Değerlendirme kaydedilemedi. Tekrar dene.', 'Hata');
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


  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (loading) {
    return (
      <View style={styles.root}>
        {!isOwnProfile && <StackHeader title="Profil" onBack={goBack} />}
        <Loading />
      </View>
    );
  }

  if (!userData) {
    return (
      <View style={styles.root}>
        {!isOwnProfile && <StackHeader title="Profil" onBack={goBack} />}
        <EmptyState icon="person-outline" title="Oyuncu bulunamadı" body="Hesap silinmiş olabilir." />
      </View>
    );
  }

  const fmtDate = (ts: any, withTime = false) =>
    ts?.toDate
      ? ts.toDate().toLocaleString('tr-TR', withTime ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' })
      : '';

  const stars = (score: number, size = 15) => (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= Math.round(score) ? 'star' : 'star-outline'} size={size} color={i <= Math.round(score) ? Colors.primary : Colors.gray} />
      ))}
    </View>
  );

  const rank = userData.rank && VALORANT_RANKS[userData.rank as keyof typeof VALORANT_RANKS];
  const ratingValue = calculatedAverage !== null ? String(calculatedAverage) : userData.rating ? Number(userData.rating).toFixed(1) : null;
  const ROLE_NAMES: Record<string, string> = { Duelist: 'Düellocu', Sentinel: 'Gözcü', Initiator: 'Öncü', Controller: 'Kontrol uzmanı' };
  const tab = profileTab === 'matches' ? 'matches' : activeTab;
  const setTab = (k: 'reviews' | 'posts' | 'comments' | 'matches') => {
    if (k === 'matches') setProfileTab('matches');
    else {
      setProfileTab('genel');
      setActiveTab(k);
    }
  };

  const hero = (
    <Card style={styles.hero}>
      <View style={[styles.heroRow, isPhone && styles.heroRowPhone]}>
        <Avatar base64={userData.profilePicBase64} size={isPhone ? 84 : 96} name={userData.riotId || userData.username} />
        <View style={[styles.heroInfo, isPhone && { alignItems: 'center' }]}>
          <Text style={[styles.heroName, isPhone && { textAlign: 'center' }]}>{userData.riotId || userData.username}</Text>
          {!!userData.bio && <Text style={[styles.heroBio, isPhone && { textAlign: 'center' }]} numberOfLines={3}>{userData.bio}</Text>}
          <View style={[styles.badges, isPhone && { justifyContent: 'center' }]}>
            <Badge label={ratingValue ? `${ratingValue} puan, ${reviews.length} değerlendirme` : 'Henüz puan yok'} icon="star" tone={ratingValue ? 'primary' : 'neutral'} />
            {userData.verificationStatus === 'verified' && <Badge label="Rütbe doğrulandı" icon="shield-checkmark" tone="success" />}
          </View>
        </View>
      </View>
      {isOwnProfile && (
        <View style={[styles.heroActions, isPhone && { justifyContent: 'center' }]}>
          <Button title="Profili düzenle" icon="create-outline" variant="secondary" size="sm" onPress={() => setIsEditModalVisible(true)} />
          {userData.role === 'admin' && <Button title="Yönetim paneli" icon="shield-outline" variant="secondary" size="sm" onPress={() => router.push('/admin')} />}
          <Button title="Çıkış yap" icon="log-out-outline" variant="ghost" size="sm" onPress={handleLogout} />
        </View>
      )}
    </Card>
  );

  const side = (
    <View style={{ gap: 12 }}>
      <Card>
        <Text style={styles.cardTitle}>Rütbe</Text>
        <View style={styles.rankRow}>
          {rank ? <Image source={rank.icon} style={styles.rankIcon} /> : <Ionicons name="trophy-outline" size={32} color={Colors.gray} />}
          <View style={{ flex: 1 }}>
            <Text style={styles.rankName}>{rank ? rank.name : 'Rütbe yok'}</Text>
            {isOwnProfile && userData.verificationStatus === 'pending' && <Text style={styles.muted}>Onay bekleniyor</Text>}
            {isOwnProfile && userData.verificationStatus === 'rejected' && <Text style={[styles.muted, { color: Colors.primary }]}>Onay reddedildi</Text>}
          </View>
        </View>
        <Text style={[styles.cardTitle, { marginTop: 16 }]}>Roller</Text>
        <View style={styles.wrap}>
          {userData.mainAgents?.length ? (
            userData.mainAgents.map((a: string) => <Badge key={a} label={ROLE_NAMES[a] ?? a} />)
          ) : (
            <Text style={styles.muted}>Rol seçilmedi</Text>
          )}
        </View>
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Lobiler</Text>
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{userData.lobbiesCreated || 0}</Text>
            <Text style={styles.muted}>kurduğu</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statNum}>{userData.lobbiesJoined || 0}</Text>
            <Text style={styles.muted}>katıldığı</Text>
          </View>
        </View>
      </Card>
    </View>
  );

  const loadingFor = tab === 'reviews' ? loadingReviews : tab === 'posts' ? loadingPosts : tab === 'comments' ? loadingComments : loadingMatches;

  const tabBody = loadingFor ? (
    <Loading />
  ) : tab === 'reviews' ? (
    reviews.length === 0 ? (
      <EmptyState icon="star-outline" title="Henüz değerlendirme yok" body="Birlikte oynayan oyuncular maçtan sonra puan verebilir." />
    ) : (
      reviews.map((item) => (
        <Animated.View key={item.id} entering={Motion.fade} style={styles.listItem}>
          <View style={styles.itemHead}>
            <Avatar base64={item.reviewerPhoto} size={32} name={item.reviewerName} />
            <Text style={styles.itemName} numberOfLines={1}>{item.reviewerName}</Text>
            <Text style={styles.muted}>{fmtDate(item.timestamp)}</Text>
          </View>
          {stars(item.rating)}
          {!!item.note.trim() && <Text style={styles.itemBody}>{item.note.trim()}</Text>}
        </Animated.View>
      ))
    )
  ) : tab === 'posts' ? (
    userPosts.length === 0 ? (
      <EmptyState icon="chatbox-outline" title="Henüz konu yok" body="Forumda açtığı konular burada görünür." />
    ) : (
      userPosts.map((post) => (
        <Animated.View key={post.id} entering={Motion.fade}>
          <PressableScale style={styles.listItem} scaleTo={0.99} onPress={() => router.push({ pathname: '/forum-detail', params: { postId: post.id } })}>
            <View style={styles.itemHead}>
              <Badge label={post.category} />
              <View style={{ flex: 1 }} />
              <Text style={styles.muted}>{fmtDate(post.createdAt)}</Text>
            </View>
            <Text style={styles.itemTitle} numberOfLines={2}>{post.title}</Text>
            <Text style={styles.itemBodyMuted} numberOfLines={2}>{post.content}</Text>
            <Text style={styles.muted}>{post.likesCount || 0} beğeni, {post.commentsCount || 0} yorum</Text>
          </PressableScale>
        </Animated.View>
      ))
    )
  ) : tab === 'comments' ? (
    userComments.length === 0 ? (
      <EmptyState icon="chatbubbles-outline" title="Henüz yorum yok" body="Forumda yazdığı yorumlar burada görünür." />
    ) : (
      userComments.map((c) => (
        <Animated.View key={c.id} entering={Motion.fade}>
          <PressableScale style={styles.listItem} scaleTo={0.99} onPress={() => router.push({ pathname: '/forum-detail', params: { postId: c.postId } })}>
            <View style={styles.itemHead}>
              <Ionicons name="return-down-forward" size={15} color={Colors.gray} />
              <Text style={[styles.muted, { flex: 1 }]} numberOfLines={1}>{c.postTitle}</Text>
              <Text style={styles.muted}>{fmtDate(c.createdAt)}</Text>
            </View>
            <Text style={styles.itemBody}>{c.content}</Text>
          </PressableScale>
        </Animated.View>
      ))
    )
  ) : matches.length === 0 ? (
    <EmptyState icon="people-outline" title="Henüz maç yok" body="Bir lobide onaylanan maçların burada listelenir." />
  ) : (
    matches.map((item) => {
      const state = ratingStates[item.id] || { rating: 5, note: '', submitting: false };
      return (
        <Animated.View key={item.id} entering={Motion.fade} layout={Motion.layout} style={styles.listItem}>
          <View style={styles.itemHead}>
            <Avatar base64={item.teammatePhoto} size={40} name={item.teammateRiotId || item.teammateName} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.itemName} numberOfLines={1}>{item.teammateRiotId || item.teammateName}</Text>
              <Text style={styles.muted}>{fmtDate(item.timestamp, true)}</Text>
            </View>
            {item.alreadyRated && <Badge label="Puanlandı" icon="checkmark" tone="success" />}
            {!item.alreadyRated && item.isExpired && <Badge label="Süre doldu" />}
          </View>
          {!item.alreadyRated && !item.isExpired && isOwnProfile && (
            <View style={styles.rateBox}>
              <Text style={styles.cardTitle}>Bu oyuncuyu puanla</Text>
              <View style={styles.starRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <PressableScale key={star} onPress={() => handleStarSelect(item.id, star)} scaleTo={0.85} accessibilityLabel={`${star} yıldız`}>
                    <Ionicons name={star <= state.rating ? 'star' : 'star-outline'} size={28} color={star <= state.rating ? Colors.primary : Colors.gray} />
                  </PressableScale>
                ))}
              </View>
              <Field placeholder="Kısa bir not, isteğe bağlı" value={state.note} onChangeText={(t) => handleNoteChange(item.id, t)} multiline maxLength={150} />
              <Button title="Puanı gönder" size="sm" loading={state.submitting} onPress={() => handleRateTeammate(item.id)} style={{ alignSelf: 'flex-start' }} />
            </View>
          )}
        </Animated.View>
      );
    })
  );

  const main = (
    <View style={{ gap: 12, flex: 1, minWidth: 0 }}>
      <Segmented
        options={[
          { key: 'reviews', label: isPhone ? 'Puanlar' : `Değerlendirmeler ${reviews.length}` },
          { key: 'posts', label: isPhone ? 'Konular' : `Konular ${userPosts.length}` },
          { key: 'comments', label: isPhone ? 'Yorumlar' : `Yorumlar ${userComments.length}` },
          { key: 'matches', label: 'Maçlar' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Animated.View key={tab} entering={Motion.fade} style={{ gap: 10 }}>
        {tabBody}
      </Animated.View>
    </View>
  );

  return (
    <View style={styles.root}>
      {!isOwnProfile && <StackHeader title="Profil" onBack={goBack} />}
      <Screen>
        {hero}
        {isDesktop ? (
          <View style={styles.columns}>
            <View style={{ width: 320 }}>{side}</View>
            {main}
          </View>
        ) : (
          <View style={{ gap: 16, marginTop: 16 }}>
            {side}
            {main}
          </View>
        )}
      </Screen>
      <EditProfileModal isVisible={isEditModalVisible} onClose={() => setIsEditModalVisible(false)} userData={userData} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  hero: { padding: 24, gap: 18 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  heroRowPhone: { flexDirection: 'column', gap: 14 },
  heroInfo: { flex: 1, minWidth: 0, gap: 6 },
  heroName: { color: Colors.text, fontSize: 30, fontWeight: '700' },
  heroBio: { color: Colors.gray, fontSize: 15, lineHeight: 22 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: Colors.border },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 20, marginTop: 20 },
  cardTitle: { color: Colors.gray, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankIcon: { width: 44, height: 44, resizeMode: 'contain' },
  rankName: { color: Colors.text, fontSize: 20, fontWeight: '700' },
  muted: { color: Colors.gray, fontSize: 13 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: { color: Colors.text, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statDivider: { width: 1, height: 36, backgroundColor: Colors.border },
  listItem: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 10 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { color: Colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  itemTitle: { color: Colors.text, fontSize: 17, fontWeight: '700' },
  itemBody: { color: Colors.text, fontSize: 15, lineHeight: 22 },
  itemBodyMuted: { color: Colors.gray, fontSize: 14, lineHeight: 20 },
  rateBox: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  starRow: { flexDirection: 'row', gap: 6 },
});
