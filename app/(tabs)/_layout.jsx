// app/(tabs)/_layout.jsx
// Bottom Tab Navigator definition.
//
// FIX: The tab bar was overlapping Android's home/back/recents gesture nav bar.
//
// Root cause: hardcoded `height: 60` + `paddingBottom: 10` ignores the device's
// bottom system inset (the space reserved for gesture nav or 3-button nav bar).
//
// Fix: Read the bottom inset from useSafeAreaInsets() and add it to the bar
// height dynamically. This means:
//   - Devices with gesture nav (e.g. most modern Android): inset ≈ 24–34px
//   - Devices with 3-button nav bar: inset ≈ 0 (buttons are outside the window)
//   - iPhone with home indicator: inset ≈ 34px
// The tab bar grows to accommodate whichever inset is present.

import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { THEME } from '../../src/constants/theme';

const TAB_BAR_HEIGHT = 64;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  // Ensure the tab bar floats at least 20px above the bottom, plus any system insets
  const bottomMargin = Math.max(insets.bottom, 16) + 20;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          position: 'absolute',
          bottom: bottomMargin,
          left: 20,
          right: 20,
          height: TAB_BAR_HEIGHT,
          borderRadius: 32,
          backgroundColor: THEME.surface,
          borderTopWidth: 0,
          elevation: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.5,
          shadowRadius: 20,
          paddingBottom: 0,
        },
        tabBarItemStyle: {
          height: TAB_BAR_HEIGHT,
          paddingVertical: 10,
        },
        tabBarActiveTintColor: THEME.primary,
        tabBarInactiveTintColor: THEME.subText,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Studio',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mic-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="library-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
