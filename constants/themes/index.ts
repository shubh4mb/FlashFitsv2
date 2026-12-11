import { defaultTokens } from './default';
import { evergreenTokens } from './evergreen';
import { frostTokens } from './frost';
import { spruceTokens } from './spruce';
import { ThemeName, ThemeTokens, Typography } from './tokens';

export type { ThemeName, ThemeTokens };
export { Typography, defaultTokens, evergreenTokens, frostTokens, spruceTokens };

export const THEMES: Record<ThemeName, ThemeTokens> = {
  default: defaultTokens,
  spruce: spruceTokens,
  evergreen: evergreenTokens,
  frost: frostTokens,
};

export function isThemeName(value: unknown): value is ThemeName {
  return value === 'default' || value === 'spruce' || value === 'evergreen' || value === 'frost';
}

export function normalizeThemeName(value: unknown): ThemeName | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return isThemeName(normalized) ? normalized : null;
}
