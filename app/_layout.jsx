// Root layout for Expo Router.
//
// The splash screen stays up until saved data is loaded, the library is
// repaired, so no half-loaded screen flashes past.

import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { FEATURES } from '../src/constants/features';
import { THEME } from '../src/constants/theme';
import { analytics } from '../src/services/AnalyticsService';
import { crashReporter } from '../src/services/CrashReportingService';
import { reconcileRecordings } from '../src/services/FileManager';
import { purchaseService } from '../src/services/PurchaseService';
import { useSessionStore } from '../src/store/useSessionStore';
import { useSettingsStore } from '../src/store/useSettingsStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

const V1_ONBOARDING_KEY = 'scoopcast_onboarding_v1';

const hydrated = (store) => new Promise((resolve) => {
    if (store.persist.hasHydrated()) resolve();
    else store.persist.onFinishHydration(() => resolve());
});

async function boot() {
    crashReporter.init();
    analytics.init();
    if (FEATURES.monetization) await purchaseService.init();
    await Promise.all([hydrated(useSessionStore), hydrated(useSettingsStore)]);

    const settings = useSettingsStore.getState();
    if (!settings.onboarded && await AsyncStorage.getItem(V1_ONBOARDING_KEY)) {
        settings.update({ onboarded: true });
    }

    const { sessions, setSessions } = useSessionStore.getState();
    try {
        setSessions(reconcileRecordings(sessions));
    } catch (error) {
        crashReporter.captureException(error, { source: 'reconcileRecordings' });
    }
}

function RootLayout() {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        boot()
            .catch((error) => crashReporter.captureException(error, { source: 'boot' }))
            .finally(() => {
                setReady(true);
                SplashScreen.hideAsync().catch(() => {});
            });
    }, []);

    if (!ready) return null;

    return (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: THEME.bg }}>
            <SafeAreaProvider>
                <StatusBar style="light" />
                <Stack
                    screenOptions={{ headerShown: false, contentStyle: { backgroundColor: THEME.bg } }}
                >
                    <Stack.Screen name="index" />
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="session/[id]" />
                    <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
                    <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
                </Stack>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}

export default crashReporter.wrap(RootLayout);
