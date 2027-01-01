import { parseIsoDate } from './calendar-utils.js';

export const DAY_BANDS = [
  { id: 'subuh', label: 'Subuh', startHour: 4, endHour: 11 },
  { id: 'dzuhur', label: 'Dzuhur', startHour: 12, endHour: 14 },
  { id: 'ashar', label: 'Ashar', startHour: 15, endHour: 17 },
  { id: 'maghrib', label: 'Maghrib', startHour: 18, endHour: 18 },
  { id: 'isya', label: 'Isya', startHour: 19, endHour: 3 }
];

/**
 * Formats an approximate Hijri date offline using Intl Islamic calendar.
 * Never calls any external API.
 */
export function formatHijriDate(isoDate) {
  const dt = parseIsoDate(isoDate);
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(dt);
  } catch {
    try {
      return new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(dt);
    } catch {
      return 'Kalender Hijriah';
    }
  }
}

export function getBandIndexForHour(hour) {
  const h = Number(hour);
  if (h >= 4 && h <= 11) return 0; // Subuh
  if (h >= 12 && h <= 14) return 1; // Dzuhur
  if (h >= 15 && h <= 17) return 2; // Ashar
  if (h === 18) return 3; // Maghrib
  return 4; // Isya (19..23, 0..3)
}

export function getDayBandStatusLabel(bandIndex) {
  const labels = [
    'Sekarang: antara Subuh dan Dzuhur',
    'Sekarang: antara Dzuhur dan Ashar',
    'Sekarang: antara Ashar dan Maghrib',
    'Sekarang: waktu Maghrib menuju Isya',
    'Sekarang: waktu Isya menuju Subuh'
  ];
  return labels[bandIndex] || labels[0];
}

/**
 * Maps real user schedules (with HH:MM start_time) into the 5 day bands.
 * Schedules without start_time are skipped here (still shown in the Jadwal card).
 */
export function buildDayBands(hour, todaySchedules = []) {
  const currentIdx = getBandIndexForHour(hour);
  const buckets = DAY_BANDS.map((band, idx) => ({
    ...band,
    state: idx < currentIdx ? 'past' : idx === currentIdx ? 'current' : 'upcoming',
    items: []
  }));

  for (const sch of todaySchedules) {
    if (!sch.start_time || !/^\d{2}:\d{2}$/.test(sch.start_time)) continue;
    const h = Number(sch.start_time.slice(0, 2));
    const idx = getBandIndexForHour(h);
    buckets[idx].items.push(sch);
  }

  return {
    currentIdx,
    statusLabel: getDayBandStatusLabel(currentIdx),
    bands: buckets
  };
}
