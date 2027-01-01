import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createActivityLog, createSchedule, createTemplate } from '../src/core/repositories/activities.js';
import {
  exportBackupObject,
  restoreBackupObject,
  validateBackupPayload
} from '../src/core/repositories/backup.js';
import { createFinanceCategory, createFinanceTransaction } from '../src/core/repositories/finance.js';
import { createGoal } from '../src/core/repositories/goals.js';
import { saveHealthLog } from '../src/core/repositories/health.js';
import { createInboxItem } from '../src/core/repositories/inbox.js';
import { saveDailyNote } from '../src/core/repositories/notes.js';
import { createProject } from '../src/core/repositories/projects.js';
import { saveReview } from '../src/core/repositories/reviews.js';
import { createTask } from '../src/core/repositories/tasks.js';
import { setupMigratedDb } from './helpers/sqlite-test-db.mjs';

test('validateBackupPayload rejects invalid app, newer schema, and malformed rows', () => {
  assert.equal(validateBackupPayload(null).valid, false);
  assert.equal(validateBackupPayload({ app: 'other', schemaVersion: 1, tables: {} }).valid, false);
  assert.equal(validateBackupPayload({ app: 'an-nizam-os', schemaVersion: 99, tables: {} }).valid, false);
  assert.equal(
    validateBackupPayload({ app: 'an-nizam-os', schemaVersion: 4, tables: { tasks: [{ title: 'no id' }] } }).valid,
    false
  );
  assert.equal(
    validateBackupPayload({ app: 'an-nizam-os', schemaVersion: 4, tables: { domains: 'not-array' } }).valid,
    false
  );
});

test('backup export and restore preserves all relational records round-trip', async () => {
  const src = await setupMigratedDb();
  const goal = await createGoal(src.db, { title: 'Portofolio', domainId: 'dom-skill' });
  const prj = await createProject(src.db, { title: 'An-Nizam OS', domainId: 'dom-skill', goalId: goal.id });
  await createTask(src.db, { title: 'Backup test', domainId: 'dom-skill', projectId: prj.id, status: 'today' });
  await createInboxItem(src.db, { title: 'Ide baru', note: 'Catat dulu' });
  const tpl = await createTemplate(src.db, { title: 'Ngaji', domainId: 'dom-spiritual', estimatedMinutes: 30 });
  const sch = await createSchedule(src.db, { templateId: tpl.id, domainId: 'dom-spiritual', title: 'Ngaji', scheduledDate: '2027-01-05', startTime: '05:00' });
  await createActivityLog(src.db, { scheduleId: sch.id, templateId: tpl.id, domainId: 'dom-spiritual', title: 'Ngaji', logDate: '2027-01-05', actualMinutes: 25 });
  const cat = await createFinanceCategory(src.db, { name: 'Uang saku', kind: 'income' });
  await createFinanceTransaction(src.db, { txType: 'income', categoryId: cat.id, amount: 150000, txDate: '2027-01-05' });
  await saveHealthLog(src.db, { logDate: '2027-01-05', sleepHours: 7 });
  await saveDailyNote(src.db, '2027-01-05', 'Hari yang tenang');
  await saveReview(src.db, { periodType: 'daily', anchorDate: '2027-01-05', whatWentWell: 'Teratur' });

  const exported = await exportBackupObject(src.db, { schemaVersion: 4 });
  assert.equal(exported.app, 'an-nizam-os');
  assert.equal(exported.schemaVersion, 4);
  assert.equal(exported.counts.tasks, 1);
  assert.equal(exported.counts.goals, 1);
  assert.equal(exported.counts.reviews, 1);

  const dst = await setupMigratedDb();
  const res = await restoreBackupObject(dst.db, exported, { maxSchemaVersion: 4 });
  assert.equal(res.safetyBackup.counts.domains, 6);
  assert.equal(res.restoredRows, Object.values(exported.counts).reduce((a, b) => a + b, 0));

  const restoredTask = await dst.db.select('SELECT title, project_id FROM tasks');
  assert.equal(restoredTask[0].title, 'Backup test');
  assert.equal(restoredTask[0].project_id, prj.id);

  src.sqlite.close();
  dst.sqlite.close();
});

test('restore rolls back automatically if a constraint fails mid-restore', async () => {
  const { sqlite, db } = await setupMigratedDb();
  await createInboxItem(db, { title: 'Data aman' });

  const badBackup = await exportBackupObject(db, { schemaVersion: 4 });
  badBackup.tables.tasks = [
    {
      id: 'task-bad-status',
      domain_id: null,
      project_id: null,
      title: 'Invalid status',
      description: null,
      status: 'INVALID_CHECK_STATUS',
      priority: 'normal',
      due_date: null,
      next_action: null,
      estimated_minutes: null,
      blocker_note: null,
      created_at: '2027-01-01 00:00:00',
      updated_at: '2027-01-01 00:00:00',
      completed_at: null
    }
  ];

  await assert.rejects(() => restoreBackupObject(db, badBackup, { maxSchemaVersion: 4 }));

  // Original data MUST remain intact after rollback
  const inbox = await db.select('SELECT title FROM inbox_items');
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].title, 'Data aman');

  sqlite.close();
});
