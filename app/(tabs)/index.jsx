// app/(tabs)/index.jsx  →  Tab 1: Studio
//
// ScoopCast recording console — fully rebranded with the new purple theme.
// Shows "X sessions remaining" for free users so they always know their limit.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet, Text, View, Pressable, Animated, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAudioRecorder } from '../../src/hooks/useAudioRecorder';
import { audioSessionManager } from '../../src/services/AudioSessionService';
import { SkiaWaveform } from '../../src/components/SkiaWaveform';
import { MarkerTimeline } from '../../src/components/MarkerTimeline';
import { makeAudioPermanent } from '../../src/services/FileManager';
import { THEME } from '../../src/constants/theme';
import { useSessionStore } from '../../src/store/useSessionStore';
import { Toast } from '../../src/components/Toast';
import { useFeatureGate } from '../../src/hooks/useFeatureGate';
import { analytics } from '../../src/services/AnalyticsService';
import { FREE_LIMITS } from '../../src/store/useEntitlementStore';
import { useEntitlementStore } from '../../src/store/useEntitlementStore';

// ─────────────────────────────────────────────────────────────────────────────
// Studio Screen
// ─────────────────────────────────────────────────────────────────────────────
const StudioScreen = () => {
    const {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording,
    } = useAudioRecorder();

    const addSession = useSessionStore((state) => state.addSession);
    const sessionCount = useSessionStore((state) => state.sessions.length);
    const isPro = useEntitlementStore((state) => state.isPro);

    const { allowed: canSaveSession, showPaywall } = useFeatureGate('sessions');
    const { allowed: canAddMarker, remaining: markersRemaining, showPaywall: showMarkerPaywall } = useFeatureGate('markers', { markerCount: markers.length });

    const [markers, setMarkers] = useState([]);
    const [toastVisible, setToastVisible] = useState(false);
    const [toastMessage, setToastMessage] = useState('Scoop saved to Library ✓');

    // Pulse animation for the recording ring
    const pulseAnim = useMemo(() => new Animated.Value(1), []);
    useEffect(() => {
        if (isRecording) {
            const loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.18, duration: 900, useNativeDriver: true }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
                ])
            );
            loop.start();
            return () => loop.stop();
        } else {
            pulseAnim.setValue(1);
        }
    }, [isRecording, pulseAnim]);

    // Initialize audio hardware on mount
    useEffect(() => {
        async function initHardware() {
            await audioSessionManager.configureAudioHardware();
        }
        initHardware();
    }, []);

    const formatTime = useCallback((millis) => {
        const totalSeconds = Math.floor(millis / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    }, []);

    const handleStart = useCallback(async () => {
        setMarkers([]);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        analytics.recordingStarted();
        const result = await startRecording();
        if (result?.permissionDenied) {
            Alert.alert(
                'Microphone Access Required',
                'ScoopCast needs microphone access to record. Please enable it in Settings.',
                [
                    { text: 'Not Now', style: 'cancel' },
                    { text: 'Open Settings', onPress: () => Linking.openSettings() },
                ]
            );
        }
    }, [startRecording]);

    const addMarker = useCallback(() => {
        if (isRecording) {
            if (!canAddMarker) {
                // Free marker limit reached — show the paywall
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                showMarkerPaywall();
                return;
            }
            const newMarkers = [
                { id: Date.now().toString(), time: durationMillis, label: 'Highlight Flag' },
                ...markers,
            ];
            setMarkers(newMarkers);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            analytics.markerAdded({ durationMs: durationMillis });
            // Warn when only 1 marker slot remains on the free plan
            if (markersRemaining === 1) {
                setToastMessage('1 flag left on free plan');
                setToastVisible(true);
            }
        }
    }, [isRecording, durationMillis, canAddMarker, showMarkerPaywall, markersRemaining, markers]);

    const doubleTapGesture = useMemo(() =>
        Gesture.Tap()
            .numberOfTaps(2)
            .runOnJS(true)
            .onEnd(() => { addMarker(); }),
        [addMarker]
    );

    const handleStop = useCallback(async () => {
        const sessionData = await stopRecording();
        if (sessionData) {
            analytics.recordingStopped({ durationMs: sessionData.duration, markerCount: markers.length });

            if (!canSaveSession) {
                showPaywall();
                setMarkers([]);
                return;
            }

            const sessionId = Date.now().toString();
            const safeUri = await makeAudioPermanent(sessionData.uri, sessionId);

            const newSessionRecord = {
                id: sessionId,
                uri: safeUri,
                duration: sessionData.duration,
                markers: [...markers],
                date: new Date().toISOString(),
                name: `Session ${new Date().toLocaleTimeString()}`,
            };

            addSession(newSessionRecord);
            setMarkers([]);
            setToastMessage('Scoop saved to Library ✓');
            setToastVisible(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
    }, [stopRecording, markers, addSession, canSaveSession, showPaywall]);

    // Sessions remaining badge (free users only)
    const sessionsLeft = FREE_LIMITS.MAX_SESSIONS - sessionCount;
    const showLimit = !isPro && sessionsLeft <= FREE_LIMITS.MAX_SESSIONS;

    return (
        <SafeAreaView style={styles.container}>

            <Toast
                message={toastMessage}
                visible={toastVisible}
                onHide={() => setToastVisible(false)}
            />

            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <View style={styles.logoMark}>
                        <Ionicons name="radio" size={16} color={THEME.bg} />
                    </View>
                    <View>
                        <Text style={styles.appTitle}>ScoopCast</Text>
                        <Text style={styles.appSubtitle}>Studio</Text>
                    </View>
                </View>
                {showLimit && !isRecording && (
                    <Pressable onPress={showPaywall} style={[
                        styles.limitBadge,
                        sessionsLeft <= 1 && styles.limitBadgeDanger,
                    ]}>
                        <Ionicons
                            name="layers-outline"
                            size={12}
                            color={sessionsLeft <= 1 ? THEME.danger : THEME.subText}
                        />
                        <Text style={[
                            styles.limitText,
                            sessionsLeft <= 1 && styles.limitTextDanger,
                        ]}>
                            {sessionsLeft <= 0 ? 'Limit reached' : `${sessionsLeft} left`}
                        </Text>
                    </Pressable>
                )}
                {isPro && (
                    <View style={styles.proBadge}>
                        <Text style={styles.proBadgeText}>✦ PRO</Text>
                    </View>
                )}
            </View>

            {/* Main Gesture Stage */}
            <GestureDetector gesture={doubleTapGesture}>
                <View style={[styles.stage, isRecording && styles.stageActive]}>

                    {/* Timer */}
                    <Text style={[styles.timer, isRecording && styles.timerActive]}>
                        {formatTime(durationMillis)}
                    </Text>

                    <SkiaWaveform
                        meteringLevels={meteringLevels}
                        isRecording={isRecording}
                    />

                    <Text style={styles.helperText}>
                        {isRecording
                            ? 'Double-tap anywhere to drop a flag'
                            : sessionCount === 0
                                ? 'Tap to record your first scoop'
                                : 'Ready to record'}
                    </Text>
                </View>
            </GestureDetector>

            {/* Marker Timeline */}
            {isRecording && <MarkerTimeline markers={markers} />}

            {/* Control Deck */}
            <View style={styles.controlDeck}>
                {/* Pulse ring */}
                {isRecording && (
                    <Animated.View style={[
                        styles.pulseRing,
                        { transform: [{ scale: pulseAnim }] },
                    ]} />
                )}

                <Pressable
                    testID="recordButton"
                    style={[styles.recordButton, isRecording && styles.recordingButtonActive]}
                    onPress={isRecording ? handleStop : handleStart}
                    accessibilityLabel={isRecording ? 'Stop recording' : 'Start recording'}
                    accessibilityRole="button"
                >
                    {isRecording ? (
                        <Ionicons name="square" size={28} color="#FFF" />
                    ) : (
                        <Ionicons name="mic" size={34} color="#FFF" />
                    )}
                </Pressable>

                {isRecording && (
                    <View style={styles.recordingIndicator}>
                        <View style={styles.recordingDot} />
                        <Text style={styles.recordingLabel}>REC · {markers.length} flags</Text>
                    </View>
                )}
            </View>

        </SafeAreaView>
    );
};

export default React.memo(StudioScreen);

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },

    // Header
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    logoMark: {
        width: 32, height: 32, borderRadius: 10, backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
    },
    appTitle: { fontSize: 22, fontWeight: '900', color: THEME.text, letterSpacing: 0.5 },
    appSubtitle: {
        fontSize: 10, color: THEME.primary, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 2, marginTop: 1,
    },

    // Limit badge (free users)
    limitBadge: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: THEME.surface, borderRadius: 100,
        paddingHorizontal: 10, paddingVertical: 5,
        borderWidth: 1, borderColor: THEME.border,
    },
    limitBadgeDanger: { borderColor: THEME.danger + '50', backgroundColor: THEME.danger + '10' },
    limitText: { fontSize: 11, color: THEME.subText, fontWeight: '700' },
    limitTextDanger: { color: THEME.danger },

    // Pro badge
    proBadge: {
        backgroundColor: THEME.gold + '20', borderRadius: 100,
        paddingHorizontal: 10, paddingVertical: 5,
        borderWidth: 1, borderColor: THEME.gold + '40',
    },
    proBadgeText: { fontSize: 11, color: THEME.gold, fontWeight: '800', letterSpacing: 1 },

    // Stage
    stage: {
        flex: 1,
        marginHorizontal: 16,
        backgroundColor: THEME.surface,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: THEME.border,
        overflow: 'hidden',
    },
    stageActive: {
        borderColor: THEME.primary + '40',
        backgroundColor: THEME.surface,
    },
    timer: {
        fontSize: 64, fontWeight: '200', color: THEME.subText,
        fontVariant: ['tabular-nums'], letterSpacing: -2,
    },
    timerActive: { color: THEME.text, fontWeight: '300' },
    helperText: { color: THEME.subText, marginTop: 20, fontSize: 13, letterSpacing: 0.2 },

    // Control deck
    controlDeck: {
        height: 130, justifyContent: 'center', alignItems: 'center', paddingBottom: 100,
    },
    pulseRing: {
        position: 'absolute',
        width: 96, height: 96, borderRadius: 48,
        backgroundColor: THEME.danger + '18',
        borderWidth: 1.5, borderColor: THEME.danger + '30',
    },
    recordButton: {
        width: 72, height: 72, borderRadius: 36,
        backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
        shadowColor: THEME.primary, shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.45, shadowRadius: 20, elevation: 12,
    },
    recordingButtonActive: {
        backgroundColor: THEME.danger, shadowColor: THEME.danger,
    },
    recordingIndicator: {
        flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 6,
    },
    recordingDot: {
        width: 6, height: 6, borderRadius: 3, backgroundColor: THEME.danger,
    },
    recordingLabel: {
        color: THEME.danger, fontSize: 11, fontWeight: '800', letterSpacing: 1.5,
    },
});
