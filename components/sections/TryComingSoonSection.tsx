import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

const TryComingSoonSection = () => {
    const { tokens } = useTheme();
    const styles = useThemedStyles(createStyles);
    const router = useRouter();
    const primaryColor = tokens.cta.primary;

    return (
        <View style={styles.container}>
            <View style={styles.content}>
                <View style={[styles.iconContainer, { borderColor: primaryColor + '20' }]}>
                    <LinearGradient
                        colors={[primaryColor + '10', 'rgba(0,0,0,0)']}
                        style={styles.iconGradient}
                    >
                        <Icon name="pin" size={44} color={primaryColor} />
                    </LinearGradient>
                    <View style={[styles.pulseCircle, { backgroundColor: primaryColor + '10' }]} />
                </View>

                <Text style={styles.title}>Service not available here</Text>

                <Text style={styles.message}>
                    Try &amp; Buy isn&apos;t available at your current location yet.
                </Text>

                <Text style={styles.subMessage}>
                    You can still buy through Standard Delivery.
                </Text>

                <TouchableOpacity
                    style={[styles.exploreButton, { backgroundColor: primaryColor }]}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        router.push('/(app)/(tabs)/explore' as any);
                    }}
                    activeOpacity={0.85}
                >
                    <Text style={styles.exploreButtonText}>Explore Products</Text>
                    <Icon name="arrow" size={16} color={tokens.cta.onPrimary} />
                </TouchableOpacity>
            </View>
        </View>
    );
};

export default TryComingSoonSection;

const createStyles = (t: ThemeTokens) =>
    StyleSheet.create({
        container: {
            flex: 1,
            paddingHorizontal: 28,
            justifyContent: 'center',
            alignItems: 'center',
            paddingVertical: 72,
        },
        content: {
            alignItems: 'center',
            width: '100%',
        },
        iconContainer: {
            width: 96,
            height: 96,
            borderRadius: 48,
            borderWidth: 1,
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 24,
            position: 'relative',
        },
        iconGradient: {
            width: '100%',
            height: '100%',
            borderRadius: 48,
            justifyContent: 'center',
            alignItems: 'center',
        },
        pulseCircle: {
            position: 'absolute',
            width: 116,
            height: 116,
            borderRadius: 58,
            zIndex: -1,
        },
        title: {
            fontSize: 22,
            fontFamily: Typography.fontFamily.bold,
            color: t.text.primary,
            marginBottom: 10,
            letterSpacing: -0.4,
            textAlign: 'center',
        },
        message: {
            fontSize: 15,
            fontFamily: Typography.fontFamily.medium,
            color: t.text.secondary,
            textAlign: 'center',
            lineHeight: 22,
            marginBottom: 14,
        },
        subMessage: {
            fontSize: 14,
            fontFamily: Typography.fontFamily.semiBold,
            color: t.text.primary,
            textAlign: 'center',
            lineHeight: 20,
            marginBottom: 28,
        },
        exploreButton: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: 14,
            paddingHorizontal: 24,
            borderRadius: 14,
            gap: 8,
            width: '100%',
            shadowColor: t.shadow,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 4,
            elevation: 2,
        },
        exploreButtonText: {
            color: t.cta.onPrimary,
            fontSize: 14,
            fontFamily: Typography.fontFamily.bold,
            letterSpacing: 0.2,
        },
    });
