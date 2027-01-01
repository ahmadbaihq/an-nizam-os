import {
  addDays,
  expandSchedulesInRange,
  formatLongDateId,
  formatMonthYearId,
  getMonthGrid,
  getWeekDates,
  parseIsoDate
} from '../core/calendar-utils.js';
import { clear, el } from '../core/dom.js';
import {
  getTodayIsoDate,
  listActivityLogs,
  listSchedules
} from '../core/repositories/activities.js';
import { listTasks } from '../core/repositories/tasks.js';

const DAY_NAMES_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export async function renderCalendarView(container, ctx, params = {}) {
  clear(container);

  const today = getTodayIsoDate();
  const state = {
    mode: params.mode || 'day', // day | week | month
    anchorDate: params.date || today
  };

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'WAKTU & AGENDA' }),
    el('h1', { text: 'Kalender' }),
    el('p', {
      className: 'muted',
      text: 'Jadwal rencana, aktivitas aktual, dan deadline tugas ditampilkan terpisah agar perbedaan rencana dan realisasi tetap jelas.'
    })
  );

  const controlsBar = el('div', { className: 'calendar-controls mt-lg' });
  const modeGroup = el('div', { className: 'filter-bar', role: 'group', 'aria-label': 'Tampilan kalender' });
  const modeBtns = new Map();

  for (const m of [
    { id: 'day', label: 'Harian' },
    { id: 'week', label: 'Mingguan' },
    { id: 'month', label: 'Bulanan' }
  ]) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: m.label,
      onClick: async () => {
        state.mode = m.id;
        updateModeButtons();
        await renderBody();
      }
    });
    modeBtns.set(m.id, btn);
    modeGroup.append(btn);
  }

  function updateModeButtons() {
    for (const [id, btn] of modeBtns.entries()) {
      const active = state.mode === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  const navGroup = el(
    'div',
    { className: 'item-actions' },
    el('button', {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      text: '‹ Sebelumnya',
      onClick: async () => {
        shiftAnchor(-1);
        await renderBody();
      }
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      text: 'Hari ini',
      onClick: async () => {
        state.anchorDate = today;
        await renderBody();
      }
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      text: 'Berikutnya ›',
      onClick: async () => {
        shiftAnchor(1);
        await renderBody();
      }
    })
  );

  controlsBar.append(modeGroup, navGroup);
  const body = el('div', { className: 'mt-md' });
  container.append(header, controlsBar, body);
  updateModeButtons();

  if (!ctx.db) {
    body.append(
      el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk melihat kalender.' })
    );
    return;
  }

  function shiftAnchor(direction) {
    if (state.mode === 'day') {
      state.anchorDate = addDays(state.anchorDate, direction);
    } else if (state.mode === 'week') {
      state.anchorDate = addDays(state.anchorDate, direction * 7);
    } else {
      const dt = parseIsoDate(state.anchorDate);
      dt.setDate(1);
      dt.setMonth(dt.getMonth() + direction);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      state.anchorDate = `${y}-${m}-01`;
    }
  }

  async function loadRangeData(startIso, endIso) {
    const [allSchedules, allLogs, allTasks] = await Promise.all([
      listSchedules(ctx.db, { status: 'all' }),
      listActivityLogs(ctx.db, { type: 'all' }),
      listTasks(ctx.db, { status: 'all' })
    ]);

    const schedules = expandSchedulesInRange(allSchedules, startIso, endIso);
    const logs = allLogs.filter((l) => l.log_date >= startIso && l.log_date <= endIso);
    const tasks = allTasks.filter((t) => t.due_date && t.due_date >= startIso && t.due_date <= endIso && t.status !== 'archived');
    return { schedules, logs, tasks };
  }

  async function renderBody() {
    clear(body);
    if (state.mode === 'day') {
      await renderDay();
    } else if (state.mode === 'week') {
      await renderWeek();
    } else {
      await renderMonth();
    }
  }

  async function renderDay() {
    const { schedules, logs, tasks } = await loadRangeData(state.anchorDate, state.anchorDate);

    body.append(
      el('div', { className: 'calendar-heading-row' },
        el('h2', { className: 'panel-title', text: formatLongDateId(state.anchorDate) }),
        el('div', { className: 'item-actions' },
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: 'Catatan Hari Ini',
            onClick: () => ctx.navigate('notes', { date: state.anchorDate })
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: 'Kelola Kegiatan',
            onClick: () => ctx.navigate('activities', { tab: 'schedules' })
          })
        )
      )
    );

    const grid = el('div', { className: 'day-columns mt-md' });

    // Column 1: Planned schedules
    const schCard = el('section', { className: 'panel' },
      el('h3', { className: 'panel-title', text: `Jadwal rencana (${schedules.length})` })
    );
    if (!schedules.length) {
      schCard.append(el('p', { className: 'muted small', text: 'Tidak ada jadwal rencana pada hari ini.' }));
    } else {
      for (const s of schedules) {
        schCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: s.title }),
              s.start_time ? el('span', { className: 'pill', text: s.start_time }) : null,
              s.is_recurring_instance ? el('span', { className: 'pill', text: s.recurrence === 'daily' ? 'Harian' : 'Mingguan' }) : null
            ),
            el('p', { className: 'item-meta', text: `${s.planned_minutes !== null ? `${s.planned_minutes} mnt · ` : ''}${s.domain_name || 'Tanpa domain'}` })
          )
        );
      }
    }

    // Column 2: Actual logs
    const logCard = el('section', { className: 'panel' },
      el('h3', { className: 'panel-title', text: `Aktivitas aktual (${logs.length})` })
    );
    if (!logs.length) {
      logCard.append(el('p', { className: 'muted small', text: 'Belum ada catatan aktivitas aktual.' }));
    } else {
      for (const l of logs) {
        const range = l.actual_start && l.actual_end ? `${l.actual_start}–${l.actual_end}` : (l.actual_start || '');
        logCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: l.title }),
              el('span', { className: `pill ${l.is_spontaneous ? '' : 'pill-ok'}`, text: l.is_spontaneous ? 'Spontan' : 'Dari jadwal' })
            ),
            el('p', {
              className: 'item-meta',
              text: [range, l.actual_minutes !== null ? `${l.actual_minutes} mnt` : '', l.domain_name || ''].filter(Boolean).join(' · ') || 'Tanpa detail waktu'
            }),
            l.notes ? el('p', { className: 'item-desc', text: l.notes }) : null
          )
        );
      }
    }

    // Column 3: Task deadlines
    const taskCard = el('section', { className: 'panel' },
      el('h3', { className: 'panel-title', text: `Deadline tugas (${tasks.length})` })
    );
    if (!tasks.length) {
      taskCard.append(el('p', { className: 'muted small', text: 'Tidak ada deadline tugas pada hari ini.' }));
    } else {
      for (const t of tasks) {
        taskCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: t.title }),
              el('span', { className: `pill ${t.status === 'done' ? 'pill-ok' : ''}`, text: t.status === 'done' ? 'Selesai' : t.priority })
            ),
            t.project_title ? el('p', { className: 'item-meta', text: t.project_title }) : null
          )
        );
      }
    }

    grid.append(schCard, logCard, taskCard);
    body.append(grid);
  }

  async function renderWeek() {
    const dates = getWeekDates(state.anchorDate);
    const { schedules, logs, tasks } = await loadRangeData(dates[0], dates[6]);

    body.append(
      el('h2', { className: 'panel-title', text: `Minggu ${dates[0]} s.d. ${dates[6]}` })
    );

    const weekGrid = el('div', { className: 'week-grid mt-md' });
    dates.forEach((date, idx) => {
      const daySch = schedules.filter((s) => s.occurrence_date === date);
      const dayLogs = logs.filter((l) => l.log_date === date);
      const dayTasks = tasks.filter((t) => t.due_date === date);

      weekGrid.append(
        el('button', {
          type: 'button',
          className: `day-cell ${date === today ? 'is-today' : ''}`,
          onClick: async () => {
            state.anchorDate = date;
            state.mode = 'day';
            updateModeButtons();
            await renderBody();
          }
        },
          el('div', { className: 'day-cell-head' },
            el('span', { className: 'day-name', text: DAY_NAMES_SHORT[idx] }),
            el('strong', { text: String(Number(date.slice(8, 10))) })
          ),
          el('div', { className: 'day-badges' },
            daySch.length ? el('span', { className: 'pill pill-ok', text: `${daySch.length} jadwal` }) : null,
            dayLogs.length ? el('span', { className: 'pill', text: `${dayLogs.length} aktual` }) : null,
            dayTasks.length ? el('span', { className: 'pill', text: `${dayTasks.length} tugas` }) : null
          ),
          daySch.slice(0, 2).map((s) =>
            el('div', { className: 'mini-event', text: `${s.start_time ? `${s.start_time} ` : ''}${s.title}` })
          )
        )
      );
    });
    body.append(weekGrid);
  }

  async function renderMonth() {
    const dt = parseIsoDate(state.anchorDate);
    const year = dt.getFullYear();
    const monthIndex = dt.getMonth();
    const cells = getMonthGrid(year, monthIndex);
    const { schedules, logs, tasks } = await loadRangeData(cells[0].date, cells[cells.length - 1].date);

    body.append(
      el('h2', { className: 'panel-title', text: formatMonthYearId(year, monthIndex) })
    );

    const headRow = el('div', { className: 'month-grid month-head mt-md' },
      DAY_NAMES_SHORT.map((d) => el('div', { className: 'month-head-cell', text: d }))
    );

    const monthGrid = el('div', { className: 'month-grid' });
    for (const cell of cells) {
      const schCount = schedules.filter((s) => s.occurrence_date === cell.date).length;
      const logCount = logs.filter((l) => l.log_date === cell.date).length;
      const taskCount = tasks.filter((t) => t.due_date === cell.date).length;

      monthGrid.append(
        el('button', {
          type: 'button',
          className: `month-cell ${cell.inMonth ? '' : 'is-outside'} ${cell.date === today ? 'is-today' : ''}`,
          onClick: async () => {
            state.anchorDate = cell.date;
            state.mode = 'day';
            updateModeButtons();
            await renderBody();
          }
        },
          el('span', { className: 'month-day-num', text: String(cell.day) }),
          (schCount || logCount || taskCount)
            ? el('span', {
                className: 'month-dots',
                text: `${schCount ? `J${schCount} ` : ''}${logCount ? `A${logCount} ` : ''}${taskCount ? `T${taskCount}` : ''}`.trim()
              })
            : null
        )
      );
    }

    body.append(
      headRow,
      monthGrid,
      el('p', { className: 'muted small mt-sm', text: 'Keterangan: J = Jadwal rencana, A = Aktivitas aktual, T = Deadline tugas.' })
    );
  }

  await renderBody();
}
