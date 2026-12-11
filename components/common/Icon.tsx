import React from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeName } from '@/constants/themes';
import { useTheme } from '@/context/ThemeContext';

export type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export type SemanticIconName =
  | 'back'
  | 'fwd'
  | 'forward'
  | 'down'
  | 'up'
  | 'close'
  | 'check'
  | 'plus'
  | 'minus'
  | 'arrow'
  | 'search'
  | 'pin'
  | 'location'
  | 'heart'
  | 'bag'
  | 'cart'
  | 'menu'
  | 'flash'
  | 'compass'
  | 'explore'
  | 'grid'
  | 'categories'
  | 'store'
  | 'stores'
  | 'star'
  | 'share'
  | 'tag'
  | 'ticket'
  | 'gift'
  | 'clock'
  | 'truck'
  | 'bike'
  | 'info'
  | 'alert'
  | 'shield'
  | 'user'
  | 'phone'
  | 'mail'
  | 'lock'
  | 'camera'
  | 'copy'
  | 'card'
  | 'cash'
  | 'box'
  | 'help'
  | 'filter'
  | 'sort'
  | 'navigate'
  | 'trash'
  | 'chat'
  | 'calendar'
  | 'shirt'
  | 'sparkle'
  | 'refresh'
  | 'logout'
  | 'doc'
  | 'hanger';

export type IconName = SemanticIconName | IoniconName;

interface IconGlyphPair {
  outline: IoniconName;
  filled: IoniconName;
}

const SEMANTIC_GLYPHS: Record<SemanticIconName, IconGlyphPair> = {
  back: { outline: 'chevron-back', filled: 'chevron-back' },
  fwd: { outline: 'chevron-forward', filled: 'chevron-forward' },
  forward: { outline: 'chevron-forward', filled: 'chevron-forward' },
  down: { outline: 'chevron-down', filled: 'chevron-down' },
  up: { outline: 'chevron-up', filled: 'chevron-up' },
  close: { outline: 'close', filled: 'close' },
  check: { outline: 'checkmark', filled: 'checkmark-circle' },
  plus: { outline: 'add', filled: 'add-circle' },
  minus: { outline: 'remove', filled: 'remove-circle' },
  arrow: { outline: 'arrow-forward', filled: 'arrow-forward' },
  search: { outline: 'search', filled: 'search' },
  pin: { outline: 'location-outline', filled: 'location' },
  location: { outline: 'location-outline', filled: 'location' },
  heart: { outline: 'heart-outline', filled: 'heart' },
  bag: { outline: 'bag-handle-outline', filled: 'bag-handle' },
  cart: { outline: 'bag-handle-outline', filled: 'bag-handle' },
  menu: { outline: 'menu', filled: 'menu' },
  flash: { outline: 'flash-outline', filled: 'flash' },
  compass: { outline: 'compass-outline', filled: 'compass' },
  explore: { outline: 'compass-outline', filled: 'compass' },
  grid: { outline: 'grid-outline', filled: 'grid' },
  categories: { outline: 'grid-outline', filled: 'grid' },
  store: { outline: 'storefront-outline', filled: 'storefront' },
  stores: { outline: 'storefront-outline', filled: 'storefront' },
  star: { outline: 'star-outline', filled: 'star' },
  share: { outline: 'share-social-outline', filled: 'share-social' },
  tag: { outline: 'pricetag-outline', filled: 'pricetag' },
  ticket: { outline: 'ticket-outline', filled: 'ticket' },
  gift: { outline: 'gift-outline', filled: 'gift' },
  clock: { outline: 'time-outline', filled: 'time' },
  truck: { outline: 'car-outline', filled: 'car' },
  bike: { outline: 'bicycle-outline', filled: 'bicycle' },
  info: { outline: 'information-circle-outline', filled: 'information-circle' },
  alert: { outline: 'warning-outline', filled: 'warning' },
  shield: { outline: 'shield-checkmark-outline', filled: 'shield-checkmark' },
  user: { outline: 'person-outline', filled: 'person' },
  phone: { outline: 'call-outline', filled: 'call' },
  mail: { outline: 'mail-outline', filled: 'mail' },
  lock: { outline: 'lock-closed-outline', filled: 'lock-closed' },
  camera: { outline: 'camera-outline', filled: 'camera' },
  copy: { outline: 'copy-outline', filled: 'copy' },
  card: { outline: 'card-outline', filled: 'card' },
  cash: { outline: 'cash-outline', filled: 'cash' },
  box: { outline: 'cube-outline', filled: 'cube' },
  help: { outline: 'help-circle-outline', filled: 'help-circle' },
  filter: { outline: 'options-outline', filled: 'options' },
  sort: { outline: 'swap-vertical', filled: 'swap-vertical' },
  navigate: { outline: 'navigate-outline', filled: 'navigate' },
  trash: { outline: 'trash-outline', filled: 'trash' },
  chat: { outline: 'chatbubble-outline', filled: 'chatbubble' },
  calendar: { outline: 'calendar-outline', filled: 'calendar' },
  shirt: { outline: 'shirt-outline', filled: 'shirt' },
  sparkle: { outline: 'sparkles-outline', filled: 'sparkles' },
  refresh: { outline: 'refresh', filled: 'refresh' },
  logout: { outline: 'log-out-outline', filled: 'log-out' },
  doc: { outline: 'document-text-outline', filled: 'document-text' },
  hanger: { outline: 'shirt-outline', filled: 'shirt' },
};

const SEASONAL_SEMANTIC_OVERRIDES: Partial<
  Record<ThemeName, Partial<Record<SemanticIconName, IconGlyphPair>>>
> = {
  spruce: {
    sparkle: { outline: 'snow-outline', filled: 'snow' },
    tag: { outline: 'gift-outline', filled: 'gift' },
  },
  evergreen: {
    sparkle: { outline: 'snow-outline', filled: 'snow' },
    tag: { outline: 'gift-outline', filled: 'gift' },
  },
  frost: {
    sparkle: { outline: 'snow-outline', filled: 'snow' },
  },
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  variant?: 'outline' | 'filled';
  allowSeasonalSwap?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

export function resolveIconGlyph(
  name: IconName,
  variant: 'outline' | 'filled',
  themeName: ThemeName,
  allowSeasonalSwap: boolean
): IoniconName {
  if (name in SEMANTIC_GLYPHS) {
    const semanticName = name as SemanticIconName;
    if (allowSeasonalSwap) {
      const seasonalOverride = SEASONAL_SEMANTIC_OVERRIDES[themeName]?.[semanticName];
      if (seasonalOverride) {
        return seasonalOverride[variant];
      }
    }
    return SEMANTIC_GLYPHS[semanticName][variant];
  }
  return name as IoniconName;
}

/**
 * Semantic icon wrapper over Ionicons. Supports canvas semantic names (`bag`, `pin`,
 * `flash`, `sparkle`, etc.), optional seasonal glyph overrides, and legacy Ionicons
 * glyph name passthrough.
 */
export default function Icon({
  name,
  size = 18,
  color,
  variant = 'outline',
  allowSeasonalSwap = false,
  style,
  testID,
}: IconProps) {
  const { tokens, themeName } = useTheme();
  const resolvedName = resolveIconGlyph(name, variant, themeName, allowSeasonalSwap);
  const resolvedColor = color ?? tokens.text.primary;

  return (
    <Ionicons
      name={resolvedName}
      size={size}
      color={resolvedColor}
      style={style}
      testID={testID}
    />
  );
}
