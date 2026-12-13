import { Platform, useWindowDimensions } from 'react-native';
import { Breakpoint } from '@/constants/theme';

/** Single source of truth for responsive decisions (web desktop, web phone, native). */
export const useLayout = () => {
  const { width, height } = useWindowDimensions();
  const isPhone = width < Breakpoint.tablet;
  const isDesktop = width >= Breakpoint.desktop;
  return {
    width,
    height,
    isPhone,
    isTablet: !isPhone && !isDesktop,
    isDesktop,
    isWide: !isPhone,
    isWeb: Platform.OS === 'web',
    gutter: isPhone ? 16 : isDesktop ? 32 : 24,
  };
};
