import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTheme, THEME_MODES } from '../src/core/theme.js';

test('theme modes support light, dark, and system safely without DOM', () => {
  assert.deepEqual(THEME_MODES, ['light', 'dark', 'system']);
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');
  assert.equal(resolveTheme('system'), 'light');
});

import { buildDayBands, formatHijriDate, getBandIndexForHour } from '../src/core/day-line.js';

test('day-line maps hours and schedules into the 5 daily prayer bands offline', () => {
  assert.equal(getBandIndexForHour(5), 0);  // Subuh
  assert.equal(getBandIndexForHour(13), 1); // Dzuhur
  assert.equal(getBandIndexForHour(16), 2); // Ashar
  assert.equal(getBandIndexForHour(18), 3); // Maghrib
  assert.equal(getBandIndexForHour(21), 4); // Isya
  assert.equal(getBandIndexForHour(2), 4);  // Isya (late night)

  const res = buildDayBands(13, [
    { id: 's1', title: 'Ngaji', start_time: '18:15' },
    { id: 's2', title: 'Kuliah', start_time: '08:00' },
    { id: 's3', title: 'Tanpa jam', start_time: null }
  ]);
  assert.equal(res.currentIdx, 1);
  assert.equal(res.bands[0].state, 'past');
  assert.equal(res.bands[1].state, 'current');
  assert.equal(res.bands[2].state, 'upcoming');
  assert.equal(res.bands[0].items[0].title, 'Kuliah');
  assert.equal(res.bands[3].items[0].title, 'Ngaji');

  const hijri = formatHijriDate('2027-01-01');
  assert.ok(typeof hijri === 'string' && hijri.length > 0);
});
