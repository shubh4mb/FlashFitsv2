import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import {
    Image,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import logo from '@/assets/images/logo/logo.png';
import BrandFooter from '@/components/common/BrandFooter';
import Icon from '@/components/common/Icon';
import { useAuth } from '@/context/AuthContext';
import { ThemeName, ThemeTokens, Typography } from '@/constants/themes';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { useAlert, useToast } from '@/context/AlertContext';
import { useGender, GenderPreference } from '@/context/GenderContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { triggerRateAppPrompt } from '@/hooks/useRateApp';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteUserAccount } from '@/api/auth';

export default function ProfileScreen() {
    const router = useRouter();
    const { signOut, user, refreshUserProfile, isAuthenticated, setReturnUrl } = useAuth();
    const showAlert = useAlert();
    const showToast = useToast();
    const { genderPreference, setGenderPreference, selectedGender } = useGender();
    const insets = useSafeAreaInsets();
    const { tokens, themeName, themeOverride, setThemeOverride } = useTheme();
    const styles = useThemedStyles(createStyles);
    const [refreshing, setRefreshing] = useState(false);
    const [genderModalVisible, setGenderModalVisible] = useState(false);

    useEffect(() => {
        if (isAuthenticated) {
            refreshUserProfile().catch(() => {});
        }
    }, [isAuthenticated]);

    const onRefresh = async () => {
        if (!isAuthenticated) return;
        setRefreshing(true);
        await refreshUserProfile();
        setRefreshing(false);
    };

    const displayName = isAuthenticated
        ? (user?.name?.trim() || (user?.email ? user.email.split('@')[0] : 'FlashFits Member'))
        : 'Welcome, Guest';
    const displayEmail = isAuthenticated
        ? (user?.email || 'No email registered')
        : 'Sign in to access orders and addresses';
    const displayPhone = isAuthenticated && user?.phoneNumber ? `+91 ${user.phoneNumber.replace(/^(\+91|91)/, '')}` : null;

    const getInitials = (name?: string) => {
        if (!name || !name.trim()) return 'FF';
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2 && parts[0] && parts[1]) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.trim().slice(0, 2).toUpperCase();
    };

    const handleLogout = () => {
        showAlert({
            title: 'Confirm Logout',
            message: 'Are you sure you want to logout?',
            type: 'warning',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        await signOut();
                    },
                },
            ]
        });
    };

    const handleDeleteAccount = () => {
        showAlert({
            title: 'Delete Account',
            message: 'Are you sure you want to permanently delete your FlashFits account? This action cannot be undone. All your saved addresses, orders, and personal data will be erased.',
            type: 'error',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete Permanently',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteUserAccount();
                            await signOut();
                        } catch (error: any) {
                            showAlert({
                                title: 'Error',
                                message: error?.response?.data?.message || 'Failed to delete account. Please try again later.',
                                type: 'error',
                                buttons: [{ text: 'OK' }]
                            });
                        }
                    },
                },
            ]
        });
    };

    const menuItems = [
        {
            title: 'Your Orders',
            subtitle: 'Track, return, or buy again',
            icon: 'receipt-outline' as const,
            onPress: () => {
                if (!isAuthenticated) {
                    const returnUrl = '/(app)/orders';
                    showAlert({
                        title: 'Sign In Required',
                        message: 'Please sign in or register to view your orders.',
                        buttons: [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Sign In',
                                onPress: () => {
                                    setReturnUrl(returnUrl);
                                    router.push({ pathname: '/(auth)', params: { returnUrl } });
                                },
                            },
                        ],
                    });
                    return;
                }
                router.push('/(app)/orders' as any);
            },
        },
        {
            title: 'Saved Addresses',
            subtitle: 'Home, Office & others',
            icon: 'location-outline' as const,
            onPress: () => {
                if (!isAuthenticated) {
                    const returnUrl = '/(app)/addresses';
                    showAlert({
                        title: 'Sign In Required',
                        message: 'Please sign in or register to manage your addresses.',
                        buttons: [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Sign In',
                                onPress: () => {
                                    setReturnUrl(returnUrl);
                                    router.push({ pathname: '/(auth)', params: { returnUrl } });
                                },
                            },
                        ],
                    });
                    return;
                }
                router.push('/(app)/addresses' as any);
            },
        },
        {
            title: 'Shopping Preference',
            subtitle:
                genderPreference === 'male'
                    ? 'Male (Defaults to Men)'
                    : genderPreference === 'female'
                        ? 'Female (Defaults to Women)'
                        : genderPreference === 'prefer_not_to_say'
                            ? `Prefer not to say (Last used: ${selectedGender})`
                            : `Current: ${selectedGender}`,
            icon: 'options-outline' as const,
            onPress: () => setGenderModalVisible(true),
        },
        {
            title: 'Refer & Earn',
            subtitle: 'Invite friends, get Free Delivery',
            icon: 'gift-outline' as const,
            onPress: () => {
                if (!isAuthenticated) {
                    const returnUrl = '/(app)/refer-earn';
                    showAlert({
                        title: 'Sign In Required',
                        message: 'Please sign in or register to view and share referral rewards.',
                        buttons: [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Sign In',
                                onPress: () => {
                                    setReturnUrl(returnUrl);
                                    router.push({ pathname: '/(auth)', params: { returnUrl } });
                                },
                            },
                        ],
                    });
                    return;
                }
                router.push('/(app)/refer-earn' as any);
            },
        },
        {
            title: 'Help & Support',
            subtitle: 'FAQs and customer care',
            icon: 'help-buoy-outline' as const,
            onPress: () => router.push('/(app)/help-center' as any),
        },
        {
            title: 'About Us',
            subtitle: 'Our story and vision',
            icon: 'leaf-outline' as const,
            onPress: () => router.push('/(app)/about' as any),
        },
        {
            title: 'Partner With Us',
            subtitle: 'Sell on FlashFits & grow your boutique',
            icon: 'storefront-outline' as const,
            onPress: () => router.push('/(app)/partner-with-us' as any),
        },
        {
            title: 'Terms of Service',
            subtitle: 'Try & Buy protocol, return rules, service terms',
            icon: 'document-text-outline' as const,
            onPress: () => WebBrowser.openBrowserAsync('https://www.theflashfits.com/terms-of-service'),
        },
        {
            title: 'Privacy Policy',
            subtitle: 'Customer data & DPDP Act 2023 notice',
            icon: 'shield-checkmark-outline' as const,
            onPress: () => WebBrowser.openBrowserAsync('https://www.theflashfits.com/privacy-policy'),
        },
        {
            title: 'Rate FlashFits',
            subtitle: Platform.OS === 'ios' ? 'Love the app? Rate us on App Store' : 'Love the app? Rate us on Play Store',
            icon: 'star-outline' as const,
            onPress: () => triggerRateAppPrompt(),
        },
    ];

    return (
        <ScrollView
            style={[styles.container, { backgroundColor: tokens.bg }]}
            contentContainerStyle={[
                styles.contentContainer,
                { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }
            ]}
            showsVerticalScrollIndicator={false}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor={tokens.brand.primary}
                    colors={[tokens.brand.primary]}
                />
            }
        >
            {/* ── Header ── */}
            <View style={styles.headerRow}>
                <TouchableOpacity 
                    style={[styles.floatingBackBtn, { backgroundColor: tokens.surfaceAlt }]}
                    onPress={() => router.back()}
                >
                    <Icon name="back" size={24} color={tokens.text.matte} />
                </TouchableOpacity>
                <Image source={logo} style={styles.headerLogo} resizeMode="contain" />
                <View style={{ width: 44 }} />
            </View>

            {/* ── User Account Details Card ── */}
            <View style={styles.profileCard}>
                <View style={styles.profileCardTop}>
                    {/* Avatar */}
                    <View style={styles.avatarContainer}>
                        {user?.profilePicture ? (
                            <Image source={{ uri: optimizeCloudinaryUrl(user.profilePicture, 'THUMB') }} style={styles.avatarImage} />
                        ) : (
                            <View style={styles.avatarInitialsBox}>
                                <Text style={styles.avatarInitialsText}>{getInitials(user?.name)}</Text>
                            </View>
                        )}
                        <View style={styles.avatarBadgeDot} />
                    </View>

                    {/* Name & Primary Info */}
                    <View style={styles.profileInfoBox}>
                        <View style={styles.nameRow}>
                            <Text style={styles.profileName} numberOfLines={1}>
                                {displayName}
                            </Text>
                            <View style={styles.verifiedBadge}>
                                <Icon name="check" variant="filled" size={15} color={tokens.brand.primary} />
                            </View>
                        </View>

                        {/* Email Row */}
                        <View style={styles.detailRow}>
                            <Icon name="mail" size={13} color={tokens.text.muted} />
                            <Text style={styles.detailText} numberOfLines={1}>
                                {displayEmail}
                            </Text>
                        </View>

                        {/* Phone Row (if available) */}
                        {displayPhone && (
                            <View style={styles.detailRow}>
                                <Icon name="phone" size={13} color={tokens.text.muted} />
                                <Text style={styles.detailText}>
                                    {displayPhone}
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                {/* Micro Status Footer */}
                <View style={styles.profileCardFooter}>
                    <View style={styles.statusPill}>
                        <View style={[styles.statusPillDot, !isAuthenticated && { backgroundColor: tokens.text.muted }]} />
                        <Text style={styles.statusPillText}>{isAuthenticated ? 'Try & Buy Active' : 'Browsing Mode'}</Text>
                    </View>
                    <View style={[styles.memberTag, !isAuthenticated && { backgroundColor: tokens.surfaceAlt }]}>
                        <Icon
                            name={isAuthenticated ? 'sparkle' : 'user'}
                            variant={isAuthenticated ? 'filled' : 'outline'}
                            size={11}
                            color={isAuthenticated ? tokens.brand.deep : tokens.text.muted}
                        />
                        <Text style={[styles.memberTagText, !isAuthenticated && { color: tokens.text.muted }]}>{isAuthenticated ? 'MEMBER' : 'GUEST'}</Text>
                    </View>
                </View>
            </View>

            {/* ── Menu List ── */}
            <View style={[styles.menuContainer, { borderColor: tokens.border, shadowColor: tokens.text.matte }]}>
                {menuItems.map((item, index) => (
                    <TouchableOpacity
                        key={index}
                        style={[
                            styles.menuItem,
                            index < menuItems.length - 1 && {
                                borderBottomWidth: 1,
                                borderBottomColor: tokens.surfaceAlt,
                            },
                        ]}
                        activeOpacity={0.6}
                        onPress={item.onPress}
                    >
                        <View style={[styles.menuIconBox, { backgroundColor: tokens.bg, borderWidth: 1, borderColor: tokens.border }]}>
                            <Ionicons name={item.icon} size={20} color={tokens.text.matte} />
                        </View>
                        <View style={styles.menuTextBox}>
                            <Text style={styles.menuTitle}>{item.title}</Text>
                            <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                        </View>
                        <Icon name="fwd" size={18} color={tokens.text.faint} />
                    </TouchableOpacity>
                ))}
            </View>

            {__DEV__ && (
                <View style={styles.devThemeCard}>
                    <Text style={styles.devThemeTitle}>DEV THEME PREVIEW ({themeName.toUpperCase()})</Text>
                    <View style={styles.devThemeChips}>
                        {([
                            { label: 'Auto', value: null },
                            { label: 'Default', value: 'default' },
                            { label: 'Spruce', value: 'spruce' },
                            { label: 'Evergreen', value: 'evergreen' },
                            { label: 'Frost', value: 'frost' },
                        ] as { label: string; value: ThemeName | null }[]).map((opt) => {
                            const active = themeOverride === opt.value;
                            return (
                                <TouchableOpacity
                                    key={opt.label}
                                    onPress={() => setThemeOverride(opt.value)}
                                    style={[styles.devThemeChip, active && styles.devThemeChipActive]}
                                >
                                    <Text style={[styles.devThemeChipText, active && styles.devThemeChipTextActive]}>
                                        {opt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            )}

            {/* ── Auth Action Buttons ── */}
            {isAuthenticated ? (
                <>
                    {/* Logout */}
                    <TouchableOpacity
                        style={[styles.logoutBtn, { borderColor: tokens.border, shadowColor: tokens.text.matte }]}
                        activeOpacity={0.7}
                        onPress={handleLogout}
                    >
                        <MaterialIcons name="logout" size={20} color={tokens.text.matte} />
                        <Text style={[styles.logoutText, { color: tokens.text.matte }]}>LOG OUT</Text>
                    </TouchableOpacity>

                    {/* Delete Account (Apple Guideline 5.1.1(v)) */}
                    <TouchableOpacity
                        style={styles.deleteAccountBtn}
                        activeOpacity={0.7}
                        onPress={handleDeleteAccount}
                    >
                        <Icon name="trash" size={15} color={tokens.status.err} />
                        <Text style={styles.deleteAccountText}>Delete Account</Text>
                    </TouchableOpacity>
                </>
            ) : (
                /* Sign In / Register CTA for Guests */
                <TouchableOpacity
                    style={[styles.loginCtaBtn, { backgroundColor: tokens.cta.primary }]}
                    activeOpacity={0.85}
                    onPress={() => {
                        setReturnUrl('/(app)/profile');
                        router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/profile' } });
                    }}
                >
                    <Ionicons name="log-in-outline" size={20} color={tokens.cta.onPrimary} />
                    <Text style={styles.loginCtaText}>SIGN IN OR REGISTER</Text>
                </TouchableOpacity>
            )}

            <BrandFooter />

            <Modal
                visible={genderModalVisible}
                transparent
                animationType="slide"
                statusBarTranslucent
                onRequestClose={() => setGenderModalVisible(false)}
            >
                <View style={styles.prefModalOverlay}>
                    <TouchableWithoutFeedback onPress={() => setGenderModalVisible(false)}>
                        <View style={StyleSheet.absoluteFillObject} />
                    </TouchableWithoutFeedback>
                    <View style={styles.prefModalSheet}>
                        <View style={styles.prefModalHandle} />
                        <View style={styles.prefModalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.prefModalTitle}>Shopping Preference</Text>
                                <Text style={styles.prefModalSubtitle}>
                                    Choose your default top navigation gender filter
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setGenderModalVisible(false)}
                                style={styles.prefModalClose}
                                accessibilityRole="button"
                                accessibilityLabel="Close shopping preference"
                            >
                                <Ionicons name="close" size={20} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <View style={{ gap: 10 }}>
                            {([
                                { key: 'male', label: 'Male', desc: 'Always default top filter to Men', icon: 'man-outline' },
                                { key: 'female', label: 'Female', desc: 'Always default top filter to Women', icon: 'woman-outline' },
                                { key: 'prefer_not_to_say', label: 'Prefer not to say', desc: 'Defaults to Women & remembers last used section', icon: 'sparkles-outline' },
                            ] as { key: GenderPreference; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[]).map((opt) => {
                                const isSelected = genderPreference === opt.key;
                                return (
                                    <TouchableOpacity
                                        key={opt.key}
                                        activeOpacity={0.8}
                                        style={[styles.prefOptionCard, isSelected && styles.prefOptionCardActive]}
                                        onPress={async () => {
                                            await setGenderPreference(opt.key);
                                            setGenderModalVisible(false);
                                            showToast({
                                                message:
                                                    opt.key === 'male'
                                                        ? 'Default filter set to Men'
                                                        : opt.key === 'female'
                                                            ? 'Default filter set to Women'
                                                            : 'Default set to Women (remembers last used)',
                                                type: 'success',
                                            });
                                        }}
                                    >
                                        <View style={[styles.prefOptionIcon, isSelected && { backgroundColor: tokens.cta.primary, borderColor: tokens.cta.primary }]}>
                                            <Icon name={opt.icon} size={18} color={isSelected ? tokens.cta.onPrimary : tokens.text.primary} />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.prefOptionTitle}>{opt.label}</Text>
                                            <Text style={styles.prefOptionDesc}>{opt.desc}</Text>
                                        </View>
                                        <Icon
                                            name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                                            size={20}
                                            color={isSelected ? tokens.cta.primary : tokens.text.faint}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
    container: {
        flex: 1,
    },
    contentContainer: {
        paddingHorizontal: 20,
    },
    // ── User Profile Card
    profileCard: {
        backgroundColor: t.surface,
        borderRadius: 24,
        padding: 20,
        borderWidth: 1.5,
        borderColor: t.border,
        shadowColor: t.text.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 14,
        elevation: 3,
        marginBottom: 4,
    },
    profileCardTop: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarContainer: {
        position: 'relative',
        marginRight: 14,
    },
    avatarInitialsBox: {
        width: 54,
        height: 54,
        borderRadius: 27,
        backgroundColor: t.brand.soft,
        borderWidth: 1.5,
        borderColor: t.brand.softLine,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: t.brand.primary,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.16,
        shadowRadius: 8,
        elevation: 2,
    },
    avatarInitialsText: {
        fontSize: 18,
        fontFamily: Typography.fontFamily.extraBold,
        color: t.brand.deep,
        letterSpacing: 0.5,
    },
    avatarImage: {
        width: 54,
        height: 54,
        borderRadius: 27,
    },
    avatarBadgeDot: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 13,
        height: 13,
        borderRadius: 7,
        backgroundColor: t.status.okBright,
        borderWidth: 2,
        borderColor: t.surface,
    },
    profileInfoBox: {
        flex: 1,
        justifyContent: 'center',
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 3,
    },
    profileName: {
        fontSize: 17,
        fontFamily: Typography.fontFamily.extraBold,
        color: t.text.matte,
        letterSpacing: -0.3,
    },
    verifiedBadge: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    detailText: {
        fontSize: 13,
        fontFamily: Typography.fontFamily.medium,
        color: t.text.muted,
        flex: 1,
    },
    profileCardFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: t.bg,
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: t.bg,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: t.border,
    },
    statusPillDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: t.brand.primary,
    },
    statusPillText: {
        fontSize: 11,
        fontFamily: Typography.fontFamily.bold,
        color: t.text.secondary,
        letterSpacing: 0.2,
    },
    memberTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: t.brand.soft,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: t.brand.softLine,
    },
    memberTagText: {
        fontSize: 10,
        fontFamily: Typography.fontFamily.extraBold,
        color: t.brand.deep,
        letterSpacing: 0.8,
    },

    // ── Menu
    menuContainer: {
        backgroundColor: t.surface,
        marginTop: 16,
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 1,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 4,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 18,
        paddingHorizontal: 20,
    },
    menuIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuTextBox: {
        flex: 1,
        marginLeft: 14,
    },
    menuTitle: {
        fontSize: 15,
        fontFamily: Typography.fontFamily.bold,
        color: t.text.primary,
    },
    menuSubtitle: {
        fontSize: 12,
        fontFamily: Typography.fontFamily.regular,
        color: t.text.faint,
        marginTop: 2,
    },
    devThemeCard: {
        backgroundColor: t.surface,
        marginTop: 16,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: t.border,
    },
    devThemeTitle: {
        fontSize: 11,
        fontFamily: Typography.fontFamily.extraBold,
        color: t.text.muted,
        letterSpacing: 0.6,
        marginBottom: 10,
    },
    devThemeChips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    devThemeChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: t.surfaceAlt,
        borderWidth: 1,
        borderColor: t.border,
    },
    devThemeChipActive: {
        backgroundColor: t.cta.primary,
        borderColor: t.cta.primary,
    },
    devThemeChipText: {
        fontSize: 11,
        fontFamily: Typography.fontFamily.bold,
        color: t.text.secondary,
    },
    devThemeChipTextActive: {
        color: t.cta.onPrimary,
    },

    // ── Logout
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: t.surface,
        marginTop: 20,
        paddingVertical: 16,
        borderRadius: 16,
        borderWidth: 1.5,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    logoutText: {
        fontSize: 14,
        fontFamily: Typography.fontFamily.bold,
        letterSpacing: 1,
    },
    floatingBackBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    headerLogo: {
        width: 150,
        height: 60,
    },
    // ── Delete Account
    deleteAccountBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 14,
        marginBottom: 8,
        paddingVertical: 10,
    },
    deleteAccountText: {
        fontSize: 13,
        fontFamily: Typography.fontFamily.medium,
        color: t.status.err,
    },
    loginCtaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 16,
        borderRadius: 16,
        marginTop: 20,
        marginBottom: 8,
        shadowColor: t.brand.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 3,
    },
    loginCtaText: {
        fontSize: 14,
        fontFamily: Typography.fontFamily.bold,
        color: t.cta.onPrimary,
        letterSpacing: 0.5,
    },
    prefModalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    prefModalSheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    },
    prefModalHandle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#CBD5E1',
        alignSelf: 'center',
        marginBottom: 14,
    },
    prefModalHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    prefModalTitle: {
        fontSize: 18,
        fontFamily: Typography.fontFamily.bold,
        color: '#0F172A',
    },
    prefModalSubtitle: {
        fontSize: 12.5,
        fontFamily: Typography.fontFamily.medium,
        color: '#64748B',
        marginTop: 2,
    },
    prefModalClose: {
        padding: 6,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
    },
    prefOptionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
    },
    prefOptionCardActive: {
        backgroundColor: '#F0F9FF',
        borderColor: '#0F172A',
    },
    prefOptionIcon: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    prefOptionTitle: {
        fontSize: 15,
        fontFamily: Typography.fontFamily.bold,
        color: '#0F172A',
    },
    prefOptionDesc: {
        fontSize: 12,
        fontFamily: Typography.fontFamily.medium,
        color: '#64748B',
        marginTop: 1,
    },
});
