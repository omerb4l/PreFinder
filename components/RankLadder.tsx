import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { VALORANT_RANKS, RankType } from '@/constants/ranks';

export const RANK_ORDER: RankType[] = [
  'iron', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'ascendant', 'immortal', 'radiant',
];

interface RankLadderProps {
  minRank: RankType;
  maxRank: RankType;
  /** Show the rank emblems at both ends. */
  showIcons?: boolean;
  /** Highlight one tier (e.g. the viewer's own rank). */
  marker?: RankType | null;
  compact?: boolean;
}

/**
 * The nine competitive tiers as a strip; the tiers a lobby accepts are filled. Reads at a
 * glance whether "Platin → Elmas" includes you, without parsing two rank names.
 */
export const RankLadder = ({ minRank, maxRank, showIcons = true, marker, compact }: RankLadderProps) => {
  const lo = Math.max(0, RANK_ORDER.indexOf(minRank));
  const hiRaw = RANK_ORDER.indexOf(maxRank);
  const hi = hiRaw === -1 ? RANK_ORDER.length - 1 : Math.max(lo, hiRaw);
  const iconSize = compact ? 18 : 24;

  return (
    <View style={styles.row} accessibilityLabel={`${VALORANT_RANKS[RANK_ORDER[lo]].name} ile ${VALORANT_RANKS[RANK_ORDER[hi]].name} arası`}>
      {showIcons && <Image source={VALORANT_RANKS[RANK_ORDER[lo]].icon} style={{ width: iconSize, height: iconSize }} />}
      <View style={styles.track}>
        {RANK_ORDER.map((key, i) => {
          const inRange = i >= lo && i <= hi;
          const isMarker = marker === key;
          return (
            <View
              key={key}
              style={[
                styles.segment,
                compact && styles.segmentCompact,
                inRange ? styles.segmentOn : styles.segmentOff,
                isMarker && styles.segmentMarker,
              ]}
            />
          );
        })}
      </View>
      {showIcons && <Image source={VALORANT_RANKS[RANK_ORDER[hi]].icon} style={{ width: iconSize, height: iconSize }} />}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  track: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'flex-end',
  },
  segment: {
    width: 9,
    height: 14,
    borderRadius: 1,
    transform: [{ skewX: '-12deg' }],
  },
  segmentCompact: {
    width: 7,
    height: 11,
  },
  segmentOn: {
    backgroundColor: Colors.primary,
  },
  segmentOff: {
    backgroundColor: Colors.border,
  },
  segmentMarker: {
    borderWidth: 2,
    borderColor: Colors.text,
  },
});
