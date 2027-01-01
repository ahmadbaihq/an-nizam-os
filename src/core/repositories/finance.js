import { createId } from '../ids.js';

export function formatRupiah(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num);
}

function normalizePositiveInt(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    throw new Error(`${label} harus bilangan bulat lebih dari 0.`);
  }
  return num;
}

function normalizeNonNegativeInt(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    throw new Error(`${label} harus bilangan bulat ≥ 0.`);
  }
  return num;
}

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error('Format tanggal harus YYYY-MM-DD.');
  }
  return clean;
}

function normalizeMonth(monthKey) {
  const clean = String(monthKey ?? '').trim();
  if (!/^\d{4}-\d{2}$/.test(clean)) {
    throw new Error('Format bulan harus YYYY-MM.');
  }
  return clean;
}

// --- Categories ---
export async function listFinanceCategories(db, { kind = '', includeHidden = true } = {}) {
  const conditions = [];
  const params = [];
  if (kind) {
    params.push(kind);
    conditions.push(`kind = $${params.length}`);
  }
  if (!includeHidden) conditions.push('is_active = 1');
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(`SELECT id, name, kind, is_active FROM finance_categories ${where} ORDER BY kind ASC, name ASC`, params);
}

export async function createFinanceCategory(db, { name, kind }) {
  const clean = String(name ?? '').trim();
  if (!clean) throw new Error('Nama kategori tidak boleh kosong.');
  if (clean.length > 60) throw new Error('Nama kategori maksimal 60 karakter.');
  if (kind !== 'income' && kind !== 'expense') throw new Error('Jenis kategori tidak valid.');
  const id = createId('fcat');
  await db.execute(
    'INSERT INTO finance_categories (id, name, kind, is_active) VALUES ($1, $2, $3, 1)',
    [id, clean, kind]
  );
  const rows = await db.select('SELECT id, name, kind, is_active FROM finance_categories WHERE id = $1', [id]);
  return rows[0];
}

export async function deleteFinanceCategory(db, id) {
  await db.execute('DELETE FROM finance_categories WHERE id = $1', [id]);
}

// --- Transactions ---
export async function listFinanceTransactions(db, { monthKey = '', txType = '' } = {}) {
  const conditions = [];
  const params = [];
  if (monthKey) {
    const safeMonth = normalizeMonth(monthKey);
    params.push(`${safeMonth}%`);
    conditions.push(`t.tx_date LIKE $${params.length}`);
  }
  if (txType === 'income' || txType === 'expense') {
    params.push(txType);
    conditions.push(`t.tx_type = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(
    `SELECT t.id, t.tx_type, t.category_id, c.name AS category_name, t.amount, t.tx_date, t.note, t.created_at
     FROM finance_transactions t
     LEFT JOIN finance_categories c ON c.id = t.category_id
     ${where}
     ORDER BY t.tx_date DESC, t.created_at DESC`,
    params
  );
}

export async function createFinanceTransaction(db, payload) {
  if (payload.txType !== 'income' && payload.txType !== 'expense') {
    throw new Error('Jenis transaksi tidak valid.');
  }
  const amount = normalizePositiveInt(payload.amount, 'Nominal');
  const txDate = normalizeDate(payload.txDate);
  const note = String(payload.note ?? '').trim() || null;
  if (note && note.length > 500) throw new Error('Catatan maksimal 500 karakter.');
  const categoryId = payload.categoryId || null;
  const id = createId('ftx');

  await db.execute(
    `INSERT INTO finance_transactions (id, tx_type, category_id, amount, tx_date, note)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, payload.txType, categoryId, amount, txDate, note]
  );
  const rows = await listFinanceTransactions(db, { monthKey: txDate.slice(0, 7) });
  return rows.find((r) => r.id === id) ?? null;
}

export async function deleteFinanceTransaction(db, id) {
  await db.execute('DELETE FROM finance_transactions WHERE id = $1', [id]);
}

export async function getFinanceSummary(db, monthKey) {
  const safeMonth = normalizeMonth(monthKey);
  const totalAllRows = await db.select(
    `SELECT
       COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
       COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount ELSE 0 END), 0) AS total_expense
     FROM finance_transactions`
  );
  const monthRows = await db.select(
    `SELECT
       COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount ELSE 0 END), 0) AS month_income,
       COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount ELSE 0 END), 0) AS month_expense
     FROM finance_transactions
     WHERE tx_date LIKE $1`,
    [`${safeMonth}%`]
  );
  const totalIncome = Number(totalAllRows[0]?.total_income ?? 0);
  const totalExpense = Number(totalAllRows[0]?.total_expense ?? 0);
  const monthIncome = Number(monthRows[0]?.month_income ?? 0);
  const monthExpense = Number(monthRows[0]?.month_expense ?? 0);

  return {
    balance: totalIncome - totalExpense,
    monthIncome,
    monthExpense,
    monthNet: monthIncome - monthExpense
  };
}

// --- Monthly Budgets ---
export async function listFinanceBudgets(db, monthKey) {
  const safeMonth = normalizeMonth(monthKey);
  const rows = await db.select(
    `SELECT
       b.id, b.category_id, c.name AS category_name, b.month_key, b.limit_amount,
       COALESCE((
         SELECT SUM(t.amount) FROM finance_transactions t
         WHERE t.category_id = b.category_id AND t.tx_type = 'expense' AND t.tx_date LIKE $1 || '%'
       ), 0) AS spent_amount
     FROM finance_budgets b
     INNER JOIN finance_categories c ON c.id = b.category_id
     WHERE b.month_key = $2
     ORDER BY c.name ASC`,
    [safeMonth, safeMonth]
  );
  return rows.map((r) => ({
    ...r,
    limit_amount: Number(r.limit_amount ?? 0),
    spent_amount: Number(r.spent_amount ?? 0)
  }));
}

export async function upsertFinanceBudget(db, { categoryId, monthKey, limitAmount }) {
  if (!categoryId) throw new Error('Pilih kategori pengeluaran terlebih dahulu.');
  const safeMonth = normalizeMonth(monthKey);
  const limit = normalizePositiveInt(limitAmount, 'Batas anggaran');
  const id = createId('fbud');

  await db.execute(
    `INSERT INTO finance_budgets (id, category_id, month_key, limit_amount)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT(category_id, month_key) DO UPDATE SET limit_amount = excluded.limit_amount`,
    [id, categoryId, safeMonth, limit]
  );
}

export async function deleteFinanceBudget(db, id) {
  await db.execute('DELETE FROM finance_budgets WHERE id = $1', [id]);
}

// --- Savings Goals ---
export async function listSavingsGoals(db) {
  const rows = await db.select(
    `SELECT id, title, target_amount, saved_amount, target_date, note, status, created_at, updated_at
     FROM finance_savings_goals
     ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'achieved' THEN 1 ELSE 2 END, created_at DESC`
  );
  return rows.map((r) => ({
    ...r,
    target_amount: Number(r.target_amount ?? 0),
    saved_amount: Number(r.saved_amount ?? 0)
  }));
}

export async function createSavingsGoal(db, payload) {
  const title = String(payload.title ?? '').trim();
  if (!title) throw new Error('Nama target tabungan tidak boleh kosong.');
  const targetAmount = normalizePositiveInt(payload.targetAmount, 'Target tabungan');
  const savedAmount = payload.savedAmount === '' || payload.savedAmount === undefined
    ? 0
    : normalizeNonNegativeInt(payload.savedAmount, 'Tabungan saat ini');
  const targetDate = String(payload.targetDate ?? '').trim() || null;
  if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    throw new Error('Format tanggal target harus YYYY-MM-DD.');
  }
  const note = String(payload.note ?? '').trim() || null;
  const status = savedAmount >= targetAmount ? 'achieved' : 'active';
  const id = createId('fsav');

  await db.execute(
    `INSERT INTO finance_savings_goals (id, title, target_amount, saved_amount, target_date, note, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, title, targetAmount, savedAmount, targetDate, note, status]
  );
  const rows = await listSavingsGoals(db);
  return rows.find((r) => r.id === id) ?? null;
}

export async function updateSavingsAmount(db, id, savedAmount) {
  const safeSaved = normalizeNonNegativeInt(savedAmount, 'Jumlah tabungan');
  const rows = await db.select('SELECT target_amount FROM finance_savings_goals WHERE id = $1', [id]);
  if (!rows.length) throw new Error('Target tabungan tidak ditemukan.');
  const status = safeSaved >= Number(rows[0].target_amount) ? 'achieved' : 'active';
  await db.execute(
    'UPDATE finance_savings_goals SET saved_amount = $1, status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
    [safeSaved, status, id]
  );
}

export async function deleteSavingsGoal(db, id) {
  await db.execute('DELETE FROM finance_savings_goals WHERE id = $1', [id]);
}
