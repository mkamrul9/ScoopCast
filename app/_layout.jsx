// Root layout for Expo Router.
// GestureHandlerRootView + SafeAreaProvider must wrap the entire navigation
// tree so that ALL child screens correctly respect top/bottom system insets
// (status bar height, home indicator, gesture nav bar).
//
// BOOT SEQUENCE:
//   1. Initialize crash reporting (Sentry) — catches crashes from frame 0
//   2. Initialize analytics (PostHog)
//   3. Initialize purchase service (RevenueCat) — syncs entitlements
//   4. Check onboarding flag — routes to /onboarding on first launch

import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { crashReporter } from '../src/services/CrashReportingService';
import { analytics } from '../src/services/AnalyticsService';
import { purchaseService } from '../src/services/PurchaseService';
import { ONBOARDING_KEY } from './onboarding';

function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const [bootDone, setBootDone] = useState(false);

  useEffect(() => {
    async function boot() {
      // 1. Crash reporting — initialize first so subsequent errors are captured
      crashReporter.init();

      // 2. Analytics
      analytics.init();

      // 3. IAP / entitlements
      await purchaseService.init();

      // 4. Onboarding check
      const onboardingDone = await AsyncStorage.getItem(ONBOARDING_KEY);
      setBootDone(true);

      if (!onboardingDone) {
        // Use setTimeout to ensure the navigation tree is mounted before routing
        setTimeout(() => router.replace('/onboarding'), 0);
      }
    }

    boot();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0A0A12' }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="onboarding"
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name="paywall"
            options={{
              headerShown: false,
              presentation: 'modal',
              gestureEnabled: true,
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default crashReporter.wrap(RootLayout);
