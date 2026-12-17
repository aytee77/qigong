'use strict';

/**
 * Fetches the upcoming Qi-Gong dates from the Hochneun API and writes them to
 * events.json (the file consumed by generate.js).
 *
 * The dates are maintained on hochneun.ch, Kachel "Qi-Gong" (id 18), and served
 * as plain JSON by https://admin.hochneun.ch/api/v1/termine — no login needed.
 *
 * Run with:  npm run fetch   (or `npm run update` to also regenerate index.html)
 */

const fs = require('fs');
const path = require('path');
const { toZonedIso, parseUhrzeit, splitClock } = require('./lib/parse');

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const CONFIG = {
    // Open JSON API of the Hochneun administration (every upcoming event).
    // Override for tests or a dry run: QIGONG_API_URL=… npm run fetch
    apiUrl: process.env.QIGONG_API_URL || 'https://admin.hochneun.ch/api/v1/termine',

    // Only the events of this Kachel ("Qi-Gong") get published.
    kachelId: 18,

    // How far into the future to look …
    horizonDays: 400,
    // … and how many dates to publish to the website.
    maxEvents: 7,

    timezone: 'Europe/Zurich',

    // Used when the API carries no readable "uhrzeit".
    defaultStartTime: [9, 0],
    defaultDurationMinutes: 45,

    // Where the description comes from:
    //   'config'  = CONFIG.description below (default)
    //   'website' = the text maintained on hochneun.ch
    descriptionMode: 'config',
    description:
        'Gemeinsames Qigong praktizieren (Acht Brokate). Kostenlos (Kollekte) und ohne Anmeldung.',

    // Static details applied to every published date.
    name: 'Qi Gong mit Timo',
    organizer: 'Timo',
    price: '0',
    priceCurrency: 'CHF',
    location: {
        locationName: 'Schopf',
        streetAddress: 'Altstetterstrasse 334',
        addressLocality: 'Zürich',
        postalCode: '8047',
        addressCountry: 'CH',
    },
};

const eventsFile = path.join(__dirname, 'events.json');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Today's date in the given timezone as "YYYY-MM-DD". */
function todayInZone(timeZone) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

/** Add days to a "YYYY-MM-DD" string (calendar arithmetic, UTC based). */
function addDays(dateStr, days) {
    const [year, month, day] = dateStr.split('-').map(Number);
    const ts = Date.UTC(year, month - 1, day) + days * 24 * 60 * 60 * 1000;
    return new Date(ts).toISOString().slice(0, 10);
}

/** Read the upcoming events from the Hochneun API. */
async function fetchTermine(from, to) {
    const url = new URL(CONFIG.apiUrl);
    url.searchParams.set('ab', from);
    url.searchParams.set('bis', to);

    const response = await fetch(url, {
        headers: { accept: 'application/json', 'user-agent': 'qigong-site-event-sync/1.0' },
    });
    if (!response.ok) {
        throw new Error(`Schnittstelle antwortete mit HTTP ${response.status} (${url.href})`);
    }

    const data = await response.json();
    const entries = Array.isArray(data) ? data : data && data.eintraege;
    if (!Array.isArray(entries)) {
        throw new Error(`Unerwartete Antwort der Schnittstelle, kein "eintraege"-Feld (${url.href})`);
    }
    return entries;
}

/**
 * Turn one API entry into an events.json record.
 * @returns {object|null} null when the entry is unusable (with a warning).
 */
function buildEvent(entry) {
    const dateStr = String(entry.datum || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        console.warn(`Warnung: Termin ohne gültiges Datum übersprungen: ${JSON.stringify(entry.datum)}`);
        return null;
    }

    const range = parseUhrzeit(entry.uhrzeit);
    const [fallbackHour, fallbackMinute] = CONFIG.defaultStartTime;
    const startMinutes = range ? range.start : fallbackHour * 60 + fallbackMinute;

    if (!range) {
        const hh = String(fallbackHour).padStart(2, '0');
        const mm = String(fallbackMinute).padStart(2, '0');
        console.warn(
            `Warnung: Zeitangabe ${JSON.stringify(entry.uhrzeit)} nicht lesbar — ` +
                `nehme ${hh}:${mm} Uhr als Start.`
        );
    }

    let endMinutes = range && range.end !== null ? range.end : null;
    if (endMinutes !== null && endMinutes <= startMinutes) {
        console.warn(
            `Warnung: Endzeit in ${JSON.stringify(entry.uhrzeit)} liegt nicht nach dem Start — ` +
                `nehme ${CONFIG.defaultDurationMinutes} Minuten Dauer.`
        );
        endMinutes = null;
    }
    if (endMinutes === null) endMinutes = startMinutes + CONFIG.defaultDurationMinutes;

    const [startHour, startMinute] = splitClock(startMinutes);
    const [endHour, endMinute] = splitClock(endMinutes);

    const description =
        CONFIG.descriptionMode === 'website' && entry.kurztext
            ? String(entry.kurztext).trim()
            : CONFIG.description;

    return {
        name: CONFIG.name,
        startDate: toZonedIso(dateStr, startHour, startMinute, CONFIG.timezone),
        endDate: toZonedIso(dateStr, endHour, endMinute, CONFIG.timezone),
        locationName: entry.ort ? String(entry.ort).trim() : CONFIG.location.locationName,
        streetAddress: CONFIG.location.streetAddress,
        addressLocality: CONFIG.location.addressLocality,
        postalCode: CONFIG.location.postalCode,
        addressCountry: CONFIG.location.addressCountry,
        description,
        organizer: CONFIG.organizer,
        price: CONFIG.price,
        priceCurrency: CONFIG.priceCurrency,
    };
}

/** Log which dates change compared to the file that is currently published. */
function logChanges(previousDates, nextDates) {
    const before = new Set(previousDates);
    const after = new Set(nextDates);
    const removed = previousDates.filter((day) => !after.has(day));
    const added = nextDates.filter((day) => !before.has(day));
    if (removed.length) console.log(`Entfernt: ${removed.join(', ')}`);
    if (added.length) console.log(`Neu: ${added.join(', ')}`);
    if (!removed.length && !added.length) console.log('Termine unverändert.');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
    const today = todayInZone(CONFIG.timezone);
    const horizon = addDays(today, CONFIG.horizonDays);

    console.log(`Hole Termine: ${CONFIG.apiUrl} (ab ${today}, bis ${horizon})`);
    const entries = await fetchTermine(today, horizon);
    console.log(`${entries.length} Termin(e) von der Schnittstelle erhalten.`);

    const qiGong = entries
        .filter((entry) => Number(entry.kachel_id) === CONFIG.kachelId)
        .filter((entry) => String(entry.datum || '') >= today)
        .sort((a, b) => String(a.datum).localeCompare(String(b.datum)));

    console.log(`${qiGong.length} Qi-Gong-Termin(e) gefunden (Kachel ${CONFIG.kachelId}).`);

    const events = qiGong.map(buildEvent).filter(Boolean);

    // Safety net: never publish the same day twice.
    const unique = [];
    const seen = new Set();
    for (const event of events) {
        const day = event.startDate.slice(0, 10);
        if (seen.has(day)) continue;
        seen.add(day);
        unique.push(event);
    }

    if (unique.length === 0) {
        throw new Error(
            'Keine Qi-Gong-Termine gefunden — events.json bleibt unverändert (lieber der alte Stand als eine leere Liste).'
        );
    }

    const published = unique.slice(0, CONFIG.maxEvents);

    let previousDates = [];
    if (fs.existsSync(eventsFile)) {
        try {
            previousDates = JSON.parse(fs.readFileSync(eventsFile, 'utf8')).map((event) =>
                String(event.startDate).slice(0, 10)
            );
        } catch {
            console.warn('Warnung: bestehende events.json nicht lesbar — Vergleich entfällt.');
        }
    }
    logChanges(previousDates, published.map((event) => event.startDate.slice(0, 10)));

    fs.writeFileSync(eventsFile, JSON.stringify(published, null, 2) + '\n', 'utf8');
    console.log(`Wrote ${published.length} event(s) to events.json.`);
}

main().catch((err) => {
    console.error('Failed to update events:', err.message);
    process.exit(1);
});
