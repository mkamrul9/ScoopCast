// Formatting helpers shared by every screen.

const pad = (n) => String(n).padStart(2, '0');

/** 65000 → "1:05", 3725000 → "1:02:05" */
export const formatTime = (millis) => {
    const total = Math.max(0, Math.floor((millis || 0) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = pad(total % 60);
    return hours ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`;
};

export const formatDate = (isoString) => {
    const date = new Date(isoString);
    if (!isoString || Number.isNaN(date.getTime())) return '—';
    const day = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${day}, ${time}`;
};

export const formatBytes = (bytes) => {
    if (!bytes) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
};

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Turns a recording name into a file name every OS accepts. Letters from any
 * alphabet are kept, so a Bangla or Arabic title doesn't become "______".
 */
export const safeFileName = (name) => {
    const cleaned = (name || '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\\/:*?"<>|#%&{}$!'@+`=\u0000-\u001f]/g, ' ')
        .replace(/\s+/g, '-')
        .replace(/^[-.]+|[-.]+$/g, '')
        .slice(0, 60);
    return cleaned || 'recording';
};
