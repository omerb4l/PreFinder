import React, { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View, StyleSheet, Image, Platform, Modal } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from '@/components/ui/AppText';
import { WebView } from 'react-native-webview';
import { Colors, Radius } from '@/constants/theme';
import { Button, Card, EmptyState, IconButton, Loading, Screen, Segmented, StackHeader } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { confirmAsync, notify } from '@/components/ui/dialogs';
import { VALORANT_RANKS } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, query, orderBy, onSnapshot, doc, deleteDoc, updateDoc, where, getDocs, getDoc } from 'firebase/firestore';

interface Report {
  id: string;
  reporterId: string;
  reportedUserId?: string;
  reportedRiotId: string;
  reason: string;
  description: string;
  videoLink: string;
  evidenceImageBase64: string | null;
  status: string;
  timestamp: any;
}

export default function AdminPanel() {
  const router = useRouter();
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Tab State
  const [activeTab, setActiveTab] = useState<'reports' | 'verifications'>('reports');

  // Verification States
  const [pendingVerifications, setPendingVerifications] = useState<any[]>([]);
  const [selectedVerificationImg, setSelectedVerificationImg] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeReports: (() => void) | undefined;
    let unsubscribeVerifications: (() => void) | undefined;

    const checkAdmin = async () => {
      const user = auth.currentUser;
      if (!user) {
        setLoading(false);
        return;
      }

      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists() && userDoc.data().role === 'admin') {
        setIsAdmin(true);
        unsubscribeReports = startReportsListener();
        unsubscribeVerifications = startVerificationsListener();
      } else {
        setLoading(false);
      }
    };

    const startReportsListener = () => {
      const q = query(collection(db, 'reports'), orderBy('timestamp', 'desc'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Report[];
        setReports(data);
        setLoading(false);
      }, (error) => {
        console.error("Reports listener error:", error);
        setLoading(false);
      });
      return unsubscribe;
    };

    const startVerificationsListener = () => {
      const q = query(collection(db, 'users'), where('verificationStatus', '==', 'pending'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data()
        }));
        setPendingVerifications(data);
      }, (error) => {
        console.error("Verifications listener error:", error);
      });
      return unsubscribe;
    };

    checkAdmin();

    return () => {
      if (unsubscribeReports) unsubscribeReports();
      if (unsubscribeVerifications) unsubscribeVerifications();
    };
  }, []);

  const getEmbedUrl = (url: string) => {
    if (!url) return "";
    
    // YouTube patterns
    const ytMatch = url.match(/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      return `https://www.youtube.com/embed/${ytMatch[1]}`;
    }

    // Medal.tv patterns
    if (url.includes('medal.tv')) {
      // Basic check to see if it's already an embed link
      if (url.includes('/clips/')) {
        const clipId = url.split('/clips/')[1]?.split('/')[0];
        if (clipId) return `https://medal.tv/clip/${clipId}?autoplay=0`;
      }
      return url.includes('?') ? `${url}&autoplay=0` : `${url}?autoplay=0`;
    }

    return url;
  };

  const handleBanUser = async (userId: string, reportId: string) => {
    const ok = await confirmAsync('Kullanıcıyı yasakla', 'Bu kullanıcı kalıcı olarak yasaklanacak. Emin misin?', 'Yasakla', true);
    if (!ok) return;
    try {
      let targetUid = userId;
      // Fallback: If userId wasn't provided, query the user collection by reportedRiotId
      if (!targetUid && selectedReport?.reportedRiotId) {
        const userQuery = query(collection(db, 'users'), where('riotId', '==', selectedReport.reportedRiotId));
        const userSnapshot = await getDocs(userQuery);
        if (!userSnapshot.empty) targetUid = userSnapshot.docs[0].id;
      }
      if (!targetUid) {
        notify('Bu Riot ID ile kayıtlı kullanıcı bulunamadı.', 'Hata');
        return;
      }
      await updateDoc(doc(db, 'users', targetUid), { isBanned: true, bannedAt: new Date() });
      await deleteDoc(doc(db, 'reports', reportId));
      setSelectedReport(null);
      notify('Kullanıcı kalıcı olarak yasaklandı.', 'Yasaklandı');
    } catch (error) {
      console.error('Ban error:', error);
      notify('İşlem tamamlanamadı. Tekrar dene.', 'Hata');
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    const ok = await confirmAsync('Raporu kapat', 'Rapor silinecek, kullanıcıya işlem yapılmayacak.', 'Raporu kapat', true);
    if (!ok) return;
    try {
      await deleteDoc(doc(db, 'reports', reportId));
      setSelectedReport(null);
    } catch (error) {
      console.error('Delete error:', error);
      notify('İşlem tamamlanamadı. Tekrar dene.', 'Hata');
    }
  };

  const handleApproveVerification = async (userId: string, submittedRank: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { verificationStatus: 'verified', rank: submittedRank });
    } catch (error) {
      console.error('Approve verification error:', error);
      notify('Onaylanamadı. Tekrar dene.', 'Hata');
    }
  };

  const handleRejectVerification = async (userId: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { verificationStatus: 'rejected', rankProofImageUrl: null });
    } catch (error) {
      console.error('Reject verification error:', error);
      notify('Reddedilemedi. Tekrar dene.', 'Hata');
    }
  };

  const goBack = () => {
    if (selectedReport) return setSelectedReport(null);
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };
  const rankName = (k?: string) => (k && (VALORANT_RANKS as any)[k]?.name) || 'Belirtilmemiş';

  if (loading) {
    return (
      <View style={styles.root}>
        <StackHeader title="Yönetim paneli" onBack={goBack} />
        <Loading />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.root}>
        <StackHeader title="Yönetim paneli" onBack={goBack} />
        <EmptyState icon="lock-closed-outline" title="Bu sayfaya erişimin yok" body="Yönetim paneli sadece admin hesaplarına açık." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StackHeader title={selectedReport ? 'Rapor' : 'Yönetim paneli'} onBack={goBack} />

      {selectedReport ? (
        <Screen width="narrow">
          <Card style={{ gap: 4 }}>
            <Text style={styles.label}>Neden</Text>
            <Text style={styles.value}>{selectedReport.reason}</Text>
            <Text style={[styles.label, { marginTop: 14 }]}>Bildirilen oyuncu</Text>
            <Text style={[styles.value, { color: Colors.primary }]} selectable>{selectedReport.reportedRiotId}</Text>
            <Text style={[styles.label, { marginTop: 14 }]}>Açıklama</Text>
            <Text style={styles.body}>{selectedReport.description || 'Açıklama yok.'}</Text>

            {selectedReport.videoLink ? (
              <>
                <Text style={[styles.label, { marginTop: 14 }]}>Video</Text>
                <View style={styles.video}>
                  {Platform.OS === 'web' ? (
                    React.createElement('iframe', {
                      src: getEmbedUrl(selectedReport.videoLink),
                      style: { width: '100%', height: '100%', border: 'none', borderRadius: 12 },
                      allowFullScreen: true,
                      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
                    })
                  ) : (
                    <WebView source={{ uri: getEmbedUrl(selectedReport.videoLink) }} style={{ flex: 1, backgroundColor: 'transparent' }} allowsFullscreenVideo />
                  )}
                </View>
              </>
            ) : null}

            {selectedReport.evidenceImageBase64 ? (
              <>
                <Text style={[styles.label, { marginTop: 14 }]}>Görsel</Text>
                <Image source={{ uri: `data:image/jpeg;base64,${selectedReport.evidenceImageBase64}` }} style={styles.evidence} resizeMode="contain" />
              </>
            ) : null}
          </Card>

          <View style={styles.detailActions}>
            <Button title="Kullanıcıyı yasakla" icon="hand-left-outline" variant="danger" full onPress={() => handleBanUser(selectedReport.reportedUserId || '', selectedReport.id)} />
            <Button title="Raporu kapat" variant="secondary" full onPress={() => handleDeleteReport(selectedReport.id)} />
          </View>
        </Screen>
      ) : (
        <Screen width="narrow">
          <Segmented
            options={[
              { key: 'reports', label: `Raporlar ${reports.length}` },
              { key: 'verifications', label: `Rütbe onayları ${pendingVerifications.length}` },
            ]}
            value={activeTab}
            onChange={setActiveTab}
          />
          <Animated.View key={activeTab} entering={Motion.fade} style={{ gap: 10, marginTop: 16 }}>
            {activeTab === 'reports' ? (
              reports.length === 0 ? (
                <EmptyState icon="checkmark-done-outline" title="Bekleyen rapor yok" />
              ) : (
                reports.map((item) => (
                  <PressableScale key={item.id} style={styles.item} scaleTo={0.99} onPress={() => setSelectedReport(item)}>
                    <View style={styles.row}>
                      <Text style={[styles.value, { flex: 1 }]} numberOfLines={1}>{item.reason}</Text>
                      <Text style={styles.muted}>{item.timestamp?.toDate ? item.timestamp.toDate().toLocaleDateString('tr-TR') : ''}</Text>
                    </View>
                    <Text style={styles.body} numberOfLines={1}>{item.reportedRiotId}</Text>
                    <Text style={styles.muted} numberOfLines={1}>{item.description || 'Açıklama yok'}</Text>
                  </PressableScale>
                ))
              )
            ) : pendingVerifications.length === 0 ? (
              <EmptyState icon="shield-checkmark-outline" title="Bekleyen rütbe onayı yok" />
            ) : (
              pendingVerifications.map((item) => (
                <Animated.View key={item.id} layout={Motion.layout} exiting={Motion.fadeOut} style={styles.item}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={styles.value} numberOfLines={1}>{item.riotId || item.username}</Text>
                      <Text style={styles.muted}>Şu anki rütbe: {rankName(item.rank)}</Text>
                      {item.rankSubmitted && <Text style={[styles.muted, { color: Colors.text }]}>İstenen rütbe: {rankName(item.rankSubmitted)}</Text>}
                    </View>
                    {item.rankProofImageUrl && (
                      <PressableScale onPress={() => setSelectedVerificationImg(item.rankProofImageUrl)} accessibilityLabel="Ekran görüntüsünü büyüt">
                        <Image source={{ uri: item.rankProofImageUrl }} style={styles.thumb} />
                      </PressableScale>
                    )}
                  </View>
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Button title="Onayla" variant="success" full size="sm" onPress={() => handleApproveVerification(item.id, item.rankSubmitted || item.rank || 'platinum')} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button title="Reddet" variant="secondary" full size="sm" onPress={() => handleRejectVerification(item.id)} />
                    </View>
                  </View>
                </Animated.View>
              ))
            )}
          </Animated.View>
        </Screen>
      )}

      <Modal visible={!!selectedVerificationImg} transparent animationType="fade" onRequestClose={() => setSelectedVerificationImg(null)}>
        <View style={styles.viewer}>
          <View style={styles.viewerClose}>
            <IconButton icon="close" label="Kapat" onPress={() => setSelectedVerificationImg(null)} />
          </View>
          {selectedVerificationImg && <Image source={{ uri: selectedVerificationImg }} style={styles.viewerImage} resizeMode="contain" />}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  label: { color: Colors.gray, fontSize: 13, fontWeight: '600' },
  value: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  body: { color: Colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: Colors.gray, fontSize: 13 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: Colors.raised, marginTop: 6 },
  evidence: { width: '100%', height: 320, borderRadius: Radius.md, backgroundColor: Colors.raised, marginTop: 6 },
  detailActions: { gap: 10, marginTop: 16 },
  item: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 72, height: 72, borderRadius: Radius.md, backgroundColor: Colors.raised },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  viewerClose: { position: 'absolute', top: 48, right: 20, zIndex: 2 },
  viewerImage: { width: '100%', height: '85%' },
});
