import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Image } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, Button, Chip, Field, IconButton, Loading, Notice, PageHeader, Screen } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, query, where, getDocs, doc, getDoc } from 'firebase/firestore';

const REASONS = [
  "AFK ya da oyundan çıkma",
  "Küfür ya da toksik davranış",
  "Trol ya da sabotaj",
  "Hile kullanımı",
  "Sahte rütbe ya da smurf",
  "Uygunsuz profil ya da isim",
  "Uygulama içi spam",
  "Diğer"
];

interface TeammateItem {
  uid: string;
  username: string;
  riotId: string;
  profilePicBase64: string | null;
}

export default function ReportScreen() {
  const { gutter } = useLayout();
  const [error, setError] = useState('');
  
  const [teammates, setTeammates] = useState<TeammateItem[]>([]);
  const [loadingTeammates, setLoadingTeammates] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [selectedUserRiotId, setSelectedUserRiotId] = useState<string | null>(null);
  const [selectedReason, setSelectedReason] = useState('');
  const [explanation, setExplanation] = useState('');
  const [videoLink, setVideoLink] = useState('');
  const [evidenceImage, setEvidenceImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchTeammates = async () => {
      const user = auth.currentUser;
      if (!user) {
        setLoadingTeammates(false);
        return;
      }

      setLoadingTeammates(true);
      try {
        const qLeader = query(
          collection(db, 'match_history'),
          where('leaderId', '==', user.uid)
        );
        const qPlayer = query(
          collection(db, 'match_history'),
          where('playerId', '==', user.uid)
        );

        const [snapLeader, snapPlayer] = await Promise.all([
          getDocs(qLeader),
          getDocs(qPlayer)
        ]);

        const rawMatches: { leaderId: string; playerId: string }[] = [];
        snapLeader.forEach((doc) => {
          const data = doc.data();
          if (data.leaderId && data.playerId) {
            rawMatches.push(data as { leaderId: string; playerId: string });
          }
        });
        snapPlayer.forEach((doc) => {
          const data = doc.data();
          if (data.leaderId && data.playerId) {
            rawMatches.push(data as { leaderId: string; playerId: string });
          }
        });

        // Extract target user IDs based on the rules:
        // - If auth.currentUser.uid === match.leaderId, target is match.playerId.
        // - If auth.currentUser.uid === match.playerId, target is match.leaderId.
        const teammateIds = new Set<string>();
        rawMatches.forEach((m) => {
          let targetId: string | null = null;
          if (user.uid === m.leaderId) {
            targetId = m.playerId;
          } else if (user.uid === m.playerId) {
            targetId = m.leaderId;
          }

          if (targetId && targetId !== user.uid) {
            teammateIds.add(targetId);
          }
        });

        // Convert Set to deduplicated array
        const deduplicatedTeammateIds = Array.from(teammateIds);

        const resolvedTeammates: TeammateItem[] = [];
        await Promise.all(
          deduplicatedTeammateIds.map(async (teammateId) => {
            try {
              const teammateRef = doc(db, 'users', teammateId);
              const teammateSnap = await getDoc(teammateRef);
              if (teammateSnap.exists()) {
                const data = teammateSnap.data();
                resolvedTeammates.push({
                  uid: teammateId,
                  username: data.username || 'Bilinmeyen Oyuncu',
                  riotId: data.riotId || '',
                  profilePicBase64: data.profilePicBase64 || null,
                });
              }
            } catch (err) {
              console.warn('Error fetching teammate details:', err);
            }
          })
        );
        setTeammates(resolvedTeammates);
      } catch (error) {
        console.error('Error fetching teammates for reporting:', error);
      } finally {
        setLoadingTeammates(false);
      }
    };

    fetchTeammates();
  }, []);

  const showAlert = (title: string, message: string) => {
    if (title === 'Hata') setError(message);
    else notify(message, title);
  };

  const pickEvidenceImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert('İzin Gerekli', 'Kanıt eklemek için galeri izni vermeniz gerekmektedir.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled) {
      setEvidenceImage(result.assets[0]);
    }
  };

  const removeEvidenceImage = () => {
    setEvidenceImage(null);
  };

  const handleSubmit = async () => {
    const user = auth.currentUser;
    if (!user) {
      showAlert('Hata', 'Şikayet göndermek için giriş yapmalısınız.');
      return;
    }

    if (!selectedUserId || !selectedReason) {
      showAlert('Hata', 'Bildireceğin oyuncuyu ve nedeni seç.');
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: user.uid,
        reportedUserId: selectedUserId,
        reportedRiotId: selectedUserRiotId || "",
        reason: selectedReason,
        description: explanation.trim(),
        videoLink: videoLink.trim() || "",
        evidenceImageBase64: evidenceImage?.base64 || null,
        status: 'pending',
        timestamp: serverTimestamp(),
      });

      setError('');
      showAlert('Gönderildi', 'Bildirimin alındı. Admin ekibi inceleyecek.');
      
      // Reset form
      setSelectedUserId(null);
      setSelectedUserRiotId(null);
      setSelectedReason('');
      setExplanation('');
      setVideoLink('');
      setEvidenceImage(null);
    } catch (error) {
      console.error('Report submission error:', error);
      showAlert('Hata', 'Şikayet gönderilirken bir sorun oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen width="narrow">
      <PageHeader title="Oyuncu bildir" subtitle="Birlikte oynadığın biri kurallara uymadıysa admin ekibine bildir." />

      <Text style={styles.label}>Kimi bildiriyorsun?</Text>
      {loadingTeammates ? (
        <Loading />
      ) : teammates.length === 0 ? (
        <View style={styles.box}>
          <Ionicons name="people-outline" size={22} color={Colors.gray} />
          <Text style={styles.boxText}>Henüz birlikte oynadığın bir oyuncu yok. Bir lobiye katılıp oynadıktan sonra burada görünür.</Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ gap: 10, paddingHorizontal: gutter }}>
          {teammates.map((item) => {
            const isSelected = selectedUserId === item.uid;
            return (
              <PressableScale
                key={item.uid}
                style={[styles.mate, isSelected && styles.mateSelected]}
                onPress={() => {
                  if (isSelected) {
                    setSelectedUserId(null);
                    setSelectedUserRiotId(null);
                  } else {
                    setSelectedUserId(item.uid);
                    setSelectedUserRiotId(item.riotId);
                  }
                }}
                accessibilityState={{ selected: isSelected }}
              >
                <Avatar base64={item.profilePicBase64} size={40} name={item.username} />
                <View style={{ minWidth: 0, maxWidth: 140 }}>
                  <Text style={styles.mateName} numberOfLines={1}>{item.username}</Text>
                  <Text style={styles.mateMeta} numberOfLines={1}>{item.riotId || 'Riot ID yok'}</Text>
                </View>
                {isSelected && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
              </PressableScale>
            );
          })}
        </ScrollView>
      )}

      <Text style={[styles.label, { marginTop: 24 }]}>Ne oldu?</Text>
      <View style={styles.wrap}>
        {REASONS.map((reason) => (
          <Chip key={reason} label={reason} selected={selectedReason === reason} onPress={() => setSelectedReason(reason)} />
        ))}
      </View>

      <View style={styles.group}>
        <Field label="Açıklama, isteğe bağlı" placeholder="Kısaca anlat" value={explanation} onChangeText={setExplanation} multiline />
      </View>

      <View style={styles.group}>
        <Field label="Video linki, isteğe bağlı" icon="link-outline" placeholder="YouTube, Medal, Twitch" value={videoLink} onChangeText={setVideoLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      </View>

      <Text style={styles.label}>Ekran görüntüsü, isteğe bağlı</Text>
      {evidenceImage ? (
        <Animated.View entering={Motion.fade} style={styles.preview}>
          <Image source={{ uri: evidenceImage.uri }} style={styles.previewImage} resizeMode="cover" />
          <View style={styles.previewRemove}>
            <IconButton icon="trash-outline" label="Görseli kaldır" onPress={removeEvidenceImage} size={36} />
          </View>
        </Animated.View>
      ) : (
        <PressableScale style={styles.upload} onPress={pickEvidenceImage} scaleTo={0.99}>
          <Ionicons name="image-outline" size={24} color={Colors.gray} />
          <Text style={styles.uploadText}>Görsel ekle</Text>
        </PressableScale>
      )}
      <Text style={styles.hint}>Video ya da görsel eklenen bildirimler önce incelenir.</Text>

      <View style={{ marginTop: 28, gap: 12 }}>
        {!!error && <Notice>{error}</Notice>}
        <Button title="Bildirimi gönder" variant="danger" size="lg" full loading={loading} disabled={!selectedUserId || !selectedReason} onPress={handleSubmit} />
        <View style={styles.footNote}>
          <Ionicons name="shield-checkmark-outline" size={16} color={Colors.gray} />
          <Text style={styles.hint}>Admin ekibi bildirimleri 24 saat içinde inceler.</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: Colors.text, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 22 },
  group: { marginBottom: 20 },
  box: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: Radius.lg, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  boxText: { flex: 1, color: Colors.gray, fontSize: 14, lineHeight: 20 },
  mate: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingRight: 14, borderRadius: Radius.lg, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  mateSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  mateName: { color: Colors.text, fontSize: 14, fontWeight: '600' },
  mateMeta: { color: Colors.gray, fontSize: 12 },
  upload: { height: 110, borderRadius: Radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.surface },
  uploadText: { color: Colors.gray, fontSize: 14 },
  preview: { borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: Colors.surface },
  previewImage: { width: '100%', aspectRatio: 16 / 9 },
  previewRemove: { position: 'absolute', top: 10, right: 10 },
  hint: { color: Colors.gray, fontSize: 13, lineHeight: 18, marginTop: 8, flexShrink: 1 },
  footNote: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
