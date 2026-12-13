import React, { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  StyleProp,
  StyleSheet,
  TouchableWithoutFeedback,
  View,
  ViewStyle,
} from 'react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  overlayStyle?: StyleProp<ViewStyle>;
  backdropColor?: string;
  disableDismiss?: boolean;
}

/**
 * Bottom sheet modal whose darkened backdrop fades in/out in place
 * while only the sheet content slides vertically.
 */
export default function BottomSheetModal({
  visible,
  onClose,
  children,
  overlayStyle,
  backdropColor = 'rgba(0, 0, 0, 0.5)',
  disableDismiss = false,
}: BottomSheetModalProps) {
  const [rendered, setRendered] = useState(visible);
  const reduceMotion = useReduceMotion();
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const backdropOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const sheetTranslateY = useRef(new Animated.Value(visible ? 0 : SCREEN_HEIGHT)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      if (reduceMotionRef.current) {
        backdropOpacity.setValue(1);
        sheetTranslateY.setValue(0);
        return;
      }
      backdropOpacity.setValue(0);
      sheetTranslateY.setValue(SCREEN_HEIGHT * 0.45);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (rendered) {
      if (reduceMotionRef.current) {
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(SCREEN_HEIGHT * 0.45);
        setRendered(false);
        return;
      }
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 160,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: SCREEN_HEIGHT * 0.45,
          duration: 190,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible]);

  const handleRequestClose = () => {
    if (!disableDismiss) onClose();
  };

  if (!rendered) return null;

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      accessibilityViewIsModal={true}
      onRequestClose={handleRequestClose}
    >
      <View style={[styles.overlay, overlayStyle]}>
        <TouchableWithoutFeedback onPress={handleRequestClose} accessible={false}>
          <Animated.View
            style={[
              styles.backdrop,
              { backgroundColor: backdropColor, opacity: backdropOpacity },
            ]}
          />
        </TouchableWithoutFeedback>

        <Animated.View
          accessibilityViewIsModal={true}
          style={[
            styles.sheetWrap,
            { transform: [{ translateY: sheetTranslateY }] },
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetWrap: {
    width: '100%',
  },
});
