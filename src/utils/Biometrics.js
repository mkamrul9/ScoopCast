// src/utils/Biometrics.js
// Biometric gating utility for high-risk, irreversible actions
// (e.g. deleting a recording session).
//
// Uses expo-local-authentication which maps to:
//   iOS     -> Face ID / Touch ID
//   Android -> Fingerprint / Face Unlock
//
// DESIGN DECISION: If the device has no biometric hardware or no enrolled
// biometrics, we return `true` (allow the action) rather than blocking the user.
// This ensures the app is fully usable on simulators and basic devices.

import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Prompts the user to authenticate with device biometrics before
 * executing a sensitive action.
 *
 * @param {string} actionReason - Short description shown in the system prompt
 *   e.g. 'delete this recording' -> "Authenticate to delete this recording"
 * @returns {Promise<boolean>} true if authenticated (or biometrics unavailable), false if denied/cancelled
 */
export const requireBiometricUnlock = async (actionReason) => {
    try {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();

        // Graceful fallback: allow the action on devices without biometric support
        if (!hasHardware || !isEnrolled) {
            console.warn('[Biometrics] No biometric hardware or enrollment found — allowing action without gate.');
            return true;
        }

        const result = await LocalAuthentication.authenticateAsync({
            promptMessage: `Authenticate to ${actionReason}`,
            cancelLabel: 'Cancel',
            disableDeviceFallback: false, // Allow PIN / pattern as fallback
        });

        if (!result.success) {
            console.log(`[Biometrics] Authentication failed or cancelled: ${result.error}`);
        }

        return result.success;
    } catch (error) {
        console.error('[Biometrics] Unexpected error during authentication:', error);
        // On error, deny the action to be safe
        return false;
    }
};
