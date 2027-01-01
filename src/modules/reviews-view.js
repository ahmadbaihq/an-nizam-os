import { addDays, formatIsoDate, formatLongDateId, parseIsoDate } from '../core/calendar-utils.js';
import { clear, el } from '../core/dom.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import { formatRupiah } from '../core/repositories/finance.js';
import {
  deleteReview,
  getPeriodRange,
  getPeriodSnapshot,
  getReview,
  listReviews,
  saveReview
} from '../core/repositories/reviews.js';
import {
  badge,
  button,
  confirmBar,
  domainDot,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback,
  statCard
} from '../ui/components.js';

const PERIOD_LABELS = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan'
};

const PROMPTS = {
  daily: {
    well: 'Apa yang terlaksana / berhasil hari ini?',
    pending: 'Apa yang belum terlaksana / tertunda?',
    obstacles: 'Apa penyebab atau catatan hambatan?',
    next: 'Apa yang perlu diperhatikan besok?'
  },
  weekly: {
    well: 'Proyek atau bidang kehidupan apa yang bergerak minggu ini?',
    pending: 'Apa yang terus tertunda?',
    obstacles: 'Apakah beban kegiatan minggu ini terasa terlalu banyak?',
    next: 'Apa prioritas utama minggu depan?'
  },
  monthly: {
    well: 'Tujuan atau perkembangan apa yang tercapai bulan ini?',
    pending: 'Apa yang berubah atau bergeser dari rencana awal?',
    obstacles: 'Bidang kehidupan mana yang membutuhkan lebih banyak perhatian?',
    next: 'Apa rencana sederhana untuk bulan berikutnya?'
  }
};

export async function renderReviewsView(container, ctx) {
  clear(container);

  const today = getTodayIsoDate();
  const state = { periodType: 'daily', anchorDate: today, confirmDeleteId: null };

  const header = pageHeader({
    eyebrow: 'Refleksi & Evaluasi',
    title: 'Review',
    description: 'Melihat kembali perjalanan secara jujur dan tenang—bukan untuk menghukum atau mengejar skor.'
  });

  const tabBar = el('div', { className: 'filter-bar', role: 'tablist', 'aria-label': 'Periode review' });
  const tabBtns = new Map();
  for (const [id, label] of Object.entries(PERIOD_LABELS)) {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      className: 'chip',
      text: label,
      onClick: async () => { state.periodType = id; state.confirmDeleteId = null; updateTabs(); await renderBody(); }
    });
    tabBtns.set(id, btn);
    tabBar.append(btn);
  }
  function updateTabs() {
    for (const [id, btn] of tabBtns.entries()) {
      const active = state.periodType === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  const navRow = el('div', { className: 'item-actions' },
    button({ iconName: 'chevronLeft', variant: 'ghost', size: 'sm', ariaLabel: 'Periode sebelumnya', onClick: async () => { shiftPeriod(-1); await renderBody(); } }),
    button({ label: 'Periode ini', variant: 'secondary', size: 'sm', onClick: async () => { state.anchorDate = today; await renderBody(); } }),
    button({ iconName: 'chevronRight', variant: 'ghost', size: 'sm', ariaLabel: 'Periode berikutnya', onClick: async () => { shiftPeriod(1); await renderBody(); } })
  );

  const controls = el('div', { className: 'calendar-controls' }, tabBar, navRow);
  const body = el('div', { className: 'mt-md' });
  container.append(header, controls, body);
  updateTabs();

  if (!ctx.db) {
    body.append(emptyState({ iconName: 'reviews', title: 'Database lokal belum aktif', description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan fitur Review.' }));
    return;
  }

  function shiftPeriod(dir) {
    if (state.periodType === 'daily') state.anchorDate = addDays(state.anchorDate, dir);
    else if (state.periodType === 'weekly') state.anchorDate = addDays(state.anchorDate, dir * 7);
    else {
      const dt = parseIsoDate(state.anchorDate);
      dt.setDate(1);
      dt.setMonth(dt.getMonth() + dir);
      state.anchorDate = formatIsoDate(dt);
    }
  }

  async function renderBody() {
    clear(body);
    const { start, end } = getPeriodRange(state.periodType, state.anchorDate);
    const rangeLabel = start === end ? formatLongDateId(start) : `${start} s.d. ${end}`;
    const [snapshot, existing, history] = await Promise.all([
      getPeriodSnapshot(ctx.db, start, end),
      getReview(ctx.db, state.periodType, state.anchorDate),
      listReviews(ctx.db, { periodType: state.periodType, limit: 15 })
    ]);

    const snapshotPanel = el('section', { className: 'panel' },
      el('h2', { className: 'panel-title', text: `Ringkasan faktual · ${rangeLabel}` }),
      el('div', { className: 'stats-grid mt-sm' },
        statCard({ label: 'Tugas selesai', value: String(snapshot.tasksDone), small: true }),
        statCard({ label: 'Aktivitas tercatat', value: `${snapshot.logsActual}${snapshot.spontaneousLogs ? ` (${snapshot.spontaneousLogs} spontan)` : ''}`, small: true }),
        statCard({ label: 'Jadwal rencana', value: String(snapshot.schedulesPlanned), small: true }),
        statCard({ label: 'Durasi tercatat', value: `${snapshot.actualMinutes} mnt`, small: true })
      ),
      (snapshot.income > 0 || snapshot.expense > 0)
        ? el('p', { className: 'muted small mt-md', text: `Keuangan periode ini: Masuk ${formatRupiah(snapshot.income)} · Keluar ${formatRupiah(snapshot.expense)} · Selisih ${formatRupiah(snapshot.net)}` })
        : null,
      el('p', { className: 'muted small mt-sm', text: `Tugas yang masih terbuka saat ini: ${snapshot.tasksOpen}.` })
    );

    const domainPanel = el('section', { className: 'panel mt-md' },
      el('h2', { className: 'panel-title', text: 'Gambaran bidang kehidupan' })
    );
    if (!snapshot.domainSummary.length) {
      domainPanel.append(el('p', { className: 'muted small mt-xs', text: 'Belum ada domain aktif.' }));
    } else {
      const domGrid = el('div', { className: 'domain-review-grid mt-sm' });
      for (const d of snapshot.domainSummary) {
        const quiet = d.actualActivities === 0 && d.tasksDone === 0;
        domGrid.append(
          el('div', { className: `domain-review-cell ${quiet ? 'is-quiet' : ''}` },
            el('div', { className: 'item-title-row' }, domainDot(d.name), el('strong', { text: d.name })),
            el('span', { className: 'muted small', text: quiet ? 'Belum ada catatan periode ini' : `${d.actualActivities} aktivitas · ${d.tasksDone} tugas selesai` })
          )
        );
      }
      domainPanel.append(domGrid);
    }

    const p = PROMPTS[state.periodType];
    const feedback = feedbackNode();
    const fWell = el('textarea', { id: 'rev-well', className: 'input textarea', rows: '2' });
    fWell.value = existing?.what_went_well ?? '';
    const fPending = el('textarea', { id: 'rev-pending', className: 'input textarea', rows: '2' });
    fPending.value = existing?.what_pending ?? '';
    const fObs = el('textarea', { id: 'rev-obs', className: 'input textarea', rows: '2' });
    fObs.value = existing?.obstacles_or_changes ?? '';
    const fNext = el('textarea', { id: 'rev-next', className: 'input textarea', rows: '2' });
    fNext.value = existing?.next_focus ?? '';

    const deleteControls = el('div');
    const confirmZone = el('div', { className: 'mt-sm' });
    if (existing) {
      if (state.confirmDeleteId === existing.id) {
        confirmZone.append(confirmBar({
          message: `Hapus review ${rangeLabel}?`,
          onConfirm: async () => { await deleteReview(ctx.db, existing.id); state.confirmDeleteId = null; await renderBody(); },
          onCancel: async () => { state.confirmDeleteId = null; await renderBody(); }
        }));
      } else {
        deleteControls.append(button({ label: 'Hapus', iconName: 'trash', variant: 'danger-ghost', size: 'sm', onClick: async () => { state.confirmDeleteId = existing.id; await renderBody(); } }));
      }
    }

    const form = el('form', {
      className: 'panel mt-md',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await saveReview(ctx.db, {
            periodType: state.periodType, anchorDate: state.anchorDate,
            whatWentWell: fWell.value, whatPending: fPending.value,
            obstaclesOrChanges: fObs.value, nextFocus: fNext.value
          });
          showFeedback(feedback, 'Review disimpan.', 'ok');
          await renderBody();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: `Refleksi ${PERIOD_LABELS[state.periodType].toLowerCase()} (semua kolom opsional)` }),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-well', className: 'label', text: p.well }), fWell),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-pending', className: 'label', text: p.pending }), fPending),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-obs', className: 'label', text: p.obstacles }), fObs),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-next', className: 'label', text: p.next }), fNext),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Review', variant: 'primary', type: 'submit' }),
        deleteControls,
        feedback
      ),
      confirmZone
    );

    const historyWrap = el('section', { className: 'list-stack mt-lg' },
      el('h2', { className: 'panel-title', text: `Riwayat review ${PERIOD_LABELS[state.periodType].toLowerCase()}` })
    );
    if (!history.length) {
      historyWrap.append(emptyState({ iconName: 'reviews', title: 'Belum ada review tersimpan untuk periode ini' }));
    } else {
      for (const item of history) {
        const preview = [item.what_went_well, item.next_focus].filter(Boolean).join(' · ') || 'Review tersimpan';
        historyWrap.append(
          el('button', {
            type: 'button',
            className: `item-card note-history-card ${item.period_start === start ? 'editing' : ''}`,
            onClick: async () => { state.anchorDate = item.period_start; await renderBody(); }
          },
            el('div', { className: 'item-title-row' },
              el('strong', { text: item.period_start === item.period_end ? item.period_start : `${item.period_start} s.d. ${item.period_end}` }),
              badge(PERIOD_LABELS[item.period_type])
            ),
            el('p', { className: 'item-desc', text: preview.slice(0, 180) })
          )
        );
      }
    }

    body.append(snapshotPanel, domainPanel, form, historyWrap);
  }

  await renderBody();
}
