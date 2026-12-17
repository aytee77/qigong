'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseClock, parseUhrzeit, toZonedIso, tzOffsetMinutes, splitClock } = require('../lib/parse');

test('parseClock reads Swiss clock notation', () => {
    assert.equal(parseClock('9'), 9 * 60);
    assert.equal(parseClock('9 Uhr'), 9 * 60);
    assert.equal(parseClock('9.45'), 9 * 60 + 45);
    assert.equal(parseClock('9.00'), 9 * 60);
    assert.equal(parseClock('09:30'), 9 * 60 + 30);
    // one digit after the dot counts as tens of minutes ("9.5" = 9:50)
    assert.equal(parseClock('9.5'), 9 * 60 + 50);
    assert.equal(parseClock('19'), 19 * 60);
});

test('parseClock rejects nonsense', () => {
    assert.equal(parseClock(''), null);
    assert.equal(parseClock('Uhr'), null);
    assert.equal(parseClock('25'), null);
    assert.equal(parseClock('9.75'), null);
    assert.equal(parseClock(9), null);
});

test('parseUhrzeit reads the ranges published on hochneun.ch', () => {
    assert.deepEqual(parseUhrzeit('9-9.45 Uhr'), { start: 540, end: 585 });
    assert.deepEqual(parseUhrzeit('9.00 - 11.00 Uhr'), { start: 540, end: 660 });
    assert.deepEqual(parseUhrzeit('19 - 21 Uhr'), { start: 1140, end: 1260 });
    assert.deepEqual(parseUhrzeit('19.30-21.30 Uhr'), { start: 1170, end: 1290 });
    assert.deepEqual(parseUhrzeit('9 bis 11 Uhr'), { start: 540, end: 660 });
    // open-ended range: only the start time
    assert.deepEqual(parseUhrzeit('ab 18.30 Uhr'), { start: 1110, end: null });
    assert.deepEqual(parseUhrzeit('9 Uhr'), { start: 540, end: null });
});

test('parseUhrzeit gives up on unreadable input', () => {
    assert.equal(parseUhrzeit(null), null);
    assert.equal(parseUhrzeit(''), null);
    assert.equal(parseUhrzeit('nach Absprache'), null);
});

test('splitClock turns minutes back into a clock', () => {
    assert.deepEqual(splitClock(540), [9, 0]);
    assert.deepEqual(splitClock(585), [9, 45]);
    assert.deepEqual(splitClock(1290), [21, 30]);
});

test('toZonedIso uses winter time (+01:00)', () => {
    assert.equal(toZonedIso('2026-12-18', 9, 0, 'Europe/Zurich'), '2026-12-18T09:00:00+01:00');
    assert.equal(toZonedIso('2027-01-22', 9, 45, 'Europe/Zurich'), '2027-01-22T09:45:00+01:00');
});

test('toZonedIso uses summer time (+02:00)', () => {
    assert.equal(toZonedIso('2027-07-09', 9, 0, 'Europe/Zurich'), '2027-07-09T09:00:00+02:00');
});

test('toZonedIso picks the right offset on both sides of a DST switch', () => {
    // DST switch 2027: 28 March (spring forward), 31 October (fall back)
    assert.equal(toZonedIso('2027-03-26', 9, 0, 'Europe/Zurich'), '2027-03-26T09:00:00+01:00');
    assert.equal(toZonedIso('2027-03-29', 9, 0, 'Europe/Zurich'), '2027-03-29T09:00:00+02:00');
    assert.equal(toZonedIso('2027-10-29', 9, 0, 'Europe/Zurich'), '2027-10-29T09:00:00+02:00');
    assert.equal(toZonedIso('2027-11-01', 9, 0, 'Europe/Zurich'), '2027-11-01T09:00:00+01:00');
});

test('toZonedIso round-trips through the real instant', () => {
    const iso = toZonedIso('2027-01-08', 9, 0, 'Europe/Zurich');
    assert.equal(new Date(iso).toISOString(), '2027-01-08T08:00:00.000Z');
    assert.equal(tzOffsetMinutes(new Date(iso), 'Europe/Zurich'), 60);
});
