import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ScrollView, Image } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { VALORANT_RANKS } from '@/constants/ranks';
import { Avatar, Badge, Button, Chip, EmptyState, Field, IconButton, Loading, PageHeader, Screen } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { auth, db } from '@/firebaseConfig';
import { collection, query, orderBy, onSnapshot, doc, getDoc, runTransaction, arrayUnion, arrayRemove } from 'firebase/firestore';
import Animated from 'react-native-reanimated';

interface ForumPost {
  id: string;
  title: string;
  category: string;
  content: string;
  authorId: string;
  authorRiotId: string;
  base64Image?: string | null;
  createdAt: any;
  likesCount: number;
  commentsCount: number;
  likedBy: string[];
}

const CATEGORIES = ["Tümü", "Haberler", "Rehberler", "Takım Bul", "Sohbet", "Taktikler"];

export default function ForumScreen() {
  const { isPhone, gutter } = useLayout();
  const router = useRouter();

  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("Tümü");
  const [searchQuery, setSearchQuery] = useState("");

  
  // Cache user profiles to show author avatars and ranks dynamically
  const [userProfiles, setUserProfiles] = useState<Record<string, { profilePicBase64?: string; rank?: string }>>({});

  // 1. Fetch posts in real-time
  useEffect(() => {
    const postsRef = collection(db, 'forum_posts');
    const q = query(postsRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedPosts: ForumPost[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedPosts.push({
          id: docSnap.id,
          title: data.title || '',
          category: data.category || 'Sohbet',
          content: data.content || '',
          authorId: data.authorId || '',
          authorRiotId: data.authorRiotId || 'Bilinmeyen',
          base64Image: data.base64Image || null,
          createdAt: data.createdAt,
          likesCount: data.likesCount || 0,
          commentsCount: data.commentsCount || 0,
          likedBy: data.likedBy || [],
        });
      });
      setPosts(fetchedPosts);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching forum posts:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const fetchedAuthorIdsRef = useRef<Set<string>>(new Set());

  // 2. Fetch and cache author profiles dynamically
  useEffect(() => {
    const missingAuthorIds = posts
      .map(p => p.authorId)
      .filter(id => id && !fetchedAuthorIdsRef.current.has(id));

    if (missingAuthorIds.length === 0) return;

    // Mark as fetched immediately to prevent concurrent duplicate calls
    missingAuthorIds.forEach(id => fetchedAuthorIdsRef.current.add(id));

    const fetchProfiles = async () => {
      const newProfiles: Record<string, { profilePicBase64?: string; rank?: string }> = {};
      let updated = false;

      await Promise.all(
        missingAuthorIds.map(async (id) => {
          try {
            const userDoc = await getDoc(doc(db, 'users', id));
            if (userDoc.exists()) {
              const data = userDoc.data();
              newProfiles[id] = {
                profilePicBase64: data.profilePicBase64 || undefined,
                rank: data.rank || 'Derecesiz',
              };
            } else {
              newProfiles[id] = { rank: 'Derecesiz' };
            }
            updated = true;
          } catch (e) {
            console.warn("Error fetching user profile for ID:", id, e);
            newProfiles[id] = { rank: 'Derecesiz' };
            updated = true;
          }
        })
      );

      if (updated) {
        setUserProfiles(prev => ({ ...prev, ...newProfiles }));
      }
    };

    fetchProfiles();
  }, [posts]);

  // 3. Handle like toggle from feed
  const handleLike = async (postId: string, likedBy: string[]) => {
    const user = auth.currentUser;
    if (!user) return;

    const postRef = doc(db, 'forum_posts', postId);

    try {
      await runTransaction(db, async (transaction) => {
        const postDoc = await transaction.get(postRef);
        if (!postDoc.exists()) return;

        // Decide from the server copy, not from the (possibly stale) list on screen,
        // so a double tap or a slow snapshot can't skew likesCount.
        const serverLikedBy: string[] = postDoc.data().likedBy || [];
        const currentLikesCount = serverLikedBy.length;

        if (serverLikedBy.includes(user.uid)) {
          transaction.update(postRef, {
            likedBy: arrayRemove(user.uid),
            likesCount: Math.max(0, currentLikesCount - 1),
          });
        } else {
          transaction.update(postRef, {
            likedBy: arrayUnion(user.uid),
            likesCount: currentLikesCount + 1,
          });
        }
      });
    } catch (error) {
      console.error("Like transaction failed from feed:", error);
    }
  };

  // 4. Helper to format timestamp
  const formatTime = (createdAt: any) => {
    if (!createdAt) return 'Şimdi';
    const date = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Şimdi';
    if (diffMins < 60) return `${diffMins} dk önce`;
    if (diffHours < 24) return `${diffHours} saat önce`;
    return `${diffDays} gün önce`;
  };

  const filteredPosts = posts.filter(post => {
    const matchesCategory = selectedCategory === "Tümü" || post.category === selectedCategory;
    const matchesSearch = post.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          post.content.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const rankName = (rank?: string) => (rank && (VALORANT_RANKS as any)[rank]?.name) || 'Rütbe yok';

  return (
    <Screen width="narrow">
      <PageHeader
        title="Forum"
        subtitle="Taktik paylaş, soru sor, takım arkadaşı ara."
        action={<Button title="Konu aç" icon="add" size={isPhone ? 'sm' : 'md'} onPress={() => router.push('/forum-create')} />}
      />

      <Field
        icon="search-outline"
        placeholder="Konularda ara"
        value={searchQuery}
        onChangeText={setSearchQuery}
        returnKeyType="search"
        right={searchQuery !== '' ? <IconButton icon="close" label="Aramayı temizle" size={32} onPress={() => setSearchQuery('')} /> : undefined}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, marginTop: 14, marginBottom: 8 }} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}>
        {CATEGORIES.map((category) => (
          <Chip key={category} label={category} selected={selectedCategory === category} onPress={() => setSelectedCategory(category)} />
        ))}
      </ScrollView>

      {loading ? (
        <Loading label="Konular yükleniyor" />
      ) : filteredPosts.length === 0 ? (
        <EmptyState
          icon="chatbubbles-outline"
          title={searchQuery || selectedCategory !== 'Tümü' ? 'Uygun konu bulunamadı' : 'Henüz konu yok'}
          body={searchQuery || selectedCategory !== 'Tümü' ? 'Başka bir kelime ya da kategori dene.' : 'İlk konuyu sen aç.'}
        />
      ) : (
        <View style={styles.list}>
          {filteredPosts.map((post) => {
            const isLiked = !!(post.likedBy && auth.currentUser && post.likedBy.includes(auth.currentUser.uid));
            const profile = userProfiles[post.authorId];
            return (
              <Animated.View key={post.id} entering={Motion.fade} layout={Motion.layout}>
                <PressableScale
                  style={styles.post}
                  scaleTo={0.99}
                  onPress={() => router.push({ pathname: '/forum-detail', params: { postId: post.id } })}
                >
                  <View style={styles.postHead}>
                    <PressableScale
                      style={styles.author}
                      onPress={() => router.push({ pathname: '/profile', params: { targetUserId: post.authorId } })}
                    >
                      <Avatar base64={profile?.profilePicBase64} size={36} name={post.authorRiotId} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.authorName} numberOfLines={1}>{post.authorRiotId}</Text>
                        <Text style={styles.meta}>{rankName(profile?.rank)}, {formatTime(post.createdAt)}</Text>
                      </View>
                    </PressableScale>
                    <Badge label={post.category} />
                  </View>

                  <Text style={styles.postTitle}>{post.title}</Text>
                  <Text style={styles.postBody} numberOfLines={3}>{post.content}</Text>

                  {post.base64Image ? (
                    <Image source={{ uri: `data:image/jpeg;base64,${post.base64Image}` }} style={styles.postImage} resizeMode="cover" />
                  ) : null}

                  <View style={styles.postFoot}>
                    <PressableScale style={[styles.stat, isLiked && styles.statLiked]} onPress={() => handleLike(post.id, post.likedBy)} accessibilityLabel="Beğen">
                      <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={17} color={isLiked ? Colors.primary : Colors.gray} />
                      <Text style={[styles.statText, isLiked && { color: Colors.primary }]}>{post.likesCount}</Text>
                    </PressableScale>
                    <View style={styles.stat}>
                      <Ionicons name="chatbubble-outline" size={16} color={Colors.gray} />
                      <Text style={styles.statText}>{post.commentsCount}</Text>
                    </View>
                  </View>
                </PressableScale>
              </Animated.View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 8 },
  post: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 10 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  authorName: { color: Colors.text, fontSize: 14, fontWeight: '600' },
  meta: { color: Colors.gray, fontSize: 12, marginTop: 1 },
  postTitle: { color: Colors.text, fontSize: 19, fontWeight: '700', lineHeight: 24 },
  postBody: { color: Colors.gray, fontSize: 15, lineHeight: 22 },
  postImage: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.md, backgroundColor: Colors.raised },
  postFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: Colors.raised },
  statLiked: { backgroundColor: Colors.primarySoft },
  statText: { color: Colors.gray, fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
});
