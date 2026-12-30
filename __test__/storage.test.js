import fs from 'fs';
import path from 'path';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths, cleanUp, reset } from 'expo-file-system';
import { parseM4a } from '../src/audio/m4a';
import { exportService } from '../src/services/ExportService';
import {
    deleteSessionAudio, makeAudioPermanent, probeDuration, reconcileRecordings, resolveSessionUri,
} from '../src/services/FileManager';

jest.mock('expo-file-system', () => require('./helpers/diskFileSystem'));
jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn(async () => true),
    shareAsync: jest.fn(async () => {}),
}));

const audio = fs.readFileSync(path.join(__dirname, 'fixtures/steps.m4a'));
const put = (folder, name, content = audio) => {
    if (!folder.exists) folder.create();
    const file = new File(folder, name);
    file.write(content);
    return file;
};
const session = (id, extra) => ({
    id, name: `Session ${id}`, date: '2026-12-01T10:00:00.000Z', duration: 12000, markers: [], peaks: [], ...extra,
});

beforeEach(() => {
    reset();
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(cleanUp);

test('a finished recording moves out of the cache', () => {
    const temp = put(Paths.cache, 'recording-1.m4a');
    const saved = makeAudioPermanent(temp.uri, '1');
    expect(saved.fileName).toBe('scoopcast_1.m4a');
    expect(new File(Paths.document, saved.fileName).exists).toBe(true);
    expect(new Directory(Paths.cache).list()).toHaveLength(0);
    expect(Math.round(probeDuration(saved.uri))).toBe(12000);
});

test('recordings still open after iOS moves the app folder in an update', () => {
    put(Paths.document, 'scoopcast_1.m4a');
    const old = session('1', { uri: 'file:///var/mobile/OLD-CONTAINER/Documents/scoopcast_1.m4a' });
    expect(resolveSessionUri(old)).toBe(new File(Paths.document, 'scoopcast_1.m4a').uri);
});

test('v1.0 recordings stranded in the cache are rescued', () => {
    const temp = put(new Directory(Paths.cache, 'Audio'), 'recording-abc.m4a');
    const [fixed, ...rest] = reconcileRecordings([session('7', { uri: temp.uri })]);
    expect(rest).toHaveLength(0);
    expect(fixed).toMatchObject({ id: '7', name: 'Session 7', fileName: 'scoopcast_7.m4a' });
    expect(new File(Paths.document, 'scoopcast_7.m4a').exists).toBe(true);
    expect(temp.exists).toBe(false);
});

test('finished audio that never reached the library comes back', () => {
    put(Paths.document, 'scoopcast_9.m4a');
    put(new Directory(Paths.cache, 'Audio'), 'recording-lost.m4a');
    const list = reconcileRecordings([]);
    expect(list.map((s) => s.name)).toEqual(['Recovered recording', 'Recovered recording']);
    expect(list.every((s) => s.duration === 12000 && resolveSessionUri(s))).toBe(true);
    // Running again must not duplicate anything.
    expect(reconcileRecordings(list)).toHaveLength(2);
});

test('unfinished audio and unrelated files are left alone', () => {
    put(new Directory(Paths.cache, 'Audio'), 'recording-cut.m4a', audio.subarray(0, 4000));
    put(Paths.document, 'something-else.m4a');
    expect(reconcileRecordings([])).toEqual([]);
    expect(new File(Paths.document, 'something-else.m4a').exists).toBe(true);
});

test('a session whose audio is gone stays listed and does not crash', () => {
    const missing = session('1', { uri: 'file:///gone/recording-x.m4a' });
    expect(reconcileRecordings([missing])).toEqual([missing]);
    expect(resolveSessionUri(missing)).toBeNull();
    expect(() => deleteSessionAudio(missing)).not.toThrow();
});

test('deleting removes the audio file', () => {
    put(Paths.document, 'scoopcast_1.m4a');
    deleteSessionAudio(session('1', { fileName: 'scoopcast_1.m4a' }));
    expect(new File(Paths.document, 'scoopcast_1.m4a').exists).toBe(false);
});

describe('sharing', () => {
    const markers = [
        { id: 'a', type: 'quote', time: 4000, start: 2000, end: 5000, note: '' },
        { id: 'b', type: 'check', time: 9000, start: 8000, end: 10000, note: 'numbers' },
    ];
    const saved = session('1', { fileName: 'scoopcast_1.m4a', markers });
    const shared = () => new File(Sharing.shareAsync.mock.calls[0][0]);
    const durationOf = (file) => {
        const data = new Uint8Array(fs.readFileSync(file.path));
        return parseM4a({ size: data.length, read: (o, l) => data.slice(o, o + l) }).durationMs;
    };

    beforeEach(() => put(Paths.document, 'scoopcast_1.m4a'));

    test('a clip holds only its moment', async () => {
        expect(await exportService.shareClip(saved, markers[0], 'The quote')).toBe(true);
        expect(shared().name).toBe('The-quote-clip.m4a');
        expect(Math.abs(durationOf(shared()) - 3000)).toBeLessThan(50);
    });

    test('a reel holds every moment', async () => {
        expect(await exportService.shareReel(saved)).toBe(true);
        expect(Math.abs(durationOf(shared()) - 5000)).toBeLessThan(80);
    });

    test('the full recording is copied, not moved', async () => {
        expect(await exportService.shareRecording(saved)).toBe(true);
        expect(shared().size).toBe(audio.length);
        expect(resolveSessionUri(saved)).not.toBeNull();
    });

    test('notes can be shared twice in a row', async () => {
        expect(await exportService.shareNotes(saved)).toBe(true);
        expect(await exportService.shareNotes(saved)).toBe(true);
        expect(fs.readFileSync(shared().path, 'utf8')).toContain('Fact-check: numbers');
    });

    test('a missing file reports failure instead of crashing', async () => {
        deleteSessionAudio(saved);
        expect(await exportService.shareClip(saved, markers[0], 'x')).toBe(false);
        expect(Sharing.shareAsync).not.toHaveBeenCalled();
    });
});
