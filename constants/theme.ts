import { defaultTokens } from '@/constants/themes/default';
import { Typography } from '@/constants/themes/tokens';

/**
 * Compatibility shim — derives legacy exports from `constants/themes/default.ts`
 * so unmigrated screens keep compiling and looking identical while migrating
 * screen-by-screen to `useTheme()` / `useThemedStyles()`.
 */
export const BrandColors = {
  primary: defaultTokens.brand.primary,
  secondary: defaultTokens.brand.secondary,
  electricCyan: defaultTokens.brand.electric,
  darkCyan: defaultTokens.brand.dark,
  primaryDark: defaultTokens.brand.dark,
  primaryDeep: defaultTokens.brand.deep,
  gradient: [defaultTokens.brand.primary, defaultTokens.brand.secondary] as const,
  buttonGradient: [defaultTokens.brand.primary, defaultTokens.brand.dark] as readonly [string, string],
  buttonGradientDark: [defaultTokens.brand.primary, defaultTokens.brand.deep] as readonly [string, string],
  electricGradient: [defaultTokens.brand.electric, defaultTokens.brand.primary] as readonly [string, string],
  heroGradient: [defaultTokens.brand.secondary, defaultTokens.brand.primary, defaultTokens.brand.dark] as readonly [string, string, string],
  softCyan: defaultTokens.brand.soft,
  softCyanBorder: defaultTokens.brand.softLine,
  cyanDeep: defaultTokens.brand.deep,
  offWhite: defaultTokens.bg,
  offWhiteAlt: defaultTokens.surfaceAlt,
  surface: defaultTokens.surface,
  matteBlack: defaultTokens.text.matte,
  matteBlackLight: '#1A1E24',
  charcoal: '#242932',
  textPrimary: defaultTokens.text.matte,
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textLight: defaultTokens.text.inverse,
  border: defaultTokens.border,
  borderLight: defaultTokens.surfaceAlt,
};

export const Palette = {
  primary: BrandColors.primary,
  primaryDark: BrandColors.primaryDark,
  buttonGradient: BrandColors.buttonGradient,
  secondary: BrandColors.secondary,
  brandCyan: BrandColors.primary,
  brandCyanLight: BrandColors.secondary,
  electricCyan: BrandColors.electricCyan,
  accent: BrandColors.primary,
  background: BrandColors.offWhite,
  surface: BrandColors.surface,
  matteBlack: BrandColors.matteBlack,
  error: defaultTokens.status.err,
  success: defaultTokens.status.ok,
  warning: defaultTokens.status.warn,
  text: {
    primary: BrandColors.textPrimary,
    secondary: BrandColors.textSecondary,
    inverse: BrandColors.textLight,
    muted: BrandColors.textMuted,
  },
  border: BrandColors.border,
};

export const GenderThemes = {
  Men: {
    primary: BrandColors.primary,
    primaryDark: BrandColors.primaryDark,
    buttonGradient: BrandColors.buttonGradient,
    secondary: BrandColors.secondary,
    background: BrandColors.offWhite,
    text: BrandColors.textPrimary,
    accent: BrandColors.primary,
    dark: BrandColors.matteBlack,
  },
  Women: {
    primary: BrandColors.primary,
    primaryDark: BrandColors.primaryDark,
    buttonGradient: BrandColors.buttonGradient,
    secondary: BrandColors.secondary,
    background: BrandColors.offWhite,
    text: BrandColors.textPrimary,
    accent: BrandColors.primary,
    dark: BrandColors.matteBlack,
  },
  Kids: {
    primary: BrandColors.primary,
    primaryDark: BrandColors.primaryDark,
    buttonGradient: BrandColors.buttonGradient,
    secondary: BrandColors.secondary,
    background: BrandColors.offWhite,
    text: BrandColors.textPrimary,
    accent: BrandColors.primary,
    dark: BrandColors.matteBlack,
  },
};

export { Typography };

export const Colors = {
  light: {
    text: defaultTokens.text.primary,
    background: defaultTokens.bg,
    tint: defaultTokens.cta.primary,
    icon: defaultTokens.text.muted,
    tabIconDefault: defaultTokens.nav.off,
    tabIconSelected: defaultTokens.nav.on,
  },
  dark: {
    text: defaultTokens.text.inverse,
    background: defaultTokens.text.matte,
    tint: defaultTokens.brand.primary,
    icon: defaultTokens.text.muted,
    tabIconDefault: defaultTokens.text.muted,
    tabIconSelected: defaultTokens.brand.primary,
  },
};

export const SectionHeaderStyles = {
  title: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.extraBold,
    letterSpacing: -0.2,
    color: BrandColors.matteBlack,
  },
  subtitle: {
    fontSize: 11,
    color: BrandColors.textMuted,
    marginTop: 2,
    fontFamily: Typography.fontFamily.medium,
    letterSpacing: 0.1,
  },
  viewAll: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.semiBold,
    letterSpacing: 0.1,
    color: BrandColors.matteBlack,
  },
};

export const AppPalette = {
  appPrimary: BrandColors.primary,
  appPrimaryDark: BrandColors.primaryDark,
  appButtonGradient: BrandColors.buttonGradient,
  appSecondary: BrandColors.secondary,
  appBackground: BrandColors.offWhite,
  appSurface: BrandColors.surface,
  appWarmWhite: BrandColors.offWhite,
  appWarmWhiteSoft: BrandColors.offWhiteAlt,
  appCream: BrandColors.softCyan,
  appMatteBlack: BrandColors.matteBlack,
  appMatteBlackLight: BrandColors.matteBlackLight,
  appCharcoal: BrandColors.charcoal,
  appText: BrandColors.textPrimary,
  appTextMuted: BrandColors.textMuted,
  appTextLight: BrandColors.textLight,
  appAccent: BrandColors.primary,
  appBorder: BrandColors.border,
  appCardBg: BrandColors.surface,
  appSoftCyan: BrandColors.softCyan,
};

export const AppTheme = {
  appPrimary: AppPalette.appPrimary,
  appPrimaryDark: AppPalette.appPrimaryDark,
  appButtonGradient: AppPalette.appButtonGradient,
  appSecondary: AppPalette.appSecondary,
  appBackground: AppPalette.appBackground,
  appSurface: AppPalette.appSurface,
  appWarmWhite: AppPalette.appWarmWhite,
  appMatteBlack: AppPalette.appMatteBlack,
  appText: AppPalette.appText,
  appTextMuted: AppPalette.appTextMuted,
  appTextLight: AppPalette.appTextLight,
  appAccent: AppPalette.appAccent,
  appBorder: AppPalette.appBorder,
  appCardBg: AppPalette.appCardBg,
};

export const PremiumPalette = AppPalette;
export const PremiumTheme = AppTheme;

export default {
  BrandColors,
  Palette,
  GenderThemes,
  Typography,
  Colors,
  SectionHeaderStyles,
  AppPalette,
  AppTheme,
  PremiumPalette,
  PremiumTheme,
};
