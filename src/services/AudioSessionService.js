import { Audio } from 'expo-av';

class AudioSessionService {
    constructor() {
        this.isSessionConfigured = false;
    }

    /**
     * configures the physical device's audio hardware focus layers.
     * Forces execution lanes to persist across app background lock transitions.
     */
    async configureAudioHardware() {
        if (this.isSessionConfigured) return true;

        try {
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
                staysActiveInBackground: true,
                shouldDuckAndroid: true,
                playThroughEarpieceAndroid: false,
            });

            this.isSessionConfigured = true;
            return true;
        } catch (error) {
            console.error('[AudioSessionService] Structural error setting up OS hardware routing:', error);
            return false;
        }
    }

    /**
     * Asserts the validity of native system permission sets.
     * Returns a normalized tracking envelope.
     */
    async checkAndRequestPermissions() {
        try {
            const response = await Audio.getPermissionsAsync();

            if (response.status === 'granted') {
                return { granted: true, canAskAgain: response.canAskAgain };
            }

            if (response.status === 'denied' && !response.canAskAgain) {
                return { granted: false, canAskAgain: false };
            }

            const request = await Audio.requestPermissionsAsync();
            return { granted: request.status === 'granted', canAskAgain: request.canAskAgain };
        } catch (error) {
            console.error('[AudioSessionService] Internal exception raised during permission query:', error);
            return { granted: false, canAskAgain: false };
        }
    }
}

export const audioSessionManager = new AudioSessionService();