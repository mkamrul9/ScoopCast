// src/utils/flags.js
//
// A flag marks a moment in a recording. By the time you realise something was
// worth keeping it has already been said, so a flag covers a range that starts
// *before* the tap (the "look-back") and runs slightly past it.
//
//   { id, type, time, start, end, note }   all times in milliseconds

import { THEME } from '../constants/theme';
import { formatDate, formatTime } from './format';

export const FLAG_TYPES = [
    { id: 'highlight', label: 'Highlight', icon: 'star', color: THEME.primaryText },
    { id: 'quote', label: 'Quote', icon: 'chatbubble-ellipses', color: THEME.accent },
    { id: 'check', label: 'Fact-check', icon: 'search', color: THEME.gold },
    { id: 'followup', label: 'Follow up', icon: 'arrow-redo', color: THEME.success },
];

export const flagType = (id) => FLAG_TYPES.find((type) => type.id === id) ?? FLAG_TYPES[0];

const TAIL_MS = 2000;
export const MIN_CLIP_MS = 1000;

let sequence = 0;
const nextId = () => `${Date.now()}-${sequence++}`;

export const createFlag = ({ type = 'highlight', time, lookBackMs }) => ({
    id: nextId(),
    type,
    time,
    start: Math.max(0, time - lookBackMs),
    end: time + TAIL_MS,
    note: '',
});

/** Fits a flag inside the recording. Also upgrades v1.0 flags, which only had a `time`. */
export const normalizeFlag = (flag, durationMs, lookBackMs = 10000) => {
    const limit = Math.max(durationMs || 0, MIN_CLIP_MS);
    const time = Math.min(Math.max(0, flag.time || 0), limit);
    const end = Math.min(Math.max(flag.end ?? time + TAIL_MS, MIN_CLIP_MS), limit);
    const start = Math.min(Math.max(0, flag.start ?? time - lookBackMs), end - MIN_CLIP_MS);
    return {
        id: String(flag.id ?? nextId()),
        type: flagType(flag.type).id,
        time,
        start,
        end,
        note: flag.note ?? '',
    };
};

/** Moves the edges of a clip, keeping it inside the recording and at least 1s long. */
export const trimFlag = (flag, { start = 0, end = 0 }, durationMs) => {
    const nextStart = Math.min(Math.max(0, flag.start + start), flag.end - MIN_CLIP_MS);
    const nextEnd = Math.max(Math.min(durationMs, flag.end + end), nextStart + MIN_CLIP_MS);
    return { ...flag, start: nextStart, end: nextEnd };
};

export const sortFlags = (flags) => [...(flags ?? [])].sort((a, b) => a.start - b.start);

/** Clip ranges in order, with overlaps joined so nothing plays twice. */
export const reelRanges = (flags) => {
    const ranges = [];
    for (const { start, end } of sortFlags(flags)) {
        const last = ranges[ranges.length - 1];
        if (last && start <= last.end) last.end = Math.max(last.end, end);
        else ranges.push({ start, end });
    }
    return ranges;
};

export const rangesDuration = (ranges) => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

export const flagTitle = (flag) => flag.note?.trim() || flagType(flag.type).label;

// ── Text exports ─────────────────────────────────────────────────────────────

export const showNotes = (session) => {
    const lines = sortFlags(session.markers).map((flag) => {
        const note = flag.note?.trim();
        const { label } = flagType(flag.type);
        return `${formatTime(flag.start)}  ${label}${note ? `: ${note}` : ''}`;
    });
    return [
        session.name,
        `${formatDate(session.date)} · ${formatTime(session.duration)}`,
        '',
        ...(lines.length ? lines : ['No flagged moments']),
    ].join('\n');
};

/** Label track that Audacity imports via File > Import > Labels. */
export const audacityLabels = (session) =>
    sortFlags(session.markers)
        .map((flag) => {
            const title = flagTitle(flag).replace(/\s+/g, ' ');
            return `${(flag.start / 1000).toFixed(3)}\t${(flag.end / 1000).toFixed(3)}\t${title}`;
        })
        .join('\n');

/** Every flag from every recording, newest recording first. */
export const allMoments = (sessions) =>
    sessions.flatMap((session) =>
        sortFlags(session.markers).map((flag) => ({ key: `${session.id}:${flag.id}`, flag, session })));

export const matchesQuery = (session, query) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [session.name, ...(session.markers ?? []).map((flag) => flag.note)]
        .some((text) => text?.toLowerCase().includes(needle));
};
