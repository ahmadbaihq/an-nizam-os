import './assets/app.css';
import { initializeDatabase, isTauriRuntime, verifyFoundation } from './core/database.js';
import { LATEST_SCHEMA_VERSION } from './core/migrations.js';

const set = (id, value, tone) => {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = value;
  if (tone) {
    node.classList.remove('status-ok', 'status-warn', 'status-muted');
    node.classList.add(tone);
  }
};

function updateNetworkStatus() {
  const label = navigator.onLine ? 'Online (tidak diperlukan)' : 'Offline';
  set('network-status', label, 'status-muted');
}

async function boot() {
  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);

  if (!isTauriRuntime()) {
    set('app-status', 'Mode preview browser', 'status-warn');
    set('db-status', 'Memerlukan runtime Tauri', 'status-muted');
    set('schema-status', 'Belum diperiksa', 'status-muted');
    set('pragma-status', 'Belum diperiksa', 'status-muted');
    set('detail', 'Jalankan lewat `npm run tauri -- dev` untuk menguji SQLite lokal.');
    return;
  }

  try {
    const db = await initializeDatabase();
    const status = await verifyFoundation(db);
    const schemaReady = status.schemaVersion === LATEST_SCHEMA_VERSION;
    const pragmasOk = status.foreignKeys && status.journalMode === 'wal';

    set('app-status', schemaReady ? 'Siap' : 'Perlu migrasi', schemaReady ? 'status-ok' : 'status-warn');
    set('db-status', 'SQLite aktif', 'status-ok');
    set(
      'schema-status',
      schemaReady
        ? `v${status.schemaVersion} · ${status.domainActive}/${status.domainTotal} domain aktif`
        : 'Skema belum terpasang',
      schemaReady ? 'status-ok' : 'status-warn'
    );
    set(
      'pragma-status',
      `FK ${status.foreignKeys ? 'ON' : 'OFF'} · ${status.journalMode.toUpperCase()}`,
      pragmasOk ? 'status-ok' : 'status-warn'
    );
    set(
      'detail',
      schemaReady
        ? 'M0 · Foundation terinisialisasi. Data tersimpan lokal di perangkat ini.'
        : 'Migrasi M0 belum lengkap. Periksa konsol untuk detail.'
    );
  } catch (error) {
    set('app-status', 'Perlu konfigurasi', 'status-warn');
    set('db-status', 'Belum terhubung', 'status-warn');
    set('schema-status', 'Gagal diverifikasi', 'status-warn');
    set('pragma-status', 'Gagal diverifikasi', 'status-warn');
    set('detail', `Database belum siap: ${error?.message ?? String(error)}`);
    console.error(error);
  }
}

boot();
