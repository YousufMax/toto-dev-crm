import { Platform, ViewStyle } from 'react-native';

export const colors = {
  // True Apple OLED Dark & iOS 18 Grouped Surfaces
  bg: '#000000',
  surface: '#141416',
  surfaceElevated: '#1C1C1F',
  surfaceGlass: 'rgba(28, 28, 31, 0.85)',
  surfaceHover: '#26262B',

  border: 'rgba(255, 255, 255, 0.08)',
  borderLight: 'rgba(255, 255, 255, 0.13)',
  borderStrong: 'rgba(255, 255, 255, 0.22)',
  divider: 'rgba(255, 255, 255, 0.09)',

  // Apple System Corporate Accents
  primary: '#0A84FF',
  primaryBright: '#409CFF',
  primaryDim: 'rgba(10, 132, 255, 0.14)',
  primaryBorder: 'rgba(10, 132, 255, 0.32)',

  ctaBg: '#FFFFFF',
  ctaText: '#000000',

  emerald: '#30D158',
  emeraldDim: 'rgba(48, 209, 88, 0.14)',
  rose: '#FF453A',
  roseDim: 'rgba(255, 69, 58, 0.14)',
  amber: '#FF9F0A',
  amberDim: 'rgba(255, 159, 10, 0.14)',
  sky: '#64D2FF',
  skyDim: 'rgba(100, 210, 255, 0.14)',

  text: '#F5F5F7',
  textSecondary: '#98989F',
  textMuted: '#636366',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 26,
  full: 9999,
};

export const shadows: Record<'card' | 'glow' | 'dock', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 14,
    },
    android: { elevation: 3 },
    default: {},
  }) as ViewStyle,
  glow: {},
  dock: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
    },
    android: { elevation: 10 },
    default: {},
  }) as ViewStyle,
};
