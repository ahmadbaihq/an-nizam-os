import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createActivityLog, createSchedule } from '../src/core/repositories/activities.js';
import { createFinanceTransaction } from '../src/core/repositories/finance.js';
import {
  deleteReview,
  getPeriodRange,
  getPeriodSnapshot,
  getReview,
  listReviews,
  saveReview
} from '../src/core/repositories/reviews.js';
import { createTask } from '../src/core/repositories/tasks.js';
import { setupMigratedDb } from './helpers/sqlite-test-db.mjs';

test('getPeriodRange resolves daily, weekly (Mon-Sun), and monthly boundaries accurately', () => {
  assert.deepEqual(getPeriodRange('daily', '2027-01-06'), { start: '2027-01-06', end: '2027-01-06' });
  assert.deepEqual(getPeriodRange('weekly', '2027-01-06'), { start: '2027-01-04', end: '2027-01-10' });
  assert.deepEqual(getPeriodRange('monthly', '2027-02-14'), { start: '2027-02-01', end: '2027-02-28' });
});

test('reviews repository upserts optional reflections and computes calm period snapshots', async () => {
  const { sqlite, db } = await setupMigratedDb();

  await createSchedule(db, { title: 'Ngaji', domainId: 'dom-spiritual', scheduledDate: '2027-01-05', startTime: '05:00', plannedMinutes: 30 });
  await createActivityLog(db, { title: 'Ngaji', domainId: 'dom-spiritual', logDate: '2027-01-05', actualMinutes: 25, isSpontaneous: false });
  await createActivityLog(db, { title: 'Bantu kamar', domainId: 'dom-sosial', logDate: '2027-01-06', actualMinutes: 20, isSpontaneous: true });
  await createFinanceTransaction(db, { txType: 'income', amount: 200000, txDate: '2027-01-05' });
  await createFinanceTransaction(db, { txType: 'expense', amount: 50000, txDate: '2027-01-06' });

  const doneTask = await createTask(db, { title: 'Selesaikan PR', domainId: 'dom-akademik', status: 'done' });
  await db.execute("UPDATE tasks SET completed_at = '2027-01-05T10:00:00Z' WHERE id = $1", [doneTask.id]);
  await createTask(db, { title: 'Tugas terbuka', domainId: 'dom-skill', status: 'next' });

  const snap = await getPeriodSnapshot(db, '2027-01-04', '2027-01-10');
  assert.equal(snap.tasksDone, 1);
  assert.equal(snap.tasksOpen, 1);
  assert.equal(snap.schedulesPlanned, 1);
  assert.equal(snap.logsActual, 2);
  assert.equal(snap.spontaneousLogs, 1);
  assert.equal(snap.actualMinutes, 45);
  assert.equal(snap.income, 200000);
  assert.equal(snap.expense, 50000);
  assert.equal(snap.net, 150000);

  const sp = snap.domainSummary.find((d) => d.name === 'Spiritual');
  const ak = snap.domainSummary.find((d) => d.name === 'Akademik');
  const fn = snap.domainSummary.find((d) => d.name === 'Finansial');
  assert.equal(sp.actualActivities, 1);
  assert.equal(ak.tasksDone, 1);
  assert.equal(fn.actualActivities, 0);

  await saveReview(db, {
    periodType: 'weekly',
    anchorDate: '2027-01-06',
    whatWentWell: 'Ibadah dan kuliah cukup teratur',
    nextFocus: 'Lanjut belajar Rust'
  });
  await saveReview(db, {
    periodType: 'weekly',
    anchorDate: '2027-01-08',
    whatWentWell: 'Diperbarui pada minggu yang sama',
    obstaclesOrChanges: 'Jadwal agak padat'
  });

  const fetched = await getReview(db, 'weekly', '2027-01-04');
  assert.equal(fetched.what_went_well, 'Diperbarui pada minggu yang sama');
  assert.equal(fetched.period_start, '2027-01-04');
  assert.equal(fetched.period_end, '2027-01-10');

  assert.equal((await listReviews(db, { periodType: 'weekly' })).length, 1);
  await deleteReview(db, fetched.id);
  assert.equal(await getReview(db, 'weekly', '2027-01-04'), null);

  sqlite.close();
});
