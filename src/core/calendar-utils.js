/**
 * Pure date & recurrence utilities using YYYY-MM-DD local calendar math
 * (avoids UTC offset shifting dates across timezones).
 */
export function parseIsoDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(isoDate, delta) {
  const dt = parseIsoDate(isoDate);
  dt.setDate(dt.getDate() + delta);
  return formatIsoDate(dt);
}

export function getDayOfWeekMonFirst(isoDate) {
  const day = parseIsoDate(isoDate).getDay(); // 0=Sun..6=Sat
  return day === 0 ? 6 : day - 1; // 0=Mon..6=Sun
}

export function getWeekDates(anchorIsoDate) {
  const offset = getDayOfWeekMonFirst(anchorIsoDate);
  const monday = addDays(anchorIsoDate, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getMonthGrid(year, monthIndex) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      date: formatIsoDate(dt),
      day: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex
    });
  }
  return cells;
}

export function formatLongDateId(isoDate) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(parseIsoDate(isoDate));
}

export function formatMonthYearId(year, monthIndex) {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric'
  }).format(new Date(year, monthIndex, 1));
}

/**
 * Expands `none`, `daily`, and `weekly` schedules into date occurrences within
 * [startIso, endIso] purely in memory (never mutates database rows).
 */
export function expandSchedulesInRange(schedules, startIso, endIso) {
  const occurrences = [];
  const startMs = parseIsoDate(startIso).getTime();
  const endMs = parseIsoDate(endIso).getTime();

  for (const sch of schedules) {
    if (!sch.scheduled_date) continue;
    if (sch.recurrence === 'none' || !sch.recurrence) {
      if (sch.scheduled_date >= startIso && sch.scheduled_date <= endIso) {
        occurrences.push({ ...sch, occurrence_date: sch.scheduled_date, is_recurring_instance: false });
      }
      continue;
    }

    const step = sch.recurrence === 'weekly' ? 7 : 1;
    let cursor = sch.scheduled_date;
    let cursorMs = parseIsoDate(cursor).getTime();

    if (cursorMs > endMs) continue;

    // Jump forward cleanly if schedule started far before range start
    if (cursorMs < startMs) {
      const diffDays = Math.floor((startMs - cursorMs) / 86400000);
      const jumps = Math.ceil(diffDays / step);
      cursor = addDays(cursor, jumps * step);
      cursorMs = parseIsoDate(cursor).getTime();
    }

    let guard = 0;
    while (cursorMs <= endMs && guard < 400) {
      occurrences.push({
        ...sch,
        occurrence_date: cursor,
        is_recurring_instance: cursor !== sch.scheduled_date
      });
      cursor = addDays(cursor, step);
      cursorMs = parseIsoDate(cursor).getTime();
      guard += 1;
    }
  }

  return occurrences.sort((a, b) => {
    if (a.occurrence_date !== b.occurrence_date) return a.occurrence_date.localeCompare(b.occurrence_date);
    if (!a.start_time && b.start_time) return 1;
    if (a.start_time && !b.start_time) return -1;
    return String(a.start_time || '').localeCompare(String(b.start_time || ''));
  });
}
