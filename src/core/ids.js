/**
 * Pure migration runner helper usable in both browser (Vite) and Node tests
 * without importing `?raw` SQL assets.
 */
export async function ensureTableColumns(db, tableName, columns) {
  const rows = await db.select(`PRAGMA table_info(${tableName})`);
  const existing = new Set(rows.map((row) => row.name));
  for (const col of columns) {
    if (!existing.has(col.name)) {
      await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${col.name} ${col.definition}`);
    }
  }
}

export function createId(prefix) {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function slugify(text) {
  const base = String(text ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now().toString(36)}`;
}
