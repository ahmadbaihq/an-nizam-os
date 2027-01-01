import { LATEST_SCHEMA_VERSION } from '../schema-version.js';

/**
 * Whitelisted tables and columns in FK parent-first order.
 * Only these exact identifiers are ever read or written during backup/restore.
 */
export const BACKUP_TABLES = [
  {
    name: 'domains',
    columns: ['id', 'slug', 'name', 'description', 'sort_order', 'is_active', 'created_at', 'updated_at']
  },
  {
    name: 'inbox_items',
    columns: ['id', 'title', 'note', 'processed_at', 'created_at']
  },
  {
    name: 'goals',
    columns: ['id', 'domain_id', 'title', 'description', 'timeframe', 'status', 'target_date', 'created_at', 'updated_at']
  },
  {
    name: 'projects',
    columns: ['id', 'domain_id', 'goal_id', 'title', 'description', 'status', 'deadline', 'created_at', 'updated_at']
  },
  {
    name: 'tasks',
    columns: [
      'id', 'domain_id', 'project_id', 'title', 'description', 'status', 'priority',
      'due_date', 'next_action', 'estimated_minutes', 'blocker_note',
      'created_at', 'updated_at', 'completed_at'
    ]
  },
  {
    name: 'task_logs',
    columns: ['id', 'task_id', 'action', 'created_at']
  },
  {
    name: 'daily_notes',
    columns: ['id', 'note_date', 'content', 'created_at', 'updated_at']
  },
  {
    name: 'activity_templates',
    columns: ['id', 'domain_id', 'title', 'description', 'estimated_minutes', 'is_active', 'created_at', 'updated_at']
  },
  {
    name: 'activity_schedules',
    columns: [
      'id', 'template_id', 'domain_id', 'title', 'scheduled_date', 'start_time',
      'planned_minutes', 'recurrence', 'status', 'notes', 'created_at', 'updated_at'
    ]
  },
  {
    name: 'activity_logs',
    columns: [
      'id', 'schedule_id', 'template_id', 'domain_id', 'title', 'log_date',
      'actual_start', 'actual_end', 'actual_minutes', 'is_spontaneous', 'notes', 'created_at'
    ]
  },
  {
    name: 'finance_categories',
    columns: ['id', 'name', 'kind', 'is_active', 'created_at']
  },
  {
    name: 'finance_transactions',
    columns: ['id', 'tx_type', 'category_id', 'amount', 'tx_date', 'note', 'created_at']
  },
  {
    name: 'finance_budgets',
    columns: ['id', 'category_id', 'month_key', 'limit_amount']
  },
  {
    name: 'finance_savings_goals',
    columns: ['id', 'title', 'target_amount', 'saved_amount', 'target_date', 'note', 'status', 'created_at', 'updated_at']
  },
  {
    name: 'health_logs',
    columns: ['id', 'log_date', 'sleep_hours', 'exercise_minutes', 'activity_note', 'rest_note', 'condition_note', 'created_at', 'updated_at']
  },
  {
    name: 'reviews',
    columns: ['id', 'period_type', 'period_start', 'period_end', 'what_went_well', 'what_pending', 'obstacles_or_changes', 'next_focus', 'created_at', 'updated_at']
  }
];

export async function exportBackupObject(db, { schemaVersion = LATEST_SCHEMA_VERSION } = {}) {
  const tables = {};
  const counts = {};

  for (const spec of BACKUP_TABLES) {
    const colList = spec.columns.join(', ');
    const rows = await db.select(`SELECT ${colList} FROM ${spec.name}`);
    tables[spec.name] = rows;
    counts[spec.name] = rows.length;
  }

  return {
    app: 'an-nizam-os',
    formatVersion: 1,
    schemaVersion,
    exportedAt: new Date().toISOString(),
    counts,
    tables
  };
}

export function validateBackupPayload(raw, { maxSchemaVersion = LATEST_SCHEMA_VERSION } = {}) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Format file backup harus berupa objek JSON.'], counts: {}, totalRows: 0 };
  }

  if (raw.app !== 'an-nizam-os') {
    errors.push('File bukan backup An-Nizam OS (properti "app" tidak cocok).');
  }

  if (!Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1) {
    errors.push('Versi skema backup tidak valid.');
  } else if (raw.schemaVersion > maxSchemaVersion) {
    errors.push(`Versi skema backup (v${raw.schemaVersion}) lebih baru dari aplikasi ini (v${maxSchemaVersion}). Perbarui aplikasi dulu.`);
  }

  if (!raw.tables || typeof raw.tables !== 'object' || Array.isArray(raw.tables)) {
    errors.push('Properti "tables" tidak ditemukan atau tidak valid.');
    return { valid: false, errors, counts: {}, totalRows: 0 };
  }

  const counts = {};
  let totalRows = 0;

  for (const spec of BACKUP_TABLES) {
    const rows = raw.tables[spec.name];
    if (rows === undefined) {
      counts[spec.name] = 0;
      continue;
    }
    if (!Array.isArray(rows)) {
      errors.push(`Data tabel "${spec.name}" harus berupa array.`);
      continue;
    }
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        errors.push(`Baris #${i + 1} pada tabel "${spec.name}" tidak valid.`);
        break;
      }
      if (!row.id || typeof row.id !== 'string') {
        errors.push(`Baris #${i + 1} pada tabel "${spec.name}" tidak memiliki id valid.`);
        break;
      }
    }
    counts[spec.name] = rows.length;
    totalRows += rows.length;
  }

  return {
    valid: errors.length === 0,
    errors,
    counts,
    totalRows,
    schemaVersion: raw.schemaVersion,
    exportedAt: raw.exportedAt || null
  };
}

async function writeTablesFromBackup(db, backupObj) {
  // Delete in reverse FK order
  for (let i = BACKUP_TABLES.length - 1; i >= 0; i -= 1) {
    await db.execute(`DELETE FROM ${BACKUP_TABLES[i].name}`);
  }

  // Insert in parent-first FK order using whitelisted columns + parameterized values
  for (const spec of BACKUP_TABLES) {
    const rows = backupObj.tables[spec.name];
    if (!Array.isArray(rows) || rows.length === 0) continue;

    const colList = spec.columns.join(', ');
    const placeholders = spec.columns.map((_, idx) => `$${idx + 1}`).join(', ');
    const sql = `INSERT INTO ${spec.name} (${colList}) VALUES (${placeholders})`;

    for (const row of rows) {
      const values = spec.columns.map((col) => (row[col] === undefined ? null : row[col]));
      await db.execute(sql, values);
    }
  }
}

/**
 * Restores a validated backup payload after taking an in-memory safety snapshot.
 * If restoring fails mid-way, automatically rolls back to the safety snapshot.
 * Returns `{ safetyBackup, restoredRows }`.
 */
export async function restoreBackupObject(db, payload, { maxSchemaVersion = LATEST_SCHEMA_VERSION } = {}) {
  const check = validateBackupPayload(payload, { maxSchemaVersion });
  if (!check.valid) {
    throw new Error(check.errors.join(' '));
  }

  const safetyBackup = await exportBackupObject(db, { schemaVersion: maxSchemaVersion });

  try {
    await writeTablesFromBackup(db, payload);
  } catch (err) {
    // Attempt automatic rollback from safety copy
    try {
      await writeTablesFromBackup(db, safetyBackup);
    } catch (rollbackErr) {
      throw new Error(`Restore gagal (${err.message}) dan rollback otomatis gagal (${rollbackErr.message}). Gunakan file salinan pengaman.`);
    }
    throw new Error(`Restore dibatalkan dan data dikembalikan ke kondisi sebelumnya: ${err.message}`);
  }

  return {
    safetyBackup,
    restoredRows: check.totalRows,
    counts: check.counts
  };
}
