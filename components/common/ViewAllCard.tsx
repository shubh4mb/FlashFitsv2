import { Ionicons } from '@expo/vector-icons';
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
  accentColor = '#0F172A',
  containerStyle,
}) => {
  return (
    <TouchableOpacity
      style={[styles.card, { width, height }, containerStyle]}
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.iconCircle}>
        <Ionicons name="arrow-forward" size={20} color={accentColor} />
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

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 13.5,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 3,
  },
});

export default ViewAllCard;
