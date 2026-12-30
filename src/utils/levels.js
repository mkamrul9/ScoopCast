// Microphone levels → bar heights.

// Speech sits roughly between -50 and -10 dBFS. Measuring against the full
// -160 dB range would draw every sound at nearly the same height.
const FLOOR_DB = -60;

/** dBFS → 0..1 */
export const normalizeLevel = (db) => {
    if (db === undefined || db === null || Number.isNaN(db)) return 0;
    return Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
};

/** Reduces a long list of levels to `bars` values, keeping the loudest in each slice. */
export const downsample = (levels, bars) => {
    if (levels.length <= bars) return levels.map((v) => Math.round(v * 100) / 100);
    return Array.from({ length: bars }, (_, i) => {
        const from = Math.floor((i * levels.length) / bars);
        const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / bars));
        let peak = 0;
        for (let j = from; j < to; j++) peak = Math.max(peak, levels[j]);
        return Math.round(peak * 100) / 100;
    });
};
