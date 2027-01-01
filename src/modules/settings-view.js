import { verifyFoundation } from '../core/database.js';
import { clear, el } from '../core/dom.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import {
  exportBackupObject,
  restoreBackupObject,
  validateBackupPayload
} from '../core/repositories/backup.js';
import {
  button,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback,
  statusRow
} from '../ui/components.js';
import { icon } from '../ui/icons.js';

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

  const header = pageHeader({
    eyebrow: 'Data & Preferensi',
    title: 'Pengaturan',
    description: 'Atur tema adaptif (Light / Dark / System), backup/restore manual, dan pantau status database lokal.'
  });

  // Theme segmented control
  const themeWrap = el('div', { className: 'theme-segmented', role: 'group', 'aria-label': 'Pilih mode tema', style: 'max-width: 280px;' });
  const themeBtns = [];
  for (const opt of [
    { mode: 'light', label: 'Terang', iconName: 'sun' },
    { mode: 'dark', label: 'Gelap', iconName: 'moon' },
    { mode: 'system', label: 'Sistem', iconName: 'monitor' }
  ]) {
    const btn = el('button', {
      type: 'button',
      className: `theme-seg-btn ${ctx.themeMode === opt.mode ? 'is-active' : ''}`,
      'aria-pressed': String(ctx.themeMode === opt.mode),
      onClick: () => {
        ctx.setThemeMode?.(opt.mode);
        for (const item of themeBtns) {
          const active = item.mode === opt.mode;
          item.btn.classList.toggle('is-active', active);
          item.btn.setAttribute('aria-pressed', String(active));
        }
      }
    }, icon(opt.iconName, 'sm'), el('span', { text: opt.label }));
    themeBtns.push({ mode: opt.mode, btn });
    themeWrap.append(btn);
  }

  const themePanel = el('section', { className: 'panel' },
    el('h2', { className: 'panel-title', text: 'Tema tampilan' }),
    el('p', { className: 'muted small mt-xs', text: 'Pilih Terang, Gelap, atau ikuti pengaturan Sistem operasi.' }),
    el('div', { className: 'mt-sm' }, themeWrap)
  );

  container.append(header, themePanel);

  if (!ctx.db) {
    container.append(el('div', { className: 'mt-md' }, emptyState({
      iconName: 'settings',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan Backup & Restore.'
    })));
    return;
  }

  const backupFeedback = feedbackNode();
  const previewBox = el('div', { className: 'mt-md' });
  const safetyBtnZone = el('div');

  const exportBtn = button({
    label: 'Export Backup (.json)',
    iconName: 'download',
    variant: 'primary',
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
        const parsed = JSON.parse(await file.text());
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
          el('ul', { className: 'small' }, pendingValidation.errors.map((err) => el('li', { text: err })))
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
        pendingValidation.exportedAt ? el('span', { className: 'muted small', text: `Diekspor: ${pendingValidation.exportedAt}` }) : null,
        el('span', { className: 'small', text: nonEmptyTables.length ? nonEmptyTables.join(' · ') : 'File backup kosong (0 baris).' }),
        el('p', { className: 'muted small', text: 'Restore akan mengganti seluruh data saat ini. Salinan pengaman otomatis diunduh sebelum data diganti.' }),
        el('div', { className: 'item-actions' },
          button({
            label: 'Buat Salinan Pengaman & Restore',
            iconName: 'upload',
            variant: 'danger',
            size: 'sm',
            onClick: async () => {
              if (!pendingBackup) return;
              try {
                const res = await restoreBackupObject(ctx.db, pendingBackup, { maxSchemaVersion: LATEST_SCHEMA_VERSION });
                lastSafetyBackup = res.safetyBackup;
                downloadJsonFile(`an-nizam-os-safety-before-restore-${getTodayIsoDate()}.json`, res.safetyBackup);
                pendingBackup = null;
                pendingValidation = null;
                fileInput.value = '';
                clear(previewBox);
                renderSafetyDownload();
                showFeedback(backupFeedback, `Restore berhasil (${res.restoredRows} baris). Salinan pengaman telah diunduh.`, 'ok');
                await refreshSystemPanel();
              } catch (err) {
                showFeedback(backupFeedback, err.message, 'error');
              }
            }
          }),
          button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: () => { pendingBackup = null; pendingValidation = null; fileInput.value = ''; clear(previewBox); } })
        )
      )
    );
  }

  function renderSafetyDownload() {
    clear(safetyBtnZone);
    if (!lastSafetyBackup) return;
    safetyBtnZone.append(button({
      label: 'Unduh Ulang Salinan Pengaman',
      iconName: 'download',
      variant: 'secondary',
      size: 'sm',
      onClick: () => downloadJsonFile(`an-nizam-os-safety-${getTodayIsoDate()}.json`, lastSafetyBackup)
    }));
  }

  const backupPanel = el('section', { className: 'panel mt-md' },
    el('h2', { className: 'panel-title', text: 'Backup & Restore Manual' }),
    el('p', { className: 'muted small mt-xs', text: 'Data Windows dan Android terpisah. Gunakan export/import JSON manual untuk mencadangkan atau memindahkan data.' }),
    el('div', { className: 'form-actions' }, exportBtn, safetyBtnZone),
    el('div', { className: 'field mt-md' },
      el('label', { for: 'backup-file', className: 'label', text: 'Import / Restore dari file backup (.json)' }),
      fileInput
    ),
    previewBox,
    el('div', { className: 'mt-sm' }, backupFeedback)
  );

  const systemPanel = el('section', { className: 'panel mt-md', 'aria-label': 'Status database lokal' });

  async function refreshSystemPanel() {
    clear(systemPanel);
    const s = await verifyFoundation(ctx.db);
    const pragmasOk = s.foreignKeys && s.journalMode === 'wal';
    systemPanel.append(
      el('h2', { className: 'panel-title', text: 'Database & Privasi' }),
      statusRow('Mode penyimpanan', 'Offline lokal (single-device-offline)', 'status-ok'),
      statusRow('Versi skema', `v${s.schemaVersion ?? '?'} (target v${LATEST_SCHEMA_VERSION})`, s.schemaVersion === LATEST_SCHEMA_VERSION ? 'status-ok' : 'status-warn'),
      statusRow('PRAGMA SQLite', `FK ${s.foreignKeys ? 'ON' : 'OFF'} · ${s.journalMode.toUpperCase()}`, pragmasOk ? 'status-ok' : 'status-warn'),
      statusRow('Domain aktif', `${s.domainActive}/${s.domainTotal}`, 'status-muted'),
      statusRow('Enkripsi backup & app lock', 'Belum aktif (rencana M6)', 'status-warn'),
      el('p', { className: 'muted small mt-sm', text: 'Jangan menyimpan file backup atau database pribadi ke repositori GitHub publik.' })
    );
  }

  container.append(backupPanel, systemPanel);
  await refreshSystemPanel();
}
