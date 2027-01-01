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
import { badge, button, domainBadge, emptyState, pageHeader, sectionHeader } from '../ui/components.js';

const DAY_NAMES_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export async function renderCalendarView(container, ctx, params = {}) {
  clear(container);

  const today = getTodayIsoDate();
  const state = {
    mode: params.mode || 'day',
    anchorDate: params.date || today
  };

  const header = pageHeader({
    eyebrow: 'Waktu & Agenda',
    title: 'Kalender',
    description: 'Jadwal rencana, aktivitas aktual, dan deadline tugas dipisahkan agar realisasi tetap jujur.'
  });

  const controlsBar = el('div', { className: 'calendar-controls' });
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

  const navGroup = el('div', { className: 'item-actions' },
    button({ iconName: 'chevronLeft', variant: 'ghost', size: 'sm', ariaLabel: 'Periode sebelumnya', onClick: async () => { shiftAnchor(-1); await renderBody(); } }),
    button({ label: 'Hari ini', variant: 'secondary', size: 'sm', onClick: async () => { state.anchorDate = today; await renderBody(); } }),
    button({ iconName: 'chevronRight', variant: 'ghost', size: 'sm', ariaLabel: 'Periode berikutnya', onClick: async () => { shiftAnchor(1); await renderBody(); } })
  );

  controlsBar.append(modeGroup, navGroup);
  const body = el('div', { className: 'mt-md' });
  container.append(header, controlsBar, body);
  updateModeButtons();

  if (!ctx.db) {
    body.append(emptyState({
      iconName: 'calendar',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk melihat kalender.'
    }));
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
    return {
      schedules: expandSchedulesInRange(allSchedules, startIso, endIso),
      logs: allLogs.filter((l) => l.log_date >= startIso && l.log_date <= endIso),
      tasks: allTasks.filter((t) => t.due_date && t.due_date >= startIso && t.due_date <= endIso && t.status !== 'archived')
    };
  }

  async function renderBody() {
    clear(body);
    if (state.mode === 'day') await renderDay();
    else if (state.mode === 'week') await renderWeek();
    else await renderMonth();
  }

  async function renderDay() {
    const { schedules, logs, tasks } = await loadRangeData(state.anchorDate, state.anchorDate);

    body.append(
      el('div', { className: 'calendar-heading-row' },
        el('h2', { className: 'panel-title', text: formatLongDateId(state.anchorDate) }),
        el('div', { className: 'item-actions' },
          button({ label: 'Catatan', iconName: 'notes', variant: 'secondary', size: 'sm', onClick: () => ctx.navigate('notes', { date: state.anchorDate }) }),
          button({ label: 'Kegiatan', iconName: 'activities', variant: 'primary', size: 'sm', onClick: () => ctx.navigate('activities', { tab: 'schedules' }) })
        )
      )
    );

    const schCard = el('section', { className: 'panel' }, sectionHeader(`Jadwal rencana (${schedules.length})`));
    if (!schedules.length) schCard.append(el('p', { className: 'muted small', text: 'Tidak ada jadwal rencana pada hari ini.' }));
    else {
      for (const s of schedules) {
        schCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: s.title }),
              s.start_time ? badge(s.start_time, 'ok') : null,
              s.is_recurring_instance ? badge(s.recurrence === 'daily' ? 'Harian' : 'Mingguan', 'gold') : null,
              domainBadge(s.domain_name)
            ),
            s.planned_minutes !== null ? el('p', { className: 'item-meta', text: `Rencana ${s.planned_minutes} mnt` }) : null
          )
        );
      }
    }

    const logCard = el('section', { className: 'panel' }, sectionHeader(`Aktivitas aktual (${logs.length})`));
    if (!logs.length) logCard.append(el('p', { className: 'muted small', text: 'Belum ada catatan aktivitas aktual.' }));
    else {
      for (const l of logs) {
        const range = l.actual_start && l.actual_end ? `${l.actual_start}–${l.actual_end}` : (l.actual_start || '');
        logCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: l.title }),
              badge(l.is_spontaneous ? 'Spontan' : 'Dari jadwal', l.is_spontaneous ? 'gold' : 'ok'),
              domainBadge(l.domain_name)
            ),
            el('p', {
              className: 'item-meta',
              text: [range, l.actual_minutes !== null ? `${l.actual_minutes} mnt` : ''].filter(Boolean).join(' · ') || 'Tanpa detail waktu'
            }),
            l.notes ? el('p', { className: 'item-desc', text: l.notes }) : null
          )
        );
      }
    }

    const taskCard = el('section', { className: 'panel' }, sectionHeader(`Deadline tugas (${tasks.length})`));
    if (!tasks.length) taskCard.append(el('p', { className: 'muted small', text: 'Tidak ada deadline tugas pada hari ini.' }));
    else {
      for (const t of tasks) {
        taskCard.append(
          el('div', { className: 'agenda-item' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: t.title }),
              badge(t.status === 'done' ? 'Selesai' : t.priority, t.status === 'done' ? 'ok' : t.priority === 'high' ? 'gold' : 'neutral')
            ),
            t.project_title ? el('p', { className: 'item-meta', text: t.project_title }) : null
          )
        );
      }
    }

    body.append(el('div', { className: 'day-columns mt-md' }, schCard, logCard, taskCard));
  }

  async function renderWeek() {
    const dates = getWeekDates(state.anchorDate);
    const { schedules, logs, tasks } = await loadRangeData(dates[0], dates[6]);

    body.append(el('h2', { className: 'panel-title', text: `Minggu ${dates[0]} s.d. ${dates[6]}` }));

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
            daySch.length ? badge(`${daySch.length} jadwal`, 'ok') : null,
            dayLogs.length ? badge(`${dayLogs.length} aktual`) : null,
            dayTasks.length ? badge(`${dayTasks.length} tugas`, 'gold') : null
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

    body.append(el('h2', { className: 'panel-title', text: formatMonthYearId(year, monthIndex) }));
    const headRow = el('div', { className: 'month-grid mt-md' },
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

    body.append(headRow, monthGrid, el('p', { className: 'muted small mt-sm', text: 'J = Jadwal rencana · A = Aktivitas aktual · T = Deadline tugas.' }));
  }

  await renderBody();
}
