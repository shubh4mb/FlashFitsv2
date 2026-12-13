import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
  Animated,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import api from '@/api/axiosConfig';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { useGender, SubGender } from '@/context/GenderContext';
import { useAddress } from '@/context/AddressContext';
import { useToast } from '@/context/AlertContext';

const KIDS_WAITLIST_NOTIFIED_KEY = 'kids_waitlist_notified';
const KIDS_WAITLIST_DEVICE_KEY = 'kids_waitlist_device_key';

const { width } = Dimensions.get('window');

interface KidsComingSoonSectionProps {
  tabType?: 'tryAndBuy' | 'explore' | 'flashmart' | 'categories';
  onRefresh?: () => void;
  refreshing?: boolean;
}

export default function KidsComingSoonSection({
  tabType = 'tryAndBuy',
}: KidsComingSoonSectionProps) {
  const { selectedGender, setSelectedGender, selectedSubGender, setSelectedSubGender } = useGender();
  const { selectedAddress } = useAddress();
  const showToast = useToast();
  const [isNotified, setIsNotified] = useState(false);
  const [submittingNotify, setSubmittingNotify] = useState(false);
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  const getOrCreateDeviceKey = async () => {
    let key = await SecureStore.getItemAsync(KIDS_WAITLIST_DEVICE_KEY);
    if (!key) {
      key = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await SecureStore.setItemAsync(KIDS_WAITLIST_DEVICE_KEY, key);
    }
    return key;
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const localSaved = await SecureStore.getItemAsync(KIDS_WAITLIST_NOTIFIED_KEY);
        if (active && localSaved === '1') {
          setIsNotified(true);
        }
        const deviceKey = await getOrCreateDeviceKey();
        const res = await api.get('/user/kids-waitlist/status', { params: { deviceKey } });
        if (active && res?.data?.subscribed) {
          setIsNotified(true);
          await SecureStore.setItemAsync(KIDS_WAITLIST_NOTIFIED_KEY, '1');
        }
      } catch {
        // Silent fallback to local state
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleNotifyPress = async () => {
    if (submittingNotify) return;
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    setSubmittingNotify(true);
    try {
      const deviceKey = await getOrCreateDeviceKey();
      await api.post('/user/kids-waitlist', {
        subGender: selectedSubGender,
        tabType,
        city: selectedAddress?.city || '',
        deviceKey,
      });
      setIsNotified(true);
      await SecureStore.setItemAsync(KIDS_WAITLIST_NOTIFIED_KEY, '1');
      showToast({ message: "You're on the Kids VIP Launch List!", type: 'success' });
    } catch {
      showToast({ message: 'Could not save waitlist request. Please try again.', type: 'error' });
    } finally {
      setSubmittingNotify(false);
    }
  };

  const handleSubGenderSelect = (sub: SubGender) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedSubGender(sub);
  };

  const handleSwitchGender = (gender: 'Men' | 'Women') => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    setSelectedGender(gender);
  };

  // Dynamic titles and subtitles based on sub-gender & tab
  const getSubGenderDetails = () => {
    if (selectedSubGender === 'Boys') {
      return {
        badge: '👦 BOYS COLLECTION',
        title: 'Boys Styles Dropping Soon',
        tagline: 'Casual tees, denim, party wear & active playwear for boys.',
        highlight: 'Curated fits for little legends',
      };
    }
    if (selectedSubGender === 'Girls') {
      return {
        badge: '👧 GIRLS COLLECTION',
        title: 'Girls Styles Dropping Soon',
        tagline: 'Dresses, trendy sets, ethnic fits & comfy everyday wear for girls.',
        highlight: 'Charming styles for little stars',
      };
    }
    return {
      badge: '✨ KIDS COLLECTION',
      title: 'Kids Fashion Coming Soon',
      tagline: 'Fresh & playful styles curated for boys, girls, and infants.',
      highlight: 'Everyday comfort meets festive glam',
    };
  };

  const getTabContextDescription = () => {
    switch (tabType) {
      case 'flashmart':
        return 'Our FlashMart dark stores are stocking up on high-demand kids fashion essentials. 30-minute trial from local warehouse inventory is on its way!';
      case 'explore':
        return 'We are onboarding boutique kids brands and nationwide collections. Enjoy flat-rate express delivery directly to your doorstep soon!';
      case 'categories':
        return 'Browse through upcoming categories including infant wear, party outfits, sportswear, and footwear for boys & girls.';
      case 'tryAndBuy':
      default:
        return 'Say goodbye to trial room tantrums! Experience 30-minute Doorstep Try & Buy for your little ones—keep what fits, return what doesn’t.';
    }
  };

  const { badge, title, tagline } = getSubGenderDetails();
  const contextDesc = getTabContextDescription();

  return (
    <View style={styles.container}>
      {/* ── Sub-Gender Pill Tabs ── */}
      <View style={styles.subGenderRow}>
        {(['All', 'Boys', 'Girls'] as const).map(sub => {
          const isActive = selectedSubGender === sub;
          return (
            <TouchableOpacity
              key={sub}
              activeOpacity={0.8}
              onPress={() => handleSubGenderSelect(sub)}
              style={[styles.subPill, isActive && styles.subPillActive]}
            >
              <Text style={[styles.subPillText, isActive && styles.subPillTextActive]}>
                {sub === 'All' ? 'All Kids' : sub}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Hero Banner Card ── */}
      <View style={styles.heroCard}>
        <LinearGradient
          colors={[tokens.hero.a, tokens.hero.b]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroGradient}
        >
          {/* Subtle Ambient Glow Circles */}
          <View style={styles.ambientGlowTop} />
          <View style={styles.ambientGlowBottom} />

          {/* Top Badge */}
          <View style={styles.badgeRow}>
            <LinearGradient
              colors={isSeasonal ? [tokens.deco.gold, tokens.accent.soft] : [tokens.brand.electric, tokens.brand.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.heroBadge}
            >
              <Icon name="sparkle" size={11} color={tokens.text.matte} style={{ marginRight: 4 }} />
              <Text style={styles.heroBadgeText}>{badge}</Text>
            </LinearGradient>

            <View style={styles.statusPill}>
              <View style={styles.livePulseDot} />
              <Text style={styles.statusPillText}>IN PROGRESS</Text>
            </View>
          </View>

          {/* Main Illustration Icon */}
          <View style={styles.iconCircle}>
            <LinearGradient
              colors={[tokens.brand.soft, tokens.hero.b]}
              style={styles.iconCircleInner}
            >
              <MaterialCommunityIcons
                name={selectedSubGender === 'Boys' ? 'tshirt-crew-outline' : selectedSubGender === 'Girls' ? 'hanger' : 'party-popper'}
                size={40}
                color={isSeasonal ? tokens.deco.gold : tokens.brand.primary}
              />
            </LinearGradient>
          </View>

          {/* Titles */}
          <Text style={styles.heroTitle}>{title}</Text>
          <Text style={styles.heroTagline}>{tagline}</Text>
          <Text style={styles.heroDesc}>{contextDesc}</Text>

          {/* VIP Notify Me Button */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={handleNotifyPress}
            style={styles.notifyButton}
          >
            <LinearGradient
              colors={
                isNotified
                  ? [tokens.status.okBright, tokens.status.ok]
                  : isSeasonal
                  ? [tokens.deco.gold, tokens.cta.secondary]
                  : [tokens.brand.primary, tokens.brand.dark]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.notifyGradient}
            >
              <Icon
                name={isNotified ? 'checkmark-circle' : 'notifications-outline'}
                size={18}
                color={isSeasonal && !isNotified ? tokens.cta.onSecondary : tokens.text.inverse}
                style={{ marginRight: 8 }}
              />
              <Text style={[styles.notifyText, isSeasonal && !isNotified && { color: tokens.cta.onSecondary }]}>
                {isNotified ? "You're on the VIP Launch List!" : 'Notify Me When Drops Go Live'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
      </View>

      {/* ── Feature Highlights ── */}
      <View style={styles.highlightsContainer}>
        <Text style={styles.sectionHeaderTitle}>What to expect for Kids</Text>

        <View style={styles.featureCard}>
          <View style={[styles.featureIconWrap, { backgroundColor: tokens.brand.soft }]}>
            <Icon name="flash" size={20} color={tokens.brand.dark} />
          </View>
          <View style={styles.featureTextWrap}>
            <Text style={styles.featureTitle}>30-Min Doorstep Trial</Text>
            <Text style={styles.featureSubtitle}>
              Try 2-3 sizes comfortably at home. Keep the best fit, return the rest on the spot.
            </Text>
          </View>
        </View>

        <View style={styles.featureCard}>
          <View style={[styles.featureIconWrap, { backgroundColor: tokens.status.warnSoft }]}>
            <Icon name="storefront-outline" size={20} color={tokens.status.warn} />
          </View>
          <View style={styles.featureTextWrap}>
            <Text style={styles.featureTitle}>Verified Kids Outlets</Text>
            <Text style={styles.featureSubtitle}>
              Onboarding partner stores like <Text style={{ fontWeight: '700', color: tokens.text.primary }}>E_kid</Text> & premium local kids boutiques.
            </Text>
          </View>
        </View>

        <View style={styles.featureCard}>
          <View style={[styles.featureIconWrap, { backgroundColor: tokens.status.okSoft }]}>
            <Icon name="sparkle" size={20} color={tokens.status.ok} />
          </View>
          <View style={styles.featureTextWrap}>
            <Text style={styles.featureTitle}>Ages 0 to 14 Years</Text>
            <Text style={styles.featureSubtitle}>
              Curated everyday sets, party dresses, cotton basics, and celebratory fits.
            </Text>
          </View>
        </View>
      </View>

      {/* ── Quick Switch to Active Collections ── */}
      <View style={styles.switchSection}>
        <Text style={styles.switchHeaderTitle}>In the meantime, explore active collections:</Text>
        <View style={styles.switchButtonsRow}>
          <TouchableOpacity
            style={styles.switchBtn}
            activeOpacity={0.8}
            onPress={() => handleSwitchGender('Men')}
          >
            <LinearGradient
              colors={[tokens.surface, tokens.surfaceAlt]}
              style={styles.switchBtnGradient}
            >
              <Icon name="male" size={16} color={tokens.text.primary} style={{ marginRight: 6 }} />
              <Text style={styles.switchBtnText}>Shop Men</Text>
              <Icon name="arrow" size={14} color={tokens.text.muted} style={{ marginLeft: 6 }} />
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchBtn}
            activeOpacity={0.8}
            onPress={() => handleSwitchGender('Women')}
          >
            <LinearGradient
              colors={[tokens.surface, tokens.surfaceAlt]}
              style={styles.switchBtnGradient}
            >
              <Icon name="female" size={16} color={tokens.text.primary} style={{ marginRight: 6 }} />
              <Text style={styles.switchBtnText}>Shop Women</Text>
              <Icon name="arrow" size={14} color={tokens.text.muted} style={{ marginLeft: 6 }} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 36,
    },
    subGenderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 16,
    },
    subPill: {
      paddingVertical: 7,
      paddingHorizontal: 16,
      borderRadius: 20,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 3,
        },
        android: {
          elevation: 1,
        },
      }),
    },
    subPillActive: {
      backgroundColor: t.cta.primary,
      borderColor: t.cta.primary,
    },
    subPillText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.muted,
    },
    subPillTextActive: {
      color: t.cta.onPrimary,
      fontFamily: Typography.fontFamily.bold,
    },
    heroCard: {
      borderRadius: 24,
      overflow: 'hidden',
      marginBottom: 20,
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.12,
          shadowRadius: 16,
        },
        android: {
          elevation: 6,
        },
      }),
    },
    heroGradient: {
      padding: 24,
      alignItems: 'center',
      position: 'relative',
    },
    ambientGlowTop: {
      position: 'absolute',
      top: -40,
      right: -40,
      width: 140,
      height: 140,
      borderRadius: 70,
      backgroundColor: t.brand.soft,
      opacity: 0.18,
    },
    ambientGlowBottom: {
      position: 'absolute',
      bottom: -50,
      left: -50,
      width: 160,
      height: 160,
      borderRadius: 80,
      backgroundColor: t.status.okSoft,
      opacity: 0.12,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      marginBottom: 20,
    },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderRadius: 14,
    },
    heroBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: t.text.matte,
      letterSpacing: 0.5,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.borderStrong,
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 12,
      gap: 6,
    },
    livePulseDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: t.status.warn,
    },
    statusPillText: {
      fontSize: 9,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warnSoft,
      letterSpacing: 0.4,
    },
    iconCircle: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: t.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
      borderWidth: 1.5,
      borderColor: t.brand.softLine,
    },
    iconCircleInner: {
      width: 68,
      height: 68,
      borderRadius: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroTitle: {
      fontSize: 22,
      fontFamily: Typography.fontFamily.extraBold,
      color: t.hero.ink,
      textAlign: 'center',
      marginBottom: 6,
      letterSpacing: -0.3,
    },
    heroTagline: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.medium,
      color: t.hero.muted,
      textAlign: 'center',
      marginBottom: 12,
      paddingHorizontal: 10,
    },
    heroDesc: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.regular,
      color: t.hero.muted,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: 20,
      paddingHorizontal: 12,
    },
    notifyButton: {
      width: '100%',
      borderRadius: 14,
      overflow: 'hidden',
    },
    notifyGradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      paddingHorizontal: 20,
    },
    notifyText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.inverse,
      letterSpacing: 0.2,
    },
    highlightsContainer: {
      marginBottom: 24,
    },
    sectionHeaderTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      marginBottom: 12,
      letterSpacing: 0.1,
    },
    featureCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: t.surface,
      borderRadius: 16,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: t.border,
      gap: 12,
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.03,
          shadowRadius: 6,
        },
        android: {
          elevation: 1.5,
        },
      }),
    },
    featureIconWrap: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    featureTextWrap: {
      flex: 1,
    },
    featureTitle: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      marginBottom: 3,
    },
    featureSubtitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.muted,
      lineHeight: 17,
    },
    switchSection: {
      backgroundColor: t.surfaceAlt,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: t.border,
    },
    switchHeaderTitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.muted,
      marginBottom: 12,
      textAlign: 'center',
    },
    switchButtonsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    switchBtn: {
      flex: 1,
      borderRadius: 12,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: t.border,
    },
    switchBtnGradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      paddingHorizontal: 12,
    },
    switchBtnText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
  });
