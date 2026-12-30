import { useCallback } from 'react';
import { deleteSessionAudio } from '../services/FileManager';
import { analytics } from '../services/AnalyticsService';
import { crashReporter } from '../services/CrashReportingService';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { requireBiometricUnlock } from '../utils/Biometrics';
import { confirmDestructive } from '../utils/dialog';
import { plural } from '../utils/format';
import { buzzSuccess } from '../utils/haptics';

/** Confirms, checks biometrics if enabled, then deletes the audio and the entries. */
export function useDeleteRecording() {
    return useCallback(async (sessions) => {
        const one = sessions.length === 1;
        const confirmed = await confirmDestructive(
            one ? `Delete "${sessions[0].name}"?` : `Delete ${plural(sessions.length, 'recording')}?`,
            'The audio and its flags will be removed from this device. This cannot be undone.',
            'Delete',
        );
        if (!confirmed) return false;
        if (useSettingsStore.getState().biometricDelete
            && !(await requireBiometricUnlock(one ? 'delete this recording' : 'delete these recordings'))) {
            return false;
        }
        for (const session of sessions) {
            try {
                deleteSessionAudio(session);
            } catch (error) {
                crashReporter.captureException(error, { source: 'useDeleteRecording' });
            }
            useSessionStore.getState().deleteSession(session.id);
            analytics.sessionDeleted();
        }
        buzzSuccess();
        return true;
    }, []);
}
