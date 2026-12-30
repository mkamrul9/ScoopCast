// User preferences. Every setting here changes real behaviour; don't add one
// that isn't wired up.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const LOOK_BACK_CHOICES = [5, 10, 15, 30]; // seconds

export const useSettingsStore = create(
    persist(
        (set) => ({
            lookBackSeconds: 10,
            highQuality: true,
            biometricDelete: true,
            onboarded: false,
            reviewRequested: false,
            update: (changes) => set(changes),
        }),
        {
            name: 'scoopcast-settings-v2',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
