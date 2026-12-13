import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, ScrollView } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from '@/components/ui/AppText';
import { Colors, MaxWidth, Radius } from '@/constants/theme';
import { LobbyCard } from '@/components/LobbyCard';
import { CreateLobbyModal } from '@/components/CreateLobbyModal';
import { RankType } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { Button, Chip, EmptyState, Loading, PageHeader } from '@/components/ui/kit';
import { Motion } from '@/components/ui/motion';
import { useLayout } from '@/components/ui/useLayout';
import { notify } from '@/components/ui/dialogs';
interface Lobby {
  id: string;
  creatorId: string;
  gameMode: string;
  missingPlayers: number;
  roles: string[];
  minRank: RankType;
  maxRank: RankType;
  description: string;
  partyCode: string;
  status: string;
  createdAt: any;
}

const GAME_MODES = ["Tüm Modlar", "Rekabete Dayalı", "Derecesiz", "Tam Gaz", "Ölüm Kalım Savaşı", "Prömiyer"];
const RANKS = [
  { label: "Tüm Ranklar", value: "all" },
  { label: "Iron", value: "iron" },
  { label: "Bronze", value: "bronze" },
  { label: "Silver", value: "silver" },
  { label: "Gold", value: "gold" },
  { label: "Platinum", value: "platinum" },
  { label: "Diamond", value: "diamond" },
  { label: "Ascendant", value: "ascendant" },
  { label: "Immortal", value: "immortal" },
  { label: "Radiant", value: "radiant" },
];

const RANK_WEIGHTS: Record<string, number> = {
  'iron': 1, 'bronze': 2, 'silver': 3, 'gold': 4, 'platinum': 5,
  'diamond': 6, 'ascendant': 7, 'immortal': 8, 'radiant': 9, 'all': 0
};

export default function DashboardScreen() {
  const { isPhone, gutter } = useLayout();
  const [now, setNow] = useState(Date.now());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Filters
  const [filterMode, setFilterMode] = useState("Tüm Modlar");
  const [filterRank, setFilterRank] = useState(RANKS[0]);

  useEffect(() => {
    const q = query(
      collection(db, 'lobbies'),
      where('status', '==', 'active')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data: Lobby[] = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      } as Lobby));
      
      data.sort((a, b) => {
        const tA = a.createdAt?.toMillis() || 0;
        const tB = b.createdAt?.toMillis() || 0;
        return tB - tA;
      });

      setLobbies(data);
      setLoading(false);
    }, (error) => {
      console.error('Firestore onSnapshot error:', error);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const filteredLobbies = lobbies.filter(lobby => {
    const matchesMode = filterMode === "Tüm Modlar" || lobby.gameMode === filterMode;
    
    let matchesRank = true;
    if (filterRank.value !== "all") {
      const fWeight = RANK_WEIGHTS[filterRank.value];
      const minWeight = RANK_WEIGHTS[lobby.minRank] || 0;
      const maxWeight = RANK_WEIGHTS[lobby.maxRank] || 0;
      matchesRank = fWeight >= minWeight && fWeight <= maxWeight;
    }

    const threeHoursAgo = now - 3 * 60 * 60 * 1000;
    const matchesTime = !lobby.createdAt || lobby.createdAt.toMillis() >= threeHoursAgo;
    
    return matchesMode && matchesRank && matchesTime;
  }).sort((a, b) => {
    // Pin user's own lobby to top
    const isAUser = a.creatorId === auth?.currentUser?.uid;
    const isBUser = b.creatorId === auth?.currentUser?.uid;
    if (isAUser && !isBUser) return -1;
    if (!isAUser && isBUser) return 1;
    
    // Otherwise sort by time (newest first)
    const tA = a.createdAt?.toMillis() || 0;
    const tB = b.createdAt?.toMillis() || 0;
    return tB - tA;
  });

  const handleOpenCreateModal = () => {
    const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
    const hasActiveLobby = lobbies.some(lobby =>
      lobby.creatorId === auth?.currentUser?.uid &&
      (!lobby.createdAt || lobby.createdAt.toMillis() >= threeHoursAgo)
    );
    if (hasActiveLobby) {
      notify('Zaten açık bir lobin var. Yenisini kurmak için önce onu kapat.', 'Lobi kurulamadı');
      return;
    }
    setIsModalOpen(true);
  };

  const filtersActive = filterMode !== 'Tüm Modlar' || filterRank.value !== 'all';

  const header = (
    <View>
      <PageHeader
        title="Lobiler"
        subtitle={filteredLobbies.length === 0 ? 'Şu an açık lobi yok' : `${filteredLobbies.length} açık lobi, son 3 saatte kuruldu`}
        action={isPhone ? <Button title="Lobi kur" icon="add" size="sm" onPress={handleOpenCreateModal} /> : undefined}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={[styles.chips, { paddingHorizontal: gutter }]}>
        {GAME_MODES.map((m) => (
          <Chip key={m} label={m === 'Tüm Modlar' ? 'Tüm modlar' : m} selected={filterMode === m} onPress={() => setFilterMode(m)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, marginTop: 8 }} contentContainerStyle={[styles.chips, { paddingHorizontal: gutter }]}>
        {RANKS.map((r) => (
          <Chip key={r.value} label={r.value === 'all' ? 'Tüm rütbeler' : r.label} selected={filterRank.value === r.value} onPress={() => setFilterRank(r)} />
        ))}
      </ScrollView>
      {!isPhone && filteredLobbies.length > 0 && (
        <View style={styles.columnHeader}>
          <Text style={[styles.columnLabel, { flex: 2.2 }]}>Lider</Text>
          <Text style={[styles.columnLabel, { flex: 1.3 }]}>Mod</Text>
          <Text style={[styles.columnLabel, { flex: 2.4 }]}>Rütbe aralığı</Text>
          <Text style={[styles.columnLabel, { flex: 1.6 }]}>Aranan</Text>
          <Text style={[styles.columnLabel, { width: 168, textAlign: 'right' }]}>Kalan süre</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      {loading ? (
        <Loading label="Lobiler yükleniyor" />
      ) : (
        <FlatList
          data={filteredLobbies}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          renderItem={({ item, index }) => (
            <Animated.View entering={Motion.enterDelayed(index)} layout={Motion.layout} style={!isPhone && styles.boardRow}>
              <LobbyCard
                lobbyId={item.id}
                creatorId={item.creatorId}
                gameMode={item.gameMode}
                missingPlayers={item.missingPlayers}
                roles={item.roles}
                minRank={item.minRank}
                maxRank={item.maxRank}
                description={item.description}
                createdAt={item.createdAt}
              />
            </Animated.View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title={filtersActive ? 'Bu filtrelere uyan lobi yok' : 'Şu an açık lobi yok'}
              body={filtersActive ? 'Filtreleri genişletmeyi dene ya da kendi lobini kur.' : 'İlk lobiyi sen kur, oyuncular istek göndersin.'}
              action={
                filtersActive ? (
                  <Button title="Filtreleri temizle" variant="secondary" onPress={() => { setFilterMode('Tüm Modlar'); setFilterRank(RANKS[0]); }} />
                ) : (
                  <Button title="Lobi kur" icon="add" onPress={handleOpenCreateModal} />
                )
              }
            />
          }
          ListFooterComponent={!isPhone && filteredLobbies.length > 0 ? <View style={styles.boardEnd} /> : null}
          contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingTop: isPhone ? 16 : 32 }]}
          showsVerticalScrollIndicator={false}
        />
      )}
      <CreateLobbyModal isVisible={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: MaxWidth.page, alignSelf: 'center', paddingBottom: 48, flexGrow: 1 },
  chips: { gap: 8 },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 24,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: Colors.border,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  columnLabel: { color: Colors.gray, fontSize: 13, fontWeight: '500' },
  boardRow: { backgroundColor: Colors.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: Colors.border },
  boardEnd: { height: 12, backgroundColor: Colors.surface, borderWidth: 1, borderTopWidth: 0, borderColor: Colors.border, borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg },
});
