import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

export type SeasonalIconName =
  | 'snowflake'
  | 'santaHat'
  | 'gift'
  | 'bauble'
  | 'tree'
  | 'candy'
  | 'star'
  | 'bell'
  | 'stocking'
  | 'hangerBauble'
  | 'sleigh';

interface SeasonalIconProps {
  size?: number;
  color?: string;
}

const STAR_PATH =
  'M12 2l2.9 6.2 6.6.8-4.9 4.7 1.3 6.8L12 17.1l-5.9 3.4 1.3-6.8L2.5 9l6.6-.8z';

export function SnowflakeIcon({ size = 22, color }: SeasonalIconProps) {
  const { tokens } = useTheme();
  const stroke = color ?? tokens.deco.snow;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G stroke={stroke} strokeWidth={1.6} strokeLinecap="round" fill="none">
        <Path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M12 5l-2.2-2M12 5l2.2-2M12 19l-2.2 2M12 19l2.2 2M6 8.6l-2.9.4M6 8.6l-1-2.7M18 15.4l2.9-.4M18 15.4l1 2.7M18 8.6l2.9.4M18 8.6l1-2.7M6 15.4l-2.9-.4M6 15.4l-1 2.7" />
      </G>
    </Svg>
  );
}

export function SantaHatIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4 17C6 8 11 3 17 5c2 .7 3 2.5 3.3 5-2-1.6-3.6-1-3.9 1.2L18 17z"
        fill={tokens.deco.berry}
      />
      <Rect
        x={2.5}
        y={16}
        width={18}
        height={5}
        rx={2.5}
        fill={tokens.deco.snow}
        stroke={tokens.borderStrong}
        strokeWidth={0.6}
      />
      <Circle
        cx={20.5}
        cy={11}
        r={2.6}
        fill={tokens.deco.snow}
        stroke={tokens.borderStrong}
        strokeWidth={0.6}
      />
    </Svg>
  );
}

export function GiftIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={10} width={17} height={11} rx={1.5} fill={tokens.deco.berry} />
      <Rect x={2.5} y={7} width={19} height={4} rx={1.2} fill={tokens.deco.berry} />
      <Path d="M10.8 7h2.4v14h-2.4z" fill={tokens.deco.gold} />
      <Path d="M12 7C9 1.5 4.5 4 8 7zM12 7c3-5.5 7.5-3 4 0z" fill={tokens.deco.gold} />
    </Svg>
  );
}

export function BaubleIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2v3" stroke={tokens.deco.wire} strokeWidth={1.5} />
      <Rect x={9.8} y={4.5} width={4.4} height={3} rx={0.8} fill={tokens.deco.gold} />
      <Circle cx={12} cy={14.5} r={7.5} fill={tokens.deco.berry} />
      <Path
        d="M8 12.5a5 5 0 0 1 3-3"
        stroke={tokens.deco.snow}
        strokeWidth={1.4}
        strokeLinecap="round"
        fill="none"
        opacity={0.8}
      />
    </Svg>
  );
}

export function TreeIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2l6 8h-3l5 7h-6v4h-4v-4H4l5-7H6z" fill={tokens.deco.pine} />
      <Circle cx={10} cy={12} r={1.1} fill={tokens.deco.gold} />
      <Circle cx={14} cy={15} r={1.1} fill={tokens.deco.berry} />
    </Svg>
  );
}

export function CandyIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M9 21V8a4.5 4.5 0 0 1 9 0v1.5"
        fill="none"
        stroke={tokens.deco.snow}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Path
        d="M9 21V8a4.5 4.5 0 0 1 9 0v1.5"
        fill="none"
        stroke={tokens.deco.berry}
        strokeWidth={4}
        strokeDasharray="3 3.5"
      />
    </Svg>
  );
}

export function StarIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={STAR_PATH} fill={tokens.deco.gold} />
    </Svg>
  );
}

export function BellIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 3a6 6 0 0 1 6 6c0 6 2 7 2 8H4c0-1 2-2 2-8a6 6 0 0 1 6-6z" fill={tokens.deco.gold} />
      <Circle cx={12} cy={19.5} r={2.2} fill={tokens.deco.berry} />
    </Svg>
  );
}

export function StockingIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8 4h8v9l-6 7a4 4 0 0 1-5.5-5.8L8 11z" fill={tokens.deco.berry} />
      <Rect
        x={7}
        y={2.5}
        width={10}
        height={4.5}
        rx={1.2}
        fill={tokens.deco.snow}
        stroke={tokens.borderStrong}
        strokeWidth={0.6}
      />
    </Svg>
  );
}

export function HangerBaubleIcon({ size = 22, color }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 7V5.5a2 2 0 1 0-2-2"
        fill="none"
        stroke={tokens.deco.wire}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <Path
        d="M12 7l8 6.5H4z"
        fill="none"
        stroke={tokens.deco.wire}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={17.5} r={4.5} fill={color ?? tokens.deco.berry} />
    </Svg>
  );
}

export function SleighIcon({ size = 22 }: SeasonalIconProps) {
  const { tokens } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 8h2c0 4 3 6 7 6h6V9h2v5a3 3 0 0 1-3 3H8a5 5 0 0 1-5-5z" fill={tokens.deco.berry} />
      <Path
        d="M5 21h13a3.5 3.5 0 0 0 3.5-3M9 17v4M16 17v4"
        fill="none"
        stroke={tokens.deco.gold}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Rect x={11} y={9} width={6} height={5} rx={0.8} fill={tokens.deco.pine} />
    </Svg>
  );
}

export function SeasonalIcon({
  name,
  size = 22,
  color,
}: {
  name: SeasonalIconName;
  size?: number;
  color?: string;
}) {
  switch (name) {
    case 'snowflake':
      return <SnowflakeIcon size={size} color={color} />;
    case 'santaHat':
      return <SantaHatIcon size={size} />;
    case 'gift':
      return <GiftIcon size={size} />;
    case 'bauble':
      return <BaubleIcon size={size} />;
    case 'tree':
      return <TreeIcon size={size} />;
    case 'candy':
      return <CandyIcon size={size} />;
    case 'star':
      return <StarIcon size={size} />;
    case 'bell':
      return <BellIcon size={size} />;
    case 'stocking':
      return <StockingIcon size={size} />;
    case 'hangerBauble':
      return <HangerBaubleIcon size={size} color={color} />;
    case 'sleigh':
      return <SleighIcon size={size} />;
  }
}

const TREE_HANGERS: [number, number, number][] = [
  [75, 34, 44],
  [75, 62, 72],
  [75, 92, 100],
  [75, 124, 130],
];

const TREE_BAUBLES: [number, number, 'berry' | 'gold' | 'electric'][] = [
  [56, 47, 'berry'],
  [96, 50, 'gold'],
  [45, 80, 'gold'],
  [80, 83, 'berry'],
  [108, 82, 'electric'],
  [30, 114, 'berry'],
  [66, 118, 'electric'],
  [100, 115, 'gold'],
  [20, 151, 'gold'],
  [52, 153, 'berry'],
  [103, 151, 'berry'],
  [130, 150, 'electric'],
];

/**
 * Christmas tree stacked from FlashFits hangers, trimmed with baubles and a gold star.
 */
export function HangerTree({ width = 150, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useTheme();
  const height = width * 1.2;

  const baubleFill = (key: 'berry' | 'gold' | 'electric') => {
    if (key === 'berry') return tokens.deco.berry;
    if (key === 'gold') return tokens.deco.gold;
    return tokens.brand.electric;
  };

  return (
    <View style={style} pointerEvents="none">
      <Svg width={width} height={height} viewBox="0 0 150 180">
        {TREE_HANGERS.map(([cx, y, w], i) => {
          const col = i % 2 ? tokens.deco.pine2 : tokens.strip.muted;
          return (
            <G key={i}>
              <Path
                d={`M${cx} ${y}v-5a3.5 3.5 0 1 0-3.5-3.5`}
                fill="none"
                stroke={col}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <Path
                d={`M${cx} ${y}l${w / 2} ${w * 0.2}q4 3-2 5H${cx - w / 2 + 2}q-6-2-2-5z`}
                fill="none"
                stroke={col}
                strokeWidth={4}
                strokeLinejoin="round"
              />
            </G>
          );
        })}
        <Rect x={69} y={152} width={12} height={16} rx={2} fill={tokens.deco.gold} />
        {TREE_BAUBLES.map(([cx, cy, key], idx) => (
          <Circle key={idx} cx={cx} cy={cy} r={5.5} fill={baubleFill(key)} />
        ))}
        <G transform="translate(63, 0)">
          <Path d={STAR_PATH} fill={tokens.deco.gold} />
        </G>
      </Svg>
    </View>
  );
}

/**
 * String lights where each lamp hangs from a tiny hanger hook.
 */
export function GarlandLights({
  count = 9,
  height = 30,
  style,
}: {
  count?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { tokens } = useTheme();
  const safeCount = Math.max(2, count);
  const bulbs = Array.from({ length: safeCount }, (_, i) => {
    const x = 20 + i * (320 / (safeCount - 1));
    const y = 5;
    const drop = [0, 4, 1][i % 3];
    const fill = [tokens.deco.gold, tokens.deco.berry, tokens.brand.electric][i % 3];
    return { x, y, drop, fill };
  });

  return (
    <View style={[{ width: '100%', height }, style]} pointerEvents="none">
      <Svg width="100%" height={height} viewBox="0 0 360 34" preserveAspectRatio="xMidYMid slice">
        <Path d="M0 5H360" fill="none" stroke={tokens.deco.wire} strokeWidth={1.4} />
        {bulbs.map((b, i) => (
          <G key={i}>
            <Path
              d={`M${b.x} ${b.y}v${4 + b.drop}a2 2 0 1 0 2 2`}
              fill="none"
              stroke={tokens.deco.wire}
              strokeWidth={1.1}
            />
            <Circle cx={b.x} cy={b.y + 13 + b.drop} r={4.2} fill={b.fill} />
          </G>
        ))}
      </Svg>
    </View>
  );
}

/**
 * Snow settled along a bottom edge, matching the active screen background token.
 */
export function Snowcap({ height = 16, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useTheme();
  return (
    <View style={[{ width: '100%', height }, style]} pointerEvents="none">
      <Svg width="100%" height={height} viewBox="0 0 360 16" preserveAspectRatio="none">
        <Path
          d="M0 16V7c18-7 34 5 55 2s32-9 54-3 38 6 62-1 40 2 62 4 36-8 58-6 40 8 69 2v11z"
          fill={tokens.bg}
        />
      </Svg>
    </View>
  );
}

const FLAKE_POSITIONS: [number, number, number][] = [
  [6, 14, 12],
  [22, 46, 8],
  [44, 8, 9],
  [63, 52, 13],
  [78, 18, 8],
  [90, 40, 11],
  [35, 70, 7],
];

/**
 * Ambient snowflake overlay field for seasonal hero cards.
 */
export function Snowflakes({ style }: { style?: StyleProp<ViewStyle> }) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.flakesContainer, style]} pointerEvents="none">
      {FLAKE_POSITIONS.map(([leftPct, topPct, size], idx) => (
        <View
          key={idx}
          style={[
            styles.flakeItem,
            { left: `${leftPct}%`, top: `${topPct}%` },
          ]}
        >
          <SnowflakeIcon size={size} color={tokens.deco.snow} />
        </View>
      ))}
    </View>
  );
}

/**
 * Delivery rider on a scooter carrying a wrapped parcel and wearing a Santa hat.
 */
export function GiftRider({ width = 150, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useTheme();
  const height = width * 0.69;

  return (
    <View style={style} pointerEvents="none">
      <Svg width={width} height={height} viewBox="0 -11 150 104">
        <G transform="translate(14, 18) scale(1.7)">
          <Rect x={3.5} y={10} width={17} height={11} rx={1.5} fill={tokens.deco.berry} />
          <Rect x={2.5} y={7} width={19} height={4} rx={1.2} fill={tokens.deco.berry} />
          <Path d="M10.8 7h2.4v14h-2.4z" fill={tokens.deco.gold} />
          <Path d="M12 7C9 1.5 4.5 4 8 7zM12 7c3-5.5 7.5-3 4 0z" fill={tokens.deco.gold} />
        </G>
        <Path
          d="M40 66h52l10-30h14M92 66l-6-18H64"
          fill="none"
          stroke={tokens.text.matte}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={42} cy={74} r={13} fill="none" stroke={tokens.text.matte} strokeWidth={6} />
        <Circle cx={116} cy={74} r={13} fill="none" stroke={tokens.text.matte} strokeWidth={6} />
        <Circle cx={82} cy={20} r={9} fill={tokens.brand.primary} />
        <Path
          d="M82 30l-8 20h16"
          fill="none"
          stroke={tokens.brand.primary}
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <G transform="translate(70, -9) scale(1.05)">
          <Path
            d="M4 17C6 8 11 3 17 5c2 .7 3 2.5 3.3 5-2-1.6-3.6-1-3.9 1.2L18 17z"
            fill={tokens.deco.berry}
          />
          <Rect
            x={2.5}
            y={16}
            width={18}
            height={5}
            rx={2.5}
            fill={tokens.deco.snow}
            stroke={tokens.borderStrong}
            strokeWidth={0.6}
          />
          <Circle
            cx={20.5}
            cy={11}
            r={2.6}
            fill={tokens.deco.snow}
            stroke={tokens.borderStrong}
            strokeWidth={0.6}
          />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  flakesContainer: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.75,
  },
  flakeItem: {
    position: 'absolute',
  },
});
