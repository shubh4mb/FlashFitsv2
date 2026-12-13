import React, { forwardRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList } from 'react-native';
import { Modalize } from 'react-native-modalize';
import { router } from 'expo-router';
import { useAddress } from '../../context/AddressContext';
import { Address } from '../../api/address';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { ThemeTokens } from '@/constants/themes';
import Icon from '@/components/common/Icon';

interface AddressSelectionModalProps {
    onDismiss?: () => void;
}

const capitalize = (str?: string) => {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
};

const AddressSelectionModal = forwardRef(function AddressSelectionModal(props: AddressSelectionModalProps, ref: any) {
    const { addresses, selectedAddress, setSelectedAddress } = useAddress();
    const { tokens } = useTheme();
    const styles = useThemedStyles(createStyles);
    const { onDismiss } = props;

    const handleAddNewAddress = () => {
        ref.current?.close();
        router.push({ pathname: '/(app)/select-location', params: { mode: 'add_address' } } as any);
    };

    const renderAddressItem = ({ item }: { item: Address }) => {
        const isSelected = selectedAddress?._id === item._id;

        return (
            <TouchableOpacity
                style={[styles.addressItem, isSelected && styles.selectedItem]}
                onPress={() => {
                    setSelectedAddress(item);
                    ref.current?.close();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${capitalize(item.addressType)} address: ${capitalize(item.addressLine1)}, ${capitalize(item.area)}, ${capitalize(item.city)}`}
                accessibilityState={{ selected: isSelected }}
            >
                <View style={styles.iconContainer}>
                    <Icon
                        name={item.addressType === 'Home' ? 'home-outline' : item.addressType === 'Work' ? 'briefcase-outline' : 'location-outline'}
                        size={24}
                        color={isSelected ? tokens.text.primary : tokens.text.muted}
                    />
                </View>
                <View style={styles.textContainer}>
                    <Text style={[styles.addressType, isSelected && styles.selectedText]}>{capitalize(item.addressType)}</Text>
                    <Text style={styles.addressLine} numberOfLines={1}>{capitalize(item.addressLine1)}</Text>
                    <Text style={styles.areaCity}>{capitalize(item.area)}, {capitalize(item.city)}</Text>
                </View>
                {isSelected && (
                    <Icon name="checkmark-circle" size={24} color={tokens.cta.primary} />
                )}
            </TouchableOpacity>
        );
    };

    return (
        <Modalize
            ref={ref}
            adjustToContentHeight
            handlePosition="inside"
            modalStyle={styles.modal}
            closeOnOverlayTap={true}
            panGestureEnabled={true}
            onClosed={onDismiss}
            HeaderComponent={
                <View style={styles.header}>
                    <Text style={styles.headerTitle} accessibilityRole="header">Select Delivery Address</Text>
                </View>
            }
            FooterComponent={
                <TouchableOpacity
                    style={styles.addAddressButton}
                    onPress={handleAddNewAddress}
                    accessibilityRole="button"
                    accessibilityLabel="Add New Address"
                >
                    <Icon name="plus" size={24} color={tokens.text.primary} />
                    <Text style={styles.addAddressText}>Add New Address</Text>
                </TouchableOpacity>
            }
        >
            <View style={styles.container}>
                <TouchableOpacity
                    style={styles.currentLocationButton}
                    accessibilityRole="button"
                    accessibilityLabel="Use Current Location"
                    accessibilityHint="Enable location to find your address"
                >
                    <Icon name="navigate" size={24} color={tokens.text.primary} />
                    <View style={styles.currentLocationTextContainer}>
                        <Text style={styles.currentLocationTitle}>Use Current Location</Text>
                        <Text style={styles.currentLocationSubtitle}>Enable location to find your address</Text>
                    </View>
                </TouchableOpacity>

                <View style={styles.divider} />

                <Text style={styles.sectionTitle}>SAVED ADDRESSES</Text>

                <FlatList
                    data={addresses}
                    renderItem={renderAddressItem}
                    keyExtractor={(item) => item._id}
                    scrollEnabled={false}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyText}>No saved addresses found</Text>
                        </View>
                    }
                />
            </View>
        </Modalize>
    );
});

const createStyles = (t: ThemeTokens) =>
    StyleSheet.create({
        modal: {
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: t.surface,
        },
        header: {
            padding: 20,
            borderBottomWidth: 1,
            borderBottomColor: t.border,
        },
        headerTitle: {
            fontSize: 18,
            fontWeight: 'bold',
            color: t.text.primary,
            textAlign: 'center',
        },
        container: {
            padding: 20,
        },
        currentLocationButton: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 12,
        },
        currentLocationTextContainer: {
            marginLeft: 16,
        },
        currentLocationTitle: {
            fontSize: 16,
            fontWeight: '600',
            color: t.text.primary,
        },
        currentLocationSubtitle: {
            fontSize: 14,
            color: t.text.muted,
        },
        divider: {
            height: 1,
            backgroundColor: t.border,
            marginVertical: 20,
        },
        sectionTitle: {
            fontSize: 12,
            fontWeight: 'bold',
            color: t.text.muted,
            letterSpacing: 1,
            marginBottom: 16,
        },
        addressItem: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 16,
            paddingHorizontal: 12,
            borderRadius: 12,
            marginBottom: 8,
        },
        selectedItem: {
            backgroundColor: t.surfaceAlt,
        },
        iconContainer: {
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: t.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
        },
        textContainer: {
            flex: 1,
            marginLeft: 16,
        },
        addressType: {
            fontSize: 14,
            fontWeight: 'bold',
            color: t.text.muted,
            marginBottom: 2,
        },
        selectedText: {
            color: t.text.primary,
        },
        addressLine: {
            fontSize: 15,
            color: t.text.primary,
            fontWeight: '500',
        },
        areaCity: {
            fontSize: 13,
            color: t.text.muted,
        },
        addAddressButton: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            borderTopWidth: 1,
            borderTopColor: t.border,
        },
        addAddressText: {
            marginLeft: 8,
            fontSize: 16,
            fontWeight: '600',
            color: t.text.primary,
        },
        emptyContainer: {
            padding: 20,
            alignItems: 'center',
        },
        emptyText: {
            color: t.text.muted,
            fontSize: 14,
        },
    });

export default AddressSelectionModal;
