import { verifyFoundation } from '../core/database.js';
import { clear, el } from '../core/dom.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import {
  exportBackupObject,
  restoreBackupObject,
  validateBackupPayload
} from '../core/repositories/backup.js';

function downloadJsonFile(filename, dataObj) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function renderSettingsView(container, ctx) {
  clear(container);

  let pendingBackup = null;
  let pendingValidation = null;
  let lastSafetyBackup = null;

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'DATA & PENGATURAN' }),
    el('h1', { text: 'Pengaturan' }),
    el('p', {
      className: 'muted',
      text: 'Kelola tampilan, cadangan data (export/import manual), dan status database lokal.'
    })
  );

  // Appearance panel
  const themePanel = el('section', { className: 'panel mt-lg' },
    el('h2', { className: 'panel-title', text: 'Tampilan' }),
    el('div', { className: 'dashboard-row' },
      el('div', {},
        el('strong', { text: 'Mode warna aplikasi' }),
        el('p', { className: 'item-meta', text: 'Preferensi disimpan lokal di perangkat ini.' })
      ),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Ganti Mode Terang / Gelap',
        onClick: () => ctx.toggleTheme?.()
      })
    )
  );

  container.append(header, themePanel);

  if (!ctx.db) {
    container.append(
      el('div', { className: 'empty-state mt-lg', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan Backup & Restore.' })
    );
    return;
  }

  const backupFeedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const previewBox = el('div', { className: 'mt-md' });
  const safetyBtnZone = el('div');

  const exportBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary',
    text: 'Export Backup (.json)',
    onClick: async () => {
      try {
        const backup = await exportBackupObject(ctx.db, { schemaVersion: LATEST_SCHEMA_VERSION });
        const filename = `an-nizam-os-backup-${getTodayIsoDate()}.json`;
        downloadJsonFile(filename, backup);
        const total = Object.values(backup.counts).reduce((a, b) => a + b, 0);
        showFeedback(backupFeedback, `Backup diekspor (${total} baris data) ke ${filename}.`, 'ok');
      } catch (err) {
        showFeedback(backupFeedback, `Gagal export: ${err.message}`, 'error');
      }
    }
  });

  const fileInput = el('input', {
    id: 'backup-file',
    type: 'file',
    accept: 'application/json,.json',
    className: 'input',
    onChange: async (e) => {
      pendingBackup = null;
      pendingValidation = null;
      clear(previewBox);
      const file = e.target.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const check = validateBackupPayload(parsed, { maxSchemaVersion: LATEST_SCHEMA_VERSION });
        pendingBackup = check.valid ? parsed : null;
        pendingValidation = check;
        renderPreview();
      } catch (err) {
        pendingValidation = { valid: false, errors: [`File bukan JSON yang valid: ${err.message}`], counts: {}, totalRows: 0 };
        renderPreview();
      }
    }
  });

  function renderPreview() {
    clear(previewBox);
    if (!pendingValidation) return;

    if (!pendingValidation.valid) {
      previewBox.append(
        el('div', { className: 'confirm-bar' },
          el('strong', { className: 'status-warn', text: 'Validasi backup gagal:' }),
          el('ul', { className: 'small' },
            pendingValidation.errors.map((err) => el('li', { text: err }))
          )
        )
      );
      return;
    }

    const nonEmptyTables = Object.entries(pendingValidation.counts)
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name}: ${count}`);

    previewBox.append(
      el('div', { className: 'confirm-bar' },
        el('strong', { text: `Backup valid · skema v${pendingValidation.schemaVersion} · ${pendingValidation.totalRows} baris data` }),
        pendingValidation.exportedAt
          ? el('span', { className: 'muted small', text: `Diekspor: ${pendingValidation.exportedAt}` })
          : null,
        el('span', {
          className: 'small',
          text: nonEmptyTables.length ? nonEmptyTables.join(' · ') : 'File backup kosong (0 baris).'
        }),
        el('p', {
          className: 'muted small',
          text: 'Restore akan mengganti seluruh data saat ini. Salinan pengaman otomatis akan diunduh sebelum data diganti.'
        }),
        el('div', { className: 'item-actions' },
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            text: 'Buat Salinan Pengaman & Restore',
            onClick: async () => {
              if (!pendingBackup) return;
              try {
                const res = await restoreBackupObject(ctx.db, pendingBackup, {
                  maxSchemaVersion: LATEST_SCHEMA_VERSION
                });
                lastSafetyBackup = res.safetyBackup;
                downloadJsonFile(`an-nizam-os-safety-before-restore-${getTodayIsoDate()}.json`, res.safetyBackup);
                pendingBackup = null;
                pendingValidation = null;
                fileInput.value = '';
                clear(previewBox);
                renderSafetyDownload();
                showFeedback(backupFeedback, `Restore berhasil (${res.restoredRows} baris dipulihkan). Salinan pengaman telah diunduh.`, 'ok');
                await refreshSystemPanel();
              } catch (err) {
                showFeedback(backupFeedback, err.message, 'error');
              }
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Batal',
            onClick: () => {
              pendingBackup = null;
              pendingValidation = null;
              fileInput.value = '';
              clear(previewBox);
            }
          })
        )
      )
    );
  }

  function renderSafetyDownload() {
    clear(safetyBtnZone);
    if (!lastSafetyBackup) return;
    safetyBtnZone.append(
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Unduh Ulang Salinan Pengaman',
        onClick: () => downloadJsonFile(`an-nizam-os-safety-${getTodayIsoDate()}.json`, lastSafetyBackup)
      })
    );
  }

  const backupPanel = el('section', { className: 'panel mt-lg' },
    el('h2', { className: 'panel-title', text: 'Backup & Restore Manual' }),
    el('p', {
      className: 'muted small',
      text: 'Data perangkat Windows dan Android terpisah. Gunakan export/import JSON manual ini untuk mencadangkan atau memindahkan data secara eksplisit.'
    }),
    el('div', { className: 'form-actions' }, exportBtn, safetyBtnZone),
    el('div', { className: 'field mt-md' },
      el('label', { for: 'backup-file', className: 'label', text: 'Import / Restore dari file backup (.json)' }),
      fileInput
    ),
    previewBox,
    el('div', { className: 'mt-sm' }, backupFeedback)
  );

  const systemPanel = el('section', { className: 'panel mt-lg', 'aria-label': 'Status database lokal' });

  async function refreshSystemPanel() {
    clear(systemPanel);
    const s = await verifyFoundation(ctx.db);
    const pragmasOk = s.foreignKeys && s.journalMode === 'wal';
    systemPanel.append(
      el('h2', { className: 'panel-title', text: 'Database & Privasi' }),
      row('Mode penyimpanan', 'Offline lokal (single-device-offline)', 'status-ok'),
      row('Versi skema', `v${s.schemaVersion ?? '?'} (target v${LATEST_SCHEMA_VERSION})`, s.schemaVersion === LATEST_SCHEMA_VERSION ? 'status-ok' : 'status-warn'),
      row('PRAGMA SQLite', `FK ${s.foreignKeys ? 'ON' : 'OFF'} · ${s.journalMode.toUpperCase()}`, pragmasOk ? 'status-ok' : 'status-warn'),
      row('Domain aktif', `${s.domainActive}/${s.domainTotal}`, 'status-muted'),
      row('Enkripsi backup & app lock', 'Belum aktif (rencana M6)', 'status-warn'),
      el('p', {
        className: 'muted small mt-sm',
        text: 'Jangan menyimpan file backup atau database pribadi ke repositori GitHub publik.'
      })
    );
  }

  container.append(backupPanel, systemPanel);
  await refreshSystemPanel();
}

function row(label, value, tone) {
  return el('div', { className: 'status-row' },
    el('span', { text: label }),
    el('strong', { className: tone, text: value })
  );
}

function showFeedback(node, text, kind) {
  node.textContent = text;
  node.className = `feedback ${kind === 'error' ? 'feedback-error' : 'feedback-ok'}`;
}
