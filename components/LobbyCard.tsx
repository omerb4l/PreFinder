import React, { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Image, useWindowDimensions, Platform, Alert, ActivityIndicator } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { VALORANT_RANKS, RankType } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, doc, getDoc, deleteDoc, query, where, onSnapshot } from 'firebase/firestore';
import { closeLobby } from '@/services/matchService';
import { useRouter } from 'expo-router';
import { RankLadder } from '@/components/RankLadder';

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
      if (Platform.OS === 'web') window.alert('İstek göndermek için giriş yapmalısınız.');
      else Alert.alert('Hata', 'İstek göndermek için giriş yapmalısınız.');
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
        const alertMsg = "Lobilere katılmak için hesabınızın admin tarafından onaylanması gerekmektedir.";
        if (Platform.OS === 'web') {
          window.alert(alertMsg);
        } else {
          Alert.alert("Hata", alertMsg);
        }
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
      if (Platform.OS === 'web') window.alert('İstek gönderilemedi.');
      else Alert.alert('Hata', 'İstek gönderilemedi.');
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
      if (Platform.OS === 'web') window.alert('İstek iptal edilemedi.');
      else Alert.alert('Hata', 'İstek iptal edilemedi.');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleCloseLobby = async () => {
    const confirmClose = () => {
      return new Promise((resolve) => {
        if (Platform.OS === 'web') {
          resolve(window.confirm('Bu lobiyi kapatmak istediğinize emin misiniz? Bekleyen istekler silinecek.'));
        } else {
          Alert.alert(
            'Lobiyi Kapat',
            'Bu lobiyi kapatmak istediğinize emin misiniz? Bekleyen istekler silinecek.',
            [
              { text: 'Vazgeç', onPress: () => resolve(false), style: 'cancel' },
              { text: 'Lobiyi Kapat', onPress: () => resolve(true), style: 'destructive' },
            ]
          );
        }
      });
    };

    const confirmed = await confirmClose();
    if (!confirmed) return;

    setIsClosing(true);
    try {
      await closeLobby(lobbyId, creatorId);

      if (Platform.OS === 'web') window.alert('Lobi başarıyla kapatıldı.');
    } catch (error) {
      console.error('Error closing lobby:', error);
      const msg = 'Lobi kapatılamadı. Lütfen tekrar deneyin.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Hata', msg);
    } finally {
      setIsClosing(false);
    }
  };

  const isExpired = timeLeftStr === 'Süresi doldu';
  const lookingFor = `${missingPlayers} kişi`;
  const rolesText = roles.length ? roles.join(', ') : 'Rol fark etmez';
  const openProfile = () => router.push({ pathname: '/profile', params: { targetUserId: creatorId } });

  const renderActionButton = () => {
    if (isOwnLobby) {
      return (
        <TouchableOpacity style={[styles.action, styles.actionOutline]} onPress={handleCloseLobby} disabled={isClosing}>
          {isClosing ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Text style={styles.actionOutlineText}>Lobiyi kapat</Text>
          )}
        </TouchableOpacity>
      );
    }

    if (requestStatus === 'accepted' || requestStatus === 'verified') {
      return (
        <View style={[styles.action, styles.actionAccepted]}>
          <Ionicons name="checkmark" size={16} color={Colors.success} />
          <Text style={styles.actionAcceptedText}>Kabul edildi</Text>
        </View>
      );
    }

    if (isExpired) {
      return (
        <View style={[styles.action, styles.actionMuted]}>
          <Text style={styles.actionMutedText}>Süresi doldu</Text>
        </View>
      );
    }

    if (requestId && requestStatus === 'pending') {
      return (
        <TouchableOpacity style={[styles.action, styles.actionOutline]} onPress={handleCancelRequest} disabled={isRequesting}>
          {isRequesting ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Text style={styles.actionOutlineText}>İsteği geri al</Text>
          )}
        </TouchableOpacity>
      );
    }

    if (cooldown > 0) {
      return (
        <View style={[styles.action, styles.actionMuted]}>
          <Text style={styles.actionMutedText}>{cooldown} sn bekle</Text>
        </View>
      );
    }

    return (
      <TouchableOpacity style={[styles.action, styles.actionSolid]} onPress={handleSendRequest} disabled={isRequesting}>
        {isRequesting ? (
          <ActivityIndicator size="small" color={Colors.background} />
        ) : (
          <Text style={styles.actionSolidText}>Katılmak istiyorum</Text>
        )}
      </TouchableOpacity>
    );
  };

  const avatar = (size: number) => (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {creatorPhoto ? (
        <Image source={{ uri: `data:image/jpeg;base64,${creatorPhoto}` }} style={{ width: size, height: size }} />
      ) : (
        <Ionicons name="person" size={size * 0.5} color={Colors.gray} />
      )}
    </View>
  );

  const leader = (
    <TouchableOpacity style={styles.leader} onPress={openProfile} accessibilityRole="link">
      {avatar(isWide ? 36 : 40)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.leaderNameRow}>
          <Text style={styles.leaderName} numberOfLines={1}>{creatorName}</Text>
          {isOwnLobby && <Text style={styles.ownTag}>Senin lobin</Text>}
        </View>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={12} color={creatorRating === 'Yeni' ? Colors.gray : Colors.primary} />
          <Text style={styles.ratingText}>{creatorRating === 'Yeni' ? 'Henüz puan yok' : creatorRating}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (isWide) {
    return (
      <View style={[styles.row, isOwnLobby && styles.rowOwn]}>
        <View style={{ flex: 2.2, minWidth: 0 }}>{leader}</View>
        <View style={{ flex: 1.3, minWidth: 0 }}>
          <Text style={styles.cellStrong} numberOfLines={1}>{gameMode}</Text>
          <Text style={styles.cellMuted}>{lookingFor}</Text>
        </View>
        <View style={{ flex: 2.4, minWidth: 0 }}>
          <RankLadder minRank={minRank} maxRank={maxRank} compact />
        </View>
        <View style={{ flex: 1.6, minWidth: 0 }}>
          <Text style={styles.cellText} numberOfLines={1}>{rolesText}</Text>
          {!!description && <Text style={styles.cellMuted} numberOfLines={1}>{description}</Text>}
        </View>
        <View style={styles.rowEnd}>
          <Text style={[styles.timeText, isExpired && { color: Colors.gray }]}>{timeLeftStr}</Text>
          {renderActionButton()}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, isOwnLobby && styles.rowOwn]}>
      <View style={styles.cardTop}>
        {leader}
        <Text style={[styles.timeText, isExpired && { color: Colors.gray }]}>{timeLeftStr}</Text>
      </View>
      <Text style={styles.cardTitle}>
        {gameMode}, {lookingFor} aranıyor
      </Text>
      <Text style={styles.cellText} numberOfLines={1}>{rolesText}</Text>
      {!!description && <Text style={styles.cardDescription} numberOfLines={2}>{description}</Text>}
      <View style={styles.cardLadder}>
        <RankLadder minRank={minRank} maxRank={maxRank} compact />
      </View>
      {renderActionButton()}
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  rowOwn: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  rowEnd: {
    width: 168,
    alignItems: 'flex-end',
    gap: 8,
  },
  leader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  leaderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  leaderName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  ownTag: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  ratingText: {
    color: Colors.gray,
    fontSize: 13,
  },
  avatar: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cellStrong: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  cellText: {
    color: Colors.text,
    fontSize: 14,
  },
  cellMuted: {
    color: Colors.gray,
    fontSize: 13,
    marginTop: 2,
  },
  timeText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '500',
  },
  action: {
    height: 36,
    minWidth: 120,
    paddingHorizontal: 14,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionSolid: {
    backgroundColor: Colors.primary,
  },
  actionSolidText: {
    color: Colors.background,
    fontSize: 14,
    fontWeight: '700',
  },
  actionOutline: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionOutlineText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  actionAccepted: {
    borderWidth: 1,
    borderColor: Colors.success,
  },
  actionAcceptedText: {
    color: Colors.success,
    fontSize: 14,
    fontWeight: '600',
  },
  actionMuted: {
    backgroundColor: Colors.background,
  },
  actionMutedText: {
    color: Colors.gray,
    fontSize: 14,
    fontWeight: '500',
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 8,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  cardDescription: {
    color: Colors.gray,
    fontSize: 14,
    lineHeight: 20,
  },
  cardLadder: {
    marginTop: 8,
    marginBottom: 12,
  },
});
