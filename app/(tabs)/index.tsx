import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, Platform, useWindowDimensions, ActivityIndicator, Modal, ScrollView, Alert } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, getThemeMode, subscribeTheme } from '@/constants/theme';
import { LobbyCard } from '@/components/LobbyCard';
import { CreateLobbyModal } from '@/components/CreateLobbyModal';
import { AnimatedTouchable } from '@/components/AnimatedTouchable';
import { Ionicons } from '@expo/vector-icons';
import { RankType } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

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
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web' && width >= 768;
  
  const [now, setNow] = useState(Date.now());
  const [themeMode, setThemeMode] = useState(getThemeMode());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30000); // update every 30 seconds to refresh remaining times and filters
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribeTheme((t) => setThemeMode(t));
    return () => unsub();
  }, []);
  
  // Filters
  const [filterMode, setFilterMode] = useState("Tüm Modlar");
  const [filterRank, setFilterRank] = useState(RANKS[0]);
  const [activeFilterModal, setActiveFilterModal] = useState<'mode' | 'rank' | null>(null);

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
      const msg = "Zaten aktif bir lobiniz var. Yeni bir lobi kurmadan önce mevcut lobinizi kapatmalısınız.";
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert("Hata", msg);
      return;
    }
    
    setIsModalOpen(true);
  };

  // Removed old FilterModal component

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyTitle}>Bu filtrelere uyan lobi yok</Text>
      <Text style={styles.emptySubtitle}>Filtreleri genişlet ya da kendi lobini kur.</Text>
    </View>
  );

  const renderLobby = ({ item }: { item: Lobby }) => (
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
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.root}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Lobiler yükleniyor...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredLobbies}
            keyExtractor={(item) => item.id}
            renderItem={renderLobby}
            ListEmptyComponent={renderEmpty}
            ListHeaderComponentStyle={{ zIndex: 100, elevation: 10 }}
            ListHeaderComponent={
              <View style={styles.listHeader}>
                {isWeb && (
                  <View style={styles.titleRow}>
                    <View>
                      <Text style={styles.pageTitle}>Lobiler</Text>
                      <Text style={styles.pageMeta}>
                        {filteredLobbies.length === 0 ? 'Şu an açık lobi yok' : `${filteredLobbies.length} açık lobi, son 3 saatte kuruldu`}
                      </Text>
                    </View>
                    <AnimatedTouchable style={styles.createButton} onPress={handleOpenCreateModal}>
                      <Ionicons name="add" size={20} color={Colors.background} />
                      <Text style={styles.createButtonText}>Lobi kur</Text>
                    </AnimatedTouchable>
                  </View>
                )}
                {activeFilterModal !== null && (
                  <TouchableOpacity
                    style={styles.dropdownBackdrop}
                    activeOpacity={1}
                    onPress={() => setActiveFilterModal(null)}
                  />
                )}
                <View style={[styles.filtersRow, { zIndex: 10 }]}>
                  {/* Mode Filter Wrapper */}
                  <View style={{ position: 'relative', zIndex: activeFilterModal === 'mode' ? 20 : 1 }}>
                    <TouchableOpacity 
                      style={[styles.filterButton, activeFilterModal === 'mode' && styles.filterButtonActive]} 
                      onPress={() => setActiveFilterModal(activeFilterModal === 'mode' ? null : 'mode')}
                    >
                      <Text style={styles.filterButtonText}>{filterMode}</Text>
                      <Ionicons name="chevron-down" size={16} color={Colors.gray} />
                    </TouchableOpacity>
                    {activeFilterModal === 'mode' && (
                      <View style={styles.dropdownMenu}>
                        <ScrollView style={styles.dropdownScrollView} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                          {GAME_MODES.map((item) => {
                            const isSelected = filterMode === item;
                            return (
                              <TouchableOpacity
                                key={item}
                                style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                                onPress={() => {
                                  setFilterMode(item);
                                  setActiveFilterModal(null);
                                }}
                              >
                                <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>{item}</Text>
                                {isSelected && <Ionicons name="checkmark" size={14} color={Colors.primary} />}
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Rank Filter Wrapper */}
                  <View style={{ position: 'relative', zIndex: activeFilterModal === 'rank' ? 20 : 1 }}>
                    <TouchableOpacity 
                      style={[styles.filterButton, activeFilterModal === 'rank' && styles.filterButtonActive]} 
                      onPress={() => setActiveFilterModal(activeFilterModal === 'rank' ? null : 'rank')}
                    >
                      <Text style={styles.filterButtonText}>{filterRank.label}</Text>
                      <Ionicons name="chevron-down" size={16} color={Colors.gray} />
                    </TouchableOpacity>
                    {activeFilterModal === 'rank' && (
                      <View style={styles.dropdownMenu}>
                        <ScrollView style={styles.dropdownScrollView} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                          {RANKS.map((item) => {
                            const isSelected = filterRank.value === item.value;
                            return (
                              <TouchableOpacity
                                key={item.value}
                                style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                                onPress={() => {
                                  setFilterRank(item);
                                  setActiveFilterModal(null);
                                }}
                              >
                                <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>{item.label}</Text>
                                {isSelected && <Ionicons name="checkmark" size={14} color={Colors.primary} />}
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                </View>
                {isWeb && filteredLobbies.length > 0 && (
                  <View style={styles.columnHeader}>
                    <Text style={[styles.columnLabel, { flex: 2.2 }]}>Lider</Text>
                    <Text style={[styles.columnLabel, { flex: 1.3 }]}>Mod</Text>
                    <Text style={[styles.columnLabel, { flex: 2.4 }]}>Rütbe aralığı</Text>
                    <Text style={[styles.columnLabel, { flex: 1.6 }]}>Aranan</Text>
                    <Text style={[styles.columnLabel, { width: 168, textAlign: 'right' }]}>Kalan süre</Text>
                  </View>
                )}
              </View>
            }
            contentContainerStyle={[
              styles.contentPadding,
              isWeb && styles.webContentPadding,
              filteredLobbies.length === 0 && styles.emptyFlex,
            ]}
            showsVerticalScrollIndicator={false}
          />
        )}

        <CreateLobbyModal isVisible={isModalOpen} onClose={() => setIsModalOpen(false)} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingText: {
    color: Colors.gray,
    fontSize: 14,
  },
  listHeader: {
    marginBottom: 8,
  },
  contentPadding: {
    padding: 20,
    paddingBottom: 20,
  },
  webContentPadding: {
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    paddingHorizontal: 32,
    paddingTop: 40,
  },
  emptyFlex: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: Colors.gray,
    fontSize: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  pageTitle: {
    color: Colors.text,
    fontSize: 40,
    fontWeight: '700',
    lineHeight: 44,
  },
  pageMeta: {
    color: Colors.gray,
    fontSize: 14,
    marginTop: 4,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingLeft: 16,
    paddingRight: 20,
    height: 44,
    borderRadius: 6,
  },
  createButtonText: {
    color: Colors.background,
    fontSize: 16,
    fontWeight: '700',
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterButton: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterButtonText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  columnLabel: {
    color: Colors.gray,
    fontSize: 13,
    fontWeight: '500',
  },
  // Dropdown Styles
  dropdownMenu: {
    position: 'absolute',
    top: 42,
    left: 0,
    width: 220,
    maxHeight: 250,
    backgroundColor: Colors.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 5,
    overflow: 'hidden',
  },
  dropdownScrollView: {
    maxHeight: 238,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownItemSelected: {
    backgroundColor: 'rgba(255, 70, 85, 0.05)',
  },
  dropdownItemText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  dropdownItemTextSelected: {
    color: Colors.primary,
    fontWeight: '600',
  },
  filterButtonActive: {
    borderColor: Colors.primary,
  },
  dropdownBackdrop: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -3000,
    backgroundColor: 'transparent',
    zIndex: 5,
  },
});
