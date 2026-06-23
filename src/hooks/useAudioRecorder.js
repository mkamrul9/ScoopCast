import { useState } from 'react';
import { Audio } from 'expo-av';


export function useAudioRecorder() {
    const [recording, setRecording] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [durationMillis, setDurationMillis] = useState(0);

    // We keep an array of 30 bars. -160 represents absolute silence.
    const [meteringLevels, setMeteringLevels] = useState(new Array(30).fill(-160));

    const startRecording = async () => {
        try {
            // Reset state for a pristine new session
            setDurationMillis(0);
            setMeteringLevels(new Array(30).fill(-160));

            // ALWAYS ensure we have permissions right before creating the session!
            const permission = await Audio.requestPermissionsAsync();
            if (permission.status !== 'granted') {
                console.error('[useAudioRecorder] Permission to access microphone was denied');
                return;
            }

            const { recording: newRecording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.HIGH_QUALITY,
                (status) => {
                    if (status.isRecording) {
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
                50 // The heartbeat interval: fire updates every 50ms
            );

            setRecording(newRecording);
            setIsRecording(true);

        } catch (err) {
            console.error('[useAudioRecorder] Failed to start audio engine:', err);
        }
    };

    const stopRecording = async () => {
        if (!recording) return null;

        try {
            await recording.stopAndUnloadAsync();
            const uri = recording.getURI(); // The physical local file path of the .m4a file

            setIsRecording(false);
            setRecording(null);

            // Return the compiled session payload for storage later
            return {
                uri,
                duration: durationMillis,
            };
        } catch (err) {
            console.error('[useAudioRecorder] Failed to gracefully halt audio engine:', err);
            return null;
        }
    };

    return {
        isRecording,
        durationMillis,
        meteringLevels,
        startRecording,
        stopRecording,
    };
}