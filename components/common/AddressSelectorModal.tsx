import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';

import { Address } from '@/api/address';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { useAddress } from '@/context/AddressContext';
import { useAuth } from '@/context/AuthContext';
import { useAlert } from '@/context/AlertContext';

interface AddressSelectorModalProps {
  visible?: boolean;
  onClose?: () => void;
  requireAddressOnly?: boolean;
}

const AddressSelectorModal = ({ visible, onClose, requireAddressOnly = false }: AddressSelectorModalProps) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { isAuthenticated, setReturnUrl } = useAuth();
  const showAlert = useAlert();
  const accentColor = tokens.cta.primary;

  const {
    selectedAddress,
    setSelectedAddress,
    addresses,
    refreshAddresses,
    userLocation,
    locationAddress,
    isManualLocation,
    locationLoading,
    locationPermission,
    isLocationOff,
    enableLocation,
    isAddressModalVisible,
    closeAddressModal,
  } = useAddress();

  // Support both local controlled props and global AddressContext state
  const isVisible = visible !== undefined ? visible : isAddressModalVisible;
  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      closeAddressModal();
    }
  };

  const [loading, setLoading] = useState(false);
  const [enablingLocation, setEnablingLocation] = useState(false);

  useEffect(() => {
    if (isVisible) {
      loadAddresses();
    }
  }, [isVisible]);

  // Android hardware back button handler
  useEffect(() => {
    if (!isVisible || Platform.OS !== 'android') return;

    const onBackPress = () => {
      handleClose();
      return true; // Consume event to prevent navigating away or exiting app
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [isVisible]);

  const loadAddresses = async () => {
    try {
      setLoading(true);
      await refreshAddresses();
    } catch (error) {
      console.error('Failed to fetch addresses:', error);
    } finally {
      setLoading(false);
    }
  };

  const capitalize = (str?: string) => {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  };

  const handleSelectSavedAddress = async (addr: Address) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await setSelectedAddress(addr);
    handleClose();
  };

  const handleEnableLocation = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // CRITICAL: Close the modal FIRST to prevent iOS modal stacking freeze
    // On iOS, showing Alert.alert() on top of a RN <Modal> corrupts the touch responder chain
    handleClose();
    
    try {
      setEnablingLocation(true);
      
      // Small delay to let the modal dismiss animation complete on iOS
      await new Promise(resolve => setTimeout(resolve, Platform.OS === 'ios' ? 400 : 150));
      
      const result = await enableLocation();
      
      if (!result.success) {
        // Show failure message using in-app alert (safe on iOS, no modal stacking)
        if (result.failureReason === 'services-disabled') {
          showAlert({
            title: 'Location Services Disabled',
            message: Platform.OS === 'ios'
              ? "Please enable Location Services in your phone's Settings > Privacy & Security > Location Services."
              : 'Please turn on location in your device settings to detect nearby stores and available items.',
            buttons: [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Open Settings',
                onPress: () => {
                  if (Platform.OS === 'android') {
                    Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => {
                      Linking.openSettings().catch(() => {});
                    });
                  } else {
                    Linking.openSettings().catch(() => {});
                  }
                },
              },
            ],
          });
        } else if (result.failureReason === 'permission-denied') {
          showAlert({
            title: 'Location Permission Required',
            message: 'FlashFits needs location permission to show nearby partner stores and 30-minute Try at Home in your area.',
            buttons: [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Open Settings',
                onPress: () => {
                  Linking.openSettings().catch(() => {});
                },
              },
            ],
          });
        }
        // For 'error' or unknown reasons, silently fail — user can retry
      }
    } catch (err) {
      console.error('Failed to enable location:', err);
    } finally {
      setEnablingLocation(false);
    }
  };

  const handleSelectCurrentLocation = async () => {
    if (isLocationOff || locationPermission !== 'granted' || !userLocation) {
      handleEnableLocation();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await setSelectedAddress(null);
    handleClose();
  };

  const handleAddNewAddress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isAuthenticated) {
      handleClose();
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
          }
        ]
      });
      return;
    }
    handleClose();
    setTimeout(() => {
      router.push({
        pathname: '/(app)/select-location',
        params: { mode: 'add_address' }
      } as any);
    }, 300);
  };

  const handleEditAddress = (addr: Address) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    handleClose();
    setTimeout(() => {
      router.push({
        pathname: '/(app)/add-address',
        params: {
          mode: 'edit',
          addressData: JSON.stringify(addr),
        },
      } as any);
    }, 250);
  };

  const isCurrentLocationSelected = !selectedAddress && !!userLocation && !isLocationOff && !isManualLocation;
  const isManualLocationSelected = !selectedAddress && !!userLocation && isManualLocation;

  const renderAddressItem = ({ item }: { item: Address }) => {
    const isSelected = selectedAddress?._id === item._id;
    const isHome = item.addressType?.toLowerCase() === 'home';
    const isWork = item.addressType?.toLowerCase() === 'work';
    const iconName = isHome ? 'home' : isWork ? 'briefcase' : 'location';

    return (
      <TouchableOpacity
        style={[
          styles.addressCard,
          isSelected && { borderColor: accentColor, backgroundColor: accentColor + '0D' },
        ]}
        activeOpacity={0.7}
        onPress={() => handleSelectSavedAddress(item)}
      >
        <View style={[styles.iconBox, { backgroundColor: accentColor + '15' }]}>
          <Icon name={iconName} size={20} color={accentColor} />
        </View>
        <View style={styles.addressInfo}>
          <View style={styles.addressTypeBadgeRow}>
            <Text style={styles.addressType}>{capitalize(item.addressType || 'Address')}</Text>
            {item.isDefault && (
              <View style={[styles.defaultBadge, { backgroundColor: accentColor + '15' }]}>
                <Text style={[styles.defaultBadgeText, { color: accentColor }]}>DEFAULT</Text>
              </View>
            )}
          </View>
          {item.name ? <Text style={styles.contactDetails}>{item.name} • {item.phone}</Text> : null}
          <Text style={styles.addressLine} numberOfLines={1}>
            {item.addressLine1}
            {item.addressLine2 ? `, ${item.addressLine2}` : ''}
          </Text>
          <Text style={styles.cityLine} numberOfLines={1}>
            {[item.area, item.city, item.state, item.pincode].filter(Boolean).join(', ')}
          </Text>
        </View>
        <View style={styles.cardRightActions}>
          <TouchableOpacity
            style={[styles.editAddressBtn, { borderColor: tokens.border }]}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={(e) => {
              e.stopPropagation?.();
              handleEditAddress(item);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.addressType || 'saved'} address`}
          >
            <Feather name="edit-2" size={12} color={tokens.text.secondary} />
            <Text style={styles.editAddressText}>Edit</Text>
          </TouchableOpacity>
          <View style={[styles.selectionCircle, isSelected && { borderColor: accentColor }]}>
            {isSelected && <View style={[styles.selectionDot, { backgroundColor: accentColor }]} />}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!isVisible) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(180)}
      style={styles.overlay}
    >
      <TouchableOpacity
        style={StyleSheet.absoluteFillObject}
        activeOpacity={1}
        onPress={handleClose}
      />
      <Animated.View
        entering={SlideInDown.duration(280)}
        exiting={SlideOutDown.duration(220)}
        style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}
        onStartShouldSetResponder={() => true}
      >
        {/* Handle Bar */}
        <View style={styles.handleBar} />

          {/* Modal Header */}
          {isLocationOff && !requireAddressOnly ? (
            <View style={styles.heroOffWrapper}>
              <TouchableOpacity
                style={styles.closeBtnAbsolute}
                onPress={handleClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={tokens.text.muted} />
              </TouchableOpacity>
              <View style={[styles.heroOffIconCircle, { backgroundColor: accentColor + '18' }]}>
                <Icon name="pin" variant="filled" size={36} color={accentColor} />
              </View>
              <Text style={styles.heroOffTitle}>Your device location is off</Text>
              <Text style={styles.heroOffSubtitle}>
                Enabling location helps us reach you quickly with accurate delivery
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.headerTitle}>
                    {requireAddressOnly ? 'Select Delivery Address' : 'Select Delivery Location'}
                  </Text>
                  <Text style={styles.headerSubtitle}>
                    {requireAddressOnly
                      ? 'Choose a saved address for delivery'
                      : 'Choose your delivery location'}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Icon name="close" size={24} color={tokens.text.muted} />
                </TouchableOpacity>
              </View>

              {/* ── Why we need location message ── */}
              <View style={styles.rationaleCard}>
                <Icon name="info" size={16} color={tokens.text.muted} style={{ marginRight: 8, marginTop: 1 }} />
                <Text style={styles.rationaleText}>
                  We use your location to show available fashion items and deliver within 30 minutes in your area.
                </Text>
              </View>
            </>
          )}

              {/* ── Option 1: Current Location Card with Enable Button (Only when not address-only) ── */}
              {!requireAddressOnly && (
                <TouchableOpacity
                  style={[
                    styles.currentLocationCard,
                    isCurrentLocationSelected && { borderColor: accentColor, backgroundColor: accentColor + '0D' },
                    isLocationOff && styles.currentLocationCardOff,
                  ]}
                  activeOpacity={0.8}
                  onPress={handleSelectCurrentLocation}
                >
                  <View style={styles.currentLocationContent}>
                    <View style={[
                      styles.currentLocationIconBox, 
                      { backgroundColor: isLocationOff ? tokens.status.errSoft : accentColor + '15' }
                    ]}>
                      <Icon
                        name={isLocationOff ? 'location-outline' : 'navigate'}
                        variant={isLocationOff ? 'outline' : 'filled'}
                        size={20}
                        color={isLocationOff ? tokens.status.err : accentColor}
                      />
                    </View>
                    <View style={styles.currentLocationTextWrapper}>
                      <Text style={[styles.currentLocationTitle, { color: accentColor }]}>
                        Use my current location
                      </Text>
                      <Text style={styles.currentLocationDesc} numberOfLines={1}>
                        {locationLoading || enablingLocation
                          ? 'Detecting your location...'
                          : isLocationOff
                            ? 'Location is turned off on your device'
                            : locationPermission !== 'granted'
                              ? 'Tap Enable to allow location access'
                              : locationAddress || 'Current device location'}
                      </Text>
                    </View>
                  </View>

                  {/* Enable Button if location is off / not granted */}
                  {(isLocationOff || locationPermission !== 'granted' || !userLocation) ? (
                    <TouchableOpacity
                      style={[styles.enableButton, { backgroundColor: accentColor }]}
                      activeOpacity={0.8}
                      onPress={handleEnableLocation}
                      disabled={enablingLocation || locationLoading}
                    >
                      {enablingLocation || locationLoading ? (
                        <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
                      ) : (
                        <>
                          <Icon name="flash" size={14} color={tokens.cta.onPrimary} style={{ marginRight: 4 }} />
                          <Text style={styles.enableButtonText}>Enable</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.selectionCircle, isCurrentLocationSelected && { borderColor: accentColor }]}>
                      {isCurrentLocationSelected && <View style={[styles.selectionDot, { backgroundColor: accentColor }]} />}
                    </View>
                  )}
                </TouchableOpacity>
              )}

              {/* ── Option 1B: Select / Enter Location on Map (Manual entry for everyone) ── */}
              {!requireAddressOnly && (
                <TouchableOpacity
                  style={[
                    styles.currentLocationCard,
                    isManualLocationSelected && { borderColor: accentColor, backgroundColor: accentColor + '0D' },
                    { marginTop: 10 }
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    handleClose();
                    setTimeout(() => {
                      router.push({
                        pathname: '/(app)/select-location',
                        params: { mode: 'delivery_location' }
                      } as any);
                    }, 250);
                  }}
                >
                  <View style={styles.currentLocationContent}>
                    <View style={[
                      styles.currentLocationIconBox, 
                      { backgroundColor: isManualLocationSelected ? accentColor + '15' : tokens.surfaceAlt }
                    ]}>
                      <Icon
                        name="map-outline"
                        size={20}
                        color={isManualLocationSelected ? accentColor : tokens.text.primary}
                      />
                    </View>
                    <View style={styles.currentLocationTextWrapper}>
                      <Text style={[styles.currentLocationTitle, isManualLocationSelected ? { color: accentColor } : { color: tokens.text.primary }]}>
                        {isManualLocationSelected ? 'Manual Delivery Location' : 'Search your Location'}
                      </Text>
                      <Text style={styles.currentLocationDesc} numberOfLines={1}>
                        {isManualLocationSelected && locationAddress
                          ? locationAddress
                          : 'Search area or pinpoint on map'}
                      </Text>
                    </View>
                  </View>

                  {isManualLocationSelected ? (
                    <View style={[styles.selectionCircle, { borderColor: accentColor }]}>
                      <View style={[styles.selectionDot, { backgroundColor: accentColor }]} />
                    </View>
                  ) : (
                    <Icon name="fwd" size={18} color={tokens.text.faint} />
                  )}
                </TouchableOpacity>
              )}

              {/* ── Option 2: Saved Addresses or Guest Login Prompt ── */}
              <View style={styles.listContainer}>
                <View style={styles.listHeader}>
                  <Text style={styles.sectionTitle}>
                    Select your address {isAuthenticated && addresses.length > 0 ? `(${addresses.length})` : ''}
                  </Text>
                </View>

                {!isAuthenticated ? (
                  <View style={{ gap: 8 }}>
                    <View style={styles.guestLoginCard}>
                      <View style={styles.guestLoginContent}>
                        <View style={[styles.guestLoginIconBox, { backgroundColor: accentColor + '15' }]}>
                          <Icon name="bookmark-outline" size={20} color={accentColor} />
                        </View>
                        <View style={styles.guestLoginTextWrapper}>
                          <Text style={styles.guestLoginTitle}>Access Your Saved Places</Text>
                          <Text style={styles.guestLoginSubtitle}>Login to get saved address</Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.guestLoginBtn, { backgroundColor: accentColor }]}
                          activeOpacity={0.8}
                          onPress={() => {
                            handleClose();
                            setReturnUrl('/(app)/addresses');
                            router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/addresses' } });
                          }}
                        >
                          <Text style={styles.guestLoginBtnText}>Login</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.guestLoginCard}>
                      <View style={styles.guestLoginContent}>
                        <View style={[styles.guestLoginIconBox, { backgroundColor: tokens.status.okSoft }]}>
                          <Icon name="add-circle-outline" size={20} color={tokens.status.ok} />
                        </View>
                        <View style={styles.guestLoginTextWrapper}>
                          <Text style={styles.guestLoginTitle}>Add New Address</Text>
                          <Text style={styles.guestLoginSubtitle}>Login to add address</Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.guestLoginBtn, { backgroundColor: tokens.cta.primary }]}
                          activeOpacity={0.8}
                          onPress={() => {
                            handleClose();
                            setReturnUrl('/(app)/addresses');
                            router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/addresses' } });
                          }}
                        >
                          <Text style={styles.guestLoginBtnText}>Login</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ) : loading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="small" color={accentColor} />
                    <Text style={styles.loadingText}>Fetching your addresses...</Text>
                  </View>
                ) : addresses.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Icon name="home-outline" size={28} color={tokens.borderStrong} />
                    <Text style={styles.emptyText}>No saved addresses found</Text>
                    <Text style={styles.emptySubText}>Add an address below to receive fast delivery</Text>
                  </View>
                ) : (
                  <FlatList
                    data={addresses}
                    keyExtractor={(item) => item._id}
                    renderItem={renderAddressItem}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.flatListContent}
                    style={styles.flatList}
                  />
                )}
              </View>

              {/* ── Bottom Action Buttons ── */}
              {!isAuthenticated ? (
                <TouchableOpacity
                  style={styles.browseProductsBtn}
                  activeOpacity={0.85}
                  onPress={handleClose}
                >
                  <Icon name="compass" size={18} color={tokens.text.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.browseProductsBtnText}>Browse Products</Text>
                </TouchableOpacity>
              ) : addresses.length === 0 ? (
                <View style={styles.splitBtnRow}>
                  <TouchableOpacity
                    style={[styles.splitAddBtn, { backgroundColor: accentColor }]}
                    activeOpacity={0.85}
                    onPress={handleAddNewAddress}
                  >
                    <Icon name="add-circle-outline" size={18} color={tokens.cta.onPrimary} style={{ marginRight: 6 }} />
                    <Text style={styles.addButtonText}>Add Address</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.splitBrowseBtn}
                    activeOpacity={0.85}
                    onPress={handleClose}
                  >
                    <Icon name="compass" size={18} color={tokens.text.primary} style={{ marginRight: 4 }} />
                    <Text style={styles.browseProductsBtnText}>Browse</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.stackedBtnContainer}>
                  <TouchableOpacity
                    style={[styles.addButton, { backgroundColor: accentColor }]}
                    activeOpacity={0.85}
                    onPress={handleAddNewAddress}
                  >
                    <Icon name="add-circle-outline" size={20} color={tokens.cta.onPrimary} />
                    <Text style={styles.addButtonText}>Add a new address</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.browseProductsBtn}
                    activeOpacity={0.85}
                    onPress={handleClose}
                  >
                    <Icon name="compass" size={18} color={tokens.text.primary} style={{ marginRight: 6 }} />
                    <Text style={styles.browseProductsBtnText}>Browse Products</Text>
                  </TouchableOpacity>
                </View>
              )}
      </Animated.View>
    </Animated.View>
  );
};

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 9999,
      elevation: 9999,
      backgroundColor: t.overlay,
      justifyContent: 'flex-end',
    },
    bottomSheet: {
      backgroundColor: t.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
      maxHeight: '85%',
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.12,
          shadowRadius: 12,
        },
        android: {
          elevation: 12,
        },
      }),
    },
    handleBar: {
      width: 44,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: t.border,
      alignSelf: 'center',
      marginBottom: 16,
    },
    heroOffWrapper: {
      alignItems: 'center',
      marginBottom: 16,
      position: 'relative',
      paddingTop: 4,
      paddingHorizontal: 10,
    },
    closeBtnAbsolute: {
      position: 'absolute',
      right: 0,
      top: -4,
      zIndex: 10,
      padding: 6,
    },
    heroOffIconCircle: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    heroOffTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      textAlign: 'center',
      marginBottom: 4,
    },
    heroOffSubtitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      textAlign: 'center',
      paddingHorizontal: 12,
      lineHeight: 17,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    headerTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      letterSpacing: -0.3,
    },
    headerSubtitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 2,
    },
    currentLocationCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 14,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: t.border,
      backgroundColor: t.surface,
      marginBottom: 18,
    },
    currentLocationCardOff: {
      borderColor: t.status.errSoft,
      backgroundColor: t.surfaceAlt,
    },
    currentLocationContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 10,
    },
    currentLocationIconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currentLocationTextWrapper: {
      marginLeft: 12,
      flex: 1,
    },
    currentLocationTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      marginBottom: 2,
    },
    currentLocationDesc: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
    },
    enableButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 12,
    },
    enableButtonText: {
      color: t.cta.onPrimary,
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.2,
    },
    listContainer: {
      maxHeight: 280,
    },
    listHeader: {
      marginBottom: 10,
    },
    sectionTitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.faint,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    loadingContainer: {
      padding: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingText: {
      marginTop: 10,
      fontSize: 13,
      color: t.text.muted,
      fontFamily: Typography.fontFamily.medium,
    },
    emptyContainer: {
      padding: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceAlt,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.border,
    },
    emptyText: {
      marginTop: 6,
      fontSize: 14,
      color: t.text.muted,
      fontFamily: Typography.fontFamily.bold,
    },
    emptySubText: {
      marginTop: 2,
      fontSize: 12,
      color: t.text.faint,
      fontFamily: Typography.fontFamily.regular,
    },
    flatList: {
      marginBottom: 8,
    },
    flatListContent: {
      gap: 10,
      paddingBottom: 4,
    },
    addressCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: t.border,
      backgroundColor: t.surfaceAlt,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addressInfo: {
      flex: 1,
      marginLeft: 12,
    },
    addressTypeBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 2,
    },
    addressType: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    defaultBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    defaultBadgeText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.5,
    },
    contactDetails: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginBottom: 2,
    },
    addressLine: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.secondary,
      marginBottom: 2,
    },
    cityLine: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.faint,
    },
    cardRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginLeft: 8,
    },
    editAddressBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 9,
      borderWidth: 1,
      backgroundColor: t.surface,
    },
    editAddressText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.secondary,
    },
    selectionCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: t.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectionDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 15,
      borderRadius: 16,
      marginTop: 10,
    },
    addButtonText: {
      color: t.cta.onPrimary,
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      marginLeft: 8,
      letterSpacing: 0.3,
    },

    /* ── Guest Login Card ── */
    guestLoginCard: {
      backgroundColor: t.surfaceAlt,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.border,
      padding: 14,
      marginTop: 2,
      marginBottom: 6,
    },
    guestLoginContent: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    guestLoginIconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    guestLoginTextWrapper: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    guestLoginTitle: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    guestLoginSubtitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 2,
    },
    guestLoginBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    guestLoginBtnText: {
      color: t.cta.onPrimary,
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
    },

    /* ── Action Buttons ── */
    browseProductsBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
      marginTop: 8,
    },
    browseProductsBtnText: {
      color: t.text.primary,
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.2,
    },
    splitBtnRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 10,
    },
    splitAddBtn: {
      flex: 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 16,
    },
    splitBrowseBtn: {
      flex: 1.2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
    },
    stackedBtnContainer: {
      width: '100%',
    },
    rationaleCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      marginBottom: 12,
    },
    rationaleText: {
      flex: 1,
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      lineHeight: 16,
    },
  });

export default AddressSelectorModal;
