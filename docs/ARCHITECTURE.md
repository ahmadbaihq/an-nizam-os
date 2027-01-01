# An-Nizam OS — Architecture Decision

## Product decision
- Fully offline at runtime.
- One independent local database per installed device (Windows and Android).
- No account, cloud API, hosted backend, telemetry, or automatic background sync in MVP.
- GitHub (`an-nizam-os`) is strictly for source code; personal data is never uploaded.

## Stack
- **Tauri 2 + Rust:** cross-platform native shell for Windows desktop and Android.
- **Vite + HTML/CSS/Vanilla JavaScript:** shared lightweight offline interface (no external CDNs).
- **SQLite via `tauri-plugin-sql`:** persistent local relational database stored in the OS app-config directory (`an-nizam-os.db`).
- **Single-source SQL migrations:** `database/migrations/001_initial_schema.sql` is imported directly via Vite (`?raw`) in `src/core/migrations.js` and tested directly with Node 24 `node:sqlite`.

## Architectural decisions & known trade-offs
1. **No `users` table:** Single-user offline MVP treats the OS application profile as the owner.
2. **Customizable initial domains:** Six default domains are seeded once via `INSERT OR IGNORE`, with `is_active` and `sort_order` so users can add, rename, hide, reorder, or delete any domain.
3. **Separation of activity layers (planned M1):** `activity_templates` (reusable definitions), `activity_schedules` (planned slots), and `activity_logs` (actual / spontaneous execution) are kept strictly separate so actual records never overwrite plans or templates.
4. **Migration execution & PRAGMA pooling caveat (important before M1):**
   - `@tauri-apps/plugin-sql` executes statements over a SQLite connection pool.
   - `PRAGMA journal_mode = WAL` persists on the DB file, whereas `PRAGMA foreign_keys = ON` and `PRAGMA busy_timeout = 5000` are **per-connection** in SQLite.
   - M0 JS migrations rely on idempotent statements (`CREATE IF NOT EXISTS`, `INSERT OR IGNORE`) instead of cross-pool `BEGIN/COMMIT`.
   - Before M1 adds destructive schema migrations or heavy multi-table writes, move migration execution and connection-level PRAGMA setup to the Rust side (`tauri_plugin_sql::Builder::add_migrations` / explicit connection config).
5. **Tauri 2 bundling targets:** `bundle.targets` only lists desktop formats (`["nsis", "msi"]`). Android APKs are built via `npm run tauri -- android build`.

## Security and reliability
- Always use parameterized SQL (`$1`, `$2`); never concatenate user input into SQL.
- Render dynamic text via `textContent`, never unsanitized `innerHTML`.
- Keep the database in the OS app-config directory, never inside source or `public/` folders.
- Do not store secrets, tokens, or credentials in the database.
- Future backup/restore (M6): explicit user-triggered export/import, schema version validation, safety copy before restore, plus planned app lock and encrypted backup considerations.
- Test close/reopen persistence and offline startup on both Windows and Android before advancing past M0.

## Build targets
- Frontend build: `npm run build`
- Automated SQL/migration tests: `npm test`
- Windows dev: `npm run tauri -- dev`
- Windows release: `npm run tauri -- build --bundles nsis,msi`
- Android: `npm run tauri -- android init` then `npm run tauri -- android build` (requires Android Studio, JDK, SDK, NDK)
