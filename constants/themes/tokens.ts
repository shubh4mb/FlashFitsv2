/**
 * Semantic design token contract for FlashFits themes.
 * Mirrors `FF_api_web/docs/design/canvas/src/tokens.css`.
 * Every theme file must export a complete `ThemeTokens` object (no partial overrides).
 */
export type ThemeName = 'default' | 'spruce' | 'evergreen' | 'frost';

export const Typography = {
  fontFamily: {
    light: 'Manrope_300Light',
    regular: 'Manrope_400Regular',
    medium: 'Manrope_500Medium',
    semiBold: 'Manrope_600SemiBold',
    bold: 'Manrope_700Bold',
    extraBold: 'Manrope_800ExtraBold',
    serif: 'WorkSans_400Regular',
    serifMedium: 'WorkSans_500Medium',
    serifSemiBold: 'WorkSans_600SemiBold',
    serifBold: 'WorkSans_700Bold',
    serifExtraBold: 'WorkSans_800ExtraBold',
  },
  fontSize: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    xxxl: 32,
  },
} as const;

export interface ThemeTokens {
  brand: {
    primary: string;
    secondary: string;
    electric: string;
    dark: string;
    deep: string;
    soft: string;
    softLine: string;
    onBrand: string;
  };
  text: {
    primary: string;
    matte: string;
    secondary: string;
    muted: string;
    faint: string;
    inverse: string;
  };
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  status: {
    ok: string;
    okBright: string;
    okSoft: string;
    warn: string;
    warnSoft: string;
    err: string;
    errSoft: string;
  };
  overlay: string;
  shadow: string;
  header: {
    top: string;
    mid: string;
    ink: string;
  };
  cta: {
    primary: string;
    onPrimary: string;
    secondary: string;
    onSecondary: string;
  };
  accent: {
    primary: string;
    soft: string;
    onAccent: string;
  };
  strip: {
    bg: string;
    ink: string;
    muted: string;
    spark: string;
  };
  hero: {
    a: string;
    b: string;
    ink: string;
    muted: string;
  };
  nav: {
    bg: string;
    on: string;
    off: string;
    main: string;
  };
  deco: {
    pine: string;
    pine2: string;
    berry: string;
    gold: string;
    snow: string;
    wire: string;
  };
  product: {
    a: string;
    b: string;
    ink: string;
  };
}
