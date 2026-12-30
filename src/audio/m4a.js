// src/audio/m4a.js
//
// Cuts clips out of an M4A recording without re-encoding it.
//
// An M4A file is an index (`moov`) plus raw AAC frames (`mdat`). Each frame is
// about 23ms and can be copied as-is, so a clip is just "a new index + the
// frames we want". That makes cutting instant, lossless, and free of native
// dependencies such as ffmpeg.
//
// The code never loads the whole recording. It works against a `reader`:
//   { size: number, read(offset, length): Uint8Array }
// so an hour-long file only costs its index plus the clip itself.

const COPY_CHUNK_BYTES = 256 * 1024;
const FRAMES_PER_CHUNK = 43; // ~1 second of audio per chunk in the output

export class M4aError extends Error {}

// ── Reading ──────────────────────────────────────────────────────────────────

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const typeAt = (bytes, offset) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

const readUint64 = (view, offset) => view.getUint32(offset) * 2 ** 32 + view.getUint32(offset + 4);

/** Lists the boxes directly inside `bytes`, as subarrays without their headers. */
function childBoxes(bytes) {
    const view = viewOf(bytes);
    const boxes = [];
    let offset = 0;
    while (offset + 8 <= bytes.length) {
        let size = view.getUint32(offset);
        let header = 8;
        if (size === 1) {
            size = readUint64(view, offset + 8);
            header = 16;
        } else if (size === 0) {
            size = bytes.length - offset;
        }
        if (size < header || offset + size > bytes.length) break;
        boxes.push({
            type: typeAt(bytes, offset + 4),
            body: bytes.subarray(offset + header, offset + size),
            raw: bytes.subarray(offset, offset + size),
        });
        offset += size;
    }
    return boxes;
}

const findBox = (bytes, ...path) => {
    let current = bytes;
    let found = null;
    for (const type of path) {
        found = childBoxes(current).find((box) => box.type === type);
        if (!found) return null;
        current = found.body;
    }
    return found;
};

const requireBox = (bytes, ...path) => {
    const box = findBox(bytes, ...path);
    if (!box) throw new M4aError(`Missing ${path.join('/')} box`);
    return box;
};

/** Walks the top level of the file and returns the contents of `moov`. */
function readMoov(reader) {
    let offset = 0;
    while (offset + 8 <= reader.size) {
        const head = reader.read(offset, Math.min(16, reader.size - offset));
        const view = viewOf(head);
        let size = view.getUint32(0);
        let header = 8;
        if (size === 1) {
            size = readUint64(view, 8);
            header = 16;
        } else if (size === 0) {
            size = reader.size - offset;
        }
        if (size < header) break;
        if (typeAt(head, 4) === 'moov') return reader.read(offset + header, size - header);
        offset += size;
    }
    throw new M4aError('Recording has no index; it was probably cut off before it finished saving');
}

function audioTrack(moov) {
    for (const box of childBoxes(moov)) {
        if (box.type !== 'trak') continue;
        const hdlr = findBox(box.body, 'mdia', 'hdlr');
        if (hdlr && typeAt(hdlr.body, 8) === 'soun') return box.body;
    }
    throw new M4aError('No audio track found');
}

/** Encoder delay recorded in the edit list, in media timescale units. */
function mediaStart(trak) {
    const elst = findBox(trak, 'edts', 'elst');
    if (!elst) return 0;
    const view = viewOf(elst.body);
    const wide = view.getUint8(0) === 1;
    const count = view.getUint32(4);
    const entryBytes = wide ? 20 : 12;
    for (let i = 0; i < count; i++) {
        const at = 8 + i * entryBytes + (wide ? 8 : 4);
        const time = wide ? readUint64(view, at) : view.getInt32(at);
        // -1 marks an empty edit (leading silence), which holds no frames.
        if (time >= 0 && time < 2 ** 63) return time;
    }
    return 0;
}

/**
 * Parses the index of a recording.
 * @param {{ size: number, read: (offset: number, length: number) => Uint8Array }} reader
 */
export function parseM4a(reader) {
    const trak = audioTrack(readMoov(reader));

    const mdhd = viewOf(requireBox(trak, 'mdia', 'mdhd').body);
    const timescale = mdhd.getUint32(mdhd.getUint8(0) === 1 ? 20 : 12);
    if (!timescale) throw new M4aError('Invalid timescale');

    const stbl = requireBox(trak, 'mdia', 'minf', 'stbl').body;

    // Frame sizes
    const stsz = viewOf(requireBox(stbl, 'stsz').body);
    const fixedSize = stsz.getUint32(4);
    const frameCount = stsz.getUint32(8);
    if (!frameCount) throw new M4aError('Recording is empty');
    const sizes = new Uint32Array(frameCount);
    for (let i = 0; i < frameCount; i++) sizes[i] = fixedSize || stsz.getUint32(12 + i * 4);

    // Frame durations, as runs of [count, delta]
    const stts = viewOf(requireBox(stbl, 'stts').body);
    const runs = [];
    let totalTicks = 0;
    for (let i = 0, n = stts.getUint32(4); i < n; i++) {
        const count = stts.getUint32(8 + i * 8);
        const delta = stts.getUint32(12 + i * 8);
        runs.push({ count, delta });
        totalTicks += count * delta;
    }

    // Frame positions: chunk offsets + how many frames each chunk holds
    const wideOffsets = findBox(stbl, 'co64');
    const stco = viewOf((wideOffsets ?? requireBox(stbl, 'stco')).body);
    const chunkCount = stco.getUint32(4);
    const stsc = viewOf(requireBox(stbl, 'stsc').body);
    const stscCount = stsc.getUint32(4);
    const offsets = new Float64Array(frameCount);
    let frame = 0;
    let entry = 0;
    for (let chunk = 0; chunk < chunkCount && frame < frameCount; chunk++) {
        while (entry + 1 < stscCount && stsc.getUint32(8 + (entry + 1) * 12) <= chunk + 1) entry++;
        let position = wideOffsets ? readUint64(stco, 8 + chunk * 8) : stco.getUint32(8 + chunk * 4);
        for (let left = stsc.getUint32(12 + entry * 12); left > 0 && frame < frameCount; left--) {
            offsets[frame] = position;
            position += sizes[frame];
            frame++;
        }
    }
    if (frame < frameCount) throw new M4aError('Index does not cover every frame');

    const startTicks = mediaStart(trak);
    return {
        timescale,
        startTicks,
        runs,
        sizes,
        offsets,
        stsd: requireBox(stbl, 'stsd').raw,
        durationMs: Math.max(0, ((totalTicks - startTicks) / timescale) * 1000),
    };
}

// ── Writing ──────────────────────────────────────────────────────────────────

const u32 = (...values) => {
    const bytes = new Uint8Array(values.length * 4);
    const view = viewOf(bytes);
    values.forEach((value, i) => view.setUint32(i * 4, value));
    return bytes;
};

const ascii = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));

const concat = (parts) => {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
};

const box = (type, ...parts) => {
    const body = concat(parts);
    return concat([u32(body.length + 8), ascii(type), body]);
};

const IDENTITY_MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** Frames whose start time falls inside [startMs, endMs). */
function framesInRange(info, startMs, endMs) {
    const from = info.startTicks + (startMs / 1000) * info.timescale;
    const to = info.startTicks + (endMs / 1000) * info.timescale;
    let frame = 0;
    let ticks = 0;
    let first = null;
    let last = null;
    for (const { count, delta } of info.runs) {
        const runEnd = ticks + count * delta;
        if (first === null && from < runEnd) {
            first = frame + (delta ? Math.max(0, Math.floor((from - ticks) / delta)) : 0);
        }
        if (to <= runEnd) {
            last = frame + (delta ? Math.max(0, Math.ceil((to - ticks) / delta)) : 0);
            break;
        }
        frame += count;
        ticks = runEnd;
    }
    const total = info.sizes.length;
    return { first: first ?? total, last: Math.min(last ?? total, total) };
}

/** Frame durations for [first, last), as merged [count, delta] runs. */
function runsForFrames(info, first, last, into) {
    let frame = 0;
    for (const { count, delta } of info.runs) {
        const taken = Math.min(last, frame + count) - Math.max(first, frame);
        if (taken > 0) {
            const previous = into[into.length - 1];
            if (previous && previous.delta === delta) previous.count += taken;
            else into.push({ count: taken, delta });
        }
        frame += count;
        if (frame >= last) break;
    }
}

/**
 * Writes a playable M4A containing the given ranges, back to back.
 *
 * @param reader            Source recording
 * @param info              Result of parseM4a(reader)
 * @param {{ start: number, end: number }[]} ranges  Milliseconds, in order
 * @param {(bytes: Uint8Array) => void} write        Called with sequential bytes
 * @returns {{ durationMs: number }}
 */
export function writeClip(reader, info, ranges, write) {
    const runs = [];
    const spans = []; // contiguous byte ranges to copy from the source
    const frames = []; // [first, last) per range
    let frameCount = 0;

    for (const { start, end } of ranges) {
        const { first, last } = framesInRange(info, start, end);
        if (last <= first) continue;
        frames.push([first, last]);
        frameCount += last - first;
        runsForFrames(info, first, last, runs);
        for (let i = first; i < last; i++) {
            const previous = spans[spans.length - 1];
            if (previous && previous.offset + previous.length === info.offsets[i]) {
                previous.length += info.sizes[i];
            } else {
                spans.push({ offset: info.offsets[i], length: info.sizes[i] });
            }
        }
    }
    if (!frameCount) throw new M4aError('Nothing to clip in that range');

    const sizes = new Uint32Array(frameCount);
    let cursor = 0;
    for (const [first, last] of frames) {
        sizes.set(info.sizes.subarray(first, last), cursor);
        cursor += last - first;
    }

    const chunkCount = Math.ceil(frameCount / FRAMES_PER_CHUNK);
    const lastChunkFrames = frameCount - (chunkCount - 1) * FRAMES_PER_CHUNK;
    const chunkStarts = []; // relative to the first audio byte
    let dataBytes = 0;
    for (let i = 0; i < frameCount; i++) {
        if (i % FRAMES_PER_CHUNK === 0) chunkStarts.push(dataBytes);
        dataBytes += sizes[i];
    }

    const ticks = runs.reduce((sum, run) => sum + run.count * run.delta, 0);
    const stsc = lastChunkFrames === FRAMES_PER_CHUNK || chunkCount === 1
        ? [1, chunkCount === 1 ? frameCount : FRAMES_PER_CHUNK, 1]
        : [1, FRAMES_PER_CHUNK, 1, chunkCount, lastChunkFrames, 1];

    const buildMoov = (dataStart) => box('moov',
        box('mvhd', u32(0, 0, 0, info.timescale, ticks, 0x10000, 0x01000000, 0, 0),
            IDENTITY_MATRIX, u32(0, 0, 0, 0, 0, 0, 2)),
        box('trak',
            box('tkhd', u32(7, 0, 0, 1, 0, ticks, 0, 0, 0, 0x01000000), IDENTITY_MATRIX, u32(0, 0)),
            box('mdia',
                box('mdhd', u32(0, 0, 0, info.timescale, ticks, 0x55c40000)),
                box('hdlr', u32(0, 0), ascii('soun'), u32(0, 0, 0), ascii('SoundHandler\0')),
                box('minf',
                    box('smhd', u32(0, 0)),
                    box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
                    box('stbl',
                        info.stsd,
                        box('stts', u32(0, runs.length), u32Array(runs.flatMap((r) => [r.count, r.delta]))),
                        box('stsc', u32(0, stsc.length / 3, ...stsc)),
                        box('stsz', u32(0, 0, frameCount), u32Array(sizes)),
                        box('stco', u32(0, chunkCount), u32Array(chunkStarts.map((s) => s + dataStart))),
                    ),
                ),
            ),
        ),
    );

    const ftyp = box('ftyp', ascii('M4A '), u32(0), ascii('M4A mp42isom'));
    // Offsets don't change the size of the index, so measure it first.
    const dataStart = ftyp.length + buildMoov(0).length + 8;
    write(concat([ftyp, buildMoov(dataStart), u32(dataBytes + 8), ascii('mdat')]));

    for (const span of spans) {
        for (let done = 0; done < span.length; done += COPY_CHUNK_BYTES) {
            write(reader.read(span.offset + done, Math.min(COPY_CHUNK_BYTES, span.length - done)));
        }
    }
    return { durationMs: (ticks / info.timescale) * 1000 };
}

/** Like u32(), but safe for lists too long to spread as arguments. */
function u32Array(values) {
    const bytes = new Uint8Array(values.length * 4);
    const view = viewOf(bytes);
    for (let i = 0; i < values.length; i++) view.setUint32(i * 4, values[i]);
    return bytes;
}
