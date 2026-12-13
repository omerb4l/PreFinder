import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleProp, StyleSheet, View, ViewStyle, TextInputProps,
} from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './AppText';
import { PressableScale } from './PressableScale';
import { Motion } from './motion';
import { useLayout } from './useLayout';
import { Colors, MaxWidth, Radius, Space } from '@/constants/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/* ---------- Page scaffold ---------- */

interface ScreenProps {
  children: React.ReactNode;
  /** Wrap content in a ScrollView (default true). Pass false when the screen has its own list. */
  scroll?: boolean;
  width?: keyof typeof MaxWidth;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
}

/** Centered, width-capped page with responsive gutters and a single entrance. */
export const Screen = ({ children, scroll = true, width = 'page', contentStyle, refreshControl }: ScreenProps) => {
  const { gutter, isPhone } = useLayout();
  const inner = (
    <Animated.View
      entering={Motion.enter}
      style={[{ width: '100%', maxWidth: MaxWidth[width], alignSelf: 'center', paddingHorizontal: gutter, paddingTop: isPhone ? 16 : 32, paddingBottom: 48 }, contentStyle]}
    >
      {children}
    </Animated.View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {inner}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{inner}</View>
      )}
    </SafeAreaView>
  );
};

/** Page title with an optional line under it and an action on the right. */
export const PageHeader = ({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) => {
  const { isPhone } = useLayout();
  return (
    <View style={[styles.pageHeader, isPhone && { marginBottom: Space.lg }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.pageTitle, isPhone && { fontSize: 30, lineHeight: 34 }]}>{title}</Text>
        {!!subtitle && <Text style={styles.pageSubtitle}>{subtitle}</Text>}
      </View>
      {action}
    </View>
  );
};

export const SectionTitle = ({ children, action, style }: { children: string; action?: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.sectionRow, style]}>
    <Text style={styles.sectionTitle}>{children}</Text>
    {action}
  </View>
);

/* ---------- Surfaces ---------- */

export const Card = ({ children, style, padded = true, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; onPress?: () => void }) =>
  onPress ? (
    <PressableScale onPress={onPress} scaleTo={0.985} style={[styles.card, padded && styles.cardPad, style]}>{children}</PressableScale>
  ) : (
    <View style={[styles.card, padded && styles.cardPad, style]}>{children}</View>
  );

export const Divider = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[styles.divider, style]} />;

/* ---------- Actions ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}

const buttonColors = (v: ButtonVariant) => {
  switch (v) {
    case 'primary': return { bg: Colors.primary, fg: Colors.background, border: Colors.primary };
    case 'success': return { bg: Colors.success, fg: Colors.background, border: Colors.success };
    case 'danger': return { bg: Colors.primarySoft, fg: Colors.primary, border: 'transparent' };
    case 'ghost': return { bg: 'transparent', fg: Colors.text, border: 'transparent' };
    default: return { bg: Colors.raised, fg: Colors.text, border: Colors.border };
  }
};

export const Button = ({ title, onPress, variant = 'primary', size = 'md', icon, loading, disabled, full, style }: ButtonProps) => {
  const c = buttonColors(variant);
  const h = size === 'sm' ? 36 : size === 'lg' ? 52 : 44;
  const fs = size === 'sm' ? 14 : size === 'lg' ? 17 : 15;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.button, { height: h, backgroundColor: c.bg, borderColor: c.border, paddingHorizontal: size === 'sm' ? 12 : 18 }, full && { alignSelf: 'stretch' }, style]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={c.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={fs + 3} color={c.fg} />}
          <Text style={{ color: c.fg, fontSize: fs, fontWeight: '600' }} numberOfLines={1}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
};

export const IconButton = ({ icon, onPress, label, tone = 'default', size = 40, dot }: { icon: IconName; onPress?: () => void; label: string; tone?: 'default' | 'primary'; size?: number; dot?: boolean }) => (
  <PressableScale onPress={onPress} accessibilityLabel={label} scaleTo={0.92} style={[styles.iconButton, { width: size, height: size, borderRadius: size / 2 }]}>
    <Ionicons name={icon} size={size * 0.5} color={tone === 'primary' ? Colors.primary : Colors.text} />
    {dot && <View style={styles.dot} />}
  </PressableScale>
);

/* ---------- Small pieces ---------- */

export const Chip = ({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) => (
  <PressableScale onPress={onPress} scaleTo={0.95} style={[styles.chip, selected && styles.chipOn]} accessibilityState={{ selected }}>
    {icon && <Ionicons name={icon} size={15} color={selected ? Colors.primary : Colors.gray} />}
    <Text style={[styles.chipText, selected && { color: Colors.primary, fontWeight: '600' }]} numberOfLines={1}>{label}</Text>
  </PressableScale>
);

type Tone = 'neutral' | 'primary' | 'success';
export const Badge = ({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) => {
  const bg = tone === 'primary' ? Colors.primarySoft : tone === 'success' ? Colors.successSoft : Colors.raised;
  const fg = tone === 'primary' ? Colors.primary : tone === 'success' ? Colors.success : Colors.gray;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={12} color={fg} />}
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>{label}</Text>
    </View>
  );
};

export const Avatar = ({ base64, size = 40, name }: { base64?: string | null; size?: number; name?: string }) => (
  <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {base64 ? (
      <Image source={{ uri: `data:image/jpeg;base64,${base64}` }} style={{ width: size, height: size }} />
    ) : name ? (
      <Text style={{ color: Colors.text, fontSize: size * 0.4, fontWeight: '600' }}>{name.slice(0, 1).toLocaleUpperCase('tr-TR')}</Text>
    ) : (
      <Ionicons name="person" size={size * 0.48} color={Colors.gray} />
    )}
  </View>
);

export const EmptyState = ({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: React.ReactNode }) => (
  <Animated.View entering={Motion.fade} style={styles.empty}>
    <View style={styles.emptyIcon}><Ionicons name={icon} size={26} color={Colors.gray} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>
    {!!body && <Text style={styles.emptyBody}>{body}</Text>}
    {action}
  </Animated.View>
);

export const Loading = ({ label }: { label?: string }) => (
  <View style={styles.loading}>
    <ActivityIndicator color={Colors.primary} />
    {!!label && <Text style={{ color: Colors.gray, fontSize: 14 }}>{label}</Text>}
  </View>
);

/** Inline notice for errors and confirmations, replaces stacked alert boxes. */
export const Notice = ({ tone = 'primary', children }: { tone?: 'primary' | 'success' | 'neutral'; children: string }) => (
  <Animated.View entering={Motion.fade} style={[styles.notice, { backgroundColor: tone === 'success' ? Colors.successSoft : tone === 'primary' ? Colors.primarySoft : Colors.raised }]}>
    <Ionicons name={tone === 'success' ? 'checkmark-circle' : tone === 'primary' ? 'alert-circle' : 'information-circle'} size={18} color={tone === 'success' ? Colors.success : tone === 'primary' ? Colors.primary : Colors.gray} />
    <Text style={{ color: Colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{children}</Text>
  </Animated.View>
);

/* ---------- Form ---------- */

interface FieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  icon?: IconName;
  right?: React.ReactNode;
}

export const Field = ({ label, hint, icon, right, style, multiline, onFocus, onBlur, ...props }: FieldProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6, marginBottom: Space.lg }}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.field, multiline && { height: undefined, minHeight: 110, alignItems: 'flex-start', paddingVertical: 12 }, focused && styles.fieldFocus]}>
        {icon && <Ionicons name={icon} size={18} color={focused ? Colors.primary : Colors.gray} />}
        <TextInput
          {...props}
          multiline={multiline}
          placeholderTextColor={Colors.gray}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[styles.fieldInput, multiline && { textAlignVertical: 'top', minHeight: 86 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null, style]}
        />
        {right}
      </View>
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
};

/* ---------- Sheet: bottom sheet on phones, centered dialog on wider screens ---------- */

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  /** Let the body scroll (default true). */
  scroll?: boolean;
}

export const Sheet = ({ visible, onClose, title, children, footer, width = 520, scroll = true }: SheetProps) => {
  const { isPhone, height } = useLayout();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withSpring(1, Motion.sheet);
    } else if (mounted) {
      progress.value = withTiming(0, { duration: 180 }, (done) => { if (done) runOnJS(setMounted)(false); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panel = useAnimatedStyle(() => (isPhone
    ? { transform: [{ translateY: (1 - progress.value) * 420 }] }
    : { opacity: progress.value, transform: [{ scale: 0.96 + progress.value * 0.04 }, { translateY: (1 - progress.value) * 12 }] }));

  if (!mounted) return null;

  const body = scroll ? (
    <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: Space.xl, paddingTop: title ? 4 : Space.xl }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={{ flexShrink: 1 }}>{children}</View>
  );

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheetRoot, !isPhone && { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Colors.overlay }, backdrop]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheetPanel,
            isPhone
              ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxHeight: height * 0.92, paddingBottom: insets.bottom }
              : { width: '100%', maxWidth: width, maxHeight: height * 0.86 },
            panel,
          ]}
        >
          {isPhone && <View style={styles.grabber} />}
          {!!title && (
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{title}</Text>
              <IconButton icon="close" label="Kapat" onPress={onClose} size={36} />
            </View>
          )}
          {body}
          {footer && <View style={styles.sheetFooter}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

/** Lightweight confirm that works on web and native (window.confirm / Alert). */
export { SafeAreaView };

/** Equal-width segmented tabs with a sliding highlight. Scrolls sideways on narrow screens. */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useSharedValue(0);
  const seg = w / options.length;
  useEffect(() => {
    x.value = withSpring(idx * seg, Motion.sheet);
  }, [idx, seg, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={styles.segWrap} onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}>
      {w > 0 && <Animated.View style={[styles.segPill, { width: seg }, pill]} />}
      {options.map((o) => (
        <PressableScale key={o.key} style={styles.segItem} onPress={() => onChange(o.key)} scaleTo={0.97} accessibilityRole="tab" accessibilityState={{ selected: o.key === value }}>
          <Text style={[styles.segText, o.key === value && styles.segTextActive]} numberOfLines={1}>{o.label}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

/** Top bar for pushed screens: back button, title, optional action. */
export const StackHeader = ({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) => {
  const { gutter } = useLayout();
  return (
    <SafeAreaView edges={['top']} style={styles.stackSafe}>
      <View style={[styles.stackBar, { paddingHorizontal: gutter }]}>
        <View style={styles.stackInner}>
          <IconButton icon="arrow-back" label="Geri" onPress={onBack} />
          <Text style={styles.stackTitle} numberOfLines={1}>{title}</Text>
          <View style={{ minWidth: 40, alignItems: 'flex-end' }}>{right}</View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  segWrap: { flexDirection: 'row', padding: 4, borderRadius: Radius.pill, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  segPill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: Radius.pill, backgroundColor: Colors.raised, borderWidth: 1, borderColor: Colors.border },
  segItem: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segText: { color: Colors.gray, fontSize: 14, fontWeight: '500' },
  segTextActive: { color: Colors.text, fontWeight: '600' },
  stackSafe: { backgroundColor: Colors.background, borderBottomWidth: 1, borderBottomColor: Colors.border },
  stackBar: { height: 60, justifyContent: 'center' },
  stackInner: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: MaxWidth.page, alignSelf: 'center' },
  stackTitle: { flex: 1, color: Colors.text, fontSize: 17, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: Colors.background },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.lg, marginBottom: Space.xl },
  pageTitle: { color: Colors.text, fontSize: 38, lineHeight: 42, fontWeight: '700' },
  pageSubtitle: { color: Colors.gray, fontSize: 15, lineHeight: 22, marginTop: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Space.md },
  sectionTitle: { color: Colors.text, fontSize: 17, fontWeight: '600' },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border },
  cardPad: { padding: Space.lg },
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: Space.lg },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: Radius.md, borderWidth: 1 },
  iconButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.raised },
  dot: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, borderWidth: 2, borderColor: Colors.raised },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: Colors.raised, borderWidth: 1, borderColor: 'transparent' },
  chipOn: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  chipText: { color: Colors.text, fontSize: 14, fontWeight: '500' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, height: 24, borderRadius: Radius.pill },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: Colors.raised },
  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.raised, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { color: Colors.text, fontSize: 18, fontWeight: '600', textAlign: 'center' },
  emptyBody: { color: Colors.gray, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 360, marginBottom: 8 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 64 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: Radius.md, marginBottom: Space.lg },
  label: { color: Colors.text, fontSize: 14, fontWeight: '500' },
  hint: { color: Colors.gray, fontSize: 13 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 14, borderRadius: Radius.md, backgroundColor: Colors.raised, borderWidth: 1, borderColor: Colors.border },
  fieldFocus: { borderColor: Colors.primary },
  fieldInput: { flex: 1, color: Colors.text, fontSize: 16, paddingVertical: 0, minWidth: 0 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetPanel: { backgroundColor: Colors.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border, marginTop: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Space.xl, paddingTop: Space.lg, paddingBottom: Space.md },
  sheetTitle: { color: Colors.text, fontSize: 22, fontWeight: '700', flex: 1 },
  sheetFooter: { flexDirection: 'row', gap: Space.md, padding: Space.lg, paddingHorizontal: Space.xl, borderTopWidth: 1, borderTopColor: Colors.border },
});
