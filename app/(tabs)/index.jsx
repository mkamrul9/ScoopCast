// app/(tabs)/index.jsx  →  Tab 1: Studio
//
// Dedicated exclusively to the recording UI.
// The stage NEVER shrinks, shifts, or reflows because the sessions list
// no longer lives here — it was moved to the Library tab.
// This gives the waveform and timer a fully static, anchored layout.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet, Text, View, Pressable, SafeAreaView,
    FlatList, Vibration,
} from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';

import { useAudioRecorder } from '../../src/hooks/useAudioRecorder';
import { audioSessionManager } from '../../src/services/AudioSessionService';
import { WaveformBar } from '../../src/components/WaveformBar';
import { THEME } from '../../src/constants/theme';
import { storageManager } from '../../src/services/StorageService';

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

    const [markers, setMarkers] = useState([]);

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

    // ── addMarker ─────────────────────────────────────────────────────────────
    const addMarker = useCallback(() => {
        if (isRecording) {
            setMarkers((prev) => [
                { id: Date.now().toString(), time: durationMillis, label: 'Highlight Flag' },
                ...prev,
            ]);
            Vibration.vibrate(100);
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

    // ── handleStop ────────────────────────────────────────────────────────────
    const handleStop = useCallback(async () => {
        const sessionData = await stopRecording();
        if (sessionData) {
            const newSessionRecord = {
                id: Date.now().toString(),
                uri: sessionData.uri,
                duration: sessionData.duration,
                markers: [...markers],
                date: new Date().toISOString(),
                name: `Session ${new Date().toLocaleTimeString()}`,
            };

            storageManager.saveSessionLocally(newSessionRecord);
            setMarkers([]); // Clear markers after save
        }
    }, [stopRecording, markers]);

    // ── renderMarkerItem ──────────────────────────────────────────────────────
    const renderMarkerItem = useCallback(({ item }) => (
        <View style={styles.markerBadge}>
            <Ionicons name="flag" size={14} color={THEME.bg} />
            <Text style={styles.markerText}>{formatTime(item.time)} - {item.label}</Text>
        </View>
    ), [formatTime]);

    const markerKeyExtractor = useCallback((item) => item.id, []);

    return (
        <SafeAreaView style={styles.container}>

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

                    <View style={styles.waveformContainer}>
                        {meteringLevels.map((level, i) => (
                            <WaveformBar key={i} level={level} />
                        ))}
                    </View>

                    <Text style={styles.helperText}>
                        {isRecording ? 'Double-tap anywhere to drop a marker' : 'Ready to record'}
                    </Text>
                </View>
            </GestureDetector>

            {/* Live Markers Feed */}
            <View style={styles.markersContainer}>
                {isRecording && markers.length > 0 && (
                    <FlatList
                        data={markers}
                        keyExtractor={markerKeyExtractor}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        renderItem={renderMarkerItem}
                    />
                )}
            </View>

            {/* Control Deck — anchored above the tab bar */}
            <View style={styles.controlDeck}>
                <Pressable
                    style={[styles.recordButton, isRecording && styles.recordingButtonActive]}
                    onPress={isRecording ? handleStop : startRecording}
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
    waveformContainer: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        height: 120, gap: 4, marginTop: 30,
    },
    helperText: { color: THEME.subText, marginTop: 40, fontSize: 14 },
    markersContainer: { height: 60, paddingHorizontal: 20, marginTop: 12 },
    markerBadge: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.primary,
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, marginRight: 10, height: 36,
    },
    markerText: { color: THEME.bg, fontWeight: 'bold', marginLeft: 6, fontSize: 12 },
    controlDeck: {
        height: 120, justifyContent: 'center', alignItems: 'center', paddingBottom: 10,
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
