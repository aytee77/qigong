'use strict';

/**
 * Small, dependency-free helpers for turning the Hochneun API data into
 * ISO-8601 timestamps and time ranges.
 *
 * Kept separate from fetch-events.js so the tricky parts (Swiss time notation
 * and daylight-saving offsets) can be unit-tested.
 */

/** Minutes a given IANA timezone is ahead of UTC at `date` (DST aware). */
function tzOffsetMinutes(date, timeZone) {
    const dtf = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
    const parts = Object.fromEntries(dtf.formatToParts(date).map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
    );
    return Math.round((asUtc - date.getTime()) / 60000);
}

/** Format an offset in minutes as "+01:00" / "+02:00" / "-05:00". */
function offsetString(minutes) {
    const sign = minutes < 0 ? '-' : '+';
    const abs = Math.abs(minutes);
    const hh = String(Math.floor(abs / 60)).padStart(2, '0');
    const mm = String(abs % 60).padStart(2, '0');
    return `${sign}${hh}:${mm}`;
}

/**
 * Combine a calendar day ("2026-12-18") with a wall-clock time in the given
 * timezone into an ISO-8601 string carrying that zone's UTC offset, e.g.
 * "2026-12-18T09:00:00+01:00" (winter) or "…T09:00:00+02:00" (summer).
 *
 * The offset is looked up twice: once for the naive instant and once for the
 * corrected one, so days around a DST switch resolve to the right offset.
 */
function toZonedIso(dateStr, hour, minute, timeZone) {
    const [year, month, day] = dateStr.split('-').map(Number);
    const wallUtc = Date.UTC(year, month - 1, day, hour, minute, 0);

    let offset = tzOffsetMinutes(new Date(wallUtc), timeZone);
    let instant = wallUtc - offset * 60000;
    const offsetAtInstant = tzOffsetMinutes(new Date(instant), timeZone);
    if (offsetAtInstant !== offset) {
        offset = offsetAtInstant;
        instant = wallUtc - offset * 60000;
    }

    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');
    return `${dateStr}T${hh}:${mm}:00${offsetString(offset)}`;
}

/**
 * Parse one clock value in Swiss notation into minutes since midnight.
 * Accepts "9", "9 Uhr", "9.45", "09:30" — a single digit after the separator
 * counts as tens of minutes ("9.5" = 9:50, "9.05" = 9:05).
 *
 * @returns {number|null} minutes since midnight, or null if unparseable
 */
function parseClock(value) {
    if (typeof value !== 'string') return null;
    const cleaned = value.trim().replace(/\s*uhr\.?$/i, '').trim();
    const match = /^(\d{1,2})(?:[.:](\d{1,2}))?$/.exec(cleaned);
    if (!match) return null;

    const hour = Number(match[1]);
    let minute = 0;
    if (match[2] !== undefined) {
        minute = match[2].length === 1 ? Number(match[2]) * 10 : Number(match[2]);
    }
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
}

/** Minutes since midnight back into a [hour, minute] pair. */
function splitClock(minutes) {
    return [Math.floor(minutes / 60), minutes % 60];
}

/**
 * Parse a time range as published on hochneun.ch, e.g. "9-9.45 Uhr",
 * "9.00 - 11.00 Uhr", "19 - 21 Uhr", "ab 18.30 Uhr".
 *
 * @returns {{start: number, end: number|null}|null} minutes since midnight,
 *          or null when the start time cannot be read.
 */
function parseUhrzeit(value) {
    if (typeof value !== 'string') return null;
    const cleaned = value.trim().replace(/\s*uhr\.?$/i, '').trim();
    if (!cleaned) return null;

    const parts = cleaned
        .split(/\s*[–—]\s*|\s*-\s*|\s+bis\s+/i)
        .map((part) => part.replace(/^\s*(?:ab|von)\s+/i, '').trim())
        .filter(Boolean);

    const start = parseClock(parts[0]);
    if (start === null) return null;

    const end = parts.length > 1 ? parseClock(parts[1]) : null;
    return { start, end };
}

module.exports = { tzOffsetMinutes, offsetString, toZonedIso, parseClock, parseUhrzeit, splitClock };
