// src/store/useSessionStore.js
//
// Global atomic state for recording sessions using Zustand + persist middleware.
//
// WHY ASYNCSTORAGE INSTEAD OF THE OLD StorageService IN-MEMORY MAP:
//   The old StorageService used a plain JavaScript Map() in RAM.
//   Every app restart wiped it completely. AsyncStorage writes JSON to the
//   device's permanent SQLite-backed key-value store, so sessions survive
//   restarts, backgrounding, and OS cache wipes indefinitely.
//
// HOW PERSIST WORKS:
//   On first mount Zustand reads the stored JSON from AsyncStorage and
//   hydrates the store automatically — no manual loadSessions() call needed.
//   On every set() call, Zustand serialises the state back to AsyncStorage.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const useSessionStore = create(
    persist(
        (set) => ({
            // ── State ─────────────────────────────────────────────────────────
            sessions: [],

            // ── Actions ───────────────────────────────────────────────────────

            /**
             * Prepends a new session to the list and persists to AsyncStorage.
             * Called by Studio immediately after the file is moved to permanent storage.
             *
             * @param {Object} newSession - { id, uri, duration, markers, date, name }
             */
            addSession: (newSession) => {
                set((state) => ({
                    sessions: [newSession, ...state.sessions],
                }));
            },

            /**
             * Renames a session by id and persists the change.
             * The `name` field is used throughout (Library card, Settings count).
             *
             * @param {string} sessionId
             * @param {string} newName
             */
            renameSession: (sessionId, newName) => {
                set((state) => ({
                    sessions: state.sessions.map((s) =>
                        s.id === sessionId ? { ...s, name: newName } : s
                    ),
                }));
            },

            /**
             * Removes a session from the store by id and persists the change.
             * The caller is responsible for deleting the actual audio file via
             * deletePermanentFile() before calling this.
             *
             * @param {string} sessionId
             */
            deleteSession: (sessionId) => {
                set((state) => ({
                    sessions: state.sessions.filter((s) => s.id !== sessionId),
                }));
            },
        }),
        {
            name: 'scoopcast-sessions-v1', // AsyncStorage key — bump suffix to wipe old data on schema changes
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
