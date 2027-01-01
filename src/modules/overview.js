import { addDays, expandSchedulesInRange, parseIsoDate } from '../core/calendar-utils.js';
import { verifyFoundation } from '../core/database.js';
import { buildDayBands, formatHijriDate } from '../core/day-line.js';
import { clear, el } from '../core/dom.js';
import { LATEST_SCHEMA_VERSION } from '../core/migrations.js';
import { getTodayIsoDate, listSchedules } from '../core/repositories/activities.js';
import { formatRupiah, getFinanceSummary } from '../core/repositories/finance.js';
import { getHealthLog } from '../core/repositories/health.js';
import { createInboxItem } from '../core/repositories/inbox.js';
import { getDailyNote, saveDailyNote } from '../core/repositories/notes.js';
import { createTask, listTasks, setTaskStatus } from '../core/repositories/tasks.js';
import {
  badge,
  button,
  feedbackNode,
  showFeedback,
  statusRow
} from '../ui/components.js';
import { icon } from '../ui/icons.js';

const PRIORITY_LABELS = {
  high: 'prioritas tinggi',
  normal: 'prioritas normal',
  low: 'prioritas rendah'
};

const EMPTY_FOCUS_LABELS = [
  'Tambah fokus pertama',
  'Tambah fokus kedua',
  'Tambah fokus ketiga'
];

function formatHeroDate(isoDate) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(parseIsoDate(isoDate));
}

function formatDayShort(isoDate) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(parseIsoDate(isoDate));
}

export async function renderOverview(container, ctx) {
  clear(container);

  const today = getTodayIsoDate();
  let selectedStripDate = today;
  let addingSlotIndex = null;

  if (!ctx.db) {
    const dayLine = buildDayBands(new Date().getHours(), []);
    container.append(
      el('header', { className: 'today-header' },
        el('h1', { className: 'today-title', text: formatHeroDate(today) }),
        el('p', { className: 'today-subtitle', text: ctx.modeLabel })
      ),
      renderDayLineBanner(today, dayLine),
      el('section', { className: 'panel' },
        statusRow('Status aplikasi', ctx.modeLabel, 'status-warn'),
        statusRow('Database lokal', 'Memerlukan runtime Tauri', 'status-muted'),
        statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
      ),
      el('p', { className: 'muted small mt-md', text: ctx.detailMessage || 'Jalankan lewat `npm run tauri -- dev` untuk mengelola data SQLite lokal.' })
    );
    return;
  }

  async function renderDashboard() {
    clear(container);
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const weekEnd = weekDates[6];
    const monthKey = today.slice(0, 7);

    const [status, allSchedules, activeTasks, todayNote, financeSummary, todayHealth] = await Promise.all([
      verifyFoundation(ctx.db),
      listSchedules(ctx.db, { status: 'all' }),
      listTasks(ctx.db, { status: 'active' }),
      getDailyNote(ctx.db, today),
      getFinanceSummary(ctx.db, monthKey),
      getHealthLog(ctx.db, today)
    ]);

    const expandedWeek = expandSchedulesInRange(allSchedules, today, weekEnd);
    const todaySchedules = expandedWeek.filter((s) => s.occurrence_date === today);
    const dayLine = buildDayBands(new Date().getHours(), todaySchedules);

    const focusTasks = activeTasks
      .filter((t) => t.status === 'today' || t.priority === 'high')
      .slice(0, 3);

    const subtitleParts = [
      focusTasks.length > 0 ? `${focusTasks.length} prioritas menunggu` : 'Belum ada prioritas hari ini',
      todaySchedules.length > 0 ? `${todaySchedules.length} jadwal hari ini` : 'Tidak ada jadwal lain hari ini'
    ];

    // 1. Header
    const header = el('header', { className: 'today-header' },
      el('h1', { className: 'today-title', text: formatHeroDate(today) }),
      el('p', { className: 'today-subtitle', text: `${subtitleParts.join(' · ')}.` })
    );

    // 2. Signature Day-Line Banner (Garis hari)
    const dayLineBanner = renderDayLineBanner(today, dayLine);

    // 3. Full-width Quick Capture Bar
    const captureFeedback = feedbackNode();
    const captureInput = el('input', {
      type: 'text',
      className: 'today-capture-input',
      placeholder: 'Ada yang kepikiran? Tulis di sini',
      maxlength: '160',
      'aria-label': 'Catat ke Inbox'
    });
    const captureForm = el('form', {
      onSubmit: async (e) => {
        e.preventDefault();
        const text = captureInput.value.trim();
        if (!text) return;
        try {
          await createInboxItem(ctx.db, { title: text });
          captureInput.value = '';
          showFeedback(captureFeedback, 'Tersimpan ke Inbox.', 'ok');
        } catch (err) {
          showFeedback(captureFeedback, err.message, 'error');
        }
      }
    },
      el('div', { className: 'today-capture' },
        captureInput,
        el('button', { type: 'submit', className: 'capture-save-btn', text: 'Simpan' })
      ),
      captureFeedback
    );

    // 4. Left Column: 3 fokus hari ini + Reflection toggle
    const focusSlotsWrap = el('div', { className: 'focus-slots' });
    for (let i = 0; i < 3; i += 1) {
      const task = focusTasks[i];
      if (task) {
        const metaParts = [task.domain_name, PRIORITY_LABELS[task.priority] || task.priority].filter(Boolean);
        focusSlotsWrap.append(
          el('div', { className: 'focus-slot' },
            el('b', { className: 'focus-num', text: String(i + 1) }),
            el('div', { className: 'focus-slot-main' },
              el('div', { className: 'focus-slot-title', text: task.title }),
              el('div', { className: 'focus-slot-meta', text: metaParts.join(' · ') })
            ),
            el('button', {
              type: 'button',
              className: 'focus-done-btn',
              onClick: async () => {
                await setTaskStatus(ctx.db, task.id, 'done');
                await renderDashboard();
              }
            }, el('span', { text: '✓ Selesai' }))
          )
        );
      } else if (addingSlotIndex === i) {
        const newFocusInput = el('input', {
          type: 'text',
          className: 'input',
          placeholder: 'Judul fokus hari ini…',
          maxlength: '160',
          required: true
        });
        focusSlotsWrap.append(
          el('form', {
            className: 'focus-slot is-editing',
            onSubmit: async (e) => {
              e.preventDefault();
              if (!newFocusInput.value.trim()) return;
              await createTask(ctx.db, {
                title: newFocusInput.value.trim(),
                status: 'today',
                priority: 'high'
              });
              addingSlotIndex = null;
              await renderDashboard();
            }
          },
            el('b', { className: 'focus-num', text: String(i + 1) }),
            el('div', { className: 'focus-inline-form' },
              newFocusInput,
              button({ label: 'Tambah', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { addingSlotIndex = null; await renderDashboard(); } })
            )
          )
        );
        setTimeout(() => newFocusInput.focus(), 0);
      } else {
        focusSlotsWrap.append(
          el('button', {
            type: 'button',
            className: 'focus-slot is-empty',
            onClick: async () => {
              addingSlotIndex = i;
              await renderDashboard();
            }
          },
            el('b', { className: 'focus-num', text: String(i + 1) }),
            el('span', { text: EMPTY_FOCUS_LABELS[i] })
          )
        );
      }
    }

    const focusCard = el('section', { className: 'focus-card', 'aria-label': 'Tiga fokus hari ini' },
      el('h2', { className: 'focus-card-title', text: '3 fokus hari ini' }),
      focusSlotsWrap
    );

    const refFeedback = feedbackNode();
    const refTextarea = el('textarea', {
      id: 'today-reflection',
      className: 'input textarea',
      rows: '3',
      placeholder: 'Tulis refleksi singkat hari ini (opsional)…'
    });
    refTextarea.value = todayNote?.content ?? '';

    const reflectionCard = el('details', { className: 'reflection-accordion' },
      el('summary', { className: 'reflection-summary' },
        el('span', { text: 'Tulis refleksi singkat hari ini (opsional) →' }),
        icon('chevronDown', 'sm')
      ),
      el('form', {
        className: 'reflection-body',
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await saveDailyNote(ctx.db, today, refTextarea.value);
            showFeedback(refFeedback, 'Refleksi tersimpan.', 'ok');
          } catch (err) {
            showFeedback(refFeedback, err.message, 'error');
          }
        }
      },
        el('label', { for: 'today-reflection', className: 'sr-only', text: 'Refleksi singkat hari ini' }),
        refTextarea,
        el('div', { className: 'form-actions' },
          button({ label: 'Simpan Refleksi', variant: 'primary', size: 'sm', type: 'submit' }),
          button({ label: 'Buka Catatan', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('notes', { date: today }) }),
          refFeedback
        )
      )
    );

    // 5. Right Column: Jadwal (#eef3ed) + 7 hari ke depan + Keuangan & kesehatan
    const scheduleCard = el('section', { className: 'sage-card', 'aria-label': 'Jadwal hari ini' },
      el('h2', { className: 'panel-title', text: 'Jadwal' })
    );
    if (!todaySchedules.length) {
      scheduleCard.append(el('div', { className: 'muted', text: 'Hari ini masih kosong.' }));
    } else {
      for (const s of todaySchedules.slice(0, 4)) {
        scheduleCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: s.title }),
              s.start_time ? badge(s.start_time, 'ok') : null,
              s.planned_minutes !== null ? badge(`${s.planned_minutes} mnt`) : null
            )
          )
        );
      }
    }
    scheduleCard.append(
      el('button', {
        type: 'button',
        className: 'add-pill-btn',
        text: '+ Tambah kegiatan',
        onClick: () => ctx.navigate('activities', { tab: 'schedules' })
      })
    );

    // 7 hari ke depan
    const deadlinesList = el('div', { className: 'deadline-line' });
    const stripWrap = el('div', { className: 'week-strip', role: 'group', 'aria-label': '7 hari ke depan' });

    function renderDeadlineSummary() {
      clear(deadlinesList);
      const dueSelected = activeTasks.filter((t) => t.due_date === selectedStripDate);
      if (!dueSelected.length) {
        deadlinesList.textContent = 'Tidak ada deadline.';
        return;
      }
      deadlinesList.textContent = dueSelected
        .slice(0, 3)
        .map((t) => t.title)
        .join(' · ');
    }

    const stripButtons = [];
    for (const date of weekDates) {
      const isToday = date === today;
      const btn = el('button', {
        type: 'button',
        className: `week-pill ${isToday ? 'is-today' : ''} ${date === selectedStripDate ? 'is-selected' : ''}`,
        onClick: () => {
          selectedStripDate = date;
          for (const item of stripButtons) {
            item.btn.classList.toggle('is-selected', item.date === selectedStripDate);
          }
          renderDeadlineSummary();
        }
      },
        el('div', { className: 'week-pill-day', text: formatDayShort(date) }),
        el('b', { className: 'week-pill-num', text: String(Number(date.slice(8, 10))) })
      );
      stripButtons.push({ date, btn });
      stripWrap.append(btn);
    }
    renderDeadlineSummary();

    const weekCard = el('section', { className: 'today-side-card', 'aria-label': '7 hari ke depan' },
      el('h2', { className: 'panel-title', text: '7 hari ke depan' }),
      stripWrap,
      deadlinesList
    );

    // Keuangan & kesehatan (clean 2-row card matching reference)
    const hasFinance = financeSummary.balance !== 0 || financeSummary.monthIncome > 0 || financeSummary.monthExpense > 0;
    const hasHealth = todayHealth && (todayHealth.sleep_hours !== null || todayHealth.exercise_minutes !== null || todayHealth.condition_note);

    const finValue = hasFinance ? formatRupiah(financeSummary.balance) : 'Belum ada data';
    const healthValue = hasHealth
      ? [
          todayHealth.sleep_hours !== null ? `Tidur ${todayHealth.sleep_hours} jam` : '',
          todayHealth.exercise_minutes !== null ? `Olahraga ${todayHealth.exercise_minutes} mnt` : ''
        ].filter(Boolean).join(' · ') || 'Tercatat'
      : 'Belum ada data';

    const finHealthCard = el('section', { className: 'today-side-card', 'aria-label': 'Keuangan dan kesehatan' },
      el('h2', { className: 'panel-title', text: 'Keuangan & kesehatan' }),
      el('button', { type: 'button', className: 'kv-row-btn', onClick: () => ctx.navigate('finance') },
        el('span', { text: 'Keuangan' }),
        el('span', { className: hasFinance ? '' : 'muted', text: finValue })
      ),
      el('button', { type: 'button', className: 'kv-row-btn', onClick: () => ctx.navigate('health') },
        el('span', { text: 'Kesehatan' }),
        el('span', { className: hasHealth ? '' : 'muted', text: healthValue })
      )
    );

    // Collapsible system status
    const schemaReady = status.schemaVersion === LATEST_SCHEMA_VERSION;
    const pragmasOk = status.foreignKeys && status.journalMode === 'wal';
    const sysDetails = el('details', { className: 'reflection-accordion' },
      el('summary', { className: 'reflection-summary muted small' },
        el('span', { text: `Status sistem lokal · SQLite v${status.schemaVersion ?? '?'} · ${pragmasOk ? 'FK ON / WAL' : 'Periksa PRAGMA'}` }),
        icon('chevronDown', 'sm')
      ),
      el('div', { className: 'reflection-body' },
        statusRow('Status aplikasi', schemaReady ? 'Siap' : 'Perlu migrasi', schemaReady ? 'status-ok' : 'status-warn'),
        statusRow('Database lokal', 'SQLite aktif', 'status-ok'),
        statusRow('Domain aktif', `${status.domainActive}/${status.domainTotal}`, 'status-ok'),
        statusRow('Mode jaringan', ctx.networkLabel, 'status-muted')
      )
    );

    const bento = el('div', { className: 'today-bento' },
      el('div', { className: 'today-left' }, focusCard, reflectionCard),
      el('div', { className: 'today-right' }, scheduleCard, weekCard, finHealthCard)
    );

    container.append(header, dayLineBanner, captureForm, bento, sysDetails);
  }

  await renderDashboard();
}

function renderDayLineBanner(todayIso, dayLine) {
  const hijriLabel = formatHijriDate(todayIso);

  const bandsGrid = el('div', { className: 'day-line-grid' });
  for (const band of dayLine.bands) {
    const labelText = band.state === 'current' ? `${band.label} · sekarang` : band.label;
    bandsGrid.append(
      el('div', { className: `day-line-band is-${band.state}` },
        el('div', { className: 'day-line-label', text: labelText }),
        band.items.slice(0, 2).map((sch) =>
          el('div', { className: 'day-line-item', text: sch.start_time ? `${sch.start_time} ${sch.title}` : sch.title })
        )
      )
    );
  }

  return el('section', { className: 'day-line', 'aria-label': 'Garis hari' },
    el('div', { className: 'day-line-head' },
      el('b', { text: dayLine.statusLabel }),
      el('span', { className: 'day-line-hijri', text: hijriLabel })
    ),
    bandsGrid
  );
}
