// src/hooks/useAudioRecorder.js
//
// One recording at a time: start → (pause ⇄ resume) → stop.
//
// A recording can also be ended from outside the app: Android shows a
// notification with its own Stop button. So the result is delivered through
// `onFinished`, exactly once, no matter who stopped it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
    RecordingPresets,
    requestRecordingPermissionsAsync,
    setAudioModeAsync,
    useAudioRecorder as useNativeRecorder,
} from 'expo-audio';
import { crashReporter } from '../services/CrashReportingService';
import { useRecorderStore } from '../store/useRecorderStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { downsample, normalizeLevel } from '../utils/levels';

const BAR_COUNT = 40;
const PEAK_COUNT = 160;
const TICK_MS = 100;
const SILENT_BARS = new Array(BAR_COUNT).fill(0);

const recordingOptions = (highQuality) => ({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
    numberOfChannels: 1, // phone microphones are mono; stereo only doubles the file
    bitRate: highQuality ? 128000 : 64000,
});

// Android pauses recorders in the background unless shouldPlayInBackground is
// also set, even with allowsBackgroundRecording.
const RECORDING_MODE = {
    allowsRecording: true,
    allowsBackgroundRecording: true,
    shouldPlayInBackground: true,
    playsInSilentMode: true,
    interruptionMode: 'doNotMix',
};

export const PLAYBACK_MODE = {
    allowsRecording: false,
    allowsBackgroundRecording: false,
    shouldPlayInBackground: false,
    playsInSilentMode: true,
    interruptionMode: 'doNotMix',
};

/** The recording notification needs this on Android 13+. Recording works either way. */
const askForNotifications = async () => {
    if (Platform.OS !== 'android' || Platform.Version < 33) return;
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
};

/**
 * @param {(result: { uri: string, duration: number, peaks: number[] }) => void} onFinished
 */
export function useAudioRecorder(onFinished) {
    const [phase, setPhase] = useState('idle'); // 'idle' | 'starting' | 'recording' | 'paused' | 'stopping'
    const [durationMillis, setDurationMillis] = useState(0);
    const [levels, setLevels] = useState(SILENT_BARS);

    const active = useRef(false); // a recording exists that hasn't been delivered yet
    const stopping = useRef(false);
    const duration = useRef(0);
    const history = useRef([]);
    const deliver = useRef(onFinished);
    deliver.current = onFinished;

    const changePhase = useCallback((next) => {
        setPhase(next);
        useRecorderStore.getState().setBusy(next !== 'idle');
    }, []);

    const finish = useCallback(async (uri) => {
        if (!active.current) return;
        active.current = false;
        const result = {
            uri,
            duration: duration.current,
            peaks: downsample(history.current, PEAK_COUNT),
        };
        try {
            await setAudioModeAsync(PLAYBACK_MODE);
        } catch (error) {
            crashReporter.captureException(error, { source: 'useAudioRecorder.finish' });
        }
        setLevels(SILENT_BARS);
        setDurationMillis(0);
        changePhase('idle');
        if (uri) await deliver.current(result);
    }, [changePhase]);

    const recorder = useNativeRecorder(recordingOptions(true), (status) => {
        // stop() below handles its own ending; this catches every other one.
        if (status.isFinished && !stopping.current) finish(status.url);
    });

    const start = useCallback(async () => {
        if (active.current) return { started: false };
        active.current = true;
        changePhase('starting');
        try {
            const permission = await requestRecordingPermissionsAsync();
            if (!permission.granted) {
                active.current = false;
                changePhase('idle');
                return { started: false, permissionDenied: true };
            }
            await askForNotifications();
            duration.current = 0;
            history.current = [];
            stopping.current = false;
            await setAudioModeAsync(RECORDING_MODE);
            await recorder.prepareToRecordAsync(
                recordingOptions(useSettingsStore.getState().highQuality)
            );
            recorder.record();
            changePhase('recording');
            return { started: true };
        } catch (error) {
            crashReporter.captureException(error, { source: 'useAudioRecorder.start' });
            active.current = false;
            changePhase('idle');
            return { started: false };
        }
    }, [recorder, changePhase]);

    const pause = useCallback(() => {
        recorder.pause();
        changePhase('paused');
    }, [recorder, changePhase]);

    const resume = useCallback(() => {
        recorder.record();
        changePhase('recording');
    }, [recorder, changePhase]);

    const stop = useCallback(async () => {
        if (!active.current || stopping.current) return;
        stopping.current = true;
        changePhase('stopping');
        let uri = null;
        try {
            await recorder.stop();
            uri = recorder.uri;
        } catch (error) {
            // Android throws when stopped before any audio was captured.
            crashReporter.captureException(error, { source: 'useAudioRecorder.stop' });
        }
        await finish(uri);
        stopping.current = false;
    }, [recorder, finish, changePhase]);

    useEffect(() => {
        if (phase !== 'recording') return undefined;
        const timer = setInterval(() => {
            const status = recorder.getStatus();
            if (!status.isRecording) return;
            duration.current = status.durationMillis;
            setDurationMillis(status.durationMillis);
            const level = normalizeLevel(status.metering);
            history.current.push(level);
            setLevels((previous) => [...previous.slice(1), level]);
        }, TICK_MS);
        return () => clearInterval(timer);
    }, [phase, recorder]);

    return { phase, durationMillis, levels, start, pause, resume, stop };
}
