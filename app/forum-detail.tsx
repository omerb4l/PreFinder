import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, FlatList, Image, KeyboardAvoidingView, Platform } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text, TextInput } from '@/components/ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, MaxWidth, Radius } from '@/constants/theme';
import { VALORANT_RANKS } from '@/constants/ranks';
import { Avatar, Button, EmptyState, IconButton, Loading, StackHeader } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { notify } from '@/components/ui/dialogs';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { auth, db } from '@/firebaseConfig';
import { doc, onSnapshot, collection, query, where, addDoc, serverTimestamp, runTransaction, getDoc, arrayUnion, arrayRemove } from 'firebase/firestore';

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

interface ForumComment {
  id: string;
  postId: string;
  authorId: string;
  authorRiotId: string;
  content: string;
  createdAt: any;
}

export default function PostDetailScreen() {
  const router = useRouter();
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const { gutter } = useLayout();

  const [post, setPost] = useState<ForumPost | null>(null);
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [currentUserRiotId, setCurrentUserRiotId] = useState('');
  const [imageAspectRatio, setImageAspectRatio] = useState<number | undefined>(undefined);

  // Cache profiles for comment authors and post author
  const [profiles, setProfiles] = useState<Record<string, { profilePicBase64?: string; rank?: string }>>({});
  const fetchedProfilesRef = useRef<Set<string>>(new Set());

  // 1. Fetch current user's profile info
  useEffect(() => {
    const fetchCurrentUserProfile = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setCurrentUserRiotId(data.riotId || data.username || 'Bilinmeyen Oyuncu');
        }
      } catch (e) {
        console.warn("Failed to fetch current user profile:", e);
      }
    };
    fetchCurrentUserProfile();
  }, []);

  // Fetch image dimensions to calculate original aspect ratio dynamically
  useEffect(() => {
    if (post && post.base64Image) {
      const uri = `data:image/jpeg;base64,${post.base64Image}`;
      if (Platform.OS === 'web') {
        const img = new window.Image();
        img.onload = () => {
          if (img.naturalHeight > 0) {
            setImageAspectRatio(img.naturalWidth / img.naturalHeight);
          }
        };
        img.src = uri;
      } else {
        Image.getSize(uri, (w, h) => {
          if (h > 0) {
            setImageAspectRatio(w / h);
          }
        }, (err) => {
          console.warn("Failed to get image size:", err);
        });
      }
    } else {
      setImageAspectRatio(undefined);
    }
  }, [post]);

  // 2. Listen to the specific post in real-time
  useEffect(() => {
    if (!postId) return;

    const postRef = doc(db, 'forum_posts', postId);
    const unsubscribe = onSnapshot(postRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setPost({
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
      } else {
        setPost(null);
      }
      setLoading(false);
    }, (error) => {
      console.error("Error listening to post:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [postId]);

  // 3. Listen to comments in real-time
  useEffect(() => {
    if (!postId) return;

    const commentsRef = collection(db, 'forum_comments');
    const q = query(
      commentsRef,
      where('postId', '==', postId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedComments: ForumComment[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedComments.push({
          id: docSnap.id,
          postId: data.postId || '',
          authorId: data.authorId || '',
          authorRiotId: data.authorRiotId || 'Bilinmeyen',
          content: data.content || '',
          createdAt: data.createdAt,
        });
      });

      // Sort client-side by createdAt ascending to avoid index requirement
      fetchedComments.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
        return timeA - timeB;
      });

      setComments(fetchedComments);
    }, (error) => {
      console.error("Error listening to comments:", error);
    });

    return () => unsubscribe();
  }, [postId]);

  // 4. Fetch missing profiles for post and comment authors
  useEffect(() => {
    const authorIds = new Set<string>();
    if (post) {
      authorIds.add(post.authorId);
    }
    comments.forEach(c => authorIds.add(c.authorId));

    const missingIds = Array.from(authorIds).filter(id => id && !fetchedProfilesRef.current.has(id));
    if (missingIds.length === 0) return;

    // Mark as fetched immediately to prevent concurrent duplicate calls
    missingIds.forEach(id => fetchedProfilesRef.current.add(id));

    const fetchProfiles = async () => {
      const newProfiles: Record<string, { profilePicBase64?: string; rank?: string }> = {};
      let updated = false;

      await Promise.all(
        missingIds.map(async (id) => {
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
            console.warn("Failed fetching profile for ID:", id, e);
            newProfiles[id] = { rank: 'Derecesiz' };
            updated = true;
          }
        })
      );

      if (updated) {
        setProfiles(prev => ({ ...prev, ...newProfiles }));
      }
    };

    fetchProfiles();
  }, [post, comments]);

  // 5. Handle post liking
  const handleLike = async () => {
    const user = auth.currentUser;
    if (!user || !post) return;

    const postRef = doc(db, 'forum_posts', post.id);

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
      console.error("Like transaction failed:", error);
    }
  };

  // 6. Handle comment submission
  const handleSendComment = async () => {
    const user = auth.currentUser;
    if (!user || !post) return;
    if (!newComment.trim()) return;

    const text = newComment.trim();
    setNewComment('');

    try {
      await addDoc(collection(db, 'forum_comments'), {
        postId: post.id,
        authorId: user.uid,
        authorRiotId: currentUserRiotId || user.email || 'Bilinmeyen Oyuncu',
        content: text,
        createdAt: serverTimestamp(),
      });

      const postRef = doc(db, 'forum_posts', post.id);
      await runTransaction(db, async (transaction) => {
        const postDoc = await transaction.get(postRef);
        if (postDoc.exists()) {
          const currentCommentsCount = postDoc.data().commentsCount || 0;
          transaction.update(postRef, {
            commentsCount: currentCommentsCount + 1,
          });
        }
      });
    } catch (error) {
      console.error("Comment submission failed:", error);
      setNewComment(text);
      notify('Yorum gönderilemedi. Tekrar dene.', 'Hata');
    }
  };

  // 7. Format timestamps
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

  const rankName = (rank?: string) => (rank && (VALORANT_RANKS as any)[rank]?.name) || 'Rütbe yok';
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/forum'));

  if (loading) {
    return (
      <View style={styles.root}>
        <StackHeader title="Konu" onBack={goBack} />
        <Loading />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={styles.root}>
        <StackHeader title="Konu" onBack={goBack} />
        <EmptyState icon="alert-circle-outline" title="Konu bulunamadı" body="Silinmiş ya da taşınmış olabilir." action={<Button title="Foruma dön" variant="secondary" onPress={goBack} />} />
      </View>
    );
  }

  const isLiked = !!(post.likedBy && auth.currentUser && post.likedBy.includes(auth.currentUser.uid));
  const authorProfile = profiles[post.authorId];
  const toProfile = (uid: string) => router.push({ pathname: '/profile', params: { targetUserId: uid } });

  return (
    <View style={styles.root}>
      <StackHeader title={post.category} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={comments}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <Animated.View entering={Motion.enter} style={styles.post}>
              <PressableScale style={styles.author} onPress={() => toProfile(post.authorId)} scaleTo={0.98}>
                <Avatar base64={authorProfile?.profilePicBase64} size={42} name={post.authorRiotId} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.authorName} numberOfLines={1}>{post.authorRiotId}</Text>
                  <Text style={styles.meta}>{rankName(authorProfile?.rank)}, {formatTime(post.createdAt)}</Text>
                </View>
              </PressableScale>

              <Text style={styles.title}>{post.title}</Text>
              <Text style={styles.body} selectable>{post.content}</Text>

              {post.base64Image && (
                <Image
                  source={{ uri: `data:image/jpeg;base64,${post.base64Image}` }}
                  style={[styles.image, { aspectRatio: imageAspectRatio || 16 / 9 }]}
                  resizeMode="contain"
                />
              )}

              <View style={styles.stats}>
                <PressableScale style={[styles.stat, isLiked && styles.statLiked]} onPress={handleLike} accessibilityLabel="Beğen">
                  <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={18} color={isLiked ? Colors.primary : Colors.gray} />
                  <Text style={[styles.statText, isLiked && { color: Colors.primary }]}>{post.likesCount} beğeni</Text>
                </PressableScale>
                <View style={styles.stat}>
                  <Ionicons name="chatbubble-outline" size={17} color={Colors.gray} />
                  <Text style={styles.statText}>{post.commentsCount} yorum</Text>
                </View>
              </View>

              <Text style={styles.sectionTitle}>Yorumlar</Text>
            </Animated.View>
          }
          renderItem={({ item }) => {
            const p = profiles[item.authorId];
            return (
              <Animated.View entering={Motion.fade} layout={Motion.layout} style={styles.comment}>
                <PressableScale onPress={() => toProfile(item.authorId)}>
                  <Avatar base64={p?.profilePicBase64} size={32} name={item.authorRiotId} />
                </PressableScale>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.commentHead}>
                    <Text style={styles.commentName} numberOfLines={1}>{item.authorRiotId}</Text>
                    <Text style={styles.meta}>{formatTime(item.createdAt)}</Text>
                  </View>
                  <Text style={styles.commentBody} selectable>{item.content}</Text>
                </View>
              </Animated.View>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>Henüz yorum yok. İlk yorumu sen yaz.</Text>}
        />

        <SafeAreaView edges={['bottom']} style={styles.composerSafe}>
          <View style={[styles.composer, { paddingHorizontal: gutter }]}>
            <View style={styles.composerInner}>
              <TextInput
                style={styles.input}
                placeholder="Yorum yaz"
                placeholderTextColor={Colors.gray}
                value={newComment}
                onChangeText={setNewComment}
                multiline
                maxLength={300}
              />
              <IconButton icon="arrow-up" label="Yorumu gönder" tone="primary" onPress={newComment.trim() ? handleSendComment : undefined} />
            </View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: MaxWidth.narrow, alignSelf: 'center', paddingTop: 20, paddingBottom: 32, flexGrow: 1 },
  post: { gap: 14, marginBottom: 8 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  authorName: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: Colors.gray, fontSize: 12 },
  title: { color: Colors.text, fontSize: 28, fontWeight: '700', lineHeight: 34 },
  body: { color: Colors.text, fontSize: 16, lineHeight: 25 },
  image: { width: '100%', borderRadius: Radius.lg, backgroundColor: Colors.surface },
  stats: { flexDirection: 'row', gap: 8, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: Colors.border },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, backgroundColor: Colors.surface },
  statLiked: { backgroundColor: Colors.primarySoft },
  statText: { color: Colors.gray, fontSize: 14, fontWeight: '500' },
  sectionTitle: { color: Colors.text, fontSize: 18, fontWeight: '700', marginTop: 8 },
  comment: { flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border },
  commentHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  commentName: { color: Colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  commentBody: { color: Colors.text, fontSize: 15, lineHeight: 22 },
  empty: { color: Colors.gray, fontSize: 15, paddingVertical: 24 },
  composerSafe: { backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border },
  composer: { paddingVertical: 10 },
  composerInner: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, width: '100%', maxWidth: MaxWidth.narrow, alignSelf: 'center' },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    color: Colors.text,
    fontSize: 15,
    backgroundColor: Colors.raised,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
});
