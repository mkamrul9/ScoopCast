import { useState, useCallback, useRef } from 'react';
import { Audio } from 'expo-av';

/**
 * useAudioRecorder
 *
 * Custom hook that manages the full lifecycle of an audio recording session:
 *   - Permission requests
 *   - Recording start / stop
 *   - Real-time metering level updates (for waveform visualisation)
 *   - Duration tracking
 *
 * PERFORMANCE NOTES:
 * - `startRecording` and `stopRecording` are wrapped in `useCallback` with
 *   stable dependency arrays so their references never change between renders.
 *   This is critical: the parent component (RecordingConsole) re-renders every
 *   50ms due to the metering update. Without useCallback, new function objects
 *   would be created 20 times per second, defeating React.memo on child components.
 *
 * - `durationMillis` is tracked both as React state (for UI updates) AND as a
 *   ref (to avoid stale closures inside the status callback). The ref is the
 *   source of truth for `stopRecording`, the state drives the display.
 */
export function useAudioRecorder() {
    const [recording, setRecording] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [durationMillis, setDurationMillis] = useState(0);

    // We keep an array of 30 bars. -160 represents absolute silence.
    const [meteringLevels, setMeteringLevels] = useState(new Array(30).fill(-160));

    // Ref to hold the live duration without creating stale closures in callbacks
    const durationRef = useRef(0);
    // Ref to hold the recording object without triggering re-renders
    const recordingRef = useRef(null);

    /**
     * Starts a new recording session.
     * Always wrapped in useCallback with an empty dependency array —
     * this function never needs to change after mount.
     */
    const startRecording = useCallback(async () => {
        try {
            // Reset state for a pristine new session
            durationRef.current = 0;
            setDurationMillis(0);
            setMeteringLevels(new Array(30).fill(-160));

            // ALWAYS ensure we have permissions right before creating the session!
            const permission = await Audio.requestPermissionsAsync();
            if (permission.status !== 'granted') {
                console.error('[useAudioRecorder] Permission to access microphone was denied');
                return { permissionDenied: true };
            }

            const { recording: newRecording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.HIGH_QUALITY,
                (status) => {
                    if (status.isRecording) {
                        // Update both the ref (stale-closure-safe) and state (UI-driving)
                        durationRef.current = status.durationMillis;
                        setDurationMillis(status.durationMillis);

                        // Extract the metering dB level
                        if (status.metering !== undefined) {
                            setMeteringLevels((prev) => {
                                // Circular array: remove the oldest (index 0), push the newest to the end
                                return [...prev.slice(1), status.metering];
                            });
                        }
                    }
                },
                50 // The heartbeat interval: fire updates every 50ms (one per frame at 20fps metering)
            );

            recordingRef.current = newRecording;
            setRecording(newRecording);
            setIsRecording(true);

        } catch (err) {
            console.error('[useAudioRecorder] Failed to start audio engine:', err);
        }
    }, []); // No dependencies — safe to memoize forever

    /**
     * Stops the active recording session and returns the session data.
     * Uses recordingRef to avoid a stale closure on the recording object.
     * Uses durationRef to capture the final precise duration.
     *
     * @returns {Promise<{uri: string, duration: number}|null>}
     */
    const stopRecording = useCallback(async () => {
        // Use the ref so we always have the latest recording object
        const activeRecording = recordingRef.current;
        if (!activeRecording) return null;

        try {
            await activeRecording.stopAndUnloadAsync();
            const uri = activeRecording.getURI(); // The physical local file path of the .m4a file

            setIsRecording(false);
            setRecording(null);
            recordingRef.current = null;

            // Return the compiled session payload for storage later
            return {
                uri,
                duration: durationRef.current, // Use ref for the precise final value
            };
        } catch (err) {
            console.error('[useAudioRecorder] Failed to gracefully halt audio engine:', err);
            return null;
        }
    }, []); // No dependencies — uses refs for accuracy, safe to memoize forever

    return {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording,
    };
}