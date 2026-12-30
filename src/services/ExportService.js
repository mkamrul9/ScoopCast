// src/services/ExportService.js
//
// Everything that leaves the app goes through the OS share sheet, so the user
// always picks where it goes: full recordings, clips, reels, and text notes.

import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { parseM4a, writeClip } from '../audio/m4a';
import { audacityLabels, reelRanges, showNotes } from '../utils/flags';
import { safeFileName } from '../utils/format';
import { resolveSessionUri, withReader } from './FileManager';
import { crashReporter } from './CrashReportingService';
import { analytics } from './AnalyticsService';

const AUDIO = { mimeType: 'audio/mp4', UTI: 'public.mpeg-4-audio' };
const TEXT = { mimeType: 'text/plain', UTI: 'public.plain-text' };

/** An empty file in a scratch folder that is cleared before each share. */
const shareFile = (fileName) => {
    const folder = new Directory(Paths.cache, 'share');
    if (folder.exists) folder.delete();
    folder.create({ intermediates: true });
    return new File(folder, fileName);
};

const clipTo = (session, ranges, file) => {
    const source = resolveSessionUri(session);
    if (!source) throw new Error('Audio file is missing');
    file.create();
    const output = file.open();
    try {
        withReader(source, (reader) =>
            writeClip(reader, parseM4a(reader), ranges, (bytes) => output.writeBytes(bytes)));
    } finally {
        output.close();
    }
};

class ExportService {
    /** @returns {Promise<boolean>} false if sharing failed or is unavailable */
    async _share(format, fileName, type, fill) {
        try {
            if (!(await Sharing.isAvailableAsync())) return false;
            const file = shareFile(fileName);
            fill(file);
            await Sharing.shareAsync(file.uri, { ...type, dialogTitle: `Share ${fileName}` });
            analytics.sessionExported({ format });
            return true;
        } catch (error) {
            crashReporter.captureException(error, { source: `ExportService.${format}` });
            return false;
        }
    }

    shareRecording(session) {
        return this._share('recording', `${safeFileName(session.name)}.m4a`, AUDIO, (file) => {
            const source = resolveSessionUri(session);
            if (!source) throw new Error('Audio file is missing');
            new File(source).copy(file);
        });
    }

    shareClip(session, flag, title) {
        const name = `${safeFileName(title)}-clip.m4a`;
        return this._share('clip', name, AUDIO, (file) =>
            clipTo(session, [{ start: flag.start, end: flag.end }], file));
    }

    shareReel(session) {
        return this._share('reel', `${safeFileName(session.name)}-highlights.m4a`, AUDIO, (file) =>
            clipTo(session, reelRanges(session.markers), file));
    }

    shareNotes(session) {
        return this._share('notes', `${safeFileName(session.name)}-notes.txt`, TEXT, (file) =>
            file.write(showNotes(session)));
    }

    shareAudacityLabels(session) {
        return this._share('labels', `${safeFileName(session.name)}-labels.txt`, TEXT, (file) =>
            file.write(audacityLabels(session)));
    }
}

export const exportService = new ExportService();
