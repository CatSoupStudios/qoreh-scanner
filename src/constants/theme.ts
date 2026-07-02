import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    tint: '#7c3aed',
  },
  dark: {
    text: '#f0f0f8',
    textSecondary: '#9898c0',
    textMuted: '#5a5a80',
    background: '#080810',
    backgroundElevated: '#0e0e1c',
    backgroundCard: '#12121f',
    backgroundCardHover: '#16162a',
    backgroundInput: '#1a1a2e',
    border: 'rgba(255,255,255,0.06)',
    borderActive: 'rgba(139,92,246,0.4)',
    purple900: '#1e0a3c',
    purple700: '#5b21b6',
    purple600: '#7c3aed',
    purple500: '#8b5cf6',
    purple400: '#a78bfa',
    purple300: '#c4b5fd',
    gold: '#f59e0b',
    goldL: '#fbbf24',
    rose: '#f43f5e',
    teal: '#14b8a6',
    blue: '#3b82f6',
    green: '#10b981',
    tint: '#8b5cf6',
    backgroundElement: '#12121f',
    backgroundSelected: '#16162a',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'Inter-Regular',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  android: {
    sans: 'Inter-Regular',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  default: {
    sans: 'Inter-Regular',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'Inter, sans-serif',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
