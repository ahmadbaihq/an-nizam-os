import { clear, el } from '../core/dom.js';
import { verifyFoundation } from '../core/database.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';

export async function renderOverview(container, ctx) {
  clear(container);

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'PERSONAL LIFE MANAGEMENT' }),
    el('h1', { text: 'Ringkasan' }),
    el('p', {
      className: 'muted',
      text: 'Status lokal An-Nizam OS. Semua data tersimpan di perangkat ini tanpa server eksternal.'
    })
  );

  container.append(header);

  if (!ctx.db) {
    container.append(
      el(
        'section',
        { className: 'panel' },
        el('div', { className: 'status-row' },
          el('span', { text: 'Status aplikasi' }),
          el('strong', { className: 'status-warn', text: ctx.modeLabel })
        ),
        el('div', { className: 'status-row' },
          el('span', { text: 'Database lokal' }),
          el('strong', { className: 'status-muted', text: 'Memerlukan runtime Tauri' })
        ),
        el('div', { className: 'status-row' },
          el('span', { text: 'Mode jaringan' }),
          el('strong', { className: 'status-muted', text: ctx.networkLabel })
        )
      ),
      el('p', {
        className: 'muted small mt-md',
        text: ctx.detailMessage || 'Jalankan lewat `npm run tauri -- dev` untuk mengelola data SQLite lokal.'
      })
    );
    return;
  }

  const status = await verifyFoundation(ctx.db);
  const schemaReady = status.schemaVersion === LATEST_SCHEMA_VERSION;
  const pragmasOk = status.foreignKeys && status.journalMode === 'wal';

  const statsGrid = el(
    'section',
    { className: 'stats-grid', 'aria-label': 'Ringkasan data lokal' },
    statCard('Inbox belum diproses', String(status.inboxPending), 'inbox', () => ctx.navigate('inbox')),
    statCard('Domain aktif', `${status.domainActive}/${status.domainTotal}`, 'domains', () => ctx.navigate('domains')),
    statCard('Tugas aktif', String(status.tasksActive), 'tasks', () => ctx.navigate('tasks')),
    statCard('Proyek aktif', String(status.projectsActive), 'projects', () => ctx.navigate('projects'))
  );

  const systemPanel = el(
    'section',
    { className: 'panel mt-lg', 'aria-label': 'Status sistem lokal' },
    el('h2', { className: 'panel-title', text: 'Status sistem' }),
    statusRow('Status aplikasi', schemaReady ? 'Siap' : 'Perlu migrasi', schemaReady ? 'status-ok' : 'status-warn'),
    statusRow('Database lokal', 'SQLite aktif', 'status-ok'),
    statusRow(
      'Skema database',
      schemaReady ? `v${status.schemaVersion} (M1 Core)` : 'Belum mutakhir',
      schemaReady ? 'status-ok' : 'status-warn'
    ),
    statusRow(
      'PRAGMA SQLite',
      `FK ${status.foreignKeys ? 'ON' : 'OFF'} · ${status.journalMode.toUpperCase()}`,
      pragmasOk ? 'status-ok' : 'status-warn'
    ),
    statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
  );

  const quickActions = el(
    'section',
    { className: 'quick-actions mt-lg' },
    el('button', {
      type: 'button',
      className: 'btn btn-primary',
      text: 'Tangkap ke Inbox',
      onClick: () => ctx.navigate('inbox')
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      text: 'Kelola Domain',
      onClick: () => ctx.navigate('domains')
    })
  );

  container.append(statsGrid, quickActions, systemPanel);
}

function statCard(label, value, id, onClick) {
  return el(
    'button',
    {
      type: 'button',
      className: 'stat-card',
      dataset: { stat: id },
      onClick
    },
    el('span', { className: 'stat-value', text: value }),
    el('span', { className: 'stat-label', text: label })
  );
}

function statusRow(label, value, tone) {
  return el(
    'div',
    { className: 'status-row' },
    el('span', { text: label }),
    el('strong', { className: tone, text: value })
  );
}
