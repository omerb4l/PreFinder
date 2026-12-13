import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Chip, Field, Notice, Sheet } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { notify } from '@/components/ui/dialogs';
import * as ImagePicker from 'expo-image-picker';
import { auth, db } from '@/firebaseConfig';
import { doc, updateDoc } from 'firebase/firestore';

interface EditProfileModalProps {
  isVisible: boolean;
  onClose: () => void;
  userData: any;
}

const ROLES = [
  { id: 'Duelist', name: 'Düellocu' },
  { id: 'Sentinel', name: 'Gözcü' },
  { id: 'Initiator', name: 'Öncü' },
  { id: 'Controller', name: 'Kontrol uzmanı' },
];

export const EditProfileModal = ({ isVisible, onClose, userData }: EditProfileModalProps) => {
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [base64Image, setBase64Image] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isVisible && userData) {
      setUsername(userData.username || '');
      setBio(userData.bio || '');
      setSelectedAgents(userData.mainAgents || []);
      setBase64Image(userData.profilePicBase64 || null);
    }
  }, [isVisible, userData]);

  const [error, setError] = useState('');
  const showAlert = (title: string, message: string) => notify(message, title);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert('İzin Gerekli', 'Galeri izni verilmedi.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.1,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setBase64Image(result.assets[0].base64);
    }
  };

  const toggleAgent = (agentId: string) => {
    setSelectedAgents(prev => 
      prev.includes(agentId) ? prev.filter(a => a !== agentId) : [...prev, agentId]
    );
  };

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user) return;

    if (!username.trim()) {
      setError('Kullanıcı adı boş olamaz.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        username: username.trim(),
        bio: bio.trim(),
        mainAgents: selectedAgents,
        profilePicBase64: base64Image,
      });
            onClose();
    } catch (error) {
      console.error('Update error:', error);
      setError('Profil kaydedilemedi. Tekrar dene.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      visible={isVisible}
      onClose={onClose}
      title="Profili düzenle"
      width={480}
      footer={
        <View style={{ gap: 10 }}>
          {!!error && <Notice>{error}</Notice>}
          <Button title="Kaydet" full size="lg" loading={loading} onPress={handleSave} />
        </View>
      }
    >
      <View style={styles.avatarSection}>
        <PressableScale onPress={pickImage} style={styles.avatarPicker} accessibilityLabel="Profil fotoğrafını değiştir">
          <Avatar base64={base64Image} size={96} name={username} />
          <View style={styles.editBadge}>
            <Ionicons name="camera" size={14} color={Colors.background} />
          </View>
        </PressableScale>
        <Text style={styles.hint}>Fotoğrafı değiştirmek için dokun</Text>
      </View>

      <View style={styles.group}>
        <Field label="Kullanıcı adı" value={username} onChangeText={setUsername} placeholder="Kullanıcı adın" autoCapitalize="none" />
      </View>

      <View style={styles.group}>
        <Field label="Hakkında" value={bio} onChangeText={setBio} placeholder="Nasıl oynadığını kısaca anlat" multiline maxLength={100} hint={`${bio.length}/100`} />
      </View>

      <Text style={styles.label}>Oynadığın roller</Text>
      <View style={styles.wrap}>
        {ROLES.map((role) => (
          <Chip key={role.id} label={role.name} selected={selectedAgents.includes(role.id)} onPress={() => toggleAgent(role.id)} />
        ))}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  avatarSection: { alignItems: 'center', gap: 10, marginBottom: 20 },
  avatarPicker: { position: 'relative' },
  editBadge: { position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: Colors.surface },
  hint: { color: Colors.gray, fontSize: 13 },
  group: { marginBottom: 18 },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
