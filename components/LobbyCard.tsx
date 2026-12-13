import React, { useState, useEffect } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, Badge, Button } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { confirmAsync, notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { RankType } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, doc, getDoc, deleteDoc, query, where, onSnapshot } from 'firebase/firestore';
import { closeLobby } from '@/services/matchService';
import { useRouter } from 'expo-router';
import { RankLadder } from '@/components/RankLadder';

const ROLE_LABELS: Record<string, string> = {
  entry: 'Düellocu',
  sentinel: 'Gözcü',
  initiator: 'Öncü',
  smoke: 'Kontrol uzmanı',
  any: 'Fark etmez',
};

interface LobbyCardProps {
  lobbyId: string;
  creatorId: string;
  gameMode: string;
  missingPlayers: number;
  roles: string[];
  minRank: RankType;
  maxRank: RankType;
  description?: string;
  avatarUrl?: string;
  createdAt?: any;
}

export const LobbyCard = ({
  lobbyId,
  creatorId,
  gameMode,
  missingPlayers,
  roles,
  minRank,
  maxRank,
  description,
  avatarUrl,
  createdAt
}: LobbyCardProps) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const [requestId, setRequestId] = useState<string | null>(null);
  const [requestStatus, setRequestStatus] = useState<'pending' | 'accepted' | 'verified' | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [creatorName, setCreatorName] = useState('Yükleniyor...');
  const [creatorPhoto, setCreatorPhoto] = useState<string | null>(null);
  const [creatorRating, setCreatorRating] = useState<string>('Yeni');
  const [timeLeftStr, setTimeLeftStr] = useState<string>('');

  useEffect(() => {
    if (!createdAt) {
      setTimeLeftStr('Yeni');
      return;
    }

    const calculateTimeLeft = () => {
      const createdMs = createdAt.toMillis ? createdAt.toMillis() : (createdAt.seconds * 1000);
      const totalDuration = 3 * 60 * 60 * 1000; // 3 hours
      const elapsed = Date.now() - createdMs;
      const remaining = totalDuration - elapsed;

      if (remaining <= 0) {
        return 'Süresi doldu';
      }

      const hours = Math.floor(remaining / (60 * 60 * 1000));
      const minutes = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
      
      if (hours > 0) {
        return `${hours} sa ${minutes} dk`;
      } else {
        return `${minutes} dk`;
      }
    };

    setTimeLeftStr(calculateTimeLeft());

    const interval = setInterval(() => {
      setTimeLeftStr(calculateTimeLeft());
    }, 30000); // update every 30 seconds

    return () => clearInterval(interval);
  }, [createdAt]);

  useEffect(() => {
    const fetchCreatorData = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', creatorId));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setCreatorName(data.username || 'Bilinmeyen');
          setCreatorPhoto(data.profilePicBase64 || null);
          const count = Number(data.ratingCount) || 0;
          setCreatorRating(count > 0 && data.rating ? Number(data.rating).toFixed(1) : 'Yeni');
        }
      } catch (error) {
        console.error('Error fetching creator data:', error);
      }
    };
    fetchCreatorData();
  }, [creatorId]);

  // Listen for existing request from current user (both pending and accepted)
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const q = query(
      collection(db, 'requests'),
      where('lobbyId', '==', lobbyId),
      where('requesterId', '==', user.uid),
      where('status', 'in', ['pending', 'accepted', 'verified'])
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const docSnap = snapshot.docs[0];
        setRequestId(docSnap.id);
        setRequestStatus(docSnap.data().status as 'pending' | 'accepted' | 'verified');
      } else {
        setRequestId(null);
        setRequestStatus(null);
      }
    });

    return () => unsubscribe();
  }, [lobbyId]);

  // Cooldown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);


  const currentUser = auth.currentUser;
  const isOwnLobby = currentUser && currentUser.uid === creatorId;

  const handleSendRequest = async () => {
    if (!currentUser) {
      notify('İstek göndermek için giriş yapmalısınız.', 'Hata');
      return;
    }

    if (cooldown > 0) return;

    setIsRequesting(true);
    try {
      // Check user verificationStatus
      const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
      const uData = userSnap.exists() ? userSnap.data() : {};
      if (uData.verificationStatus !== 'verified') {
        setIsRequesting(false);
        notify('Lobilere katılmak için hesabının admin tarafından onaylanması gerekiyor.', 'Onay bekleniyor');
        return;
      }

      await addDoc(collection(db, 'requests'), {
        lobbyId,
        requesterId: currentUser.uid,
        receiverId: creatorId,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error sending request:', error);
      notify('İstek gönderilemedi.', 'Hata');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!requestId) return;

    setIsRequesting(true);
    try {
      await deleteDoc(doc(db, 'requests', requestId));
      setCooldown(10); // 10 second cooldown
    } catch (error) {
      console.error('Error canceling request:', error);
      notify('İstek iptal edilemedi.', 'Hata');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleCloseLobby = async () => {
    const confirmed = await confirmAsync('Lobiyi kapat', 'Bu lobiyi kapatmak istediğine emin misin? Bekleyen istekler silinecek.', 'Lobiyi kapat', true);
    if (!confirmed) return;

    setIsClosing(true);
    try {
      await closeLobby(lobbyId, creatorId);

    } catch (error) {
      console.error('Error closing lobby:', error);
      notify('Lobi kapatılamadı. Tekrar dene.', 'Hata');
    } finally {
      setIsClosing(false);
    }
  };

  const isExpired = timeLeftStr === 'Süresi doldu';
  const lookingFor = `${missingPlayers} kişi`;
  const rolesText = roles.length && !roles.includes('any') ? roles.map(r => ROLE_LABELS[r] ?? r).join(', ') : 'Rol fark etmez';
  const openProfile = () => router.push({ pathname: '/profile', params: { targetUserId: creatorId } });

  const renderActionButton = (full: boolean) => {
    if (isOwnLobby) {
      return <Button title="Lobiyi kapat" variant="secondary" size="sm" full={full} loading={isClosing} onPress={handleCloseLobby} />;
    }
    if (requestStatus === 'accepted' || requestStatus === 'verified') {
      return <Badge label="Kabul edildi" tone="success" icon="checkmark" />;
    }
    if (isExpired) {
      return <Badge label="Süresi doldu" />;
    }
    if (requestId && requestStatus === 'pending') {
      return <Button title="İsteği geri al" variant="secondary" size="sm" full={full} loading={isRequesting} onPress={handleCancelRequest} />;
    }
    if (cooldown > 0) {
      return <Button title={`${cooldown} sn bekle`} variant="ghost" size="sm" full={full} disabled onPress={() => {}} />;
    }
    return <Button title="Katılmak istiyorum" size="sm" full={full} loading={isRequesting} onPress={handleSendRequest} />;
  };

  const leader = (
    <PressableScale style={styles.leader} onPress={openProfile} accessibilityRole="link" scaleTo={0.98}>
      <Avatar base64={creatorPhoto} size={isWide ? 38 : 42} name={creatorName} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.leaderNameRow}>
          <Text style={styles.leaderName} numberOfLines={1}>{creatorName}</Text>
          {isOwnLobby && <Badge label="Senin lobin" tone="primary" />}
        </View>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={12} color={creatorRating === 'Yeni' ? Colors.gray : Colors.primary} />
          <Text style={styles.ratingText}>{creatorRating === 'Yeni' ? 'Henüz puan yok' : creatorRating}</Text>
        </View>
      </View>
    </PressableScale>
  );

  const time = (
    <View style={styles.timeRow}>
      <Ionicons name="time-outline" size={14} color={isExpired ? Colors.gray : Colors.text} />
      <Text style={[styles.timeText, isExpired && { color: Colors.gray }]}>{timeLeftStr}</Text>
    </View>
  );

  if (isWide) {
    return (
      <View style={[styles.row, isOwnLobby && styles.rowOwn]}>
        <View style={{ flex: 2.2, minWidth: 0 }}>{leader}</View>
        <View style={{ flex: 1.3, minWidth: 0 }}>
          <Text style={styles.cellStrong} numberOfLines={1}>{gameMode}</Text>
          <Text style={styles.cellMuted}>{lookingFor} aranıyor</Text>
        </View>
        <View style={{ flex: 2.4, minWidth: 0 }}>
          <RankLadder minRank={minRank} maxRank={maxRank} compact />
        </View>
        <View style={{ flex: 1.6, minWidth: 0 }}>
          <Text style={styles.cellText} numberOfLines={1}>{rolesText}</Text>
          {!!description && <Text style={styles.cellMuted} numberOfLines={1}>{description}</Text>}
        </View>
        <View style={styles.rowEnd}>
          {time}
          {renderActionButton(false)}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, isOwnLobby && styles.cardOwn]}>
      <View style={styles.cardTop}>
        {leader}
        {time}
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{gameMode}</Text>
        <Text style={styles.cellText}>{lookingFor} aranıyor. {rolesText}</Text>
        {!!description && <Text style={styles.cardDescription} numberOfLines={2}>{description}</Text>}
      </View>
      <View style={styles.cardLadder}>
        <RankLadder minRank={minRank} maxRank={maxRank} compact />
      </View>
      {renderActionButton(true)}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  rowOwn: { backgroundColor: Colors.primarySoft },
  rowEnd: { width: 168, alignItems: 'flex-end', gap: 8 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  leaderNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  leaderName: { color: Colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  ratingText: { color: Colors.gray, fontSize: 13 },
  cellStrong: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  cellText: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  cellMuted: { color: Colors.gray, fontSize: 13, marginTop: 2 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timeText: { color: Colors.text, fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 14,
    marginTop: 12,
  },
  cardOwn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardBody: { gap: 4 },
  cardTitle: { color: Colors.text, fontSize: 20, fontWeight: '700' },
  cardDescription: { color: Colors.gray, fontSize: 14, lineHeight: 20 },
  cardLadder: { paddingVertical: 2 },
});
