import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Button, Chip, Field, Notice, Sheet } from '@/components/ui/kit';
import { notify } from '@/components/ui/dialogs';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  reportedUserId: string;
}

const REASONS = [
  "AFK ya da oyundan çıkma",
  "Küfür ya da toksik davranış",
  "Trol ya da sabotaj",
  "Hile kullanımı",
  "Sahte rütbe ya da smurf",
  "Uygunsuz profil ya da isim",
  "Diğer"
];

export const ReportModal = ({ visible, onClose, reportedUserId }: ReportModalProps) => {
  const [selectedReason, setSelectedReason] = useState('');
  const [explanation, setExplanation] = useState('');
  const [reportedRiotId, setReportedRiotId] = useState('');
  const [reportedUsername, setReportedUsername] = useState('Yükleniyor...');
  const [loadingUser, setLoadingUser] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !reportedUserId) return;

    const fetchReportedUserData = async () => {
      setLoadingUser(true);
      try {
        const userDoc = await getDoc(doc(db, 'users', reportedUserId));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setReportedRiotId(data.riotId || '');
          setReportedUsername(data.username || 'Bilinmeyen Oyuncu');
        } else {
          setReportedUsername('Bilinmeyen Oyuncu');
        }
      } catch (error) {
        console.error('Error fetching reported user in modal:', error);
        setReportedUsername('Bilinmeyen Oyuncu');
      } finally {
        setLoadingUser(false);
      }
    };

    fetchReportedUserData();
  }, [visible, reportedUserId]);

  const [error, setError] = useState('');

  const handleSubmit = async () => {
    const user = auth.currentUser;
    if (!user) {
      setError('Şikayet etmek için giriş yapman gerekiyor.');
      return;
    }
    if (!selectedReason) {
      setError('Bir şikayet nedeni seç.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: user.uid,
        reportedRiotId: reportedRiotId || reportedUsername,
        reason: selectedReason,
        description: explanation.trim(),
        videoLink: '',
        evidenceImageBase64: null,
        status: 'pending',
        timestamp: serverTimestamp(),
      });
      notify('Şikayetin alındı. Admin ekibi inceleyecek.', 'Gönderildi');
      setSelectedReason('');
      setExplanation('');
      onClose();
    } catch (err) {
      console.error('Error submitting report from modal:', err);
      setError('Şikayet gönderilemedi. Tekrar dene.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Oyuncuyu bildir"
      width={480}
      footer={
        <View style={{ gap: 10 }}>
          {!!error && <Notice>{error}</Notice>}
          <Button title="Şikayeti gönder" variant="danger" full size="lg" loading={submitting} onPress={handleSubmit} />
        </View>
      }
    >
      <View style={styles.target}>
        <Text style={styles.meta}>Bildirilen oyuncu</Text>
        {loadingUser ? <ActivityIndicator size="small" color={Colors.primary} style={{ alignSelf: 'flex-start' }} /> : <Text style={styles.targetName}>{reportedRiotId || reportedUsername}</Text>}
      </View>

      <Text style={styles.label}>Neden bildiriyorsun?</Text>
      <View style={styles.wrap}>
        {REASONS.map((reason) => (
          <Chip key={reason} label={reason} selected={selectedReason === reason} onPress={() => !submitting && setSelectedReason(reason)} />
        ))}
      </View>

      <Field
        label="Ne oldu?"
        placeholder="Kısaca anlat, admin ekibi buna göre inceler"
        value={explanation}
        onChangeText={setExplanation}
        multiline
        editable={!submitting}
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  target: { backgroundColor: Colors.raised, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, padding: 14, marginBottom: 20, gap: 2 },
  targetName: { color: Colors.text, fontSize: 17, fontWeight: '600' },
  meta: { color: Colors.gray, fontSize: 13 },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
});
