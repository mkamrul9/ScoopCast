// app/onboarding.jsx
//
// First launch: three slides, then the microphone prompt, so people know why
// it is being asked for.

import React, { useState, useRef, useCallback } from 'react';
import {
    StyleSheet, Text, View, Pressable,
    FlatList, Animated, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { THEME } from '../src/constants/theme';
import { analytics } from '../src/services/AnalyticsService';
import { crashReporter } from '../src/services/CrashReportingService';
import { useSettingsStore } from '../src/store/useSettingsStore';

const SLIDES = [
    {
        id: '1',
        icon: 'flag',
        title: 'Catch what was just said',
        subtitle: 'The good part is always over before you can react. Tap a flag and ScoopCast keeps the last 10 seconds.',
        accent: THEME.accent,
    },
    {
        id: '2',
        icon: 'cut',
        title: 'Share the moment, not the hour',
        subtitle: 'Every flag is a ready-made clip. Send one, or play them all as a highlight reel.',
        accent: THEME.primaryText,
    },
    {
        id: '3',
        icon: 'lock-closed',
        title: 'Yours, on your phone',
        subtitle: 'No account, no uploads, no time limit. Recordings stay on this device until you share them.',
        accent: THEME.success,
    },
];

// ── Slide component ────────────────────────────────────────────────────────────
const Slide = ({ item, width }) => (
    <View style={[styles.slide, { width }]}>
        <View style={[styles.iconOrb, { backgroundColor: item.accent + '18' }]}>
            <Ionicons name={item.icon} size={56} color={item.accent} />
        </View>
        <Text style={styles.slideTitle}>{item.title}</Text>
        <Text style={styles.slideSubtitle}>{item.subtitle}</Text>
    </View>
);

// ── Dot indicator ──────────────────────────────────────────────────────────────
const DotIndicator = ({ count, activeIndex }) => (
    <View style={styles.dotRow}>
        {Array.from({ length: count }).map((_, i) => (
            <View
                key={i}
                style={[
                    styles.dot,
                    i === activeIndex && styles.dotActive,
                ]}
            />
        ))}
    </View>
);

// ── Main screen ───────────────────────────────────────────────────────────────
export default function OnboardingScreen() {
    const router = useRouter();
    const { width } = useWindowDimensions();
    const flatListRef = useRef(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const buttonScale = useRef(new Animated.Value(1)).current;

    const isLast = activeIndex === SLIDES.length - 1;

    // ── Handle slide change ────────────────────────────────────────────────────
    const onViewableItemsChanged = useRef(({ viewableItems }) => {
        if (viewableItems.length > 0) {
            setActiveIndex(viewableItems[0].index);
        }
    }).current;

    // ── Next button ───────────────────────────────────────────────────────────
    const handleNext = useCallback(() => {
        if (!isLast) {
            flatListRef.current?.scrollToIndex({ index: activeIndex + 1, animated: true });
        }
    }, [activeIndex, isLast]);

    // ── Finish — request mic permission then navigate ───────────────────
    const handleStart = useCallback(async () => {
        // Animate button press
        Animated.sequence([
            Animated.timing(buttonScale, { toValue: 0.94, duration: 80, useNativeDriver: true }),
            Animated.timing(buttonScale, { toValue: 1, duration: 120, useNativeDriver: true }),
        ]).start();

        // Request mic permission now (user has seen WHY we need it)
        try {
            await requestRecordingPermissionsAsync();
        } catch (error) {
            // Studio asks again when recording starts.
            crashReporter.captureException(error, { source: 'onboarding' });
        }

        // Mark onboarding done — will not show again
        useSettingsStore.getState().update({ onboarded: true });
        analytics.onboardingCompleted();

        // Replace the onboarding screen with the main app
        router.replace('/(tabs)');
    }, [buttonScale, router]);

    return (
        <SafeAreaView style={styles.container}>
            {/* Skip link — top right */}
            <Pressable style={styles.skipButton} onPress={handleStart} hitSlop={12}>
                <Text style={styles.skipText}>Skip</Text>
            </Pressable>

            {/* Slides */}
            <FlatList
                ref={flatListRef}
                data={SLIDES}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => <Slide item={item} width={width} />}
                getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={{ viewAreaCoveragePercentThreshold: 50 }}
                style={styles.list}
            />

            {/* Bottom controls */}
            <View style={styles.footer}>
                <DotIndicator count={SLIDES.length} activeIndex={activeIndex} />

                {isLast ? (
                    // CTA button on last slide
                    <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                        <Pressable style={styles.ctaButton} onPress={handleStart}>
                            <Text style={styles.ctaText}>Start recording</Text>
                            <Ionicons name="arrow-forward" size={18} color="#FFF" style={{ marginLeft: 8 }} />
                        </Pressable>
                    </Animated.View>
                ) : (
                    // Next arrow on earlier slides
                    <Pressable style={styles.nextButton} onPress={handleNext}
                        accessibilityRole="button" accessibilityLabel="Next">
                        <Ionicons name="arrow-forward" size={22} color="#FFF" />
                    </Pressable>
                )}
            </View>
        </SafeAreaView>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: THEME.bg,
    },
    skipButton: {
        alignSelf: 'flex-end',
        paddingHorizontal: 24,
        paddingVertical: 12,
    },
    skipText: {
        color: THEME.subText,
        fontSize: 14,
        fontWeight: '600',
    },
    list: {
        flex: 1,
    },
    slide: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 40,
        paddingBottom: 40,
    },
    iconOrb: {
        width: 120,
        height: 120,
        borderRadius: 60,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 40,
    },
    slideTitle: {
        fontSize: 30,
        fontWeight: '900',
        color: THEME.text,
        textAlign: 'center',
        letterSpacing: 0.3,
        marginBottom: 16,
    },
    slideSubtitle: {
        fontSize: 16,
        color: THEME.subText,
        textAlign: 'center',
        lineHeight: 24,
    },
    footer: {
        paddingHorizontal: 32,
        paddingBottom: 48,
        alignItems: 'center',
        gap: 28,
    },
    dotRow: {
        flexDirection: 'row',
        gap: 8,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: THEME.border,
    },
    dotActive: {
        width: 24,
        backgroundColor: THEME.primary,
    },
    nextButton: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: THEME.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    ctaButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: THEME.primary,
        paddingHorizontal: 36,
        paddingVertical: 18,
        borderRadius: 100,
    },
    ctaText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
});
