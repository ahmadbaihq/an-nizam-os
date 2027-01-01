import { addDays, expandSchedulesInRange, parseIsoDate } from '../core/calendar-utils.js';
import { verifyFoundation } from '../core/database.js';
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
  high: 'Prioritas tinggi',
  normal: 'Prioritas normal',
  low: 'Prioritas rendah'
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

  // Fallback for browser preview without Tauri SQLite runtime
  if (!ctx.db) {
    container.append(
      el('header', { className: 'today-header' },
        el('h1', { className: 'today-title', text: formatHeroDate(today) }),
        el('p', { className: 'today-subtitle', text: ctx.modeLabel })
      ),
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

    // Up to 3 main focus tasks (status 'today' first, then 'high' priority)
    const focusTasks = activeTasks
      .filter((t) => t.status === 'today' || t.priority === 'high')
      .slice(0, 3);

    const subtitleParts = [
      focusTasks.length > 0 ? `${focusTasks.length} prioritas menunggu` : 'Belum ada prioritas hari ini',
      todaySchedules.length > 0 ? `${todaySchedules.length} jadwal hari ini` : 'Tidak ada jadwal lain hari ini'
    ];

    // 1. Hero Date Header (desktop)
    const header = el('header', { className: 'today-header' },
      el('h1', { className: 'today-title', text: formatHeroDate(today) }),
      el('p', { className: 'today-subtitle', text: `${subtitleParts.join(' · ')}.` })
    );

    // 2. Full-width Inline Quick Capture to Inbox
    const captureFeedback = feedbackNode();
    const captureInput = el('input', {
      type: 'text',
      className: 'today-capture-input',
      placeholder: 'Ada yang kepikiran? Tulis di sini, masuk ke Inbox…',
      maxlength: '160',
      'aria-label': 'Tangkap cepat ke Inbox'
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
        icon('thought', 'sm'),
        captureInput,
        button({ label: 'Simpan', variant: 'ghost', size: 'sm', type: 'submit' })
      ),
      captureFeedback
    );

    // 3. Left Column: 3 Fokus Hari Ini + Collapsible Reflection
    const focusSlotsWrap = el('div', { className: 'focus-slots' });
    for (let i = 0; i < 3; i += 1) {
      const task = focusTasks[i];
      if (task) {
        const metaParts = [task.domain_name, PRIORITY_LABELS[task.priority] || task.priority].filter(Boolean);
        focusSlotsWrap.append(
          el('div', { className: 'focus-slot' },
            el('span', { className: 'focus-num', text: String(i + 1) }),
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
            }, icon('check', 'sm'), el('span', { text: 'Selesai' }))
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
        const inlineForm = el('form', {
          className: 'focus-slot',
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
          el('span', { className: 'focus-num', text: String(i + 1) }),
          el('div', { className: 'focus-inline-form' },
            newFocusInput,
            button({ label: 'Tambah', variant: 'primary', size: 'sm', type: 'submit' }),
            button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { addingSlotIndex = null; await renderDashboard(); } })
          )
        );
        focusSlotsWrap.append(inlineForm);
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
            el('span', { className: 'focus-num', text: String(i + 1) }),
            el('span', { text: EMPTY_FOCUS_LABELS[i] })
          )
        );
      }
    }

    const focusCard = el('section', { className: 'focus-card', 'aria-label': 'Tiga fokus hari ini' },
      el('div', { className: 'focus-card-head' },
        el('h2', { className: 'focus-card-title', text: '3 Fokus Hari Ini' }),
        button({ iconName: 'plus', variant: 'ghost', size: 'sm', ariaLabel: 'Tambah fokus baru', onClick: () => ctx.navigate('tasks', { status: 'today' }) })
      ),
      focusSlotsWrap
    );

    // Collapsible reflection accordion
    const refFeedback = feedbackNode();
    const refTextarea = el('textarea', {
      id: 'today-reflection',
      className: 'input textarea',
      rows: '3',
      placeholder: 'Tulis catatan singkat atau syukur hari ini…'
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

    // 4. Right Column: Jadwal (sage card) + 7 Hari ke Depan + Keuangan & Kesehatan
    const scheduleCard = el('section', { className: 'sage-card', 'aria-label': 'Jadwal hari ini' },
      el('div', { className: 'panel-head' },
        el('h2', { className: 'panel-title', text: 'Jadwal' }),
        todaySchedules.length ? badge(`${todaySchedules.length}`, 'ok') : null
      )
    );
    if (!todaySchedules.length) {
      scheduleCard.append(el('p', { className: 'muted small', text: 'Hari ini masih kosong.' }));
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
      el('div', { className: 'mt-md' },
        el('button', {
          type: 'button',
          className: 'add-pill-btn',
          onClick: () => ctx.navigate('activities', { tab: 'schedules' })
        }, icon('plus', 'sm'), el('span', { text: 'Tambah kegiatan' }))
      )
    );

    // 7-day interactive strip
    const deadlinesList = el('div', { className: 'mt-sm' });
    const stripWrap = el('div', { className: 'week-strip', role: 'group', 'aria-label': '7 hari ke depan' });

    function renderDeadlineSummary() {
      clear(deadlinesList);
      const dueSelected = activeTasks.filter((t) => t.due_date === selectedStripDate);
      if (!dueSelected.length) {
        deadlinesList.append(el('p', { className: 'muted small', text: 'Tidak ada deadline.' }));
        return;
      }
      for (const t of dueSelected.slice(0, 3)) {
        deadlinesList.append(
          el('div', { className: 'item-title-row mt-xs' },
            el('span', { className: 'small', text: t.title }),
            badge(t.priority === 'high' ? 'Tinggi' : 'Deadline', t.priority === 'high' ? 'gold' : 'neutral')
          )
        );
      }
    }

    const stripButtons = [];
    for (const date of weekDates) {
      const hasDue = activeTasks.some((t) => t.due_date === date);
      const hasSch = expandedWeek.some((s) => s.occurrence_date === date);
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
        el('span', { className: 'week-pill-day', text: formatDayShort(date) }),
        el('span', { className: 'week-pill-num', text: String(Number(date.slice(8, 10))) }),
        (hasDue || hasSch) ? el('span', { className: 'week-pill-dot', 'aria-hidden': 'true' }) : null
      );
      stripButtons.push({ date, btn });
      stripWrap.append(btn);
    }
    renderDeadlineSummary();

    const weekCard = el('section', { className: 'panel', 'aria-label': '7 hari ke depan' },
      el('div', { className: 'panel-head' },
        el('h2', { className: 'panel-title', text: '7 Hari ke Depan' }),
        button({ iconName: 'chevronRight', variant: 'ghost', size: 'sm', ariaLabel: 'Buka kalender', onClick: () => ctx.navigate('calendar', { mode: 'week', date: today }) })
      ),
      stripWrap,
      deadlinesList
    );

    // Compact Keuangan & Kesehatan dual summary bars
    const finRatio = financeSummary.monthIncome > 0
      ? Math.max(8, Math.min(100, Math.round((Math.max(0, financeSummary.monthNet) / financeSummary.monthIncome) * 100)))
      : (financeSummary.balance > 0 ? 60 : 0);
    const finFill = el('div', { className: 'mini-meter-fill' });
    finFill.style.width = `${finRatio}%`;

    const sleepHours = todayHealth?.sleep_hours ?? null;
    const sleepRatio = sleepHours !== null ? Math.max(8, Math.min(100, Math.round((sleepHours / 8) * 100))) : 0;
    const healthFill = el('div', { className: 'mini-meter-fill is-gold' });
    healthFill.style.width = `${sleepRatio}%`;

    const finHealthCard = el('section', { className: 'panel', 'aria-label': 'Keuangan dan kesehatan' },
      el('h2', { className: 'panel-title', text: 'Keuangan & Kesehatan' }),
      el('div', { className: 'dual-summary' },
        el('button', { type: 'button', className: 'mini-meter-btn', onClick: () => ctx.navigate('finance') },
          icon('finance', 'sm'),
          el('div', { className: 'mini-meter-col' },
            el('div', { className: 'mini-meter-track' }, finFill),
            el('span', { className: 'mini-meter-caption', text: formatRupiah(financeSummary.balance) })
          )
        ),
        el('button', { type: 'button', className: 'mini-meter-btn', onClick: () => ctx.navigate('health') },
          icon('health', 'sm'),
          el('div', { className: 'mini-meter-col' },
            el('div', { className: 'mini-meter-track' }, healthFill),
            el('span', { className: 'mini-meter-caption', text: sleepHours !== null ? `Tidur ${sleepHours} jam` : 'Belum dicatat' })
          )
        )
      )
    );

    // Subtle system status footer
    const schemaReady = status.schemaVersion === LATEST_SCHEMA_VERSION;
    const pragmasOk = status.foreignKeys && status.journalMode === 'wal';
    const sysDetails = el('details', { className: 'reflection-accordion mt-md' },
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

    container.append(header, captureForm, bento, sysDetails);
  }

  await renderDashboard();
}
