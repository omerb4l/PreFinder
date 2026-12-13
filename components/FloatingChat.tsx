import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Avatar, IconButton } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { Ionicons } from '@expo/vector-icons';
import { auth, db } from '@/firebaseConfig';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  orderBy, 
  doc, 
  getDoc 
} from 'firebase/firestore';
import { isWithinLobbyLifetime } from '@/services/matchService';

interface MessageItem {
  id: string;
  senderId: string;
  content: string;
  createdAt: any;
}

interface ActiveChatItem {
  id: string;
  lobbyId: string;
  requesterId: string;
  receiverId: string;
  status: string;
  createdAt?: any;
}

interface UserProfile {
  username: string;
  profilePicBase64: string | null;
}

export const FloatingChat = () => {
  const { width, height, isPhone } = useLayout();
  const insets = useSafeAreaInsets();

  const [activeChats, setActiveChats] = useState<ActiveChatItem[]>([]);
  const [profilesCache, setProfilesCache] = useState<{ [uid: string]: UserProfile }>({});
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasNewMessage, setHasNewMessage] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);
  const isOpenRef = useRef(isOpen);
  const lastSeenMessageIdRef = useRef<Record<string, string>>({});
  isOpenRef.current = isOpen;
  const currentUserId = auth.currentUser?.uid;

  // 1. Listen for active accepted requests (both as requester and receiver)
  useEffect(() => {
    if (!currentUserId) {
      setActiveChats([]);
      return;
    }

    const qRequester = query(
      collection(db, 'requests'),
      where('status', 'in', ['accepted', 'verified']),
      where('requesterId', '==', currentUserId)
    );

    const qReceiver = query(
      collection(db, 'requests'),
      where('status', 'in', ['accepted', 'verified']),
      where('receiverId', '==', currentUserId)
    );

    let list1: ActiveChatItem[] = [];
    let list2: ActiveChatItem[] = [];

    const mergeLists = () => {
      // A chat lives as long as its lobby window (3h), whether or not the leader has
      // already confirmed the player.
      const combined = [...list1, ...list2].filter((c) => isWithinLobbyLifetime(c.createdAt));
      const unique = combined.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
      setActiveChats(unique);

      // If the selected chat is no longer active, clear the selection
      setSelectedChatId((current) => (current && !unique.some(c => c.id === current) ? null : current));
    };

    const unsub1 = onSnapshot(qRequester, (snapshot) => {
      list1 = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })) as ActiveChatItem[];
      mergeLists();
    }, (err) => console.error('Error listening requester chats:', err));

    const unsub2 = onSnapshot(qReceiver, (snapshot) => {
      list2 = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })) as ActiveChatItem[];
      mergeLists();
    }, (err) => console.error('Error listening receiver chats:', err));

    return () => {
      unsub1();
      unsub2();
    };
  }, [currentUserId]);

  // 2. Fetch missing user profiles
  useEffect(() => {
    const fetchMissingProfiles = async () => {
      if (!currentUserId || activeChats.length === 0) return;

      const newCache = { ...profilesCache };
      let updated = false;

      for (const chat of activeChats) {
        const otherUid = chat.requesterId === currentUserId ? chat.receiverId : chat.requesterId;
        if (!newCache[otherUid]) {
          try {
            const userSnap = await getDoc(doc(db, 'users', otherUid));
            if (userSnap.exists()) {
              const uData = userSnap.data();
              newCache[otherUid] = {
                username: uData.riotId || uData.username || 'Oyuncu',
                profilePicBase64: uData.profilePicBase64 || null,
              };
            } else {
              newCache[otherUid] = {
                username: 'Bilinmeyen Oyuncu',
                profilePicBase64: null,
              };
            }
            updated = true;
          } catch (e) {
            console.warn('Error fetching profile for chat:', e);
          }
        }
      }

      if (updated) {
        setProfilesCache(newCache);
      }
    };

    fetchMissingProfiles();
  }, [activeChats, currentUserId, profilesCache]);

  // 3. Automatically open or select chat if only one is available
  useEffect(() => {
    if (activeChats.length === 1 && !selectedChatId) {
      setSelectedChatId(activeChats[0].id);
    } else if (activeChats.length === 0) {
      setSelectedChatId(null);
      setIsOpen(false);
    }
  }, [activeChats, selectedChatId]);

  // 4. Listen to messages for the selected chat
  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    const messagesRef = collection(db, 'requests', selectedChatId, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedMessages: MessageItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedMessages.push({
          id: docSnap.id,
          senderId: data.senderId,
          content: data.content,
          createdAt: data.createdAt,
        });
      });

      setMessages(fetchedMessages);
      setLoadingMessages(false);

      // Show the badge only for a message from the other player that arrived after the
      // last one this user has seen (old history no longer lights it up).
      const lastMsg = fetchedMessages[fetchedMessages.length - 1];
      if (lastMsg) {
        const seen = lastSeenMessageIdRef.current[selectedChatId];
        if (isOpenRef.current || seen === undefined) {
          lastSeenMessageIdRef.current[selectedChatId] = lastMsg.id;
        } else if (seen !== lastMsg.id && lastMsg.senderId !== currentUserId) {
          setHasNewMessage(true);
        }
      }

      // Auto scroll to bottom
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }, (error) => {
      console.error('Error listening to chat messages:', error);
      setLoadingMessages(false);
    });

    return () => unsubscribe();
  }, [selectedChatId, currentUserId]);

  const handleSend = async () => {
    if (!selectedChatId || !inputText.trim() || !currentUserId) return;

    const textToSend = inputText.trim();
    setInputText('');

    try {
      const messagesRef = collection(db, 'requests', selectedChatId, 'messages');
      await addDoc(messagesRef, {
        senderId: currentUserId,
        content: textToSend,
        createdAt: serverTimestamp(),
      });
      scrollViewRef.current?.scrollToEnd({ animated: true });
    } catch (err) {
      console.error('Error sending message:', err);
    }
  };

  // Render helpers
  const getOtherUser = (chat: ActiveChatItem): { uid: string; profile: UserProfile } => {
    const otherUid = chat.requesterId === currentUserId ? chat.receiverId : chat.requesterId;
    const profile = profilesCache[otherUid] || { username: 'Yükleniyor...', profilePicBase64: null };
    return { uid: otherUid, profile };
  };

  // If there are no active accepted chats, don't show the widget at all
  if (activeChats.length === 0) {
    return null;
  }

  // Find the selected chat item
  const selectedChat = activeChats.find(c => c.id === selectedChatId);
  const otherParticipant = selectedChat ? getOtherUser(selectedChat) : null;

  const open = () => {
    setIsOpen(true);
    setHasNewMessage(false);
    if (selectedChatId && messages.length > 0) {
      lastSeenMessageIdRef.current[selectedChatId] = messages[messages.length - 1].id;
    }
  };

  const bottomOffset = isPhone ? insets.bottom + 76 : 24;
  const boxWidth = isPhone ? width - 24 : 380;
  const boxHeight = Math.min(isPhone ? height * 0.62 : 520, height - bottomOffset - 96);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset, right: isPhone ? 12 : 24 }]}
    >
      {!isOpen ? (
        <Animated.View entering={Motion.enter} exiting={Motion.fadeOut}>
          <PressableScale style={styles.fab} onPress={open} accessibilityLabel="Lobi sohbetini aç">
            <Ionicons name="chatbubbles" size={20} color={Colors.background} />
            <Text style={styles.fabText}>Sohbet</Text>
            {hasNewMessage && <View style={styles.dot} />}
          </PressableScale>
        </Animated.View>
      ) : (
        <Animated.View entering={ZoomIn.springify().damping(20).stiffness(240)} exiting={ZoomOut.duration(160)} style={[styles.box, { width: boxWidth, height: boxHeight }]}>
          <View style={styles.header}>
            {activeChats.length > 1 && selectedChatId && (
              <IconButton icon="arrow-back" label="Sohbetlere dön" size={34} onPress={() => setSelectedChatId(null)} />
            )}
            {otherParticipant ? (
              <View style={styles.headerUser}>
                <Avatar base64={otherParticipant.profile.profilePicBase64} size={30} name={otherParticipant.profile.username} />
                <Text style={styles.headerName} numberOfLines={1}>{otherParticipant.profile.username}</Text>
              </View>
            ) : (
              <Text style={[styles.headerName, { flex: 1 }]}>Sohbetler</Text>
            )}
            <IconButton icon="close" label="Sohbeti kapat" size={34} onPress={() => setIsOpen(false)} />
          </View>

          {activeChats.length > 1 && !selectedChatId ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 8 }} showsVerticalScrollIndicator={false}>
              {activeChats.map((chat) => {
                const { profile } = getOtherUser(chat);
                return (
                  <PressableScale key={chat.id} style={styles.chatRow} scaleTo={0.98} onPress={() => setSelectedChatId(chat.id)}>
                    <Avatar base64={profile.profilePicBase64} size={40} name={profile.username} />
                    <Text style={[styles.headerName, { flex: 1 }]} numberOfLines={1}>{profile.username}</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.gray} />
                  </PressableScale>
                );
              })}
            </ScrollView>
          ) : selectedChatId ? (
            <>
              {loadingMessages ? (
                <View style={styles.center}><ActivityIndicator size="small" color={Colors.primary} /></View>
              ) : (
                <ScrollView
                  ref={scrollViewRef}
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.messages}
                  showsVerticalScrollIndicator={false}
                  onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
                >
                  {messages.length === 0 ? (
                    <Text style={styles.empty}>Henüz mesaj yok. Parti kodunu ya da plan yaz.</Text>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderId === currentUserId;
                      return (
                        <Animated.View key={msg.id} entering={Motion.fade} style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
                          <Text style={[styles.bubbleText, isMe && { color: Colors.background }]} selectable>{msg.content}</Text>
                        </Animated.View>
                      );
                    })
                  )}
                </ScrollView>
              )}
              <View style={styles.composer}>
                <TextInput
                  style={styles.input}
                  placeholder="Mesaj yaz"
                  placeholderTextColor={Colors.gray}
                  value={inputText}
                  onChangeText={setInputText}
                  onSubmitEditing={handleSend}
                  returnKeyType="send"
                  blurOnSubmit={false}
                />
                <IconButton icon="arrow-up" label="Gönder" tone="primary" size={38} onPress={inputText.trim() ? handleSend : undefined} />
              </View>
            </>
          ) : (
            <View style={styles.center}><Text style={styles.empty}>Bir sohbet seç.</Text></View>
          )}
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', zIndex: 50, alignItems: 'flex-end' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 18,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primary,
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 8px 24px rgba(0,0,0,0.28)' } as any) : { elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }),
  },
  fabText: { color: Colors.background, fontSize: 15, fontWeight: '700' },
  dot: { position: 'absolute', top: 6, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.success, borderWidth: 2, borderColor: Colors.primary },
  box: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 16px 48px rgba(0,0,0,0.35)', transformOrigin: 'bottom right' } as any) : { elevation: 10, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } }),
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerUser: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, paddingLeft: 4 },
  headerName: { color: Colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1, paddingLeft: 4 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: Radius.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  messages: { padding: 12, gap: 6, flexGrow: 1, justifyContent: 'flex-end' },
  empty: { color: Colors.gray, fontSize: 14, textAlign: 'center', padding: 16 },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: Colors.primary, borderBottomRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: Colors.raised, borderBottomLeftRadius: 6 },
  bubbleText: { color: Colors.text, fontSize: 15, lineHeight: 20 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  input: { flex: 1, height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: Colors.raised, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontSize: 15 },
});
