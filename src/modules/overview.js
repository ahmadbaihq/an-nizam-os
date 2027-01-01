import { addDays, expandSchedulesInRange, formatLongDateId } from '../core/calendar-utils.js';
import { verifyFoundation } from '../core/database.js';
import { clear, el } from '../core/dom.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';
import { getTodayIsoDate, listActivityLogs, listSchedules } from '../core/repositories/activities.js';
import { listInboxItems } from '../core/repositories/inbox.js';
import { getDailyNote, saveDailyNote } from '../core/repositories/notes.js';
import { listProjects } from '../core/repositories/projects.js';
import { listTasks, setTaskStatus } from '../core/repositories/tasks.js';
import {
  badge,
  button,
  domainBadge,
  feedbackNode,
  pageHeader,
  progressBar,
  sectionHeader,
  showFeedback,
  statCard,
  statusRow
} from '../ui/components.js';

export async function renderOverview(container, ctx) {
  clear(container);

  const today = getTodayIsoDate();
  const header = pageHeader({
    eyebrow: formatLongDateId(today),
    title: 'Dashboard',
    description: 'Gambaran tenang hari ini—fokus dulu pada yang penting, detail lain tersedia saat dibuka.',
    actions: [
      button({ label: 'Inbox', iconName: 'inbox', variant: 'secondary', size: 'sm', onClick: () => ctx.navigate('inbox') }),
      button({ label: 'Kalender', iconName: 'calendar', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('calendar', { mode: 'day', date: today }) })
    ]
  });
  container.append(header);

  if (!ctx.db) {
    container.append(
      el('section', { className: 'panel' },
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

  const statsGrid = el(
    'section',
    { className: 'stats-grid', 'aria-label': 'Ringkasan hari ini' },
    statCard({ label: 'Jadwal hari ini', value: String(todaySchedules.length), onClick: () => ctx.navigate('calendar', { mode: 'day', date: today }) }),
    statCard({ label: 'Aktivitas tercatat', value: String(todayLogs.length), onClick: () => ctx.navigate('activities', { tab: 'logs' }) }),
    statCard({ label: 'Inbox menunggu', value: String(inboxPending.length), onClick: () => ctx.navigate('inbox') }),
    statCard({ label: 'Proyek aktif', value: String(projects.length), onClick: () => ctx.navigate('projects') })
  );

  // Priorities (max 3)
  const priorityPanel = el('section', { className: 'panel' },
    sectionHeader('Prioritas utama (maks. 3)', button({ label: 'Tugas', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('tasks') }))
  );
  if (!topPriorities.length) {
    priorityPanel.append(el('p', { className: 'muted small', text: 'Belum ada tugas berstatus Hari ini atau prioritas Tinggi.' }));
  } else {
    for (const t of topPriorities) {
      priorityPanel.append(
        el('div', { className: 'agenda-item dashboard-row' },
          el('div', { className: 'item-main' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: t.title }),
              t.priority === 'high' ? badge('Tinggi', 'gold') : null,
              domainBadge(t.domain_name)
            ),
            t.due_date ? el('p', { className: 'item-meta', text: `Target ${t.due_date}` }) : null
          ),
          button({
            label: 'Selesai',
            iconName: 'check',
            variant: 'secondary',
            size: 'sm',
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
    sectionHeader('Jadwal hari ini', button({ label: 'Kegiatan', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('activities', { tab: 'schedules' }) }))
  );
  if (!todaySchedules.length) {
    schedulePanel.append(el('p', { className: 'muted small', text: 'Tidak ada jadwal rencana hari ini.' }));
  } else {
    for (const s of todaySchedules.slice(0, 5)) {
      schedulePanel.append(
        el('div', { className: 'agenda-item' },
          el('div', { className: 'item-title-row' },
            el('strong', { text: s.title }),
            s.start_time ? badge(s.start_time, 'ok') : null,
            s.planned_minutes !== null ? badge(`${s.planned_minutes} mnt`) : null,
            domainBadge(s.domain_name)
          )
        )
      );
    }
  }

  // Upcoming tasks
  const upcomingPanel = el('section', { className: 'panel' },
    sectionHeader('Tugas mendatang (7 hari)', button({ label: 'Semua', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('tasks') }))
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
            badge(overdue ? `Lewat · ${t.due_date}` : t.due_date, overdue ? 'danger' : 'gold')
          ),
          t.project_title ? el('p', { className: 'item-meta', text: t.project_title }) : null
        )
      );
    }
  }

  // Active projects
  const projectsPanel = el('section', { className: 'panel' },
    sectionHeader('Proyek aktif', button({ label: 'Proyek', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('projects') }))
  );
  if (!projects.length) {
    projectsPanel.append(el('p', { className: 'muted small', text: 'Belum ada proyek aktif.' }));
  } else {
    for (const p of projects.slice(0, 4)) {
      projectsPanel.append(
        el('div', { className: 'agenda-item' },
          el('div', { className: 'dashboard-row' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: p.title }),
              domainBadge(p.domain_name)
            ),
            button({ label: 'Lihat', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('tasks', { projectId: p.id }) })
          ),
          p.total_tasks > 0
            ? progressBar({ value: p.done_tasks, max: p.total_tasks, label: `${p.done_tasks}/${p.total_tasks} selesai` })
            : el('p', { className: 'item-meta', text: 'Belum ada tugas terkait.' })
        )
      );
    }
  }

  // Quick reflection
  const noteFeedback = feedbackNode();
  const noteBox = el('textarea', {
    id: 'quick-reflection',
    className: 'input textarea',
    rows: '2',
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
          showFeedback(noteFeedback, 'Refleksi tersimpan.', 'ok');
        } catch (err) {
          showFeedback(noteFeedback, err.message, 'error');
        }
      }
    },
    sectionHeader('Refleksi singkat hari ini', button({ label: 'Buka Catatan', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('notes', { date: today }) })),
    el('label', { for: 'quick-reflection', className: 'sr-only', text: 'Refleksi singkat hari ini' }),
    noteBox,
    el('div', { className: 'form-actions' },
      button({ label: 'Simpan Refleksi', variant: 'primary', size: 'sm', type: 'submit' }),
      noteFeedback
    )
  );

  // Collapsible local system diagnostics
  const systemDetails = el(
    'details',
    { className: 'panel mt-md' },
    el('summary', { className: 'summary-toggle', text: `Status sistem lokal · SQLite v${status.schemaVersion ?? '?'} · ${pragmasOk ? 'FK ON / WAL' : 'Periksa PRAGMA'}` }),
    el('div', { className: 'mt-sm' },
      statusRow('Status aplikasi', schemaReady ? 'Siap' : 'Perlu migrasi', schemaReady ? 'status-ok' : 'status-warn'),
      statusRow('Database lokal', 'SQLite aktif', 'status-ok'),
      statusRow('Domain aktif', `${status.domainActive}/${status.domainTotal}`, 'status-ok'),
      statusRow('PRAGMA SQLite', `FK ${status.foreignKeys ? 'ON' : 'OFF'} · ${status.journalMode.toUpperCase()}`, pragmasOk ? 'status-ok' : 'status-warn'),
      statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
    )
  );

  const mainGrid = el('div', { className: 'dashboard-grid mt-md' }, priorityPanel, schedulePanel, upcomingPanel, projectsPanel);
  container.append(statsGrid, mainGrid, reflectionPanel, systemDetails);
}
