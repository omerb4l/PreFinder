import React, { useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { Colors, Radius } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { Button, Chip, Field, IconButton, Notice, Sheet } from '@/components/ui/kit';
import { PressableScale } from '@/components/ui/PressableScale';
import { Motion } from '@/components/ui/motion';
import { VALORANT_RANKS, RankType } from '@/constants/ranks';
import { auth, db } from '@/firebaseConfig';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { userHasActiveLobby } from '@/services/matchService';

// Order matters: index 0 = lowest, 8 = highest
const RANK_KEYS: RankType[] = [
  'iron', 'bronze', 'silver', 'gold', 'platinum',
  'diamond', 'ascendant', 'immortal', 'radiant'
];
const RANK_ORDER: Record<RankType, number> = Object.fromEntries(
  RANK_KEYS.map((k, i) => [k, i])
) as Record<RankType, number>;

interface CreateLobbyModalProps {
  isVisible: boolean;
  onClose: () => void;
}

const ROLES = [
  { id: 'entry', name: 'Düellocu', icon: 'flash' },
  { id: 'sentinel', name: 'Gözcü', icon: 'shield-checkmark' },
  { id: 'initiator', name: 'Öncü', icon: 'eye' },
  { id: 'smoke', name: 'Kontrol uzmanı', icon: 'cloud' },
  { id: 'any', name: 'Fark etmez', icon: 'help-circle' },
];

const GAME_MODES = [
  "Rekabete Dayalı",
  "Derecesiz",
  "Tam Gaz",
  "Ölüm Kalım Savaşı",
  "Prömiyer"
];

export const CreateLobbyModal = ({ isVisible, onClose }: CreateLobbyModalProps) => {
  const [gameMode, setGameMode] = useState("Rekabete Dayalı");
  const [missingCount, setMissingCount] = useState(1);
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['any']);
  const [description, setDescription] = useState('');
  const [minRank, setMinRank] = useState<RankType>('platinum');
  const [maxRank, setMaxRank] = useState<RankType>('diamond');
  const [partyCode, setPartyCode] = useState('');
  const [activePicker, setActivePicker] = useState<'min' | 'max' | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const increment = () => { if (missingCount < 4) setMissingCount(p => p + 1); };
  const decrement = () => { if (missingCount > 1) setMissingCount(p => p - 1); };

  const toggleRole = (roleId: string) => {
    if (roleId === 'any') { setSelectedRoles(['any']); return; }
    setSelectedRoles(prev => {
      let next = prev.filter(r => r !== 'any');
      if (next.includes(roleId)) {
        next = next.filter(r => r !== roleId);
        return next.length === 0 ? ['any'] : next;
      }
      return [...next, roleId];
    });
  };

  const selectRank = (key: RankType) => {
    if (activePicker === 'min') {
      setMinRank(key);
      // If new min > current max, bump max up to same level
      if (RANK_ORDER[key] > RANK_ORDER[maxRank]) setMaxRank(key);
    } else {
      setMaxRank(key);
      // If new max < current min, push min down to same level
      if (RANK_ORDER[key] < RANK_ORDER[minRank]) setMinRank(key);
    }
    setActivePicker(null);
  };

  const handlePublish = async () => {
    setErrorMsg('');
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Lobi oluşturmak için giriş yapmalısınız.');
      return;
    }

    setPublishing(true);
    try {
      // Check user verificationStatus
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      const uData = userSnap.exists() ? userSnap.data() : {};
      if (uData.verificationStatus !== 'verified') {
        setErrorMsg('Lobi kurmak için hesabının admin tarafından onaylanması gerekiyor.');
        return;
      }

      // One open lobby per user, checked here so every entry point (desktop button,
      // mobile tab) obeys the rule.
      if (await userHasActiveLobby(user.uid)) {
        setErrorMsg('Zaten açık bir lobin var. Yenisini kurmak için önce onu kapat.');
        return;
      }

      await addDoc(collection(db, 'lobbies'), {
        creatorId: user.uid,
        gameMode,
        missingPlayers: missingCount,
        roles: selectedRoles,
        minRank,
        maxRank,
        partyCode: partyCode.trim(),
        description: description.trim(),
        status: 'active',
        createdAt: serverTimestamp(),
      });
      // Reset form and close
      setGameMode("Rekabete Dayalı");
      setMissingCount(1);
      setSelectedRoles(['any']);
      setDescription('');
      setMinRank('platinum');
      setMaxRank('diamond');
      setPartyCode('');
      onClose();
    } catch (error: any) {
      setErrorMsg('Lobi oluşturulamadı. Lütfen tekrar deneyin.');
      console.error('Lobby creation error:', error);
    } finally {
      setPublishing(false);
    }
  };

  const rankGrid = activePicker && (
    <Animated.View entering={Motion.fade} exiting={Motion.fadeOut} style={styles.rankGrid}>
      {RANK_KEYS.map((key) => {
        const rank = VALORANT_RANKS[key];
        const isSelected = (activePicker === 'min' ? minRank : maxRank) === key;
        const isDisabled = activePicker === 'min' ? RANK_ORDER[key] > RANK_ORDER[maxRank] : RANK_ORDER[key] < RANK_ORDER[minRank];
        return (
          <PressableScale
            key={key}
            disabled={isDisabled}
            onPress={() => selectRank(key)}
            style={[styles.rankTile, isSelected && styles.rankTileSelected, isDisabled && { opacity: 0.35 }]}
            accessibilityLabel={rank.name}
          >
            <Image source={rank.icon} style={styles.rankTileIcon} />
            <Text style={[styles.rankTileText, isSelected && { color: Colors.text }]} numberOfLines={1}>{rank.name}</Text>
          </PressableScale>
        );
      })}
    </Animated.View>
  );

  const rankButton = (which: 'min' | 'max', label: string, value: RankType) => (
    <PressableScale
      style={[styles.rankButton, activePicker === which && styles.rankButtonActive]}
      onPress={() => setActivePicker(activePicker === which ? null : which)}
      scaleTo={0.98}
    >
      <Image source={VALORANT_RANKS[value].icon} style={styles.rankButtonIcon} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rankButtonLabel}>{label}</Text>
        <Text style={styles.rankButtonValue} numberOfLines={1}>{VALORANT_RANKS[value].name}</Text>
      </View>
      <Ionicons name={activePicker === which ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.gray} />
    </PressableScale>
  );

  return (
    <Sheet
      visible={isVisible}
      onClose={onClose}
      title="Lobi kur"
      footer={
        <View style={{ gap: 10 }}>
          {errorMsg !== '' && <Notice>{errorMsg}</Notice>}
          <Button title="Lobiyi yayınla" onPress={handlePublish} loading={publishing} full size="lg" />
        </View>
      }
    >
      <View style={styles.group}>
        <Text style={styles.label}>Oyun modu</Text>
        <View style={styles.wrap}>
          {GAME_MODES.map((mode) => (
            <Chip key={mode} label={mode} selected={gameMode === mode} onPress={() => setGameMode(mode)} />
          ))}
        </View>
      </View>

      <View style={[styles.group, styles.counterGroup]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Kaç kişi arıyorsun?</Text>
          <Text style={styles.hint}>En fazla 4 kişi</Text>
        </View>
        <View style={styles.counter}>
          <IconButton icon="remove" label="Azalt" onPress={decrement} size={36} />
          <Text style={styles.counterValue}>{missingCount}</Text>
          <IconButton icon="add" label="Artır" onPress={increment} size={36} />
        </View>
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Aranan rol</Text>
        <View style={styles.wrap}>
          {ROLES.map((role) => (
            <Chip
              key={role.id}
              label={role.name}
              icon={role.icon as any}
              selected={selectedRoles.includes(role.id)}
              onPress={() => toggleRole(role.id)}
            />
          ))}
        </View>
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Rütbe aralığı</Text>
        <View style={styles.rankRow}>
          {rankButton('min', 'En düşük', minRank)}
          {rankButton('max', 'En yüksek', maxRank)}
        </View>
        {rankGrid}
      </View>

      <View style={styles.group}>
        <Field
          label="Lobi notu"
          placeholder="Örn. mikrofonu olanlar gelsin, sakin oyun"
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </View>

      <View style={styles.group}>
        <Field
          label="Parti kodu"
          placeholder="Oyundaki giriş kodu"
          value={partyCode}
          onChangeText={setPartyCode}
          autoCapitalize="characters"
          hint="Bu kodu sadece kabul ettiğin oyuncular görür."
        />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  group: { marginBottom: 22 },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  hint: { color: Colors.gray, fontSize: 13, marginTop: -6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  counterGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.raised, borderRadius: Radius.pill, padding: 4, borderWidth: 1, borderColor: Colors.border },
  counterValue: { color: Colors.text, fontSize: 20, fontWeight: '700', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  rankRow: { flexDirection: 'row', gap: 10 },
  rankButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rankButtonActive: { borderColor: Colors.primary },
  rankButtonIcon: { width: 28, height: 28, resizeMode: 'contain' },
  rankButtonLabel: { color: Colors.gray, fontSize: 12 },
  rankButtonValue: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  rankGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  rankTile: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  rankTileSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  rankTileIcon: { width: 30, height: 30, resizeMode: 'contain' },
  rankTileText: { color: Colors.gray, fontSize: 13, fontWeight: '500' },
});
