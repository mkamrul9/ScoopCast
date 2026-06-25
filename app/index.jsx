import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet, Text, View, Pressable, SafeAreaView,
    FlatList, Vibration, Alert
} from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';

import { useAudioRecorder } from '../src/hooks/useAudioRecorder';
import { audioSessionManager } from '../src/services/AudioSessionService';
import { WaveformBar } from '../src/components/WaveformBar';
import { THEME } from '../src/constants/theme';
import { storageManager } from '../src/services/StorageService';
import { requireBiometricUnlock } from '../src/utils/Biometrics';

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANCE NOTE — The 16.6ms Rule
//
// This component re-renders every 50ms while recording because `meteringLevels`
// and `durationMillis` update via the audio status callback. That's 20 renders
// per second. Every function defined inside this component that is NOT wrapped
// in useCallback gets a brand-new reference each render, forcing every child
// that receives it as a prop to also re-render — even if the actual behaviour
// hasn't changed at all.
//
// The master fix applied throughout this file:
//   1. All event handlers → useCallback with explicit dependency arrays
//   2. formatTime utility  → useCallback (no deps, created once on mount)
//   3. doubleTapGesture    → useMemo (object recreated only when addMarker changes)
//   4. FlatList renderItem → useCallback (stable reference, memo-safe)
//   5. RecordingConsole    → React.memo (final safety net at the root level)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * SessionCard
 * Renders a single saved session row with a biometric-gated delete button.
 * Separated into its own memo component so a delete in one row doesn't
 * re-render all other rows in the FlatList.
 */
const SessionCard = React.memo(({ session, onDelete, formatTime }) => (
    <View style={styles.sessionCard}>
        <View style={styles.sessionCardLeft}>
            <Ionicons name="mic-circle" size={20} color={THEME.primary} />
            <View style={styles.sessionCardInfo}>
                <Text style={styles.sessionCardDate}>
                    {new Date(session.date).toLocaleString()}
                </Text>
                <Text style={styles.sessionCardMeta}>
                    {formatTime(session.duration)} · {session.markers?.length ?? 0} marker{session.markers?.length !== 1 ? 's' : ''}
                </Text>
            </View>
        </View>
        <Pressable
            style={styles.deleteButton}
            onPress={() => onDelete(session.id)}
            accessibilityLabel="Delete this recording session"
            accessibilityRole="button"
            hitSlop={8}
        >
            <Ionicons name="trash-outline" size={18} color={THEME.danger} />
        </Pressable>
    </View>
));
SessionCard.displayName = 'SessionCard';

// ─────────────────────────────────────────────────────────────────────────────
// RecordingConsole — Main Screen
// ─────────────────────────────────────────────────────────────────────────────
const RecordingConsole = () => {
    // Pull in the audio engine hook (startRecording/stopRecording are stable refs)
    const {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording
    } = useAudioRecorder();

    const [markers, setMarkers] = useState([]);
    const [savedSessions, setSavedSessions] = useState([]);

    // Initialize hardware permissions and load sessions on mount
    useEffect(() => {
        async function initHardware() {
            await audioSessionManager.configureAudioHardware();
        }
        initHardware();
        setSavedSessions(storageManager.getAllLocalSessions());
    }, []);

    // ── formatTime ──────────────────────────────────────────────────────────
    // useCallback with no deps: the logic never changes so this is created once
    // on mount and the same reference is reused forever.
    const formatTime = useCallback((millis) => {
        const totalSeconds = Math.floor(millis / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    }, []);

    // ── addMarker ────────────────────────────────────────────────────────────
    // Depends on isRecording and durationMillis — recreated when either changes.
    const addMarker = useCallback(() => {
        if (isRecording) {
            setMarkers((prev) => [
                { id: Date.now().toString(), time: durationMillis, label: 'Highlight Flag' },
                ...prev
            ]);
            Vibration.vibrate(100);
        }
    }, [isRecording, durationMillis]);

    // ── doubleTapGesture ─────────────────────────────────────────────────────
    // useMemo so the gesture object is only recreated when addMarker changes
    // (i.e. only when isRecording or durationMillis changes — not every render).
    const doubleTapGesture = useMemo(() =>
        Gesture.Tap()
            .numberOfTaps(2)
            .runOnJS(true)
            .onEnd(() => { addMarker(); }),
        [addMarker]
    );

    // ── handleStop ───────────────────────────────────────────────────────────
    // Depends on markers — recreated only when the markers array changes.
    const handleStop = useCallback(async () => {
        const sessionData = await stopRecording();
        if (sessionData) {
            console.log('[App] Session finished:', sessionData.uri);
            console.log('[App] Markers captured:', markers.length);

            const newSessionRecord = {
                id: Date.now().toString(),
                uri: sessionData.uri,
                duration: sessionData.duration,
                markers: [...markers],
                date: new Date().toISOString(),
            };

            const updatedDataset = storageManager.saveSessionLocally(newSessionRecord);
            setSavedSessions(updatedDataset);
            setMarkers([]);
        }
    }, [stopRecording, markers]);

    // ── handleDeleteSession ───────────────────────────────────────────────────
    // Biometric-gated deletion. The function reference is stable (no deps that
    // would cause unnecessary recreation).
    const handleDeleteSession = useCallback(async (sessionId) => {
        // Gate behind biometrics — this is an irreversible action
        const isVerified = await requireBiometricUnlock('delete this recording');

        if (!isVerified) {
            Alert.alert('Authentication Failed', 'You must authenticate to delete a recording.');
            return;
        }

        const updatedSessions = storageManager.deleteSession(sessionId);
        setSavedSessions(updatedSessions);
    }, []);

    // ── renderMarkerItem ─────────────────────────────────────────────────────
    // Stable reference for the markers FlatList — no deps needed.
    const renderMarkerItem = useCallback(({ item }) => (
        <View style={styles.markerBadge}>
            <Ionicons name="flag" size={14} color={THEME.bg} />
            <Text style={styles.markerText}>{formatTime(item.time)} - {item.label}</Text>
        </View>
    ), [formatTime]);

    // ── renderSessionItem ────────────────────────────────────────────────────
    // Stable reference for the sessions FlatList.
    const renderSessionItem = useCallback(({ item }) => (
        <SessionCard
            session={item}
            onDelete={handleDeleteSession}
            formatTime={formatTime}
        />
    ), [handleDeleteSession, formatTime]);

    // ── markerKeyExtractor / sessionKeyExtractor ─────────────────────────────
    const markerKeyExtractor = useCallback((item) => item.id, []);
    const sessionKeyExtractor = useCallback((item) => item.id, []);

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
                        keyExtractor={markerKeyExtractor}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        renderItem={renderMarkerItem}
                    />
                )}
            </View>

            {/* Control Deck */}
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
            </View>

            {/* Saved Sessions List */}
            {savedSessions.length > 0 && (
                <View style={styles.sessionsContainer}>
                    <Text style={styles.sectionTitle}>Saved Sessions</Text>
                    <FlatList
                        data={savedSessions}
                        keyExtractor={sessionKeyExtractor}
                        renderItem={renderSessionItem}
                        scrollEnabled={true}
                        showsVerticalScrollIndicator={false}
                        ItemSeparatorComponent={() => <View style={styles.separator} />}
                    />
                </View>
            )}

        </SafeAreaView>
    );
};

// Wrap the entire screen in React.memo as the final safety net.
// This prevents re-renders if a parent ever injects new props without
// changing their values (e.g., navigation containers).
export default React.memo(RecordingConsole);

// ─────────────────────────────────────────────────────────────────────────────
// DESIGN SYSTEM STYLES
// ─────────────────────────────────────────────────────────────────────────────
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
    // ── Sessions List ────────────────────────────────────────────────────────
    sessionsContainer: {
        maxHeight: 240,
        marginHorizontal: 20,
        marginBottom: 20,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: THEME.subText,
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 10,
    },
    sessionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: THEME.surface,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: '#2A2A35',
    },
    sessionCardLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: 10,
    },
    sessionCardInfo: {
        flex: 1,
    },
    sessionCardDate: {
        color: THEME.text,
        fontSize: 13,
        fontWeight: '600',
    },
    sessionCardMeta: {
        color: THEME.subText,
        fontSize: 11,
        marginTop: 2,
    },
    deleteButton: {
        padding: 6,
    },
    separator: {
        height: 8,
    },
});