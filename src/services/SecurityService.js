// src/services/SecurityService.js
// Enterprise-grade secure storage using the device hardware-backed security:
//   iOS     -> Keychain  (hardware-encrypted)
//   Android -> Keystore  (hardware-backed)
//
// NEVER store JWTs, API keys, or sensitive tokens in plain AsyncStorage.
// This service is the single authoritative abstraction for all secret storage.

import * as SecureStore from 'expo-secure-store';

/**
 * Persists a sensitive value using the OS hardware security enclave.
 * On iOS the value is stored in the Keychain with WHEN_UNLOCKED_THIS_DEVICE_ONLY,
 * meaning it cannot be extracted via cloud backup or transferred to another device.
 *
 * @param {string} key   - Unique storage key (e.g. 'auth.jwt', 'api.key')
 * @param {string} value - The plaintext secret to encrypt and store
 * @returns {Promise<boolean>} true on success, false on failure
 */
export const saveSecureToken = async (key, value) => {
    try {
        await SecureStore.setItemAsync(key, value, {
            // Cannot be accessed when device is locked or via iCloud / ADB backup
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        });
        return true;
    } catch (error) {
        console.error(`[SecurityService] Failed to save secure token for key "${key}":`, error);
        return false;
    }
};

/**
 * Retrieves a previously stored secret from the hardware security enclave.
 *
 * @param {string} key - The storage key used during saveSecureToken
 * @returns {Promise<string|null>} The decrypted value, or null if not found / error
 */
export const getSecureToken = async (key) => {
    try {
        return await SecureStore.getItemAsync(key);
    } catch (error) {
        console.error(`[SecurityService] Failed to retrieve secure token for key "${key}":`, error);
        return null;
    }
};

/**
 * Removes a secret from the hardware security enclave.
 * Call this on logout or session expiry.
 *
 * @param {string} key - The storage key to delete
 * @returns {Promise<boolean>} true on success, false on failure
 */
export const deleteSecureToken = async (key) => {
    try {
        await SecureStore.deleteItemAsync(key);
        return true;
    } catch (error) {
        console.error(`[SecurityService] Failed to delete secure token for key "${key}":`, error);
        return false;
    }
};
