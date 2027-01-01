import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays,
  expandSchedulesInRange,
  getMonthGrid,
  getWeekDates
} from '../src/core/calendar-utils.js';
import {
  deleteDailyNote,
  getDailyNote,
  listDailyNotes,
  saveDailyNote
} from '../src/core/repositories/notes.js';
import { setupMigratedDb } from './helpers/sqlite-test-db.mjs';

test('calendar utils calculate weeks, month grids, and recurring schedule expansion', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');

  const week = getWeekDates('2027-01-06'); // Wednesday
  assert.equal(week.length, 7);
  assert.equal(week[0], '2027-01-04'); // Monday
  assert.equal(week[6], '2027-01-10'); // Sunday

  const grid = getMonthGrid(2027, 0); // January 2027
  assert.equal(grid.length, 42);
  assert.equal(grid.filter((c) => c.inMonth).length, 31);

  const schedules = [
    { id: 's1', title: 'Once', scheduled_date: '2027-01-05', start_time: '09:00', recurrence: 'none' },
    { id: 's2', title: 'Daily', scheduled_date: '2027-01-04', start_time: '05:00', recurrence: 'daily' },
    { id: 's3', title: 'Weekly', scheduled_date: '2026-12-28', start_time: '19:00', recurrence: 'weekly' }
  ];

  const expanded = expandSchedulesInRange(schedules, '2027-01-04', '2027-01-10');
  assert.equal(expanded.filter((e) => e.id === 's1').length, 1);
  assert.equal(expanded.filter((e) => e.id === 's2').length, 7);
  assert.equal(expanded.filter((e) => e.id === 's3').length, 1);
  assert.equal(expanded.find((e) => e.id === 's3').occurrence_date, '2027-01-04');
  assert.equal(expanded.find((e) => e.id === 's3').is_recurring_instance, true);
});

test('daily notes repository upserts, lists non-empty, and deletes cleanly', async () => {
  const { sqlite, db } = await setupMigratedDb();

  await assert.rejects(() => saveDailyNote(db, '01-01-2027', 'Bad date'));

  await saveDailyNote(db, '2027-01-01', 'Catatan awal');
  await saveDailyNote(db, '2027-01-01', 'Catatan diperbarui');
  await saveDailyNote(db, '2027-01-02', '   '); // whitespace only should be skipped in list

  const note = await getDailyNote(db, '2027-01-01');
  assert.equal(note.content, 'Catatan diperbarui');

  const listed = await listDailyNotes(db);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].note_date, '2027-01-01');

  await deleteDailyNote(db, '2027-01-01');
  assert.equal(await getDailyNote(db, '2027-01-01'), null);

  sqlite.close();
});
