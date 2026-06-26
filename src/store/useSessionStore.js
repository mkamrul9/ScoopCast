// src/store/useSessionStore.js
//
// Global atomic state for recording sessions using Zustand.
// This eliminates the React Context re-render bottleneck:
//   - The Studio tab can write a new session without re-rendering itself.
//   - The Library tab subscribes only to `sessions` and updates instantly.
//
// NOTE: StorageService uses an in-memory Map, so `sessions` is initialized
// to [] and populated lazily on first library focus via `loadSessions()`.

import { create } from 'zustand';
import { storageManager } from '../services/StorageService';

export const useSessionStore = create((set) => ({
    // ── State ─────────────────────────────────────────────────────────────────
    sessions: [],

    // ── Actions ───────────────────────────────────────────────────────────────

    /**
     * Loads all sessions from the StorageService into global state.
     * Call this inside `useFocusEffect` on the Library tab so the list
     * is always fresh when the user switches to it.
     */
    loadSessions: () => {
        const loaded = storageManager.getAllLocalSessions();
        set({ sessions: loaded });
    },

    /**
     * Saves a new session to StorageService and pushes it into global state.
     * The Library tab will instantly reflect the change without a re-fetch.
     *
     * @param {Object} newSession - { id, uri, duration, markers, date, name }
     */
    addSession: (newSession) => {
        const updatedSessions = storageManager.saveSessionLocally(newSession);
        set({ sessions: updatedSessions });
    },

    /**
     * Renames a session both in StorageService and in global state.
     *
     * @param {string} sessionId
     * @param {string} newName
     */
    renameSession: (sessionId, newName) => {
        const updatedSessions = storageManager.renameSession(sessionId, newName);
        set({ sessions: updatedSessions });
    },

    /**
     * Deletes a session from StorageService and removes it from global state.
     * Always gate this behind biometric authentication before calling.
     *
     * @param {string} sessionId
     */
    deleteSession: (sessionId) => {
        const updatedSessions = storageManager.deleteSession(sessionId);
        set({ sessions: updatedSessions });
    },
}));
