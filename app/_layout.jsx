
// Root layout for Expo Router.
// This is the top of the navigation tree. All routes are children of this Stack.
// The GestureHandlerRootView lives HERE (replacing App.js) so it wraps the entire
// navigation tree, including the tab bar — which is required by react-native-gesture-handler.

import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0F0F13' }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        {/* Route directly into our Tabs group — no extra stack chrome needed */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
