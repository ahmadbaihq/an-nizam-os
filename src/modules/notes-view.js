import { formatLongDateId } from '../core/calendar-utils.js';
import { clear, el } from '../core/dom.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import { deleteDailyNote, getDailyNote, listDailyNotes, saveDailyNote } from '../core/repositories/notes.js';
import {
  badge,
  button,
  confirmBar,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback
} from '../ui/components.js';

const OPTIONAL_PROMPTS = [
  { label: '+ Yang berhasil', text: 'Yang berhasil hari ini:\n- ' },
  { label: '+ Yang tertunda', text: 'Yang belum terlaksana:\n- ' },
  { label: '+ Pelajaran', text: 'Pelajaran / ide hari ini:\n- ' },
  { label: '+ Untuk besok', text: 'Perhatian untuk besok:\n- ' }
];

export async function renderNotesView(container, ctx, params = {}) {
  clear(container);

  const state = {
    selectedDate: params.date || getTodayIsoDate(),
    confirmDelete: false
  };

  const header = pageHeader({
    eyebrow: 'Jurnal & Refleksi',
    title: 'Catatan Harian',
    description: 'Ruang tenang untuk mencatat pengalaman, ide, pembelajaran, atau refleksi. Tidak wajib diisi setiap hari.'
  });

  const feedback = feedbackNode();
  const dateInput = el('input', {
    id: 'note-date',
    type: 'date',
    className: 'input input-compact',
    value: state.selectedDate,
    'aria-label': 'Pilih tanggal catatan',
    onChange: async (e) => {
      if (!e.target.value) return;
      state.selectedDate = e.target.value;
      state.confirmDelete = false;
      await loadSelectedDate();
    }
  });
  const dateHeading = el('h2', { className: 'panel-title', text: formatLongDateId(state.selectedDate) });
  const textarea = el('textarea', {
    id: 'note-content',
    className: 'input textarea note-editor',
    rows: '9',
    maxlength: '20000',
    placeholder: 'Tulis catatan bebas atau refleksi singkat…'
  });

  const promptRow = el('div', { className: 'filter-bar mt-sm', 'aria-label': 'Pemicu refleksi opsional' },
    OPTIONAL_PROMPTS.map((p) =>
      el('button', {
        type: 'button',
        className: 'chip',
        text: p.label,
        onClick: () => {
          const sep = textarea.value.trim() ? '\n\n' : '';
          textarea.value = `${textarea.value}${sep}${p.text}`;
          textarea.focus();
        }
      })
    )
  );

  const deleteZone = el('div');
  const confirmZone = el('div', { className: 'mt-sm' });

  const editorPanel = el('form', {
    className: 'panel',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!ctx.db) return;
      try {
        await saveDailyNote(ctx.db, state.selectedDate, textarea.value);
        state.confirmDelete = false;
        showFeedback(feedback, 'Catatan disimpan.', 'ok');
        hasExisting = true;
        renderDeleteControl();
        await refreshRecent();
      } catch (err) {
        showFeedback(feedback, err.message, 'error');
      }
    }
  },
    el('div', { className: 'note-header-row' },
      dateHeading,
      el('div', { className: 'item-actions' },
        dateInput,
        button({
          label: 'Hari ini',
          variant: 'ghost',
          size: 'sm',
          onClick: async () => {
            state.selectedDate = getTodayIsoDate();
            dateInput.value = state.selectedDate;
            state.confirmDelete = false;
            await loadSelectedDate();
          }
        })
      )
    ),
    promptRow,
    el('div', { className: 'field mt-sm' },
      el('label', { for: 'note-content', className: 'sr-only', text: 'Isi catatan' }),
      textarea
    ),
    el('div', { className: 'form-actions' },
      button({ label: 'Simpan Catatan', variant: 'primary', type: 'submit', disabled: !ctx.db }),
      deleteZone,
      feedback
    ),
    confirmZone
  );

  const recentWrap = el('section', { className: 'list-stack mt-lg', 'aria-label': 'Riwayat catatan harian' });
  container.append(header, editorPanel, recentWrap);

  if (!ctx.db) {
    recentWrap.append(emptyState({
      iconName: 'notes',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk menyimpan catatan.'
    }));
    return;
  }

  let hasExisting = false;

  function renderDeleteControl() {
    clear(deleteZone);
    clear(confirmZone);
    if (!hasExisting) return;
    if (!state.confirmDelete) {
      deleteZone.append(button({
        label: 'Hapus',
        iconName: 'trash',
        variant: 'danger-ghost',
        size: 'sm',
        onClick: () => {
          state.confirmDelete = true;
          renderDeleteControl();
        }
      }));
      return;
    }
    confirmZone.append(confirmBar({
      message: `Hapus catatan ${state.selectedDate}?`,
      onConfirm: async () => {
        await deleteDailyNote(ctx.db, state.selectedDate);
        textarea.value = '';
        hasExisting = false;
        state.confirmDelete = false;
        showFeedback(feedback, 'Catatan dihapus.', 'ok');
        renderDeleteControl();
        await refreshRecent();
      },
      onCancel: () => {
        state.confirmDelete = false;
        renderDeleteControl();
      }
    }));
  }

  async function loadSelectedDate() {
    dateHeading.textContent = formatLongDateId(state.selectedDate);
    const note = await getDailyNote(ctx.db, state.selectedDate);
    hasExisting = Boolean(note);
    textarea.value = note?.content ?? '';
    feedback.textContent = '';
    renderDeleteControl();
  }

  async function refreshRecent() {
    clear(recentWrap);
    recentWrap.append(el('h2', { className: 'panel-title', text: 'Riwayat catatan' }));
    const notes = await listDailyNotes(ctx.db, { limit: 30 });
    if (!notes.length) {
      recentWrap.append(emptyState({ iconName: 'notes', title: 'Belum ada catatan tersimpan' }));
      return;
    }

    for (const n of notes) {
      const preview = n.content.length > 180 ? `${n.content.slice(0, 180)}…` : n.content;
      recentWrap.append(
        el('button', {
          type: 'button',
          className: `item-card note-history-card ${n.note_date === state.selectedDate ? 'editing' : ''}`,
          onClick: async () => {
            state.selectedDate = n.note_date;
            dateInput.value = n.note_date;
            state.confirmDelete = false;
            await loadSelectedDate();
          }
        },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: formatLongDateId(n.note_date) }),
            badge(n.note_date)
          ),
          el('p', { className: 'item-desc', text: preview })
        )
      );
    }
  }

  await loadSelectedDate();
  await refreshRecent();
}
