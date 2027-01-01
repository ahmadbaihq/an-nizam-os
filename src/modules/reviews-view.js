import { addDays, formatLongDateId, parseIsoDate, formatIsoDate } from '../core/calendar-utils.js';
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
  const state = {
    periodType: 'daily',
    anchorDate: today,
    confirmDeleteId: null
  };

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'REFLEKSI & EVALUASI' }),
    el('h1', { text: 'Review' }),
    el('p', {
      className: 'muted',
      text: 'Melihat kembali perjalanan secara jujur dan tenang—bukan untuk menghukum atau mengejar skor.'
    })
  );

  const tabBar = el('div', { className: 'filter-bar', role: 'tablist', 'aria-label': 'Periode review' });
  const tabBtns = new Map();
  for (const [id, label] of Object.entries(PERIOD_LABELS)) {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      className: 'chip',
      text: label,
      onClick: async () => {
        state.periodType = id;
        state.confirmDeleteId = null;
        updateTabs();
        await renderBody();
      }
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
    el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: '‹ Sebelumnya', onClick: async () => { shiftPeriod(-1); await renderBody(); } }),
    el('button', { type: 'button', className: 'btn btn-secondary btn-sm', text: 'Periode ini', onClick: async () => { state.anchorDate = today; await renderBody(); } }),
    el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Berikutnya ›', onClick: async () => { shiftPeriod(1); await renderBody(); } })
  );

  const controls = el('div', { className: 'calendar-controls mt-lg' }, tabBar, navRow);
  const body = el('div', { className: 'mt-md' });
  container.append(header, controls, body);
  updateTabs();

  if (!ctx.db) {
    body.append(el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan fitur Review.' }));
    return;
  }

  function shiftPeriod(dir) {
    if (state.periodType === 'daily') {
      state.anchorDate = addDays(state.anchorDate, dir);
    } else if (state.periodType === 'weekly') {
      state.anchorDate = addDays(state.anchorDate, dir * 7);
    } else {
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
        miniStat('Tugas selesai', String(snapshot.tasksDone)),
        miniStat('Aktivitas tercatat', `${snapshot.logsActual}${snapshot.spontaneousLogs ? ` (${snapshot.spontaneousLogs} spontan)` : ''}`),
        miniStat('Jadwal rencana', String(snapshot.schedulesPlanned)),
        miniStat('Durasi tercatat', `${snapshot.actualMinutes} mnt`)
      ),
      (snapshot.income > 0 || snapshot.expense > 0)
        ? el('p', {
            className: 'muted small mt-md',
            text: `Keuangan periode ini: Masuk ${formatRupiah(snapshot.income)} · Keluar ${formatRupiah(snapshot.expense)} · Selisih ${formatRupiah(snapshot.net)}`
          })
        : null,
      el('p', { className: 'muted small mt-sm', text: `Tugas yang masih terbuka saat ini: ${snapshot.tasksOpen}.` })
    );

    const domainPanel = el('section', { className: 'panel mt-md' },
      el('h2', { className: 'panel-title', text: 'Gambaran bidang kehidupan' })
    );
    if (!snapshot.domainSummary.length) {
      domainPanel.append(el('p', { className: 'muted small', text: 'Belum ada domain aktif.' }));
    } else {
      const domGrid = el('div', { className: 'domain-review-grid' });
      for (const d of snapshot.domainSummary) {
        const quiet = d.actualActivities === 0 && d.tasksDone === 0;
        domGrid.append(
          el('div', { className: `domain-review-cell ${quiet ? 'is-quiet' : ''}` },
            el('strong', { text: d.name }),
            el('span', {
              className: 'muted small',
              text: quiet ? 'Belum ada catatan periode ini' : `${d.actualActivities} aktivitas · ${d.tasksDone} tugas selesai`
            })
          )
        );
      }
      domainPanel.append(domGrid);
    }

    const p = PROMPTS[state.periodType];
    const feedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
    const fWell = el('textarea', { id: 'rev-well', className: 'input textarea', rows: '2' });
    fWell.value = existing?.what_went_well ?? '';
    const fPending = el('textarea', { id: 'rev-pending', className: 'input textarea', rows: '2' });
    fPending.value = existing?.what_pending ?? '';
    const fObs = el('textarea', { id: 'rev-obs', className: 'input textarea', rows: '2' });
    fObs.value = existing?.obstacles_or_changes ?? '';
    const fNext = el('textarea', { id: 'rev-next', className: 'input textarea', rows: '2' });
    fNext.value = existing?.next_focus ?? '';

    const deleteControls = el('div');
    if (existing) {
      if (state.confirmDeleteId === existing.id) {
        deleteControls.append(
          el('div', { className: 'item-actions' },
            el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: 'Ya, hapus',
              onClick: async () => {
                await deleteReview(ctx.db, existing.id);
                state.confirmDeleteId = null;
                await renderBody();
              }
            }),
            el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Batal', onClick: async () => { state.confirmDeleteId = null; await renderBody(); } })
          )
        );
      } else {
        deleteControls.append(
          el('button', { type: 'button', className: 'btn btn-danger-ghost btn-sm', text: 'Hapus', onClick: async () => { state.confirmDeleteId = existing.id; await renderBody(); } })
        );
      }
    }

    const form = el('form', {
      className: 'panel mt-md',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await saveReview(ctx.db, {
            periodType: state.periodType,
            anchorDate: state.anchorDate,
            whatWentWell: fWell.value,
            whatPending: fPending.value,
            obstaclesOrChanges: fObs.value,
            nextFocus: fNext.value
          });
          feedback.textContent = 'Review disimpan.';
          feedback.className = 'feedback feedback-ok';
          await renderBody();
        } catch (err) {
          feedback.textContent = err.message;
          feedback.className = 'feedback feedback-error';
        }
      }
    },
      el('h2', { className: 'panel-title', text: `Refleksi ${PERIOD_LABELS[state.periodType].toLowerCase()} (semua kolom opsional)` }),
      el('div', { className: 'field' }, el('label', { for: 'rev-well', className: 'label', text: p.well }), fWell),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-pending', className: 'label', text: p.pending }), fPending),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-obs', className: 'label', text: p.obstacles }), fObs),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'rev-next', className: 'label', text: p.next }), fNext),
      el('div', { className: 'form-actions' },
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Review' }),
        deleteControls,
        feedback
      )
    );

    const historyWrap = el('section', { className: 'list-stack mt-lg' },
      el('h2', { className: 'panel-title', text: `Riwayat review ${PERIOD_LABELS[state.periodType].toLowerCase()}` })
    );
    if (!history.length) {
      historyWrap.append(el('div', { className: 'empty-state', text: 'Belum ada review tersimpan untuk periode ini.' }));
    } else {
      for (const item of history) {
        const preview = [item.what_went_well, item.next_focus].filter(Boolean).join(' · ') || 'Review tersimpan';
        historyWrap.append(
          el('button', {
            type: 'button',
            className: `item-card note-history-card ${item.period_start === start ? 'editing' : ''}`,
            onClick: async () => {
              state.anchorDate = item.period_start;
              await renderBody();
            }
          },
            el('div', { className: 'item-title-row' },
              el('strong', { text: item.period_start === item.period_end ? item.period_start : `${item.period_start} s.d. ${item.period_end}` }),
              el('span', { className: 'pill', text: PERIOD_LABELS[item.period_type] })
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

function miniStat(label, value) {
  return el('div', { className: 'stat-card' },
    el('span', { className: 'stat-value stat-value-sm', text: value }),
    el('span', { className: 'stat-label', text: label })
  );
}
