// src/services/AnalyticsService.js
//
// Lightweight product analytics — tracks key user actions to understand
// where the funnel drops off and which Pro features drive conversions.
//
// PRIVACY PRINCIPLE: We NEVER track audio content, file contents, or PII.
// Only event names + anonymous metadata (duration numbers, counts).
//
// HOW TO WIRE POSTHOG (when ready):
//   npm install posthog-react-native
//   Replace the _send() stub with:
//     import PostHog from 'posthog-react-native';
//     PostHog.capture(event, props);

class AnalyticsService {
    constructor() {
        this._queue = [];
        this._initialized = false;
        this._anonymousId = null;
    }

    /**
     * Call once from the root layout on app boot.
     * In production: initialize PostHog / Amplitude SDK here.
     */
    init() {
        if (this._initialized) return;
        this._initialized = true;
        console.log('[Analytics] Service initialized (stub mode — swap for PostHog in production)');
    }

    // ── Public event helpers ──────────────────────────────────────────────────

    /** User pressed record and a session began. */
    recordingStarted() {
        this._send('recording_started');
    }

    /** User stopped recording. `durationMs` helps understand session lengths. */
    recordingStopped({ durationMs, markerCount }) {
        this._send('recording_stopped', { durationMs, markerCount });
    }

    /** User dropped a marker flag during a recording. */
    markerAdded({ durationMs }) {
        this._send('marker_added', { atMs: durationMs });
    }

    /** User hit a feature that requires Pro — they will see the paywall. */
    paywallShown({ trigger }) {
        this._send('paywall_shown', { trigger });
    }

    /** User tapped "Subscribe" on the paywall. */
    purchaseStarted({ plan }) {
        this._send('purchase_started', { plan });
    }

    /** RevenueCat confirmed the purchase. */
    purchaseCompleted({ plan, revenueUsd }) {
        this._send('purchase_completed', { plan, revenueUsd });
    }

    /** User dismissed paywall without subscribing. */
    paywallDismissed({ trigger }) {
        this._send('paywall_dismissed', { trigger });
    }

    /** User tapped "Transcribe" on a session. */
    transcriptionRequested({ durationMs }) {
        this._send('transcription_requested', { durationMs });
    }

    /** Transcription finished successfully. */
    transcriptionCompleted({ durationMs, wordCount }) {
        this._send('transcription_completed', { durationMs, wordCount });
    }

    /** User exported a session. */
    sessionExported({ format }) {
        this._send('session_exported', { format });
    }

    /** User deleted a session. */
    sessionDeleted() {
        this._send('session_deleted');
    }

    /** Onboarding completed (user tapped Start Free). */
    onboardingCompleted() {
        this._send('onboarding_completed');
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    _send(event, properties = {}) {
        const payload = {
            event,
            properties,
            timestamp: new Date().toISOString(),
        };
        this._queue.push(payload);

        // ─── PRODUCTION SWAP POINT ────────────────────────────────────────────
        // Replace the line below with your analytics SDK call, e.g.:
        //   PostHog.capture(event, properties);
        // ─────────────────────────────────────────────────────────────────────
        if (__DEV__) {
            console.log(`[Analytics] ${event}`, properties);
        }
    }
}

export const analytics = new AnalyticsService();
