import { formatLongDateId } from '../core/calendar-utils.js';
import { clear, el } from '../core/dom.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import { deleteHealthLog, getHealthLog, listHealthLogs, saveHealthLog } from '../core/repositories/health.js';

export async function renderHealthView(container, ctx) {
  clear(container);

  const state = {
    selectedDate: getTodayIsoDate(),
    confirmDelete: false
  };

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'DOMAIN KESEHATAN' }),
    el('h1', { text: 'Kesehatan' }),
    el('p', {
      className: 'muted',
      text: 'Catatan ringan untuk tidur, olahraga, istirahat, dan kondisi diri. Semua kolom opsional tanpa skor atau hukuman.'
    })
  );

  const feedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const dateHeading = el('h2', { className: 'panel-title', text: formatLongDateId(state.selectedDate) });
  const dateInput = el('input', {
    type: 'date',
    className: 'input input-compact',
    value: state.selectedDate,
    'aria-label': 'Pilih tanggal catatan kesehatan',
    onChange: async (e) => {
      if (!e.target.value) return;
      state.selectedDate = e.target.value;
      state.confirmDelete = false;
      await loadDate();
    }
  });
  const sleepInput = el('input', { id: 'hl-sleep', type: 'number', step: '0.5', min: '0', max: '24', className: 'input', placeholder: 'Mis. 6.5 jam' });
  const exerciseInput = el('input', { id: 'hl-ex', type: 'number', step: '5', min: '0', className: 'input', placeholder: 'Mis. 30 menit' });
  const activityInput = el('input', { id: 'hl-act', type: 'text', className: 'input', placeholder: 'Aktivitas fisik (mis. jalan pagi)' });
  const restInput = el('input', { id: 'hl-rest', type: 'text', className: 'input', placeholder: 'Catatan istirahat (opsional)' });
  const conditionInput = el('textarea', { id: 'hl-cond', className: 'input textarea', rows: '2', placeholder: 'Bagaimana kondisi tubuh hari ini? (opsional)' });
  const deleteZone = el('div');

  const form = el('form', {
    className: 'panel mt-lg',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!ctx.db) return;
      try {
        await saveHealthLog(ctx.db, {
          logDate: state.selectedDate,
          sleepHours: sleepInput.value,
          exerciseMinutes: exerciseInput.value,
          activityNote: activityInput.value,
          restNote: restInput.value,
          conditionNote: conditionInput.value
        });
        state.confirmDelete = false;
        showFeedback(feedback, 'Catatan kesehatan disimpan.', 'ok');
        hasExisting = true;
        renderDeleteBtn();
        await refreshHistory();
      } catch (err) {
        showFeedback(feedback, err.message, 'error');
      }
    }
  },
    el('div', { className: 'note-header-row' },
      dateHeading,
      el('div', { className: 'item-actions' },
        dateInput,
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          text: 'Hari ini',
          onClick: async () => {
            state.selectedDate = getTodayIsoDate();
            dateInput.value = state.selectedDate;
            state.confirmDelete = false;
            await loadDate();
          }
        })
      )
    ),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'hl-sleep', className: 'label', text: 'Durasi tidur (jam)' }), sleepInput),
      el('div', { className: 'field' }, el('label', { for: 'hl-ex', className: 'label', text: 'Olahraga (menit)' }), exerciseInput)
    ),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'hl-act', className: 'label', text: 'Aktivitas fisik' }), activityInput),
      el('div', { className: 'field' }, el('label', { for: 'hl-rest', className: 'label', text: 'Istirahat' }), restInput)
    ),
    el('div', { className: 'field mt-sm' },
      el('label', { for: 'hl-cond', className: 'label', text: 'Catatan kondisi diri' }),
      conditionInput
    ),
    el('div', { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Catatan', disabled: !ctx.db }),
      deleteZone,
      feedback
    )
  );

  const historyWrap = el('section', { className: 'list-stack mt-lg', 'aria-label': 'Riwayat catatan kesehatan' });
  container.append(header, form, historyWrap);

  if (!ctx.db) {
    historyWrap.append(el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk mencatat kesehatan.' }));
    return;
  }

  let hasExisting = false;
  function renderDeleteBtn() {
    clear(deleteZone);
    if (!hasExisting) return;
    if (!state.confirmDelete) {
      deleteZone.append(el('button', { type: 'button', className: 'btn btn-danger-ghost btn-sm', text: 'Hapus', onClick: () => { state.confirmDelete = true; renderDeleteBtn(); } }));
      return;
    }
    deleteZone.append(
      el('div', { className: 'item-actions' },
        el('button', {
          type: 'button',
          className: 'btn btn-danger btn-sm',
          text: 'Ya, hapus',
          onClick: async () => {
            await deleteHealthLog(ctx.db, state.selectedDate);
            hasExisting = false;
            state.confirmDelete = false;
            sleepInput.value = '';
            exerciseInput.value = '';
            activityInput.value = '';
            restInput.value = '';
            conditionInput.value = '';
            showFeedback(feedback, 'Catatan dihapus.', 'ok');
            renderDeleteBtn();
            await refreshHistory();
          }
        }),
        el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Batal', onClick: () => { state.confirmDelete = false; renderDeleteBtn(); } })
      )
    );
  }

  async function loadDate() {
    dateHeading.textContent = formatLongDateId(state.selectedDate);
    const log = await getHealthLog(ctx.db, state.selectedDate);
    hasExisting = Boolean(log);
    sleepInput.value = log?.sleep_hours ?? '';
    exerciseInput.value = log?.exercise_minutes ?? '';
    activityInput.value = log?.activity_note ?? '';
    restInput.value = log?.rest_note ?? '';
    conditionInput.value = log?.condition_note ?? '';
    feedback.textContent = '';
    renderDeleteBtn();
  }

  async function refreshHistory() {
    clear(historyWrap);
    historyWrap.append(el('h2', { className: 'panel-title', text: 'Riwayat terakhir' }));
    const rows = await listHealthLogs(ctx.db, { limit: 21 });
    if (!rows.length) {
      historyWrap.append(el('div', { className: 'empty-state', text: 'Belum ada catatan kesehatan tersimpan.' }));
      return;
    }

    for (const r of rows) {
      historyWrap.append(
        el('button', {
          type: 'button',
          className: `item-card note-history-card ${r.log_date === state.selectedDate ? 'editing' : ''}`,
          onClick: async () => {
            state.selectedDate = r.log_date;
            dateInput.value = r.log_date;
            state.confirmDelete = false;
            await loadDate();
          }
        },
          el('div', { className: 'item-title-row' },
            el('strong', { text: formatLongDateId(r.log_date) }),
            r.sleep_hours !== null ? el('span', { className: 'pill pill-ok', text: `Tidur ${r.sleep_hours} jam` }) : null,
            r.exercise_minutes !== null ? el('span', { className: 'pill', text: `Olahraga ${r.exercise_minutes} mnt` }) : null
          ),
          [r.activity_note, r.rest_note, r.condition_note].filter(Boolean).length
            ? el('p', { className: 'item-desc', text: [r.activity_note, r.rest_note, r.condition_note].filter(Boolean).join(' · ') })
            : null
        )
      );
    }
  }

  await loadDate();
  await refreshHistory();
}

function showFeedback(node, text, kind) {
  node.textContent = text;
  node.className = `feedback ${kind === 'error' ? 'feedback-error' : 'feedback-ok'}`;
}
