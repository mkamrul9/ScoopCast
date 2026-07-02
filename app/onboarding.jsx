// app/onboarding.jsx
//
// First-launch onboarding — 3 slides that show the app's core value prop
// before asking for microphone permission. This converts 3x better than a
// cold OS permission alert because the user understands WHY we need the mic.
//
// FLOW:
//   _layout.jsx checks AsyncStorage 'onboarding_complete' on boot.
//   If missing → routes here. After tapping "Start Free" → marks complete
//   and replaces with '/(tabs)'.

import React, { useState, useRef, useCallback } from 'react';
import {
    StyleSheet, Text, View, Pressable,
    FlatList, Dimensions, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import { THEME } from '../src/constants/theme';
import { analytics } from '../src/services/AnalyticsService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const ONBOARDING_KEY = 'echoroute_onboarding_v1';

// ── Slide data ─────────────────────────────────────────────────────────────────
const SLIDES = [
    {
        id: '1',
        icon: 'mic',
        iconColor: THEME.primary,
        title: 'Studio-Grade Recording',
        subtitle: 'Capture every word, every breath, every ambient sound in crystal-clear 192kHz audio — right from your pocket.',
        accent: THEME.primary,
    },
    {
        id: '2',
        icon: 'flag',
        iconColor: THEME.accent,
        title: 'Drop Flags in Real Time',
        subtitle: 'Double-tap while recording to pin a moment. Interview answers, field observations, breaking news — never lose a beat.',
        accent: THEME.accent,
    },
    {
        id: '3',
        icon: 'sparkles',
        iconColor: '#FFD700',
        title: 'AI Transcription, Instantly',
        subtitle: 'EchoRoute Pro transcribes your recordings with Whisper-grade accuracy. Search, copy, and share your words — not just audio.',
        accent: '#FFD700',
    },
];

// ── Slide component ────────────────────────────────────────────────────────────
const Slide = ({ item }) => (
    <View style={[styles.slide, { width: SCREEN_WIDTH }]}>
        {/* Glowing icon orb */}
        <View style={[styles.iconOrb, { shadowColor: item.accent, backgroundColor: item.accent + '18' }]}>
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

    // ── "Start Free" — request mic permission then navigate ───────────────────
    const handleStart = useCallback(async () => {
        // Animate button press
        Animated.sequence([
            Animated.timing(buttonScale, { toValue: 0.94, duration: 80, useNativeDriver: true }),
            Animated.timing(buttonScale, { toValue: 1, duration: 120, useNativeDriver: true }),
        ]).start();

        // Request mic permission now (user has seen WHY we need it)
        await Audio.requestPermissionsAsync();

        // Mark onboarding done — will not show again
        await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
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
                renderItem={({ item }) => <Slide item={item} />}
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
                            <Text style={styles.ctaText}>Start Free</Text>
                            <Ionicons name="arrow-forward" size={18} color={THEME.bg} style={{ marginLeft: 8 }} />
                        </Pressable>
                    </Animated.View>
                ) : (
                    // Next arrow on earlier slides
                    <Pressable style={styles.nextButton} onPress={handleNext}>
                        <Ionicons name="arrow-forward" size={22} color={THEME.bg} />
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
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.4,
        shadowRadius: 30,
        elevation: 16,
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
        backgroundColor: '#2A2A35',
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
        shadowColor: THEME.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
        elevation: 10,
    },
    ctaButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: THEME.primary,
        paddingHorizontal: 36,
        paddingVertical: 18,
        borderRadius: 100,
        shadowColor: THEME.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 20,
        elevation: 10,
    },
    ctaText: {
        color: THEME.bg,
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
});
