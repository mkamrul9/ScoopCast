// src/services/FileManager.js
//
// Owns the audio files on disk.
//
// The recorder writes to the cache folder, which the OS may empty at any time,
// so every finished recording is moved into the app's document folder.
//
// Sessions store a file *name*, not a full path. iOS moves the app to a new
// container on every update, so a saved absolute path stops working after the
// first App Store update.

import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { M4aError, parseM4a } from '../audio/m4a';
import { crashReporter } from './CrashReportingService';

const IS_WEB = Platform.OS === 'web'; // development preview only: keeps blob URLs
const PREFIX = 'scoopcast_';

const baseName = (uri) => decodeURIComponent((uri ?? '').split('?')[0].split('/').pop() ?? '');
const documentFile = (fileName) => new File(Paths.document, fileName);

// Where recordings can be left behind: expo-audio on iOS / Android, and the
// expo-av folder used by ScoopCast 1.0 on iOS.
const cacheFolders = () => [
    Paths.cache,
    new Directory(Paths.cache, 'Audio'),
    new Directory(Paths.cache, 'AV'),
];

/** Runs `use` with a random-access reader over a recording. */
export const withReader = (uri, use) => {
    const file = new File(uri);
    const handle = file.open();
    try {
        return use({
            size: file.size,
            read: (offset, length) => {
                handle.offset = offset;
                return handle.readBytes(length);
            },
        });
    } finally {
        handle.close();
    }
};

/** Exact length of a recording in ms, or null if the file can't be read. */
export const probeDuration = (uri) => {
    if (IS_WEB) return null;
    try {
        return Math.round(withReader(uri, (reader) => parseM4a(reader).durationMs));
    } catch (error) {
        if (!(error instanceof M4aError)) {
            crashReporter.captureException(error, { source: 'FileManager.probeDuration' });
        }
        return null;
    }
};

/**
 * Moves a finished recording into permanent storage.
 * @returns {{ uri: string, fileName: string | null }}
 */
export const makeAudioPermanent = (tempUri, sessionId) => {
    if (IS_WEB) return { uri: tempUri, fileName: null };
    const fileName = `${PREFIX}${sessionId}.m4a`;
    try {
        const file = new File(tempUri);
        file.move(documentFile(fileName));
        return { uri: documentFile(fileName).uri, fileName };
    } catch (error) {
        // Keep the recording reachable; reconcileRecordings() retries the move
        // on the next launch.
        crashReporter.captureException(error, { source: 'FileManager.makeAudioPermanent' });
        return { uri: tempUri, fileName: null };
    }
};

/** Where a session's audio is right now, or null if the file is gone. */
export const resolveSessionUri = (session) => {
    if (IS_WEB) return session.uri ?? null;
    const fileName = session.fileName ?? baseName(session.uri);
    if (!fileName) return null;
    const found = [Paths.document, ...cacheFolders()]
        .map((folder) => new File(folder, fileName))
        .find((file) => file.exists);
    return found?.uri ?? null;
};

export const deleteSessionAudio = (session) => {
    if (IS_WEB) return;
    const uri = resolveSessionUri(session);
    if (uri) new File(uri).delete();
};

/** Total bytes used by saved recordings. */
export const recordingsSize = (sessions) => {
    if (IS_WEB) return 0;
    return sessions.reduce((sum, session) => {
        const uri = resolveSessionUri(session);
        return sum + (uri ? new File(uri).size ?? 0 : 0);
    }, 0);
};

const listAudio = (directory) => {
    if (!directory.exists) return [];
    return directory.list().filter((item) => item instanceof File && item.uri.endsWith('.m4a'));
};

/**
 * Repairs the library at launch.
 *
 * - v1.0 never managed to move recordings out of the cache. Any that survive
 *   are moved to permanent storage now.
 * - Finished audio files that no session points to (the app was killed between
 *   stopping and saving) come back as "Recovered recording".
 *
 * Must run before the first recording of a launch starts.
 * @returns {Object[]} the repaired session list
 */
export const reconcileRecordings = (sessions) => {
    if (IS_WEB) return sessions;

    const repaired = sessions.map((session) => {
        if (session.fileName && documentFile(session.fileName).exists) return session;
        const uri = resolveSessionUri(session);
        if (!uri) return session;
        const name = baseName(uri);
        if (documentFile(name).exists) return { ...session, uri, fileName: name };
        const moved = makeAudioPermanent(uri, session.id);
        return moved.fileName ? { ...session, ...moved } : session;
    });

    const known = new Set(repaired.map((session) => session.fileName ?? baseName(session.uri)));
    const strays = [
        ...listAudio(Paths.document).filter((file) => file.name.startsWith(PREFIX)),
        ...cacheFolders().flatMap(listAudio).filter((file) => file.name.startsWith('recording-')),
    ].filter((file) => !known.has(file.name));

    const recovered = [];
    for (const file of strays) {
        const duration = probeDuration(file.uri);
        if (!duration || duration < 1000) continue; // unfinished file: no index to play from
        const createdAt = new Date(file.modificationTime || Date.now());
        const id = `r${createdAt.getTime()}${recovered.length}`;
        const saved = file.name.startsWith(PREFIX)
            ? { uri: file.uri, fileName: file.name }
            : makeAudioPermanent(file.uri, id);
        if (!saved.fileName) continue;
        recovered.push({
            id,
            ...saved,
            duration,
            markers: [],
            peaks: [],
            date: createdAt.toISOString(),
            name: 'Recovered recording',
        });
    }
    if (!recovered.length) return repaired;
    return [...repaired, ...recovered].sort((a, b) => (a.date < b.date ? 1 : -1));
};
