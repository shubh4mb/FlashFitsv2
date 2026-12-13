import ActiveOrderBanner from '@/components/common/ActiveOrderBanner';
import Icon, { SemanticIconName } from '@/components/common/Icon';
import { SantaHatIcon } from '@/components/seasonal/SeasonalArt';
import { useTheme } from '@/context/ThemeContext';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const AnimatedIconWrapper = ({
  focused,
  iconName,
  color,
  label,
  isMain,
  isSmallScreen,
  mainBg,
  mainBorder,
  shadowColor,
  showSeasonalHat,
}: {
  focused: boolean;
  iconName: SemanticIconName;
  color: string;
  label: string;
  isMain?: boolean;
  isSmallScreen?: boolean;
  mainBg: string;
  mainBorder: string;
  shadowColor: string;
  showSeasonalHat?: boolean;
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: focused ? 1.06 : 1,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  }, [focused, scaleAnim]);

  if (isMain) {
    const size = isSmallScreen ? 58 : 62;
    return (
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: mainBg,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: scaleAnim }],
          marginTop: isSmallScreen ? -20 : -24,
          borderWidth: 1.5,
          borderColor: mainBorder,
          shadowColor,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
          elevation: 5,
          overflow: 'visible',
        }}
      >
        {showSeasonalHat ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -12,
              right: -3,
              transform: [{ rotate: '16deg' }],
              zIndex: 2,
            }}
          >
            <SantaHatIcon size={28} />
          </View>
        ) : null}
        <Icon
          name={iconName}
          variant={focused ? 'filled' : 'outline'}
          size={focused ? (isSmallScreen ? 25 : 27) : (isSmallScreen ? 22 : 24)}
          color={color}
        />
        <Text
          allowFontScaling={false}
          style={{
            fontSize: focused ? (isSmallScreen ? 7.5 : 8) : (isSmallScreen ? 7 : 7.5),
            marginTop: 1,
            color,
            fontWeight: 'bold',
            textAlign: 'center',
          }}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {label}
        </Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={{
        width: 80,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: scaleAnim }],
        paddingVertical: 2,
        overflow: 'visible',
      }}
    >
      <Icon
        name={iconName}
        variant={focused ? 'filled' : 'outline'}
        size={focused ? (isSmallScreen ? 22 : 23) : (isSmallScreen ? 20 : 21)}
        color={color}
      />
      <Text
        allowFontScaling={false}
        style={{
          fontSize: isSmallScreen ? 9.5 : 10,
          marginTop: 2,
          color,
          fontWeight: focused ? '700' : '500',
          textAlign: 'center',
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Animated.View>
  );
};

function TabsContainer() {
  const { tokens, isSeasonal } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isSmallScreen = screenWidth < 360;

  // Responsive bottom padding adapting to Android gestures / 3-button and iOS home bar
  const bottomPadding = insets.bottom > 0 ? insets.bottom : (Platform.OS === 'ios' ? 14 : 10);
  const contentHeight = Platform.OS === 'ios' ? 52 : 54;
  const tabHeight = contentHeight + bottomPadding;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <Tabs
        initialRouteName="index"
        backBehavior="initialRoute"
        screenOptions={({ route }) => ({
          headerShown: false,
          animation: 'none',
          freezeOnBlur: false,
          sceneStyle: { backgroundColor: tokens.bg },
          tabBarHideOnKeyboard: true,
          tabBarShowLabel: false,
          tabBarStyle: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: tabHeight,
            backgroundColor: 'transparent',
            paddingTop: 6,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingBottom: bottomPadding,
            elevation: 8,
            shadowColor: tokens.text.primary,
            shadowOpacity: 0.08,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: -3 },
            borderTopWidth: 0,
          },
          tabBarItemStyle: {
            flex: 1,
            paddingHorizontal: 0,
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'visible',
          },
          tabBarBackground: () => (
            <View
              style={{
                flex: 1,
                backgroundColor: tokens.nav.bg,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                overflow: 'hidden',
                borderTopWidth: 1,
                borderColor: tokens.border,
              }}
            />
          ),
          tabBarActiveTintColor: tokens.nav.on,
          tabBarInactiveTintColor: tokens.nav.off,
          tabBarIcon: ({ color, focused }) => {
            let iconName: SemanticIconName = 'flash';
            let label = 'Try & Buy';

            if (route.name === 'index') {
              iconName = 'flash';
              label = 'Try & Buy';
            } else if (route.name === 'wishlist') {
              iconName = 'heart';
              label = 'Wishlist';
            } else if (route.name === 'explore') {
              iconName = 'compass';
              label = 'Explore';
            } else if (route.name === 'categories') {
              iconName = 'grid';
              label = 'Categories';
            } else if (route.name === 'stores') {
              iconName = 'store';
              label = 'Stores';
            }

            return (
              <View style={{ width: 80, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
                <AnimatedIconWrapper
                  focused={focused}
                  iconName={iconName}
                  color={color}
                  label={label}
                  isMain={route.name === 'index'}
                  isSmallScreen={isSmallScreen}
                  mainBg={tokens.nav.main}
                  mainBorder={tokens.border}
                  shadowColor={tokens.text.primary}
                  showSeasonalHat={isSeasonal && route.name === 'index'}
                />
              </View>
            );
          },
        })}
      >
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="wishlist" />
        <Tabs.Screen name="index" />
        <Tabs.Screen name="stores" />
        <Tabs.Screen name="categories" />
        <Tabs.Screen name="flashmart" options={{ href: null }} />
      </Tabs>
      <ActiveOrderBanner />
    </View>
  );
}

export default function TabLayout() {
  return <TabsContainer />;
}
