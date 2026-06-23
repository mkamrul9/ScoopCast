import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, Pressable, SafeAreaView, FlatList, Vibration } from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';

import { useAudioRecorder } from '../src/hooks/useAudioRecorder';
import { audioSessionManager } from '../src/services/AudioSessionService';
import { WaveformBar } from '../src/components/WaveformBar';
import { THEME } from '../src/constants/theme';
import { storageManager } from '../src/services/StorageService';

export default function RecordingConsole() {
    // Pull in the audio engine hook
    const {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording
    } = useAudioRecorder();

    // Local State for dropped Markers
    const [markers, setMarkers] = useState([]);
    const [savedSessions, setSavedSessions] = useState([]);

    // Initialize Hardware Permissions on mount
    useEffect(() => {
        async function initHardware() {
            await audioSessionManager.configureAudioHardware();
        }
        initHardware();
        
        // Populate memory arrays cleanly via fast local-first read maps
        setSavedSessions(storageManager.getAllLocalSessions());
    }, []);

    // The Marker Drop Logic
    // We use useCallback so the function reference doesn't change on every frame render
    const addMarker = useCallback(() => {
        if (isRecording) {
            setMarkers((prev) => [
                { id: Date.now().toString(), time: durationMillis, label: 'Highlight Flag' },
                ...prev
            ]);
            // Tactile feedback to confirm the drop without the user looking at the screen
            Vibration.vibrate(100);
        }
    }, [isRecording, durationMillis]);

    // 5. Native UI Thread Gesture Definition
    const doubleTapGesture = Gesture.Tap()
        .numberOfTaps(2)
        .runOnJS(true) // Run callback on the JS thread without Reanimated
        .onEnd(() => {
            addMarker();
        });

    // Utility to format milliseconds into MM:SS
    const formatTime = (millis) => {
        const totalSeconds = Math.floor(millis / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    };

    const handleStop = async () => {
        const sessionData = await stopRecording();
        if (sessionData) {
            console.log('[App] Session finished:', sessionData.uri);
            console.log('[App] Markers captured:', markers.length);
            
            // Generate unified metadata record
            const newSessionRecord = {
                id: Date.now().toString(),
                uri: sessionData.uri,
                duration: sessionData.duration,
                markers: [...markers], // Deep copy tracking array states
                date: new Date().toISOString(),
            };

            // Synchronous save blocks disk loss risks entirely
            const updatedDataset = storageManager.saveSessionLocally(newSessionRecord);
            setSavedSessions(updatedDataset);
        }
    };

    return (
        <SafeAreaView style={styles.container}>

            {/* Header Area */}
            <View style={styles.header}>
                <Text style={styles.appTitle}>EchoRoute</Text>
                <Text style={styles.appSubtitle}>Field Audio Workspace</Text>
            </View>

            {/* Main Gesture Stage */}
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
                        keyExtractor={(item) => item.id}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        renderItem={({ item }) => (
                            <View style={styles.markerBadge}>
                                <Ionicons name="flag" size={14} color={THEME.bg} />
                                <Text style={styles.markerText}>{formatTime(item.time)} - {item.label}</Text>
                            </View>
                        )}
                    />
                )}
            </View>

            {/* Control Deck */}
            <View style={styles.controlDeck}>
                <Pressable
                    style={[styles.recordButton, isRecording && styles.recordingButtonActive]}
                    onPress={isRecording ? handleStop : startRecording}
                >
                    {isRecording ? (
                        <Ionicons name="square" size={32} color="#FFF" />
                    ) : (
                        <Ionicons name="mic" size={36} color={THEME.bg} />
                    )}
                </Pressable>
            </View>

        </SafeAreaView>
    );
}

// ------------------------------------------
// DESIGN SYSTEM STYLES
// ------------------------------------------
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    header: { padding: 20, marginTop: 20 },
    appTitle: { fontSize: 28, fontWeight: '900', color: THEME.text, letterSpacing: 1 },
    appSubtitle: { fontSize: 14, color: THEME.primary, fontWeight: '600', textTransform: 'uppercase', marginTop: 4 },
    stage: {
        flex: 1, marginHorizontal: 20, backgroundColor: THEME.surface,
        borderRadius: 24, justifyContent: 'center', alignItems: 'center',
        borderWidth: 1, borderColor: '#2A2A35', overflow: 'hidden',
    },
    timer: {
        fontSize: 64, fontWeight: '200', color: THEME.subText,
        fontVariant: ['tabular-nums'], // CRITICAL: Stops numbers from jittering left/right
    },
    timerActive: { color: THEME.text, fontWeight: '400' },
    waveformContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 120, gap: 4, marginTop: 30 },
    helperText: { color: THEME.subText, marginTop: 40, fontSize: 14 },
    markersContainer: { height: 60, paddingHorizontal: 20, marginTop: 20 },
    markerBadge: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.primary,
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, marginRight: 10, height: 36,
    },
    markerText: { color: THEME.bg, fontWeight: 'bold', marginLeft: 6, fontSize: 12 },
    controlDeck: { height: 120, justifyContent: 'center', alignItems: 'center', paddingBottom: 20 },
    recordButton: {
        width: 80, height: 80, borderRadius: 40, backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
        shadowColor: THEME.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 10,
    },
    recordingButtonActive: {
        backgroundColor: THEME.danger, shadowColor: THEME.danger, transform: [{ scale: 0.95 }],
    },
});