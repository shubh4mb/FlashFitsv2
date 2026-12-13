import type { ThemeTokens } from './tokens';

/**
 * Christmas · Evergreen — deep pine + cranberry + warm gold; cyan stays as the brand thread.
 */
export const evergreenTokens: ThemeTokens = {
  brand: {
    primary: '#00C2E8',
    secondary: '#28DCF4',
    electric: '#00F5FF',
    dark: '#0088B8',
    deep: '#046684',
    soft: '#E1FAFE',
    softLine: '#AEEFFA',
    onBrand: '#111418',
  },
  text: {
    primary: '#0F172A',
    matte: '#111418',
    secondary: '#475569',
    muted: '#5B6778',
    faint: '#94A3B8',
    inverse: '#FFFFFF',
  },
  bg: '#FBF8F2',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EFE4',
  border: '#E8E0CF',
  borderStrong: '#CBD5E1',
  status: {
    ok: '#047857',
    okBright: '#22C55E',
    okSoft: '#ECFDF5',
    warn: '#9A4607',
    warnSoft: '#FFFBEB',
    err: '#B91C1C',
    errSoft: '#FEF2F2',
  },
  overlay: 'rgba(15, 23, 42, 0.55)',
  shadow: 'rgba(15, 23, 42, 0.08)',
  header: {
    top: '#0E3B2E',
    mid: '#0E3B2E',
    ink: '#FFFFFF',
  },
  cta: {
    primary: '#A4152F',
    onPrimary: '#FFFFFF',
    secondary: '#0E3B2E',
    onSecondary: '#FFFFFF',
  },
  accent: {
    primary: '#A4152F',
    soft: '#FCEBEE',
    onAccent: '#FFFFFF',
  },
  strip: {
    bg: '#7A0F22',
    ink: '#FFF7E8',
    muted: '#F6C9CF',
    spark: '#F2B84B',
  },
  hero: {
    a: '#0E3B2E',
    b: '#155743',
    ink: '#FFFFFF',
    muted: '#BFE3D3',
  },
  nav: {
    bg: '#FFFFFF',
    on: '#111418',
    off: '#55606F',
    main: '#FFF7E8',
  },
  deco: {
    pine: '#1B6B4F',
    pine2: '#2E8B66',
    berry: '#C81E3A',
    gold: '#F2B84B',
    snow: '#FFFFFF',
    wire: '#C9A86A',
  },
  product: {
    a: '#E2E8F0',
    b: '#CBD5E1',
    ink: '#64748B',
  },
};
