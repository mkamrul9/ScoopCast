// app/(tabs)/index.jsx  →  Tab 1: Studio

// Dedicated exclusively to the recording UI.
// The stage NEVER shrinks, shifts, or reflows because the sessions list
// is now owned by the global Zustand store — not local component state.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet, Text, View, Pressable,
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

// ─────────────────────────────────────────────────────────────────────────────
// Studio Screen — RecordingConsole
// ─────────────────────────────────────────────────────────────────────────────
const StudioScreen = () => {
    const {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording,
    } = useAudioRecorder();

    // Global store action — saving a session notifies the Library tab instantly
    const addSession = useSessionStore((state) => state.addSession);

    // Feature gate — blocks save when free user has hit 5 sessions
    const { allowed: canSaveSession, showPaywall } = useFeatureGate('sessions');

    const [markers, setMarkers] = useState([]);
    // Local UI state only — toast visibility never needs to be global
    const [toastVisible, setToastVisible] = useState(false);

    // Initialize audio hardware on mount
    useEffect(() => {
        async function initHardware() {
            await audioSessionManager.configureAudioHardware();
        }
        initHardware();
    }, []);

    // ── formatTime ────────────────────────────────────────────────────────────
    const formatTime = useCallback((millis) => {
        const totalSeconds = Math.floor(millis / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    }, []);

    // ── handleStart ──────────────────────────────────────────────────────────────
    // Clears any leftover markers from the previous session before starting
    const handleStart = useCallback(async () => {
        setMarkers([]);
        // Medium impact = the satisfying "thunk" of pressing a physical record button
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        analytics.recordingStarted();
        await startRecording();
    }, [startRecording]);

    // ── addMarker ──────────────────────────────────────────────────────────────
    const addMarker = useCallback(() => {
        if (isRecording) {
            setMarkers((prev) => [
                { id: Date.now().toString(), time: durationMillis, label: 'Highlight Flag' },
                ...prev,
            ]);
            // Light snappy impact = the feel of a pin being dropped on a timeline
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            analytics.markerAdded({ durationMs: durationMillis });
        }
    }, [isRecording, durationMillis]);

    // ── doubleTapGesture ──────────────────────────────────────────────────────
    const doubleTapGesture = useMemo(() =>
        Gesture.Tap()
            .numberOfTaps(2)
            .runOnJS(true)
            .onEnd(() => { addMarker(); }),
        [addMarker]
    );

    // ── handleStop ──────────────────────────────────────────────────────────────
    const handleStop = useCallback(async () => {
        const sessionData = await stopRecording();
        if (sessionData) {
            analytics.recordingStopped({ durationMs: sessionData.duration, markerCount: markers.length });

            // ── FREE TIER GATE ────────────────────────────────────────────────
            // If the user has reached their free session limit, show the paywall
            // instead of saving. The recording data is discarded (same as tapping
            // Stop then deciding not to keep it — no user expectation violated).
            if (!canSaveSession) {
                showPaywall();
                setMarkers([]);
                return;
            }

            const sessionId = Date.now().toString();

            // Move the file out of the volatile cache into permanent document storage.
            // Without this, the OS wipes the file the next time RAM is low.
            const safeUri = await makeAudioPermanent(sessionData.uri, sessionId);

            const newSessionRecord = {
                id: sessionId,
                uri: safeUri,
                duration: sessionData.duration,
                markers: [...markers],
                date: new Date().toISOString(),
                name: `Session ${new Date().toLocaleTimeString()}`,
            };

            // Persist to AsyncStorage AND update the global Zustand store
            // so the Library tab sees the new session without a full re-fetch.
            addSession(newSessionRecord);

            setMarkers([]); // Reset markers for the next recording
            setToastVisible(true); // Trigger the drop-down notification

            // Apple-grade success taptic — two short pulses with distinct character
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
    }, [stopRecording, markers, addSession, canSaveSession, showPaywall]);



    return (
        <SafeAreaView style={styles.container}>

            {/* Drop-down toast — lives outside the stage so it overlaps everything */}
            <Toast
                message="Session saved to Library"
                visible={toastVisible}
                onHide={() => setToastVisible(false)}
            />

            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.appTitle}>EchoRoute</Text>
                <Text style={styles.appSubtitle}>Studio</Text>
            </View>

            {/* Main Gesture Stage — statically flexed, never shrinks */}
            <GestureDetector gesture={doubleTapGesture}>
                <View style={styles.stage}>
                    <Text style={[styles.timer, isRecording && styles.timerActive]}>
                        {formatTime(durationMillis)}
                    </Text>

                    <SkiaWaveform
                        meteringLevels={meteringLevels}
                        isRecording={isRecording}
                    />

                    <Text style={styles.helperText}>
                        {isRecording ? 'Double-tap anywhere to drop a marker' : 'Ready to record'}
                    </Text>
                </View>
            </GestureDetector>

            {/* Marker Timeline — shows during recording, springs in with LayoutAnimation */}
            {isRecording && <MarkerTimeline markers={markers} />}

            {/* Control Deck — anchored above the tab bar */}
            <View style={styles.controlDeck}>
                <Pressable
                    testID="recordButton"
                    style={[styles.recordButton, isRecording && styles.recordingButtonActive]}
                    onPress={isRecording ? handleStop : handleStart}
                    accessibilityLabel={isRecording ? 'Stop recording' : 'Start recording'}
                    accessibilityRole="button"
                >
                    {isRecording ? (
                        <Ionicons name="square" size={32} color="#FFF" />
                    ) : (
                        <Ionicons name="mic" size={36} color={THEME.bg} />
                    )}
                </Pressable>
                {isRecording && (
                    <View style={styles.recordingIndicator}>
                        <View style={styles.recordingDot} />
                        <Text style={styles.recordingLabel}>REC</Text>
                    </View>
                )}
            </View>

        </SafeAreaView>
    );
};

export default React.memo(StudioScreen);

// ─────────────────────────────────────────────────────────────────────────────
// DESIGN SYSTEM
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
    appTitle: { fontSize: 28, fontWeight: '900', color: THEME.text, letterSpacing: 1 },
    appSubtitle: {
        fontSize: 12, color: THEME.primary, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 2, marginTop: 2,
    },
    stage: {
        flex: 1,
        marginHorizontal: 20,
        backgroundColor: THEME.surface,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A35',
        overflow: 'hidden',
    },
    timer: {
        fontSize: 64, fontWeight: '200', color: THEME.subText,
        fontVariant: ['tabular-nums'],
    },
    timerActive: { color: THEME.text, fontWeight: '400' },
    helperText: { color: THEME.subText, marginTop: 24, fontSize: 14 },
    controlDeck: {
        height: 120, justifyContent: 'center', alignItems: 'center', paddingBottom: 100,
    },
    recordButton: {
        width: 80, height: 80, borderRadius: 40, backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
        shadowColor: THEME.primary, shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4, shadowRadius: 16, elevation: 10,
    },
    recordingButtonActive: {
        backgroundColor: THEME.danger, shadowColor: THEME.danger,
        transform: [{ scale: 0.95 }],
    },
    recordingIndicator: {
        flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 6,
    },
    recordingDot: {
        width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.danger,
    },
    recordingLabel: {
        color: THEME.danger, fontSize: 11, fontWeight: '800', letterSpacing: 2,
    },
});
