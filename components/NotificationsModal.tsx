import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, Button, EmptyState, Loading, Sheet } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { auth, db } from '@/firebaseConfig';
import { collection, query, where, onSnapshot, doc, updateDoc, getDoc } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import { acceptJoinRequest, isWithinLobbyLifetime, LobbyFullError } from '@/services/matchService';

import { VALORANT_RANKS, RankType } from '@/constants/ranks';

interface NotificationsModalProps {
  isVisible: boolean;
  onClose: () => void;
}

interface AppNotification {
  id: string;
  type: 'incoming' | 'accepted';
  lobbyId: string;
  requesterId: string;
  receiverId: string;
  status: string;
  createdAt: any;
  partyCode?: string;
  requesterName?: string;
  requesterPhoto?: string;
  requesterRank?: RankType;
  requesterVerified?: boolean;
}

export const NotificationsModal = ({ isVisible, onClose }: NotificationsModalProps) => {
  const router = useRouter();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // 1. Listen for Incoming Pending Requests
    const qIncoming = query(
      collection(db, 'requests'),
      where('receiverId', '==', user.uid),
      where('status', '==', 'pending')
    );

    const unsubIncoming = onSnapshot(qIncoming, async (snapshot) => {
      try {
        const incomingPromises = snapshot.docs.map(async (docSnap) => {
          const data = docSnap.data();
          if (!data) return null;

          let requesterName = 'Bilinmeyen';
          let requesterPhoto = null;
          let requesterRank: RankType | undefined;
          let requesterVerified = false;
          
          try {
            const userRef = doc(db, 'users', data.requesterId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
              const uData = userSnap.data();
              requesterName = uData.username || 'Bilinmeyen';
              requesterPhoto = uData.profilePicBase64 || null;
              requesterRank = uData.rank && uData.rank in VALORANT_RANKS ? uData.rank : undefined;
              requesterVerified = uData.verificationStatus === 'verified';
            }
          } catch (err) {
            console.warn(`Could not fetch data for requester ${data.requesterId}:`, err);
          }

          return {
            id: docSnap.id,
            type: 'incoming' as const,
            ...data,
            requesterName,
            requesterPhoto,
            requesterRank,
            requesterVerified
          } as AppNotification;
        });

        const incomingData = (await Promise.all(incomingPromises)).filter(Boolean) as AppNotification[];
        updateNotifications('incoming', incomingData);
      } catch (error: any) {
        console.error('Firestore Incoming Snapshot Error:', error);
        setLoading(false);
      }
    }, (error) => {
      console.error('Firestore Incoming Listener Error:', error);
      setLoading(false);
    });

    // 2. Listen for Accepted Requests (where user is requester)
    const qAccepted = query(
      collection(db, 'requests'),
      where('requesterId', '==', user.uid),
      where('status', 'in', ['accepted', 'verified'])
    );

    const unsubAccepted = onSnapshot(qAccepted, async (snapshot) => {
      try {
        // Keep the party code visible for the lobby's whole lifetime, even after the leader
        // has confirmed the player (status 'verified').
        const liveDocs = snapshot.docs.filter((d) => isWithinLobbyLifetime(d.data().createdAt));
        const acceptedDataPromises = liveDocs.map(async (requestDoc) => {
          const data = requestDoc.data();
          if (!data) return null;
          let partyCode = 'Bilinmiyor';
          
          try {
            if (data.lobbyId) {
              const lobbyRef = doc(db, 'lobbies', data.lobbyId);
              const lobbySnap = await getDoc(lobbyRef);
              if (lobbySnap.exists() && lobbySnap.data().partyCode) {
                partyCode = lobbySnap.data().partyCode;
              }
            }
          } catch (err) {
            console.warn(`Could not fetch party code for lobby ${data.lobbyId}:`, err);
          }

          return {
            id: requestDoc.id,
            type: 'accepted' as const,
            ...data,
            partyCode
          } as AppNotification;
        });

        const acceptedData = (await Promise.all(acceptedDataPromises)).filter(Boolean) as AppNotification[];
        updateNotifications('accepted', acceptedData);
      } catch (error: any) {
        console.error('Firestore Accepted Snapshot Error:', error);
        setLoading(false);
      }
    }, (error) => {
      console.error('Firestore Accepted Listener Error:', error);
      setLoading(false);
    });

    // Helper to merge the two streams
    let currentIncoming: AppNotification[] = [];
    let currentAccepted: AppNotification[] = [];

    const updateNotifications = (type: 'incoming' | 'accepted', data: AppNotification[]) => {
      if (type === 'incoming') currentIncoming = data;
      else currentAccepted = data;
      
      const combined = [...currentIncoming, ...currentAccepted].sort((a, b) => {
        const tA = a.createdAt?.toMillis() || 0;
        const tB = b.createdAt?.toMillis() || 0;
        return tB - tA; // Newest first
      });
      
      setNotifications(combined);
      setLoading(false);
    };

    return () => {
      unsubIncoming();
      unsubAccepted();
    };
  }, []);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const copyToClipboard = async (id: string, code: string) => {
    await Clipboard.setStringAsync(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 2000);
  };

  const handleAction = async (requestId: string, action: 'accepted' | 'rejected') => {
    setBusyId(requestId);
    try {
      if (action === 'accepted') {
        await acceptJoinRequest(requestId);
      } else {
        await updateDoc(doc(db, 'requests', requestId), { status: 'rejected' });
      }
    } catch (error) {
      const msg = error instanceof LobbyFullError
        ? 'Lobin dolu. Aradığın kadar oyuncuyu zaten kabul ettin.'
        : 'İşlem tamamlanamadı. Tekrar dene.';
      if (!(error instanceof LobbyFullError)) console.error('Error updating request:', error);
      notify(msg, 'Hata');
    } finally {
      setBusyId(null);
    }
  };

  const openProfile = (uid: string) => {
    onClose();
    router.push({ pathname: '/profile', params: { targetUserId: uid } });
  };

  return (
    <Sheet visible={isVisible} onClose={onClose} title="Bildirimler" width={460}>
      {loading ? (
        <Loading />
      ) : notifications.length === 0 ? (
        <EmptyState icon="notifications-outline" title="Yeni bildirim yok" body="Biri lobine katılmak istediğinde ya da isteğin kabul edildiğinde burada görürsün." />
      ) : (
        <View style={{ gap: 12 }}>
          {notifications.map((notif, index) => (
            <Animated.View key={notif.id} entering={Motion.enterDelayed(index)} layout={Motion.layout} style={styles.item}>
              {notif.type === 'incoming' ? (
                <>
                  <PressableScale style={styles.person} onPress={() => openProfile(notif.requesterId)} scaleTo={0.98}>
                    <Avatar base64={notif.requesterPhoto} size={44} name={notif.requesterName} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={1}>{notif.requesterName}</Text>
                      <View style={styles.rankRow}>
                        {notif.requesterRank && <Image source={VALORANT_RANKS[notif.requesterRank].icon} style={styles.rankIcon} />}
                        <Text style={styles.meta}>{notif.requesterRank ? VALORANT_RANKS[notif.requesterRank].name : 'Rütbe belirtilmemiş'}</Text>
                        {notif.requesterVerified && <Ionicons name="checkmark-circle" size={14} color={Colors.success} />}
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={Colors.gray} />
                  </PressableScale>
                  <Text style={styles.body}>Lobine katılmak istiyor.</Text>
                  <View style={styles.actions}>
                    <View style={{ flex: 1 }}>
                      <Button title="Kabul et" variant="success" full loading={busyId === notif.id} onPress={() => handleAction(notif.id, 'accepted')} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button title="Reddet" variant="secondary" full disabled={busyId === notif.id} onPress={() => handleAction(notif.id, 'rejected')} />
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.acceptedHead}>
                    <View style={styles.acceptedIcon}>
                      <Ionicons name="checkmark" size={18} color={Colors.success} />
                    </View>
                    <Text style={[styles.name, { flex: 1 }]}>İsteğin kabul edildi</Text>
                  </View>
                  {!!notif.partyCode && notif.partyCode !== 'Bilinmiyor' ? (
                    <PressableScale style={styles.code} onPress={() => copyToClipboard(notif.id, notif.partyCode!)} accessibilityLabel="Parti kodunu kopyala">
                      <View style={{ flex: 1 }}>
                        <Text style={styles.meta}>Parti kodu</Text>
                        <Text style={styles.codeText} selectable>{notif.partyCode}</Text>
                      </View>
                      <View style={styles.copy}>
                        <Ionicons name={copiedId === notif.id ? 'checkmark' : 'copy-outline'} size={16} color={copiedId === notif.id ? Colors.success : Colors.text} />
                        <Text style={[styles.copyText, copiedId === notif.id && { color: Colors.success }]}>{copiedId === notif.id ? 'Kopyalandı' : 'Kopyala'}</Text>
                      </View>
                    </PressableScale>
                  ) : (
                    <Text style={styles.body}>Lider parti kodu eklemedi. Oyunda davet bekle.</Text>
                  )}
                </>
              )}
            </Animated.View>
          ))}
        </View>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  item: { backgroundColor: Colors.raised, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 14, gap: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  rankIcon: { width: 16, height: 16, resizeMode: 'contain' },
  meta: { color: Colors.gray, fontSize: 13 },
  body: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10 },
  acceptedHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  acceptedIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  code: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radius.md, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  codeText: { color: Colors.text, fontSize: 20, fontWeight: '700', letterSpacing: 1 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  copyText: { color: Colors.text, fontSize: 14, fontWeight: '500' },
});
