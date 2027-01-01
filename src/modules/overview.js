import { addDays, expandSchedulesInRange, formatLongDateId } from '../core/calendar-utils.js';
import { verifyFoundation } from '../core/database.js';
import { clear, el } from '../core/dom.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';
import { getTodayIsoDate, listActivityLogs, listSchedules } from '../core/repositories/activities.js';
import { listInboxItems } from '../core/repositories/inbox.js';
import { getDailyNote, saveDailyNote } from '../core/repositories/notes.js';
import { listProjects } from '../core/repositories/projects.js';
import { listTasks, setTaskStatus } from '../core/repositories/tasks.js';

export async function renderOverview(container, ctx) {
  clear(container);

  const today = getTodayIsoDate();
  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: formatLongDateId(today).toUpperCase() }),
    el('h1', { text: 'Dashboard' }),
    el('p', {
      className: 'muted',
      text: 'Gambaran tenang hari ini—fokus dulu pada yang penting, detail lain tersedia saat kamu membukanya.'
    })
  );
  container.append(header);

  if (!ctx.db) {
    container.append(
      el('section', { className: 'panel mt-lg' },
        statusRow('Status aplikasi', ctx.modeLabel, 'status-warn'),
        statusRow('Database lokal', 'Memerlukan runtime Tauri', 'status-muted'),
        statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
      ),
      el('p', {
        className: 'muted small mt-md',
        text: ctx.detailMessage || 'Jalankan lewat `npm run tauri -- dev` untuk mengelola data SQLite lokal.'
      })
    );
    return;
  }

  const nextWeek = addDays(today, 7);
  const [status, allSchedules, todayLogs, activeTasks, projects, inboxPending, todayNote] = await Promise.all([
    verifyFoundation(ctx.db),
    listSchedules(ctx.db, { status: 'all' }),
    listActivityLogs(ctx.db, { date: today }),
    listTasks(ctx.db, { status: 'active' }),
    listProjects(ctx.db, { status: 'active' }),
    listInboxItems(ctx.db, { filter: 'pending' }),
    getDailyNote(ctx.db, today)
  ]);

  const todaySchedules = expandSchedulesInRange(allSchedules, today, today);
  const topPriorities = activeTasks
    .filter((t) => t.status === 'today' || t.priority === 'high')
    .slice(0, 3);
  const upcomingTasks = activeTasks
    .filter((t) => t.due_date && t.due_date <= nextWeek)
    .slice(0, 5);

  const schemaReady = status.schemaVersion === LATEST_SCHEMA_VERSION;
  const pragmasOk = status.foreignKeys && status.journalMode === 'wal';

  // Summary strip
  const statsGrid = el(
    'section',
    { className: 'stats-grid', 'aria-label': 'Ringkasan hari ini' },
    statCard('Jadwal hari ini', String(todaySchedules.length), () => ctx.navigate('calendar', { mode: 'day', date: today })),
    statCard('Aktivitas tercatat', String(todayLogs.length), () => ctx.navigate('activities', { tab: 'logs' })),
    statCard('Inbox menunggu', String(inboxPending.length), () => ctx.navigate('inbox')),
    statCard('Proyek aktif', String(projects.length), () => ctx.navigate('projects'))
  );

  // Priorities (max 3)
  const priorityPanel = el('section', { className: 'panel' },
    el('div', { className: 'panel-head' },
      el('h2', { className: 'panel-title', text: 'Prioritas utama (maks. 3)' }),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Semua Tugas', onClick: () => ctx.navigate('tasks') })
    )
  );
  if (!topPriorities.length) {
    priorityPanel.append(el('p', { className: 'muted small', text: 'Belum ada tugas berstatus Hari ini atau prioritas Tinggi.' }));
  } else {
    for (const t of topPriorities) {
      priorityPanel.append(
        el('div', { className: 'agenda-item dashboard-row' },
          el('div', { className: 'item-main' },
            el('strong', { text: t.title }),
            el('p', { className: 'item-meta', text: [t.domain_name, t.due_date ? `Target ${t.due_date}` : ''].filter(Boolean).join(' · ') || 'Tanpa domain' })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: 'Selesai',
            onClick: async () => {
              await setTaskStatus(ctx.db, t.id, 'done');
              await renderOverview(container, ctx);
            }
          })
        )
      );
    }
  }

  // Today's schedule
  const schedulePanel = el('section', { className: 'panel' },
    el('div', { className: 'panel-head' },
      el('h2', { className: 'panel-title', text: 'Jadwal hari ini' }),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Kalender', onClick: () => ctx.navigate('calendar', { mode: 'day', date: today }) })
    )
  );
  if (!todaySchedules.length) {
    schedulePanel.append(el('p', { className: 'muted small', text: 'Tidak ada jadwal rencana hari ini. Kamu bisa menambahkan jadwal sesuai kebutuhan.' }));
  } else {
    for (const s of todaySchedules.slice(0, 5)) {
      schedulePanel.append(
        el('div', { className: 'agenda-item' },
          el('div', { className: 'item-title-row' },
            el('strong', { text: s.title }),
            s.start_time ? el('span', { className: 'pill', text: s.start_time }) : null,
            s.planned_minutes !== null ? el('span', { className: 'pill', text: `${s.planned_minutes} mnt` }) : null
          ),
          s.domain_name ? el('p', { className: 'item-meta', text: s.domain_name }) : null
        )
      );
    }
  }

  // Upcoming tasks
  const upcomingPanel = el('section', { className: 'panel' },
    el('div', { className: 'panel-head' },
      el('h2', { className: 'panel-title', text: 'Tugas mendatang (7 hari)' }),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Buka Tugas', onClick: () => ctx.navigate('tasks') })
    )
  );
  if (!upcomingTasks.length) {
    upcomingPanel.append(el('p', { className: 'muted small', text: 'Tidak ada deadline mendesak dalam 7 hari ke depan.' }));
  } else {
    for (const t of upcomingTasks) {
      const overdue = t.due_date < today;
      upcomingPanel.append(
        el('div', { className: 'agenda-item' },
          el('div', { className: 'item-title-row' },
            el('strong', { text: t.title }),
            el('span', { className: `pill ${overdue ? 'pill-warn' : ''}`, text: overdue ? `Lewat: ${t.due_date}` : t.due_date })
          ),
          t.project_title ? el('p', { className: 'item-meta', text: t.project_title }) : null
        )
      );
    }
  }

  // Active projects
  const projectsPanel = el('section', { className: 'panel' },
    el('div', { className: 'panel-head' },
      el('h2', { className: 'panel-title', text: 'Proyek aktif' }),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Kelola Proyek', onClick: () => ctx.navigate('projects') })
    )
  );
  if (!projects.length) {
    projectsPanel.append(el('p', { className: 'muted small', text: 'Belum ada proyek aktif.' }));
  } else {
    for (const p of projects.slice(0, 4)) {
      projectsPanel.append(
        el('div', { className: 'agenda-item dashboard-row' },
          el('div', { className: 'item-main' },
            el('strong', { text: p.title }),
            el('p', { className: 'item-meta', text: p.total_tasks ? `${p.done_tasks}/${p.total_tasks} tugas selesai` : 'Belum ada tugas' })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Lihat',
            onClick: () => ctx.navigate('tasks', { projectId: p.id })
          })
        )
      );
    }
  }

  // Quick reflection
  const noteFeedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const noteBox = el('textarea', {
    id: 'quick-reflection',
    className: 'input textarea',
    rows: '3',
    placeholder: 'Refleksi singkat hari ini (opsional)…'
  });
  noteBox.value = todayNote?.content ?? '';

  const reflectionPanel = el(
    'form',
    {
      className: 'panel mt-lg',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await saveDailyNote(ctx.db, today, noteBox.value);
          noteFeedback.textContent = 'Catatan hari ini tersimpan.';
          noteFeedback.className = 'feedback feedback-ok';
        } catch (err) {
          noteFeedback.textContent = err.message;
          noteFeedback.className = 'feedback feedback-error';
        }
      }
    },
    el('div', { className: 'panel-head' },
      el('h2', { className: 'panel-title', text: 'Refleksi singkat hari ini' }),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Buka Jurnal', onClick: () => ctx.navigate('notes', { date: today }) })
    ),
    el('label', { for: 'quick-reflection', className: 'label', text: 'Tulis seperlunya saja' }),
    noteBox,
    el('div', { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Simpan Refleksi' }),
      noteFeedback
    )
  );

  // Collapsible system status
  const systemDetails = el(
    'details',
    { className: 'panel mt-lg' },
    el('summary', { className: 'summary-toggle', text: `Status sistem lokal · SQLite v${status.schemaVersion ?? '?'} · ${pragmasOk ? 'FK ON / WAL' : 'Periksa PRAGMA'}` }),
    el('div', { className: 'mt-sm' },
      statusRow('Status aplikasi', schemaReady ? 'Siap' : 'Perlu migrasi', schemaReady ? 'status-ok' : 'status-warn'),
      statusRow('Database lokal', 'SQLite aktif', 'status-ok'),
      statusRow('Domain aktif', `${status.domainActive}/${status.domainTotal}`, 'status-ok'),
      statusRow('PRAGMA SQLite', `FK ${status.foreignKeys ? 'ON' : 'OFF'} · ${status.journalMode.toUpperCase()}`, pragmasOk ? 'status-ok' : 'status-warn'),
      statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
    )
  );

  const mainGrid = el('div', { className: 'dashboard-grid mt-lg' }, priorityPanel, schedulePanel, upcomingPanel, projectsPanel);
  container.append(statsGrid, mainGrid, reflectionPanel, systemDetails);
}

function statCard(label, value, onClick) {
  return el(
    'button',
    { type: 'button', className: 'stat-card', onClick },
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
