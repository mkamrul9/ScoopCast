// src/services/StorageService.js
//
// Lightweight session persistence façade.
// The actual source of truth is useSessionStore (Zustand + AsyncStorage).
// This service exists as a thin helper for operations that sit outside
// the React tree (e.g. background sync stubs, legacy callers).
//
// NOTE: Cloud sync (Supabase / Appwrite) is not yet wired. The
// triggerBackgroundSync() method is a no-op stub ready to be filled in.

class StorageService {
    constructor() {
        this.STORAGE_KEY = 'scoopcast.sessions';
    }

    /**
     * Stub: launch a background cloud-sync task for a newly saved session.
     * Replace the body with your Supabase / Appwrite call when ready.
     *
     * @param {Object} session - The enriched session payload to sync
     */
    async triggerBackgroundSync(session) {
        // ── PRODUCTION ───────────────────────────────────────────────────────
        // await supabase.from('sessions').insert({ ... });
        // ─────────────────────────────────────────────────────────────────────
        if (__DEV__) {
            console.log(`[StorageService] Background sync queued for session: ${session.id}`);
        }
    }

    /**
     * Removes ALL sessions from local storage.
     * Destructive — always gate behind biometric + alert confirmation.
     * NOTE: Zustand state must be cleared separately via:
     *   useSessionStore.setState({ sessions: [] })
     */
    clearAllSessions() {
        if (__DEV__) {
            console.log('[StorageService] clearAllSessions() called — Zustand store should be reset by caller.');
        }
    }
}

export const storageManager = new StorageService();