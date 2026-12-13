import type { ThemeTokens } from './tokens';

/**
 * Christmas · Spruce — keeps brand cyan as the top bar and the thread through the app,
 * with blue-spruce green surfaces, cranberry accent, and gold only as a spark.
 */
export const spruceTokens: ThemeTokens = {
  brand: {
    primary: '#00C2E8',
    secondary: '#28DCF4',
    electric: '#00F5FF',
    dark: '#0088B8',
    deep: '#046684',
    soft: '#DDF7F4',
    softLine: '#A9E8E0',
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
  bg: '#F3FBF9',
  surface: '#FFFFFF',
  surfaceAlt: '#E6F4F1',
  border: '#D0E7E2',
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
    top: '#00C2E8',
    mid: '#0B4F4A',
    ink: '#FFFFFF',
  },
  cta: {
    primary: '#0B4F4A',
    onPrimary: '#FFFFFF',
    secondary: '#046684',
    onSecondary: '#FFFFFF',
  },
  accent: {
    primary: '#B3132F',
    soft: '#FDECEF',
    onAccent: '#FFFFFF',
  },
  strip: {
    bg: '#073A37',
    ink: '#F1FFFC',
    muted: '#A8D8D0',
    spark: '#F2B84B',
  },
  hero: {
    a: '#0B4F4A',
    b: '#046684',
    ink: '#FFFFFF',
    muted: '#CFF3F7',
  },
  nav: {
    bg: '#FFFFFF',
    on: '#0B4F4A',
    off: '#475569',
    main: '#E1FAFE',
  },
  deco: {
    pine: '#0B6B63',
    pine2: '#12A394',
    berry: '#C81E3A',
    gold: '#F2B84B',
    snow: '#FFFFFF',
    wire: '#7FE9FB',
  },
  product: {
    a: '#E2E8F0',
    b: '#CBD5E1',
    ink: '#64748B',
  },
};
