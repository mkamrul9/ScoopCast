// src/store/useEntitlementStore.js
//
// Global entitlement state — single source of truth for whether the current
// user has an active Pro subscription.
//
// ARCHITECTURE:
//   This store is populated by PurchaseService.syncEntitlements() which is
//   called on app boot and whenever RevenueCat fires a CustomerInfo update.
//   Every screen that needs to gate a feature calls useEntitlementStore()
//   instead of querying RevenueCat directly — keeping UI components lean.
//
// FREE TIER LIMITS (edit here, reflected everywhere):
//   MAX_FREE_SESSIONS   = 5   — after which the user must upgrade to save more
//   MAX_FREE_MARKERS    = 3   — per recording session
//   FREE_SAMPLE_RATE    = 96  — kHz
//   PRO_SAMPLE_RATE     = 192 — kHz

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Free tier limits — the only file you need to touch to change them ─────────
export const FREE_LIMITS = {
    MAX_SESSIONS: 5,
    MAX_MARKERS_PER_SESSION: 3,
    SAMPLE_RATE_KHZ: 96,
};

export const PRO_LIMITS = {
    MAX_SESSIONS: Infinity,
    MAX_MARKERS_PER_SESSION: Infinity,
    SAMPLE_RATE_KHZ: 192,
};

// ── Store ─────────────────────────────────────────────────────────────────────
export const useEntitlementStore = create(
    persist(
        (set, get) => ({
            // ── State ──────────────────────────────────────────────────────────
            isPro: false,
            isLoading: true,           // true until first RevenueCat check completes
            activeProductId: null,     // e.g. 'scoopcast_pro_monthly'
            expirationDate: null,      // ISO string or null

            // ── Actions ────────────────────────────────────────────────────────

            /**
             * Called by PurchaseService after every RevenueCat CustomerInfo update.
             *
             * @param {boolean} isPro
             * @param {string|null} activeProductId
             * @param {string|null} expirationDate - ISO date string
             */
            setEntitlement: ({ isPro, activeProductId, expirationDate }) => {
                set({ isPro, activeProductId, expirationDate, isLoading: false });
            },

            /** Mark loading complete (called if RevenueCat check fails gracefully). */
            setLoaded: () => set({ isLoading: false }),

            /**
             * Convenience helper — returns the effective limits for the current user.
             * @returns {{ MAX_SESSIONS, MAX_MARKERS_PER_SESSION, SAMPLE_RATE_KHZ }}
             */
            getLimits: () => (get().isPro ? PRO_LIMITS : FREE_LIMITS),

            /**
             * Check if a specific feature is available to the current user.
             * Used by useFeatureGate hook.
             *
             * @param {'export'|'cloud'|'transcription'|'unlimited_sessions'|'unlimited_markers'} feature
             * @returns {boolean}
             */
            canUseFeature: (feature) => {
                const { isPro } = get();
                const PRO_ONLY_FEATURES = ['export', 'cloud', 'transcription'];
                if (PRO_ONLY_FEATURES.includes(feature)) return isPro;
                return true; // Free features always allowed
            },
        }),
        {
            name: 'scoopcast-entitlements-v1',
            storage: createJSONStorage(() => AsyncStorage),
            // Don't persist isLoading — always start fresh on boot
            partialize: (state) => ({
                isPro: state.isPro,
                activeProductId: state.activeProductId,
                expirationDate: state.expirationDate,
            }),
        }
    )
);
