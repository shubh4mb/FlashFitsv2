import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
} from 'react-native';
import Icon, { SemanticIconName } from '@/components/common/Icon';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';

const GUARANTEES: { icon: SemanticIconName; title: string; sub: string }[] = [
  {
    icon: 'flash',
    title: '30-Min Blitz',
    sub: 'Fast doorstep drop',
  },
  {
    icon: 'shirt',
    title: '10-Min Trial',
    sub: 'Try in your room',
  },
  {
    icon: 'refresh',
    title: 'Instant Return',
    sub: 'Handback to rider',
  },
  {
    icon: 'shield',
    title: '100% Genuine',
    sub: 'Verified stores',
  },
];

export default function TryGuaranteeBanner() {
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.shieldBg}>
              <Icon name="shield" variant="filled" size={14} color={tokens.status.ok} />
            </View>
            <Text style={styles.title}>The FlashFits Try &amp; Buy Promise</Text>
          </View>
          <Text style={styles.tag}>₹0 RETURN HASSLE</Text>
        </View>

        <View style={styles.grid}>
          {GUARANTEES.map((g, idx) => (
            <View key={idx} style={styles.item}>
              <View style={styles.iconCircle}>
                <Icon name={g.icon} variant="outline" size={16} color={tokens.text.primary} />
              </View>
              <View>
                <Text style={styles.itemTitle}>{g.title}</Text>
                <Text style={styles.itemSub}>{g.sub}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 12,
  },
  card: {
    backgroundColor: t.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: t.border,
    ...Platform.select({
      ios: {
        shadowColor: t.text.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: t.surfaceAlt,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shieldBg: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: t.status.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.extraBold,
    color: t.text.primary,
    letterSpacing: -0.2,
  },
  tag: {
    fontSize: 9,
    fontFamily: Typography.fontFamily.extraBold,
    color: t.status.ok,
    backgroundColor: t.status.okSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    letterSpacing: 0.4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
    columnGap: 10,
  },
  item: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: t.bg,
    borderWidth: 1,
    borderColor: t.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
  },
  itemSub: {
    fontSize: 9.5,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.muted,
    marginTop: 1,
  },
});
