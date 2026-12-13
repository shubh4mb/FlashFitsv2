import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Image,
  Animated,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import CustomRefreshControl from '@/components/common/CustomRefreshControl';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import logo from '@/assets/images/logo/logo.png';
import BrandFooter from '@/components/common/BrandFooter';
import { getAddresses, deleteAddress, Address } from '@/api/address';
import { useAddress } from '@/context/AddressContext';
import { useAuth } from '@/context/AuthContext';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import Loader from '@/components/common/Loader';
import { useAlert, useToast } from '@/context/AlertContext';

const AddressesScreen = () => {
  const router = useRouter();
  const { isAuthenticated, setReturnUrl } = useAuth();
  const { refreshAddresses, selectedAddress, setSelectedAddress } = useAddress();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const showAlert = useAlert();
  const showToast = useToast();
  const accentColor = tokens.cta.primary;

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  const handleScrollEndDrag = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (event.nativeEvent.contentOffset.y < -80 && !refreshing) {
      onRefresh();
    }
  };

  const fetchAddresses = useCallback(async (showSpinner = true) => {
    if (!isAuthenticated) {
      setLoading(false);
      setAddresses([]);
      return;
    }
    try {
      if (showSpinner) setLoading(true);
      const res = await getAddresses();
      setAddresses(res?.addresses || []);
    } catch (error) {
      console.log('Address fetch error:', error);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAddresses(false);
    setRefreshing(false);
  };

  useFocusEffect(
    useCallback(() => {
      fetchAddresses(addresses.length === 0);
    }, [fetchAddresses, addresses.length])
  );

  const handleDelete = (id: string) => {
    showAlert({
      title: 'Delete Address',
      message: 'Are you sure you want to delete this address?',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAddress(id);
              setAddresses(prev => prev.filter(addr => addr._id !== id));
              if (selectedAddress?._id === id) {
                await setSelectedAddress(null);
              }
              await refreshAddresses();
            } catch (error) {
              showToast({ message: 'Failed to delete address', type: 'error' });
            }
          }
        },
      ]
    });
  };

  const capitalize = (str?: string) => {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  };

  return (
    <View style={styles.safeArea}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Icon name="back" size={24} color={tokens.text.primary} />
        </TouchableOpacity>
        <Image source={logo} style={styles.headerLogo} resizeMode="contain" />
        <View style={{ width: 32 }} />
      </View>

      <PremiumRefreshWrapper
        scrollY={scrollY}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <Animated.ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
        >
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <Loader size={60} />
            <Text style={styles.loadingText}>Loading your addresses...</Text>
          </View>
        ) : addresses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Icon name="pin" size={60} color={tokens.border} />
            </View>
            <Text style={styles.emptyTitle}>
              {isAuthenticated ? 'No Addresses Saved' : 'Sign In to View Addresses'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {isAuthenticated 
                ? "You haven't saved any addresses yet. Add one to speed up your checkout!"
                : "Please sign in or create an account to view and manage your saved addresses."}
            </Text>
            {!isAuthenticated && (
              <TouchableOpacity
                style={[styles.addButton, { backgroundColor: accentColor, marginTop: 16 }]}
                onPress={() => {
                  setReturnUrl('/(app)/addresses');
                  router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/addresses' } });
                }}
              >
                <Icon name="log-in-outline" size={20} color={tokens.cta.onPrimary} />
                <Text style={styles.addButtonText}>Sign In</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          addresses.map((item) => (
            <View style={[styles.addressCard, { borderColor: tokens.border, shadowColor: tokens.shadow }]} key={item._id}>
              <View style={styles.cardHeader}>
                <View style={styles.typeWrapper}>
                  <View style={[styles.typeIconBox, { backgroundColor: tokens.brand.soft }]}>
                    <Icon
                      name={item.addressType?.toLowerCase() === 'home' ? 'home' : item.addressType?.toLowerCase() === 'work' ? 'briefcase' : 'pin'}
                      variant="filled"
                      size={18}
                      color={accentColor}
                    />
                  </View>
                  <View>
                    <Text style={styles.typeText}>{capitalize(item.addressType)}</Text>
                    {item.isDefault && (
                      <View style={[styles.defaultBadge, { backgroundColor: tokens.brand.soft }]}>
                        <Text style={[styles.defaultText, { color: tokens.brand.dark }]}>DEFAULT</Text>
                      </View>
                    )}
                  </View>
                </View>
                
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item._id)}>
                    <MaterialIcons name="delete-outline" size={22} color={tokens.status.err} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.addressLine}>
                {capitalize(item.addressLine1)}{item.addressLine2 ? `, ${capitalize(item.addressLine2)}` : ''}
              </Text>
              <Text style={styles.cityLine}>
                {`${capitalize(item.city)}, ${item.state} - `}
                <Text style={styles.pincode}>{item.pincode}</Text>
              </Text>

              <TouchableOpacity 
                style={[styles.editBtn, { borderColor: tokens.border }]}
                onPress={() => {
                  router.push({
                    pathname: '/(app)/add-address',
                    params: {
                      mode: 'edit',
                      addressData: JSON.stringify(item),
                    },
                  } as any);
                }}
              >
                <Text style={[styles.editBtnText, { color: accentColor }]}>Edit Details</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        <TouchableOpacity
          style={[styles.addButton, { backgroundColor: accentColor }]}
          onPress={() => {
            if (!isAuthenticated) {
              showAlert({
                title: 'Sign In Required',
                message: 'Please sign in or register to add delivery addresses.',
                buttons: [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign In',
                    onPress: () => {
                      setReturnUrl('/(app)/addresses');
                      router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/addresses' } });
                    },
                  },
                ]
              });
              return;
            }
            router.push({ pathname: '/(app)/select-location', params: { mode: 'add_address' } } as any);
          }}
        >
          <Icon name="plus" size={24} color={tokens.cta.onPrimary} />
          <Text style={styles.addButtonText}>Add New Address</Text>
        </TouchableOpacity>

        <BrandFooter />
      </Animated.ScrollView>
    </PremiumRefreshWrapper>
    </View>
  );
};

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: t.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 12,
      backgroundColor: t.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    backButton: {
      padding: 4,
    },
    headerLogo: {
      width: 100,
      height: 30,
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 40,
    },
    loadingContainer: {
      paddingTop: 100,
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
    },
    addressCard: {
      backgroundColor: t.surface,
      borderRadius: 22,
      padding: 20,
      borderWidth: 1.5,
      marginBottom: 16,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.08,
      shadowRadius: 15,
      elevation: 4,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    typeWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    typeIconBox: {
      width: 44,
      height: 44,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center',
    },
    typeText: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    defaultBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
      marginTop: 2,
    },
    defaultText: {
      fontSize: 9,
      fontFamily: Typography.fontFamily.extraBold,
      letterSpacing: 0.5,
    },
    actions: {
      flexDirection: 'row',
      gap: 8,
    },
    actionBtn: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: t.status.errSoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    addressLine: {
      fontSize: 15,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.secondary,
      lineHeight: 22,
    },
    cityLine: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.muted,
      marginTop: 4,
    },
    pincode: {
      fontFamily: Typography.fontFamily.bold,
    },
    editBtn: {
      marginTop: 16,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: 'center',
    },
    editBtnText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
    },
    emptyContainer: {
      paddingTop: 60,
      alignItems: 'center',
      paddingHorizontal: 40,
    },
    emptyIconCircle: {
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: t.surface,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 20,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    emptyTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      marginBottom: 8,
    },
    emptySubtitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.muted,
      textAlign: 'center',
      lineHeight: 20,
    },
    addButton: {
      marginTop: 24,
      flexDirection: 'row',
      paddingVertical: 16,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    addButtonText: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.bold,
      color: t.cta.onPrimary,
    },
  });

export default AddressesScreen;
