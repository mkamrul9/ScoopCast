import {
    allMoments, audacityLabels, createFlag, matchesQuery, normalizeFlag, rangesDuration,
    reelRanges, showNotes, trimFlag,
} from '../src/utils/flags';
import { formatTime, safeFileName } from '../src/utils/format';
import { downsample, normalizeLevel } from '../src/utils/levels';
import { migrateSessions } from '../src/store/useSessionStore';

const flag = (start, end, extra) => ({ id: `${start}`, type: 'quote', time: end, start, end, note: '', ...extra });

test('a flag reaches back before the tap', () => {
    expect(createFlag({ time: 60000, lookBackMs: 10000 })).toMatchObject({ start: 50000, end: 62000 });
    expect(createFlag({ time: 3000, lookBackMs: 10000 }).start).toBe(0);
});

test('flags dropped in the same instant keep separate ids', () => {
    const ids = [1, 2, 3].map(() => createFlag({ time: 1, lookBackMs: 1 }).id);
    expect(new Set(ids).size).toBe(3);
});

test('a flag is fitted inside the recording', () => {
    expect(normalizeFlag(flag(9000, 12000), 10000)).toMatchObject({ start: 9000, end: 10000 });
    const short = normalizeFlag(createFlag({ time: 200, lookBackMs: 10000 }), 400);
    expect(short.start).toBeGreaterThanOrEqual(0);
    expect(short.end).toBeGreaterThan(short.start);
});

test('trimming never leaves the recording or inverts the clip', () => {
    expect(trimFlag(flag(1000, 5000), { start: -9000 }, 6000).start).toBe(0);
    expect(trimFlag(flag(1000, 5000), { end: 9000 }, 6000).end).toBe(6000);
    expect(trimFlag(flag(1000, 2500), { start: 2000 }, 6000)).toMatchObject({ start: 1500, end: 2500 });
});

test('the reel is in order and plays overlapping moments once', () => {
    const ranges = reelRanges([flag(20000, 30000), flag(0, 12000), flag(5000, 17000)]);
    expect(ranges).toEqual([{ start: 0, end: 17000 }, { start: 20000, end: 30000 }]);
    expect(rangesDuration(ranges)).toBe(27000);
});

test('v1.0 sessions keep their flags', () => {
    const v1 = { sessions: [{ id: '1', duration: 60000, markers: [{ id: 'a', time: 30000, label: 'Highlight Flag' }] }] };
    const [session] = migrateSessions(v1, 0).sessions;
    expect(session.peaks).toEqual([]);
    expect(session.markers[0]).toMatchObject({ id: 'a', type: 'highlight', start: 20000, end: 32000 });
    expect(migrateSessions(undefined, 0).sessions).toEqual([]);
});

const session = {
    id: 's', name: 'Mayor interview', date: '2026-12-30T10:00:00Z', duration: 90000,
    markers: [flag(61000, 73000, { note: 'budget\tcut' }), flag(5000, 17000)],
};

test('text exports list moments in order', () => {
    const notes = showNotes(session);
    expect(notes).toContain('Mayor interview');
    expect(notes.indexOf('0:05  Quote')).toBeLessThan(notes.indexOf('1:01  Quote: budget'));
    expect(audacityLabels(session)).toBe('5.000\t17.000\tQuote\n61.000\t73.000\tbudget cut');
});

test('search covers names and notes', () => {
    expect(matchesQuery(session, 'BUDGET')).toBe(true);
    expect(matchesQuery(session, 'mayor')).toBe(true);
    expect(matchesQuery(session, 'weather')).toBe(false);
    expect(allMoments([session, { ...session, id: 't' }]).map((m) => m.key)).toEqual(
        ['s:5000', 's:61000', 't:5000', 't:61000']);
});

test('formatting', () => {
    expect(formatTime(65000)).toBe('1:05');
    expect(formatTime(3725000)).toBe('1:02:05');
    expect(formatTime(undefined)).toBe('0:00');
    expect(safeFileName('Q&A: Mayor / budget?')).toBe('Q-A-Mayor-budget');
    expect(safeFileName('সাক্ষাৎকার')).toBe('সাক্ষাৎকার');
    expect(safeFileName('../..')).toBe('recording');
});

test('levels', () => {
    expect(normalizeLevel(undefined)).toBe(0);
    expect(normalizeLevel(-160)).toBe(0);
    expect(normalizeLevel(-30)).toBe(0.5);
    expect(normalizeLevel(0)).toBe(1);
    const shape = downsample([...new Array(999).fill(0.1), 1], 10);
    expect(shape).toHaveLength(10);
    expect(shape[9]).toBe(1);
});
