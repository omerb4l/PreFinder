import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Button, Chip, Field, IconButton, Notice, Screen, StackHeader } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';

const CATEGORIES = ["Haberler", "Rehberler", "Takım Bul", "Sohbet", "Taktikler"];

export default function CreatePostScreen() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('Sohbet');
  const [base64Image, setBase64Image] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [userRiotId, setUserRiotId] = useState<string>('');

  // Fetch current user's Riot ID
  useEffect(() => {
    const fetchUserRiotId = async () => {
      const user = auth.currentUser;
      if (!user) return;

      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setUserRiotId(data.riotId || data.username || 'Bilinmeyen Oyuncu');
        }
      } catch (e) {
        console.warn("Failed to fetch user riot ID:", e);
      }
    };

    fetchUserRiotId();
  }, []);

  const [error, setError] = useState('');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/forum'));

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      notify('Fotoğraf eklemek için galeri izni vermen gerekiyor.', 'İzin gerekli');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.3,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        setBase64Image(result.assets[0].base64 || null);
      }
    } catch (err) {
      console.error('Error picking image:', err);
    }
  };

  const handleCreate = async () => {
    const user = auth.currentUser;
    if (!user) return setError('Konu açmak için giriş yapman gerekiyor.');
    if (!title.trim()) return setError('Konuya bir başlık yaz.');
    if (!content.trim()) return setError('Konunun içeriğini yaz.');

    setError('');
    setLoading(true);
    try {
      await addDoc(collection(db, 'forum_posts'), {
        title: title.trim(),
        category,
        content: content.trim(),
        authorId: user.uid,
        authorRiotId: userRiotId || user.email || 'Bilinmeyen Oyuncu',
        base64Image: base64Image,
        createdAt: serverTimestamp(),
        likesCount: 0,
        commentsCount: 0,
        likedBy: [],
      });
      goBack();
    } catch (err) {
      console.error('Failed to create forum post:', err);
      setError('Konu açılamadı. Tekrar dene.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <StackHeader title="Yeni konu" onBack={goBack} />
      <Screen width="narrow">
        <Text style={styles.label}>Kategori</Text>
        <View style={styles.wrap}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>

        <View style={styles.group}>
          <Field label="Başlık" placeholder="Konuyu tek cümlede anlat" value={title} onChangeText={setTitle} maxLength={100} hint={`${title.length}/100`} />
        </View>

        <View style={styles.group}>
          <Field label="İçerik" placeholder="Detayları yaz" value={content} onChangeText={setContent} multiline style={{ minHeight: 160 }} />
        </View>

        <Text style={styles.label}>Görsel</Text>
        {base64Image ? (
          <Animated.View entering={Motion.fade} style={styles.preview}>
            <Image source={{ uri: `data:image/jpeg;base64,${base64Image}` }} style={styles.previewImage} resizeMode="cover" />
            <View style={styles.previewRemove}>
              <IconButton icon="close" label="Görseli kaldır" onPress={() => setBase64Image(null)} size={36} />
            </View>
          </Animated.View>
        ) : (
          <PressableScale style={styles.upload} onPress={pickImage} scaleTo={0.99}>
            <Ionicons name="image-outline" size={24} color={Colors.gray} />
            <Text style={styles.uploadText}>Görsel ekle, isteğe bağlı</Text>
          </PressableScale>
        )}

        <View style={{ marginTop: 28, gap: 10 }}>
          {!!error && <Notice>{error}</Notice>}
          <Button title="Konuyu paylaş" size="lg" full loading={loading} onPress={handleCreate} />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 22 },
  group: { marginBottom: 20 },
  upload: { height: 120, borderRadius: Radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.surface },
  uploadText: { color: Colors.gray, fontSize: 14 },
  preview: { borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: Colors.surface },
  previewImage: { width: '100%', aspectRatio: 16 / 9 },
  previewRemove: { position: 'absolute', top: 10, right: 10 },
});
