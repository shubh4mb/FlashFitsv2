import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, Dimensions, StyleSheet, Pressable } from 'react-native';
import Animated, { 
  FadeIn, 
  FadeOut, 
  SlideInDown,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAlertInternal } from '@/context/AlertContext';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon, { IconName } from '@/components/common/Icon';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const GlobalAlert: React.FC = () => {
  const { alertState, toastState, hideAlert, hideToast } = useAlertInternal();
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  // Toast auto-hide
  useEffect(() => {
    if (toastState.visible) {
      Haptics.notificationAsync(
        toastState.options?.type === 'error' 
          ? Haptics.NotificationFeedbackType.Error 
          : toastState.options?.type === 'success'
            ? Haptics.NotificationFeedbackType.Success
            : Haptics.NotificationFeedbackType.Warning
      );
      
      const timer = setTimeout(() => {
        hideToast();
      }, toastState.options?.duration || 2800);
      return () => clearTimeout(timer);
    }
  }, [toastState.visible, toastState.options?.duration, hideToast]);

  // Alert Haptics
  useEffect(() => {
    if (alertState.visible) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [alertState.visible]);

  const renderToast = () => {
    if (!toastState.visible || !toastState.options) return null;

    const { title, message, type = 'info', action } = toastState.options;
    
    let iconName: IconName = 'info';
    let iconColor = tokens.brand.dark;
    
    if (type === 'success') {
      iconName = 'checkmark-circle';
      iconColor = tokens.status.okBright;
    } else if (type === 'error') {
      iconName = 'alert';
      iconColor = tokens.status.err;
    } else if (type === 'warning') {
      iconName = 'warning';
      iconColor = tokens.status.warn;
    }

    const topPosition = (insets.top || 36) + 8;

    return (
      <Animated.View 
        entering={FadeIn.duration(180)}
        exiting={FadeOut.duration(180)}
        style={[styles.toastWrapper, { top: topPosition }]}
      >
        <TouchableOpacity 
          activeOpacity={0.9} 
          onPress={hideToast}
          style={styles.toastCard}
        >
          <View style={[styles.toastAccentBar, { backgroundColor: iconColor }]} />
          
          <Icon name={iconName} variant="filled" size={18} color={iconColor} style={styles.toastIcon} />
          
          <View style={styles.toastTextContainer}>
            {title ? <Text style={styles.toastTitle}>{title}</Text> : null}
            <Text style={styles.toastMessage} numberOfLines={2}>{message}</Text>
          </View>

          {action ? (
            <TouchableOpacity 
              onPress={() => {
                hideToast();
                action.onPress();
              }}
              style={styles.toastActionBtn}
            >
              <Text style={[styles.toastActionText, { color: iconColor }]}>{action.label}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={hideToast} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={16} color={tokens.text.muted} />
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderAlert = () => {
    if (!alertState.visible || !alertState.options) return null;

    const { title, message, buttons, type = 'info' } = alertState.options;

    return (
      <Animated.View 
        entering={FadeIn}
        exiting={FadeOut}
        style={styles.alertOverlay}
      >
        <Pressable style={styles.alertBackdrop} onPress={hideAlert} />
        <Animated.View 
          entering={SCREEN_HEIGHT > 800 ? SlideInDown.springify() : FadeIn}
          exiting={FadeOut}
          style={styles.alertContainer}
        >
          <BlurView intensity={100} tint="light" style={styles.alertBlur}>
            <View style={styles.alertContent}>
              {title && <Text style={styles.alertTitle}>{title}</Text>}
              <Text style={styles.alertMessage}>{message}</Text>
              
              <View style={styles.buttonContainer}>
                {buttons && buttons.length > 0 ? (
                  buttons.map((button, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.button,
                        index > 0 && styles.buttonBorder,
                        button.style === 'destructive' && styles.destructiveButton,
                        button.style === 'outlined' && styles.outlinedButton
                      ]}
                      onPress={() => {
                        hideAlert();
                        button.onPress?.();
                      }}
                    >
                      <Text style={[
                        styles.buttonText,
                        button.style === 'destructive' && styles.destructiveText,
                        button.style === 'cancel' && styles.cancelText,
                        button.style === 'outlined' && styles.outlinedText
                      ]}>
                        {button.text}
                      </Text>
                    </TouchableOpacity>
                  ))
                ) : (
                  <TouchableOpacity
                    style={styles.button}
                    onPress={hideAlert}
                  >
                    <Text style={styles.buttonText}>OK</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </BlurView>
        </Animated.View>
      </Animated.View>
    );
  };

  return (
    <>
      {renderToast()}
      {renderAlert()}
    </>
  );
};

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    toastWrapper: {
      position: 'absolute',
      left: 16,
      right: 16,
      zIndex: 9999,
      alignItems: 'center',
    },
    toastCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.text.matte,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      width: '100%',
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 6,
      borderWidth: 1,
      borderColor: t.borderStrong,
      overflow: 'hidden',
    },
    toastAccentBar: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 3.5,
    },
    toastIcon: {
      marginLeft: 4,
      marginRight: 10,
    },
    toastTextContainer: {
      flex: 1,
      marginRight: 8,
    },
    toastTitle: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.faint,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 2,
    },
    toastMessage: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.inverse,
      lineHeight: 18,
    },
    toastActionBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
      backgroundColor: t.borderStrong,
    },
    toastActionText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
    },
    alertOverlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 10000,
      justifyContent: 'center',
      alignItems: 'center',
    },
    alertBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: t.overlay,
    },
    alertContainer: {
      width: SCREEN_WIDTH * 0.85,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: t.surface,
    },
    alertBlur: {
      padding: 24,
    },
    alertContent: {
      alignItems: 'center',
    },
    alertTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      marginBottom: 8,
      textAlign: 'center',
    },
    alertMessage: {
      fontSize: 15,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.secondary,
      textAlign: 'center',
      lineHeight: 22,
      marginBottom: 24,
    },
    buttonContainer: {
      width: '100%',
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      marginTop: 8,
    },
    button: {
      flex: 1,
      paddingVertical: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonBorder: {
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: t.border,
    },
    buttonText: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.cta.primary,
    },
    destructiveButton: {
      // Optional: add background or specific style for destructive
    },
    destructiveText: {
      color: t.status.err,
    },
    cancelText: {
      color: t.text.muted,
      fontFamily: Typography.fontFamily.medium,
    },
    outlinedButton: {
      borderWidth: 1,
      borderColor: t.cta.primary,
      borderRadius: 8,
      marginHorizontal: 16,
      marginVertical: 12,
      paddingVertical: 12,
      flex: undefined,
      width: '90%',
      alignSelf: 'center',
    },
    outlinedText: {
      color: t.cta.primary,
      fontFamily: Typography.fontFamily.semiBold,
    },
  });

export default GlobalAlert;
