import type { ThemeTokens } from './tokens';

/**
 * Christmas · Frost — stays close to brand cyan; matches the bundled Xmas app icon.
 */
export const frostTokens: ThemeTokens = {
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
  bg: '#F5FCFF',
  surface: '#FFFFFF',
  surfaceAlt: '#EAF7FC',
  border: '#D6ECF5',
  borderStrong: '#CBD5E1',
  status: {
    ok: '#047857',
    okBright: '#22C55E',
    okSoft: '#ECFDF5',
    warn: '#B45309',
    warnSoft: '#FFFBEB',
    err: '#B91C1C',
    errSoft: '#FEF2F2',
  },
  overlay: 'rgba(15, 23, 42, 0.55)',
  shadow: 'rgba(15, 23, 42, 0.08)',
  header: {
    top: '#7FE9FB',
    mid: '#DDF8FE',
    ink: '#06222E',
  },
  cta: {
    primary: '#06222E',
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
    bg: '#06222E',
    ink: '#F2FBFF',
    muted: '#9FD3E6',
    spark: '#FFFFFF',
  },
  hero: {
    a: '#046684',
    b: '#00A6CC',
    ink: '#FFFFFF',
    muted: '#E1FAFE',
  },
  nav: {
    bg: '#FFFFFF',
    on: '#111418',
    off: '#64748B',
    main: '#FFFFFF',
  },
  deco: {
    pine: '#0088B8',
    pine2: '#00C2E8',
    berry: '#C81E3A',
    gold: '#F2B84B',
    snow: '#FFFFFF',
    wire: '#046684',
  },
  product: {
    a: '#E2E8F0',
    b: '#CBD5E1',
    ink: '#64748B',
  },
};
