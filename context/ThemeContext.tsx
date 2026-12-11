import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  THEMES,
  ThemeName,
  ThemeTokens,
  normalizeThemeName,
} from '@/constants/themes';
import { ActiveCampaign, useCampaign } from '@/context/CampaignContext';

// Aligned with hooks/useSeasonalAppIcon.ts:
// Dec 11, 2026 00:00:00 IST (UTC+05:30) through Jan 1, 2027 23:59:59 IST
export const SPRUCE_SEASON_START_MS = Date.parse('2026-12-10T18:30:00.000Z');
export const SPRUCE_SEASON_END_MS = Date.parse('2027-01-01T18:30:00.000Z');

const THEME_STORAGE_KEY = '@flashfits_theme_state_v1';
const THEME_OVERRIDE_STORAGE_KEY = '@flashfits_theme_override_v1';

type ThemeSource = 'override' | 'server' | 'local' | 'default';

interface PersistedThemeState {
  themeName: ThemeName;
  source: ThemeSource;
  expiresAt: number | null;
}

interface ResolvedTheme {
  themeName: ThemeName;
  source: ThemeSource;
  expiresAt: number | null;
}

function isCampaignWithinSchedule(campaign: ActiveCampaign, nowMs: number): boolean {
  const schedule = campaign.schedule;
  if (!schedule) return true;

  const startMs = schedule.startDate ? Date.parse(schedule.startDate) : NaN;
  const endMs = schedule.endDate ? Date.parse(schedule.endDate) : NaN;

  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return false;
  }
  if (!Number.isNaN(endMs) && nowMs >= endMs) {
    return false;
  }
  return true;
}

/**
 * Pure theme resolution:
 * 1. Explicit dev/manual override (if valid ThemeName)
 * 2. Active server campaign (`CampaignContext` collection `theme.presetName` + schedule)
 *    - Expired campaigns are skipped
 *    - Unknown seasonal preset resolves to `default`
 * 3. Persisted cold-start theme (only before server collections load, if not expired)
 * 4. Local date-window fallback for Spruce (`2026-12-10T18:30:00.000Z` .. `2027-01-01T18:30:00.000Z`)
 * 5. `default`
 */
export function resolveThemeSelection({
  override,
  campaigns,
  hasLoadedCampaigns,
  persisted,
  nowMs,
}: {
  override: ThemeName | null;
  campaigns: ActiveCampaign[];
  hasLoadedCampaigns: boolean;
  persisted: PersistedThemeState | null;
  nowMs: number;
}): ResolvedTheme {
  if (override) {
    return { themeName: override, source: 'override', expiresAt: null };
  }

  for (const campaign of campaigns) {
    if (!isCampaignWithinSchedule(campaign, nowMs)) {
      continue;
    }

    const rawPreset = campaign.theme?.presetName;
    const matched = normalizeThemeName(rawPreset);
    const endMs = campaign.schedule?.endDate ? Date.parse(campaign.schedule.endDate) : NaN;
    const expiresAt = Number.isNaN(endMs) ? null : endMs;

    if (matched) {
      return { themeName: matched, source: 'server', expiresAt };
    }

    // Explicit seasonal campaign with an unknown preset must fall back to default
    if (campaign.campaignType === 'seasonal' && rawPreset) {
      return { themeName: 'default', source: 'server', expiresAt };
    }
  }

  // Before server collections have loaded, honor non-expired persisted theme to avoid cold-start flash
  if (!hasLoadedCampaigns && persisted) {
    const validPersisted = normalizeThemeName(persisted.themeName);
    const notExpired = persisted.expiresAt === null || nowMs < persisted.expiresAt;
    if (validPersisted && notExpired) {
      return {
        themeName: validPersisted,
        source: persisted.source,
        expiresAt: persisted.expiresAt,
      };
    }
  }

  if (nowMs >= SPRUCE_SEASON_START_MS && nowMs < SPRUCE_SEASON_END_MS) {
    return {
      themeName: 'spruce',
      source: 'local',
      expiresAt: SPRUCE_SEASON_END_MS,
    };
  }

  return { themeName: 'default', source: 'default', expiresAt: null };
}

export interface ThemeContextValue {
  themeName: ThemeName;
  tokens: ThemeTokens;
  isSeasonal: boolean;
  isSpruce: boolean;
  themeOverride: ThemeName | null;
  setThemeOverride: (name: ThemeName | null) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeName: 'default',
  tokens: THEMES.default,
  isSeasonal: false,
  isSpruce: false,
  themeOverride: null,
  setThemeOverride: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { activeCampaigns, hasLoadedCampaigns } = useCampaign();
  const [themeOverride, setThemeOverrideState] = useState<ThemeName | null>(null);
  const [persistedState, setPersistedState] = useState<PersistedThemeState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [hydrated, setHydrated] = useState(false);

  // Hydrate persisted theme & optional dev override on cold start
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedRaw, overrideRaw] = await Promise.all([
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(THEME_OVERRIDE_STORAGE_KEY),
        ]);

        if (!mounted) return;

        const parsedOverride = normalizeThemeName(overrideRaw);
        if (parsedOverride) {
          setThemeOverrideState(parsedOverride);
        }

        if (savedRaw) {
          const parsed = JSON.parse(savedRaw) as Partial<PersistedThemeState>;
          const normalizedName = normalizeThemeName(parsed?.themeName);
          if (normalizedName) {
            setPersistedState({
              themeName: normalizedName,
              source: parsed.source || 'default',
              expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null,
            });
          }
        }
      } catch {
        // Ignore storage read errors and use deterministic resolution
      } finally {
        if (mounted) {
          setHydrated(true);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Refresh clock when app returns to foreground so window boundaries take effect cleanly
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });
    return () => subscription.remove();
  }, []);

  const resolved = useMemo(
    () =>
      resolveThemeSelection({
        override: themeOverride,
        campaigns: activeCampaigns,
        hasLoadedCampaigns,
        persisted: persistedState,
        nowMs,
      }),
    [themeOverride, activeCampaigns, hasLoadedCampaigns, persistedState, nowMs]
  );

  // Persist last resolved theme so subsequent cold starts match immediately
  useEffect(() => {
    if (!hydrated || resolved.source === 'override') return;
    const payload: PersistedThemeState = {
      themeName: resolved.themeName,
      source: resolved.source,
      expiresAt: resolved.expiresAt,
    };
    AsyncStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [hydrated, resolved.themeName, resolved.source, resolved.expiresAt]);

  const setThemeOverride = useCallback(async (name: ThemeName | null) => {
    const valid = name ? normalizeThemeName(name) : null;
    setThemeOverrideState(valid);
    try {
      if (valid) {
        await AsyncStorage.setItem(THEME_OVERRIDE_STORAGE_KEY, valid);
      } else {
        await AsyncStorage.removeItem(THEME_OVERRIDE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage write failure
    }
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const tokens = THEMES[resolved.themeName] || THEMES.default;
    return {
      themeName: resolved.themeName,
      tokens,
      isSeasonal: resolved.themeName !== 'default',
      isSpruce: resolved.themeName === 'spruce',
      themeOverride,
      setThemeOverride,
    };
  }, [resolved.themeName, themeOverride, setThemeOverride]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Memoizes a StyleSheet factory against the active theme so styles are never
 * recreated on component re-renders, only when the active theme changes.
 */
export function useThemedStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (tokens: ThemeTokens, themeName: ThemeName) => T
): T {
  const { tokens, themeName } = useTheme();
  const factoryRef = useRef(factory);
  factoryRef.current = factory;

  return useMemo(() => factoryRef.current(tokens, themeName), [tokens, themeName]);
}
