// src/services/ExportService.js
//
// Export and sharing for ScoopCast recordings.
//
// FREE TIER: Share the raw M4A via the OS share sheet (native → any app).
// PRO TIER:  MP3 / WAV conversion via ffmpeg-kit-react-native (commented in).
//
// SETUP FOR PRO EXPORT:
//   npm install ffmpeg-kit-react-native
//   (requires a bare/dev-client build — not available in Expo Go)
//   Uncomment the FFmpegKit block in convertAndShare()

import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { crashReporter } from './CrashReportingService';
import { analytics } from './AnalyticsService';

// ─── PRODUCTION: Uncomment when ffmpeg-kit-react-native is installed ──────────
// import { FFmpegKit, ReturnCode } from 'ffmpeg-kit-react-native';
// ─────────────────────────────────────────────────────────────────────────────

export const EXPORT_FORMATS = {
    M4A: 'm4a',   // Free — native, no conversion
    MP3: 'mp3',   // Pro — ffmpeg conversion
    WAV: 'wav',   // Pro — ffmpeg conversion
};

class ExportService {

    /**
     * Share the raw M4A file via the OS share sheet. Available to all users.
     *
     * @param {string} uri    - File URI of the M4A recording
     * @param {string} name   - Session name for the filename
     * @returns {Promise<boolean>} true if shared successfully
     */
    async shareM4A(uri, name = 'recording') {
        try {
            const isAvailable = await Sharing.isAvailableAsync();
            if (!isAvailable) {
                console.warn('[ExportService] Sharing not available on this device');
                return false;
            }

            const safeName = name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
            const shareUri = `${FileSystem.cacheDirectory}${safeName}.m4a`;

            // Copy to cache with a clean filename before sharing
            await FileSystem.copyAsync({ from: uri, to: shareUri });

            await Sharing.shareAsync(shareUri, {
                mimeType: 'audio/m4a',
                dialogTitle: `Share "${name}"`,
                UTI: 'public.mpeg-4-audio',
            });

            analytics.sessionExported({ format: EXPORT_FORMATS.M4A });
            return true;

        } catch (error) {
            crashReporter.captureException(error, { source: 'ExportService.shareM4A' });
            return false;
        }
    }

    /**
     * Convert to MP3 or WAV and share. Pro-only — gated by useFeatureGate('export').
     *
     * @param {string} uri       - Source M4A URI
     * @param {string} name      - Session name
     * @param {'mp3'|'wav'} format
     * @returns {Promise<boolean>}
     */
    async convertAndShare(uri, name = 'recording', format = EXPORT_FORMATS.MP3) {
        try {
            const safeName = name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
            const outputUri = `${FileSystem.cacheDirectory}${safeName}.${format}`;

            // ─── PRODUCTION ───────────────────────────────────────────────────
            // const command = format === EXPORT_FORMATS.MP3
            //   ? `-i "${uri}" -codec:a libmp3lame -qscale:a 2 "${outputUri}"`
            //   : `-i "${uri}" -ar 44100 -ac 2 -c:a pcm_s16le "${outputUri}"`;
            //
            // const session = await FFmpegKit.execute(command);
            // const returnCode = await session.getReturnCode();
            //
            // if (!ReturnCode.isSuccess(returnCode)) {
            //   throw new Error(`FFmpeg failed with code: ${returnCode}`);
            // }
            // ─────────────────────────────────────────────────────────────────

            // Stub: copy the M4A as-is for UI testing (real conversion needs FFmpeg)
            await FileSystem.copyAsync({ from: uri, to: outputUri });

            await Sharing.shareAsync(outputUri, {
                mimeType: format === EXPORT_FORMATS.MP3 ? 'audio/mpeg' : 'audio/wav',
                dialogTitle: `Export "${name}" as ${format.toUpperCase()}`,
            });

            analytics.sessionExported({ format });
            return true;

        } catch (error) {
            crashReporter.captureException(error, { source: 'ExportService.convertAndShare' });
            return false;
        }
    }
}

export const exportService = new ExportService();
