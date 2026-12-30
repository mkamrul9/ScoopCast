// src/hooks/useFeatureGate.js
//
// Feature-gating hook — every component that needs to check or enforce a Pro
// limit should call this hook instead of reading the store directly.
//
// USAGE:
//   const { allowed, remaining, showPaywall } = useFeatureGate('export');
//   <Pressable onPress={allowed ? doExport : showPaywall} />
//
// The `trigger` string is sent to analytics so you can see which gate
// causes the most paywall impressions and iterate your pricing accordingly.

import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { useEntitlementStore, FREE_LIMITS } from '../store/useEntitlementStore';
import { useSessionStore } from '../store/useSessionStore';
import { analytics } from '../services/AnalyticsService';
import { FEATURES } from '../constants/features';

/**
 * @param {'export'|'cloud'|'transcription'|'sessions'|'markers'} feature
 * @param {Object} [context] - Extra context for limit checks (e.g. { markerCount })
 * @returns {{ allowed: boolean, remaining: number|null, showPaywall: () => void }}
 */
export function useFeatureGate(feature, context = {}) {
    const router = useRouter();
    const isPro = useEntitlementStore((state) => state.isPro);
    const canUseFeature = useEntitlementStore((state) => state.canUseFeature);
    const sessionCount = useSessionStore((state) => state.sessions.length);

    // ── Evaluate whether the action is allowed ─────────────────────────────
    let allowed = true;
    let remaining = null;

    // No purchases configured means no limits: never block someone from a
    // feature they have no way to unlock.
    switch (FEATURES.monetization ? feature : null) {
        case 'sessions': {
            // Free users: max 5 saved sessions
            if (!isPro) {
                remaining = Math.max(0, FREE_LIMITS.MAX_SESSIONS - sessionCount);
                allowed = sessionCount < FREE_LIMITS.MAX_SESSIONS;
            }
            break;
        }
        case 'markers': {
            // Free users: max 3 markers per session
            const { markerCount = 0 } = context;
            if (!isPro) {
                remaining = Math.max(0, FREE_LIMITS.MAX_MARKERS_PER_SESSION - markerCount);
                allowed = markerCount < FREE_LIMITS.MAX_MARKERS_PER_SESSION;
            }
            break;
        }
        case 'export':
        case 'cloud':
        case 'transcription': {
            allowed = canUseFeature(feature);
            break;
        }
        default:
            allowed = true;
    }

    // ── showPaywall ──────────────────────────────────────────────────────────
    const showPaywall = useCallback(() => {
        analytics.paywallShown({ trigger: feature });
        router.push('/paywall');
    }, [feature, router]);

    return { allowed, remaining, showPaywall };
}
