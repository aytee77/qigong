'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { formatDate, formatTime } = require('../lib/format');

test('formatDate renders Swiss day-first dates', () => {
    assert.equal(formatDate('2026-12-18T09:00:00+01:00'), '18.12.2026');
    assert.equal(formatDate('2027-01-08T09:00:00+01:00'), '08.01.2027');
});

test('formatTime shows the Swiss wall clock, not UTC', () => {
    // 09:00 in winter (+01:00) must not be rendered as 08:00 on a UTC runner
    assert.equal(
        formatTime('2026-12-18T09:00:00+01:00', '2026-12-18T09:45:00+01:00'),
        '09:00-09:45'
    );
    // … same in summer (+02:00)
    assert.equal(formatTime('2027-07-09T09:00:00+02:00', '2027-07-09T09:45:00+02:00'), '09:00-09:45');
});

test('formatDate/formatTime stay correct for late-evening classes', () => {
    // 19:30 Zurich in winter = 18:30 UTC — the date must not shift either way
    assert.equal(
        formatTime('2027-01-04T19:30:00+01:00', '2027-01-04T21:30:00+01:00'),
        '19:30-21:30'
    );
    assert.equal(formatDate('2027-01-04T19:30:00+01:00'), '04.01.2027');
});
