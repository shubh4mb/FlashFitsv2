import Icon from '@/components/common/Icon';
import { ThemeTokens } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Typography } from '../../constants/theme';

interface ViewAllCardProps {
  onPress: () => void;
  title?: string;
  subtitle?: string;
  width?: number;
  height?: number;
  accentColor?: string;
  containerStyle?: any;
}

/**
 * End-of-list card rendered at the tail of horizontal product carousels
 * to let users jump directly to the full product listing.
 */
const ViewAllCard: React.FC<ViewAllCardProps> = ({
  onPress,
  title = 'View All',
  subtitle = 'Explore more',
  width = 145,
  height = 268,
  accentColor,
  containerStyle,
}) => {
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const resolvedAccent = accentColor ?? tokens.cta.primary;

  return (
    <TouchableOpacity
      style={[styles.card, { width, height }, containerStyle]}
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.iconCircle}>
        <Icon name="arrow" size={20} color={resolvedAccent} />
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
};

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  card: {
    borderRadius: 14,
    backgroundColor: t.bg,
    borderWidth: 1.5,
    borderColor: t.borderStrong,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginRight: 10,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 13.5,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
    color: t.text.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.muted,
    textAlign: 'center',
    marginTop: 3,
  },
});

export default ViewAllCard;
