/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

// PreFinder palette. Taken from Valorant's own world (slate, bone, spike red) rather
// than a generic neon-on-black look. On web the main tokens are CSS variables so the
// light/dark toggle repaints without re-rendering every StyleSheet.
const DARK = {
  background: '#121A22', // ink: page background
  surface: '#1A242E',    // panel: cards, bars, sheets
  border: '#2B3743',     // rule: hairlines and outlines
  text: '#ECE8E1',       // bone: primary text
  gray: '#8D99A5',       // haze: secondary text
  primary: '#FF4655',    // spike: brand + primary action
  onPrimary: '#FFF6F3',  // text on spike
  success: '#4FD1A5',    // go: accepted / verified
};

const LIGHT = {
  background: '#ECE8E1',
  surface: '#F6F4EF',
  border: '#D3CDC3',
  text: '#121A22',
  gray: '#5D6873',
  primary: '#E5394A',
  onPrimary: '#FFF6F3',
  success: '#1E9E74',
};

export const Palette = { dark: DARK, light: LIGHT };

const cssVar = (name: string, fallback: string) => (Platform.OS === 'web' ? `var(--${name})` : fallback);

export const Colors = {
  background: cssVar('background', DARK.background),
  surface: cssVar('surface', DARK.surface),
  border: cssVar('border', DARK.border),
  primary: cssVar('primary', DARK.primary),
  onPrimary: DARK.onPrimary,
  text: cssVar('text', DARK.text),
  gray: cssVar('gray', DARK.gray),
  success: cssVar('success', DARK.success),
  danger: '#FF4655',
  light: {
    text: LIGHT.text,
    background: LIGHT.background,
    tint: LIGHT.primary,
    icon: LIGHT.gray,
    tabIconDefault: LIGHT.gray,
    tabIconSelected: LIGHT.primary,
  },
  dark: {
    text: DARK.text,
    background: DARK.background,
    tint: DARK.primary,
    icon: DARK.gray,
    tabIconDefault: DARK.gray,
    tabIconSelected: DARK.primary,
  },
};

/** Writes the palette into CSS variables (web only). */
export const applyWebPalette = (mode: 'dark' | 'light') => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const p = mode === 'light' ? LIGHT : DARK;
  const root = document.documentElement;
  root.style.setProperty('--background', p.background);
  root.style.setProperty('--surface', p.surface);
  root.style.setProperty('--border', p.border);
  root.style.setProperty('--text', p.text);
  root.style.setProperty('--gray', p.gray);
  root.style.setProperty('--primary', p.primary);
  root.style.setProperty('--success', p.success);
  root.style.colorScheme = mode;
};

let currentTheme: 'dark' | 'light' = 'dark';
const listeners = new Set<(theme: 'dark' | 'light') => void>();

export const getThemeMode = () => currentTheme;

export const subscribeTheme = (listener: (theme: 'dark' | 'light') => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const toggleTheme = () => {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  if (Platform.OS === 'web') {
    applyWebPalette(currentTheme);
  } else {
    // Native StyleSheets are built once at import time, so this only reaches styles
    // that read Colors during render.
    const p = currentTheme === 'light' ? LIGHT : DARK;
    Colors.background = p.background;
    Colors.surface = p.surface;
    Colors.border = p.border;
    Colors.text = p.text;
    Colors.gray = p.gray;
    Colors.primary = p.primary;
    Colors.success = p.success;
  }
  listeners.forEach(l => l(currentTheme));
};

/** Font families loaded in app/_layout.tsx. */
export const FontFamily = {
  regular: 'Barlow_400Regular',
  medium: 'Barlow_500Medium',
  semibold: 'Barlow_600SemiBold',
  bold: 'Barlow_700Bold',
  displaySemi: 'BarlowCondensed_600SemiBold',
  display: 'BarlowCondensed_700Bold',
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
