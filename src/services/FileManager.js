// src/services/FileManager.js
//
// Moves recorded audio files from the OS volatile cache (FileSystem.cacheDirectory)
// into the app's permanent document sandbox (FileSystem.documentDirectory).
//
// WHY THIS IS NECESSARY:
//   When expo-av records audio it writes to FileSystem.cacheDirectory.
//   The OS (Android + iOS) treats this folder as expendable and wipes it
//   automatically when the device is low on RAM or storage. This is why
//   recordings appear to "vanish" after the app is backgrounded or the
//   phone restarts. Moving the file into documentDirectory places it
//   under the app's permanent sandbox that survives restarts indefinitely.

import * as FileSystem from 'expo-file-system';

/**
 * Atomically moves a temporary recording from the volatile cache into the
 * app's permanent document directory.
 *
 * @param {string} tempUri   - The `file://...` URI returned by expo-av stopAsync
 * @param {string} sessionId - A unique ID used to name the final file
 * @returns {Promise<string>} The permanent URI (falls back to tempUri on error)
 */
export const makeAudioPermanent = async (tempUri, sessionId) => {
    try {
        const fileName = `scoopcast_${sessionId}.m4a`;
        const permanentUri = `${FileSystem.documentDirectory}${fileName}`;

        await FileSystem.moveAsync({
            from: tempUri,
            to: permanentUri,
        });

        console.log(`[FileManager] Moved recording to permanent store: ${permanentUri}`);
        return permanentUri;
    } catch (error) {
        console.error('[FileManager] Failed to make file permanent — falling back to tempUri:', error);
        return tempUri; // Graceful degradation: at least the session record is saved
    }
};

/**
 * Deletes an audio file from the permanent document directory.
 * Always call this when deleting a session so the file bytes are freed.
 * idempotent: true means it won't throw if the file is already gone.
 *
 * @param {string} uri - The permanent URI of the audio file to delete
 */
export const deletePermanentFile = async (uri) => {
    if (!uri) return;
    try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
        console.log(`[FileManager] Deleted permanent file: ${uri}`);
    } catch (error) {
        // The file may have already been cleaned up by the OS — not fatal
        console.warn('[FileManager] File already gone from disk or delete failed:', error);
    }
};
