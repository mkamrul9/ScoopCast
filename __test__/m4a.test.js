import fs from 'fs';
import path from 'path';
import { M4aError, parseM4a, writeClip } from '../src/audio/m4a';

// 12 seconds of AAC made with ffmpeg; every second has its own pitch.
const bytes = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures/steps.m4a')));
const readerFor = (data) => ({
    size: data.length,
    read: (offset, length) => data.slice(offset, offset + length),
});

const clip = (...ranges) => {
    const source = readerFor(bytes);
    const parts = [];
    const { durationMs } = writeClip(source, parseM4a(source), ranges, (part) => parts.push(part));
    return { durationMs, data: new Uint8Array(Buffer.concat(parts)) };
};

const frame = (data, info, i) =>
    Buffer.from(data.slice(info.offsets[i], info.offsets[i] + info.sizes[i])).toString('hex');

test('reads the length of a recording', () => {
    expect(Math.round(parseM4a(readerFor(bytes)).durationMs)).toBe(12000);
});

test('a clip is a valid recording holding exactly the requested frames', () => {
    const source = parseM4a(readerFor(bytes));
    const { data, durationMs } = clip({ start: 3000, end: 6000 });
    const result = parseM4a(readerFor(data));

    expect(Math.abs(durationMs - 3000)).toBeLessThan(50);
    expect(result.durationMs).toBeCloseTo(durationMs, 3);

    const first = Math.floor((source.startTicks + 3 * source.timescale) / 1024);
    expect(frame(data, result, 0)).toBe(frame(bytes, source, first));
    const last = result.sizes.length - 1;
    expect(frame(data, result, last)).toBe(frame(bytes, source, first + last));
});

test('a reel joins several moments', () => {
    const { data, durationMs } = clip({ start: 1000, end: 2000 }, { start: 7000, end: 9000 });
    expect(Math.abs(durationMs - 3000)).toBeLessThan(80);
    expect(parseM4a(readerFor(data)).durationMs).toBeCloseTo(durationMs, 3);
});

test('a range past the end stops at the end', () => {
    expect(clip({ start: 11000, end: 99000 }).durationMs).toBeLessThan(1100);
    expect(() => clip({ start: 50000, end: 60000 })).toThrow(M4aError);
});

test('a recording that was cut off mid-save is reported, not misread', () => {
    const info = Buffer.from(bytes).indexOf('moov');
    expect(() => parseM4a(readerFor(bytes.slice(0, info - 4)))).toThrow(M4aError);
    expect(() => parseM4a(readerFor(new Uint8Array(0)))).toThrow(M4aError);
});
