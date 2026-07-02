// src/services/TranscriptionService.js
//
// AI transcription via Whisper — the #1 reason users upgrade to ScoopCast Pro.
//
// ARCHITECTURE:
//   App → ScoopCast backend (Supabase Edge Function / Cloudflare Worker)
//       → OpenAI Whisper API
//       → Returns { text, segments: [{ start, end, text }] }
//
// WHY A BACKEND INSTEAD OF CALLING OPENAI DIRECTLY:
//   1. Your OpenAI API key stays server-side (never ships in the app bundle)
//   2. You can cache transcripts in your DB so users don't pay twice
//   3. You can add your own rate limiting and abuse prevention
//   4. Cost: Whisper is $0.006/minute — a 5-min scoop costs $0.03
//
// SETUP (when ready):
//   1. Create a Supabase project at supabase.com
//   2. Create an Edge Function: `supabase functions new transcribe`
//   3. Set EXPO_PUBLIC_TRANSCRIPTION_URL in your .env / EAS secrets
//   4. Uncomment the fetch() block below

import { crashReporter } from './CrashReportingService';
import { analytics } from './AnalyticsService';

// ── Types ─────────────────────────────────────────────────────────────────────
/**
 * @typedef {Object} TranscriptSegment
 * @property {number} start  - Start time in seconds
 * @property {number} end    - End time in seconds
 * @property {string} text   - Transcript text for this segment
 */

/**
 * @typedef {Object} TranscriptResult
 * @property {string} text           - Full transcript text
 * @property {TranscriptSegment[]} segments - Time-coded segments
 * @property {string} language       - Detected language code (e.g. 'en')
 * @property {number} durationSeconds
 */

class TranscriptionService {
    constructor() {
        // ─── PRODUCTION: set in .env ─────────────────────────────────────────
        // this._baseUrl = process.env.EXPO_PUBLIC_TRANSCRIPTION_URL;
        this._baseUrl = null; // stub — remove when backend is ready
    }

    /**
     * Transcribe a recording. Returns a full transcript with time-coded segments.
     * Fires analytics events for funnel tracking.
     *
     * @param {string} uri      - File URI of the M4A recording
     * @param {number} durationMs - Recording duration in milliseconds
     * @returns {Promise<TranscriptResult|null>}
     */
    async transcribe(uri, durationMs = 0) {
        analytics.transcriptionRequested({ durationMs });

        try {
            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const formData = new FormData();
            // formData.append('audio', {
            //   uri,
            //   name: 'recording.m4a',
            //   type: 'audio/m4a',
            // });
            //
            // const response = await fetch(`${this._baseUrl}/transcribe`, {
            //   method: 'POST',
            //   body: formData,
            //   headers: { 'Accept': 'application/json' },
            // });
            //
            // if (!response.ok) throw new Error(`Transcription API error: ${response.status}`);
            // const result = await response.json();
            // analytics.transcriptionCompleted({ durationMs, wordCount: result.text.split(' ').length });
            // return result;
            // ─────────────────────────────────────────────────────────────────

            // Stub: simulate a 1.5s network call then return mock transcript
            await new Promise((resolve) => setTimeout(resolve, 1500));

            const mockResult = this._mockTranscript(durationMs);
            analytics.transcriptionCompleted({
                durationMs,
                wordCount: mockResult.text.split(' ').length,
            });
            return mockResult;

        } catch (error) {
            crashReporter.captureException(error, { source: 'TranscriptionService.transcribe' });
            return null;
        }
    }

    // ── Stub helper — generates a plausible fake transcript ──────────────────
    _mockTranscript(durationMs) {
        const durationSec = Math.max(durationMs / 1000, 10);
        const sentences = [
            "Today I'm reporting live from the field on a developing story.",
            "The situation has been unfolding since early this morning.",
            "Witnesses on the ground describe a scene of organized calm.",
            "Officials have yet to release an official statement.",
            "We'll continue to follow this story as new details emerge.",
            "ScoopCast Pro transcription is working perfectly.",
            "This is a stub transcript — connect your backend to see real results.",
        ];
        const segments = [];
        const timePerSentence = durationSec / sentences.length;
        sentences.forEach((text, i) => {
            segments.push({
                start: i * timePerSentence,
                end: (i + 1) * timePerSentence,
                text,
            });
        });
        return {
            text: sentences.join(' '),
            segments,
            language: 'en',
            durationSeconds: durationSec,
        };
    }
}

export const transcriptionService = new TranscriptionService();
