import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createFinanceCategory,
  createFinanceTransaction,
  createSavingsGoal,
  deleteFinanceTransaction,
  getFinanceSummary,
  listFinanceBudgets,
  listSavingsGoals,
  updateSavingsAmount,
  upsertFinanceBudget
} from '../src/core/repositories/finance.js';
import { createGoal, deleteGoal, listGoals, setGoalStatus } from '../src/core/repositories/goals.js';
import { deleteHealthLog, getHealthLog, listHealthLogs, saveHealthLog } from '../src/core/repositories/health.js';
import { createProject } from '../src/core/repositories/projects.js';
import { createTask } from '../src/core/repositories/tasks.js';
import { setupMigratedDb } from './helpers/sqlite-test-db.mjs';

test('goals repository links Goal -> Project -> Task and safely unlinks on delete', async () => {
  const { sqlite, db } = await setupMigratedDb();

  await assert.rejects(() => createGoal(db, { title: '' }));

  const goal = await createGoal(db, {
    title: 'Portofolio Software',
    domainId: 'dom-skill',
    timeframe: '2027',
    targetDate: '2027-12-31'
  });
  const prj = await createProject(db, { title: 'An-Nizam OS', domainId: 'dom-skill', goalId: goal.id });
  await createTask(db, { title: 'M3 life', projectId: prj.id, status: 'done' });
  await createTask(db, { title: 'M4 review', projectId: prj.id, status: 'next' });

  const listed = await listGoals(db, { status: 'active' });
  assert.equal(listed[0].project_count, 1);
  assert.equal(listed[0].task_total, 2);
  assert.equal(listed[0].task_done, 1);

  await setGoalStatus(db, goal.id, 'achieved');
  assert.equal((await listGoals(db, { status: 'achieved' })).length, 1);

  await deleteGoal(db, goal.id);
  const surviving = await db.select('SELECT goal_id FROM projects WHERE id = $1', [prj.id]);
  assert.equal(surviving[0].goal_id, null);

  sqlite.close();
});

test('finance repository tracks integer Rupiah balance, budgets, and savings goals', async () => {
  const { sqlite, db } = await setupMigratedDb();

  const catIn = await createFinanceCategory(db, { name: 'Uang saku', kind: 'income' });
  const catFood = await createFinanceCategory(db, { name: 'Makan', kind: 'expense' });

  await assert.rejects(() => createFinanceTransaction(db, { txType: 'expense', amount: 0, txDate: '2027-01-05' }));

  await createFinanceTransaction(db, { txType: 'income', categoryId: catIn.id, amount: 500000, txDate: '2027-01-01', note: 'Bulanan' });
  const exp = await createFinanceTransaction(db, { txType: 'expense', categoryId: catFood.id, amount: 120000, txDate: '2027-01-03', note: 'Belanja' });
  await createFinanceTransaction(db, { txType: 'expense', categoryId: catFood.id, amount: 30000, txDate: '2026-12-28', note: 'Bulan lalu' });

  const summary = await getFinanceSummary(db, '2027-01');
  assert.equal(summary.balance, 350000);
  assert.equal(summary.monthIncome, 500000);
  assert.equal(summary.monthExpense, 120000);
  assert.equal(summary.monthNet, 380000);

  await upsertFinanceBudget(db, { categoryId: catFood.id, monthKey: '2027-01', limitAmount: 300000 });
  await upsertFinanceBudget(db, { categoryId: catFood.id, monthKey: '2027-01', limitAmount: 400000 });
  const budgets = await listFinanceBudgets(db, '2027-01');
  assert.equal(budgets[0].limit_amount, 400000);
  assert.equal(budgets[0].spent_amount, 120000);

  await deleteFinanceTransaction(db, exp.id);
  assert.equal((await getFinanceSummary(db, '2027-01')).balance, 470000);

  const sav = await createSavingsGoal(db, { title: 'Dana darurat', targetAmount: 1000000, savedAmount: 250000 });
  assert.equal(sav.status, 'active');
  await updateSavingsAmount(db, sav.id, 1000000);
  assert.equal((await listSavingsGoals(db))[0].status, 'achieved');

  sqlite.close();
});

test('health repository upserts optional daily logs and validates bounds', async () => {
  const { sqlite, db } = await setupMigratedDb();

  await assert.rejects(() => saveHealthLog(db, { logDate: '2027-01-01', sleepHours: 30 }));
  await assert.rejects(() => saveHealthLog(db, { logDate: '2027-01-01', exerciseMinutes: -5 }));

  await saveHealthLog(db, { logDate: '2027-01-01', sleepHours: 6.5, exerciseMinutes: 20, activityNote: 'Jalan pagi' });
  await saveHealthLog(db, { logDate: '2027-01-01', sleepHours: 7, exerciseMinutes: 30, conditionNote: 'Segar' });

  const log = await getHealthLog(db, '2027-01-01');
  assert.equal(log.sleep_hours, 7);
  assert.equal(log.exercise_minutes, 30);
  assert.equal(log.condition_note, 'Segar');

  assert.equal((await listHealthLogs(db)).length, 1);
  await deleteHealthLog(db, '2027-01-01');
  assert.equal(await getHealthLog(db, '2027-01-01'), null);

  sqlite.close();
});
