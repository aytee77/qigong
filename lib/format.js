'use strict';

/**
 * Display formatting for index.html.
 *
 * The date and time must be rendered in Swiss local time no matter where the
 * script runs: GitHub Actions runs in UTC, so reading the clock with
 * `getHours()` would print "08:00-08:45" for a class that starts at 09:00 in
 * Zurich. Everything here goes through Intl with an explicit timezone.
 */

const TIMEZONE = 'Europe/Zurich';

/** Wall-clock parts of an ISO-8601 timestamp in Swiss local time. */
function zonedParts(isoString) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    }).formatToParts(new Date(isoString));
    return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

/** "2026-12-18T09:00:00+01:00" → "18.12.2026" */
function formatDate(isoString) {
    const { day, month, year } = zonedParts(isoString);
    return `${day}.${month}.${year}`;
}

/** ("…T09:00:00+01:00", "…T09:45:00+01:00") → "09:00-09:45" */
function formatTime(startIso, endIso) {
    const start = zonedParts(startIso);
    const end = zonedParts(endIso);
    return `${start.hour}:${start.minute}-${end.hour}:${end.minute}`;
}

module.exports = { formatDate, formatTime, zonedParts, TIMEZONE };
