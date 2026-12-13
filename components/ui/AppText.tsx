import React, { createContext, forwardRef, useContext } from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type TextProps,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import { FontFamily } from '@/constants/theme';

/**
 * Picks the right Barlow file for a style. Custom fonts don't synthesize weights on
 * Android, so the weight has to be baked into the family name. Large, heavy text gets the
 * condensed cut, which is what gives headings their tactical, scoreboard feel.
 */
const familyFor = (style: TextStyle): string => {
  const weight = String(style.fontWeight ?? '400');
  const size = typeof style.fontSize === 'number' ? style.fontSize : 14;
  const heavy = weight === 'bold' || Number(weight) >= 700;
  if (size >= 20 && (heavy || Number(weight) >= 600)) {
    return heavy ? FontFamily.display : FontFamily.displaySemi;
  }
  if (heavy) return FontFamily.bold;
  if (weight === '600') return FontFamily.semibold;
  if (weight === '500') return FontFamily.medium;
  return FontFamily.regular;
};

// Nested <Text> inherits weight/size from its parent on native, so a child without its
// own weight must resolve the same font file as the parent.
const ParentTextStyle = createContext<TextStyle | null>(null);

const resolve = (style: TextProps['style'], parent: TextStyle | null) => {
  const own = (StyleSheet.flatten(style) || {}) as TextStyle;
  const effective: TextStyle = {
    fontWeight: own.fontWeight ?? parent?.fontWeight,
    fontSize: own.fontSize ?? parent?.fontSize,
    fontFamily: own.fontFamily ?? parent?.fontFamily,
  };
  const fontFamily = effective.fontFamily ?? familyFor(effective);
  // fontWeight is dropped: the weight lives in the family file.
  return {
    effective: { ...effective, fontFamily },
    style: own.fontFamily ? style : [style, { fontFamily, fontWeight: 'normal' as const }],
  };
};

/** Drop-in replacement for react-native's Text that applies the app typeface. */
export const Text = forwardRef<RNText, TextProps>(({ style, ...props }, ref) => {
  const parent = useContext(ParentTextStyle);
  const { effective, style: finalStyle } = resolve(style, parent);
  return (
    <ParentTextStyle.Provider value={effective}>
      <RNText ref={ref} {...props} style={finalStyle} />
    </ParentTextStyle.Provider>
  );
});
Text.displayName = 'Text';

/** Drop-in replacement for react-native's TextInput that applies the app typeface. */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(({ style, ...props }, ref) => (
  <RNTextInput ref={ref} {...props} style={resolve(style, null).style as TextInputProps['style']} />
));
TextInput.displayName = 'TextInput';
