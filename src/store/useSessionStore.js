// src/store/useSessionStore.js
//
// Saved recordings and their flags, persisted to AsyncStorage.
//
// A session:
//   { id, name, date, duration, uri, fileName, markers, peaks }
// `markers` are flags (see utils/flags.js); `peaks` are 0..1 bar heights for
// the waveform. Use FileManager.resolveSessionUri() to get a playable path.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeFlag } from '../utils/flags';

/** v1.0 stored flags as a bare timestamp and had no waveform. */
export const migrateSessions = (state, version) => {
    if (version >= 1) return state;
    return {
        ...state,
        sessions: (state?.sessions ?? []).map((session) => ({
            ...session,
            peaks: session.peaks ?? [],
            markers: (session.markers ?? []).map((flag) => normalizeFlag(flag, session.duration)),
        })),
    };
};

const changeSession = (sessions, id, change) =>
    sessions.map((session) => (session.id === id ? { ...session, ...change(session) } : session));

export const useSessionStore = create(
    persist(
        (set) => ({
            sessions: [],

            setSessions: (sessions) => set({ sessions }),

            addSession: (session) =>
                set((state) => ({ sessions: [session, ...state.sessions] })),

            renameSession: (id, name) =>
                set((state) => ({ sessions: changeSession(state.sessions, id, () => ({ name })) })),

            // The caller deletes the audio file first (see useDeleteRecording).
            deleteSession: (id) =>
                set((state) => ({ sessions: state.sessions.filter((s) => s.id !== id) })),

            addFlag: (id, flag) =>
                set((state) => ({
                    sessions: changeSession(state.sessions, id, (session) => ({
                        markers: [...(session.markers ?? []), normalizeFlag(flag, session.duration)],
                    })),
                })),

            updateFlag: (id, flagId, changes) =>
                set((state) => ({
                    sessions: changeSession(state.sessions, id, (session) => ({
                        markers: session.markers.map((flag) =>
                            flag.id === flagId ? { ...flag, ...changes } : flag),
                    })),
                })),

            deleteFlag: (id, flagId) =>
                set((state) => ({
                    sessions: changeSession(state.sessions, id, (session) => ({
                        markers: session.markers.filter((flag) => flag.id !== flagId),
                    })),
                })),
        }),
        {
            name: 'scoopcast-sessions-v1',
            version: 1,
            migrate: migrateSessions,
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
