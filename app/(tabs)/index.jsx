// app/(tabs)/index.jsx  →  Tab 1: Studio
//
// The recorder. While it runs, one tap flags what was *just* said: a flag
// reaches back a few seconds, so nobody has to predict the good part.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { MarkerTimeline } from '../../src/components/MarkerTimeline';
import { SkiaWaveform } from '../../src/components/SkiaWaveform';
import { Toast } from '../../src/components/Toast';
import { THEME, tabBarSpace } from '../../src/constants/theme';
import { useAudioRecorder } from '../../src/hooks/useAudioRecorder';
import { useFeatureGate } from '../../src/hooks/useFeatureGate';
import { analytics } from '../../src/services/AnalyticsService';
import { makeAudioPermanent, probeDuration } from '../../src/services/FileManager';
import { useSessionStore } from '../../src/store/useSessionStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { notify } from '../../src/utils/dialog';
import { FLAG_TYPES, createFlag, normalizeFlag } from '../../src/utils/flags';
import { formatTime } from '../../src/utils/format';
import { buzzLight, buzzMedium, buzzSuccess } from '../../src/utils/haptics';

const defaultName = (date) => date.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

export default function StudioScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const addSession = useSessionStore((state) => state.addSession);
    const hasSessions = useSessionStore((state) => state.sessions.length > 0);
    const lookBackSeconds = useSettingsStore((state) => state.lookBackSeconds);
    const { allowed: canRecord, showPaywall } = useFeatureGate('sessions');

    const [flags, setFlags] = useState([]);
    const flagsRef = useRef([]);
    const [toast, setToast] = useState(null);
    const [micBlocked, setMicBlocked] = useState(false);

    const replaceFlags = useCallback((next) => {
        flagsRef.current = next;
        setFlags(next);
    }, []);

    const save = useCallback(({ uri, duration, peaks }) => {
        const date = new Date();
        const id = String(date.getTime());
        const file = makeAudioPermanent(uri, id);
        // Phone calls and other interruptions make the on-screen clock drift
        // from the audio, so trust the file.
        const exact = probeDuration(file.uri) ?? duration;
        const markers = flagsRef.current.map((flag) => normalizeFlag(flag, exact));
        addSession({
            id, ...file, duration: exact, markers, peaks,
            date: date.toISOString(), name: defaultName(date),
        });
        analytics.recordingStopped({ durationMs: exact, markerCount: markers.length });
        replaceFlags([]);
        buzzSuccess();
        if (markers.length) router.push(`/session/${id}`);
        else setToast('Saved to Library');
    }, [addSession, replaceFlags, router]);

    const { phase, durationMillis, levels, start, pause, resume, stop } = useAudioRecorder(save);
    const isLive = phase === 'recording' || phase === 'paused';
    const isPaused = phase === 'paused';

    const handleStart = async () => {
        // Checked before recording, never after: a finished recording is always saved.
        if (!canRecord) {
            showPaywall();
            return;
        }
        replaceFlags([]);
        buzzMedium();
        const result = await start();
        setMicBlocked(Boolean(result.permissionDenied));
        if (result.started) analytics.recordingStarted();
        else if (!result.permissionDenied) {
            notify('Could not start recording', 'Another app may be using the microphone. Close it and try again.');
        }
    };

    const addFlag = useCallback((type) => {
        if (!isLive) return;
        const flag = createFlag({ type, time: durationMillis, lookBackMs: lookBackSeconds * 1000 });
        replaceFlags([flag, ...flagsRef.current]);
        buzzLight();
        analytics.markerAdded({ durationMs: durationMillis });
    }, [isLive, durationMillis, lookBackSeconds, replaceFlags]);

    const doubleTap = useMemo(() => Gesture.Tap()
        .numberOfTaps(2)
        .runOnJS(true)
        .onEnd((_event, success) => { if (success) addFlag('highlight'); }),
    [addFlag]);

    // Pulse ring around the button while the microphone is live
    const pulse = useRef(new Animated.Value(1)).current;
    useEffect(() => {
        if (phase !== 'recording') {
            pulse.setValue(1);
            return undefined;
        }
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(pulse, { toValue: 1.18, duration: 900, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [phase, pulse]);

    const hideToast = useCallback(() => setToast(null), []);

    const hint = {
        recording: `Tap a flag to keep the last ${lookBackSeconds} seconds`,
        paused: 'Paused',
        stopping: 'Saving…',
    }[phase] ?? (hasSessions ? 'Ready to record' : 'Tap the mic to record your first scoop');

    return (
        <SafeAreaView
            edges={['top']}
            style={[styles.container, { paddingBottom: tabBarSpace(insets.bottom) }]}
        >
            <Toast message={toast ?? ''} visible={Boolean(toast)} onHide={hideToast} />

            <View style={styles.header}>
                <View style={styles.logoMark}>
                    <Ionicons name="radio" size={16} color="#FFF" />
                </View>
                <Text style={styles.appTitle}>ScoopCast</Text>
            </View>

            <GestureDetector gesture={doubleTap}>
                <View style={[styles.stage, isLive && styles.stageActive]}>
                    <Text style={[styles.timer, isLive && styles.timerActive]}>
                        {formatTime(durationMillis)}
                    </Text>
                    <SkiaWaveform levels={levels} isRecording={phase === 'recording'} />
                    <Text style={styles.hint}>{hint}</Text>
                    {micBlocked && (
                        <Pressable style={styles.blocked} onPress={() => Linking.openSettings()}
                            accessibilityRole="button">
                            <Text style={styles.blockedText}>
                                ScoopCast can’t hear you. Tap to allow the microphone in Settings.
                            </Text>
                        </Pressable>
                    )}
                </View>
            </GestureDetector>

            {isLive && (
                <>
                    <MarkerTimeline markers={flags} />
                    <View style={styles.flagRow}>
                        {FLAG_TYPES.map((type) => (
                            <Pressable
                                key={type.id}
                                testID={`flag-${type.id}`}
                                style={({ pressed }) => [
                                    styles.flagButton,
                                    { borderColor: `${type.color}66` },
                                    pressed && { backgroundColor: `${type.color}33` },
                                ]}
                                onPress={() => addFlag(type.id)}
                                accessibilityRole="button"
                                accessibilityLabel={`Flag the last ${lookBackSeconds} seconds as ${type.label}`}
                            >
                                <Ionicons name={type.icon} size={20} color={type.color} />
                                <Text style={styles.flagText} numberOfLines={1}>{type.label}</Text>
                            </Pressable>
                        ))}
                    </View>
                </>
            )}

            <View style={styles.controls}>
                <View style={styles.side}>
                    {isLive && (
                        <Pressable style={styles.pause} onPress={isPaused ? resume : pause}
                            accessibilityRole="button"
                            accessibilityLabel={isPaused ? 'Resume recording' : 'Pause recording'}>
                            <Ionicons name={isPaused ? 'mic' : 'pause'} size={22} color={THEME.text} />
                        </Pressable>
                    )}
                </View>
                <View>
                    {phase === 'recording' && (
                        <Animated.View style={[styles.pulse, { transform: [{ scale: pulse }] }]} />
                    )}
                    <Pressable
                        testID="recordButton"
                        style={[styles.record, isLive && styles.recordActive]}
                        onPress={isLive ? stop : handleStart}
                        disabled={phase === 'starting' || phase === 'stopping'}
                        accessibilityRole="button"
                        accessibilityLabel={isLive ? 'Stop and save recording' : 'Start recording'}
                    >
                        <Ionicons name={isLive ? 'square' : 'mic'} size={isLive ? 26 : 34} color="#FFF" />
                    </Pressable>
                </View>
                <View style={styles.side} />
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    },
    logoMark: {
        width: 32, height: 32, borderRadius: 10, backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
    },
    appTitle: { fontSize: 22, fontWeight: '900', color: THEME.text },

    stage: {
        flex: 1, marginHorizontal: 16, paddingHorizontal: 20, borderRadius: 28,
        backgroundColor: THEME.surface, borderWidth: 1, borderColor: THEME.border,
        justifyContent: 'center', alignItems: 'center', overflow: 'hidden',
    },
    stageActive: { borderColor: `${THEME.primary}80` },
    timer: {
        fontSize: 64, fontWeight: '200', color: THEME.subText, fontVariant: ['tabular-nums'],
    },
    timerActive: { color: THEME.text },
    hint: { color: THEME.subText, marginTop: 16, fontSize: 14, textAlign: 'center' },
    blocked: {
        marginTop: 16, padding: 12, borderRadius: 12, borderWidth: 1,
        borderColor: THEME.danger, backgroundColor: `${THEME.danger}18`,
    },
    blockedText: { color: THEME.text, fontSize: 13, textAlign: 'center' },

    flagRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
    flagButton: {
        flex: 1, alignItems: 'center', gap: 5, paddingVertical: 12, borderRadius: 16,
        borderWidth: 1, backgroundColor: THEME.surface,
    },
    flagText: { color: THEME.text, fontSize: 11, fontWeight: '700' },

    controls: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28,
        paddingTop: 20, paddingBottom: 8,
    },
    side: { width: 52, height: 52 },
    pause: {
        flex: 1, borderRadius: 26, backgroundColor: THEME.surfaceHigh,
        alignItems: 'center', justifyContent: 'center',
    },
    pulse: {
        position: 'absolute', width: 76, height: 76, borderRadius: 38,
        backgroundColor: `${THEME.danger}40`,
    },
    record: {
        width: 76, height: 76, borderRadius: 38, backgroundColor: THEME.primary,
        justifyContent: 'center', alignItems: 'center',
    },
    recordActive: { backgroundColor: THEME.danger },
});
