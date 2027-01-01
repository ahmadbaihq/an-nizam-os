import { clear, el, formatShortDate } from '../core/dom.js';
import { listDomains } from '../core/repositories/domains.js';
import {
  convertInboxToTask,
  createInboxItem,
  deleteInboxItem,
  listInboxItems,
  setInboxProcessed,
  updateInboxItem
} from '../core/repositories/inbox.js';
import {
  badge,
  button,
  confirmBar,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback
} from '../ui/components.js';
import { icon } from '../ui/icons.js';

export async function renderInboxView(container, ctx) {
  clear(container);

  const state = {
    filter: 'pending',
    editingId: null,
    convertingId: null,
    confirmDeleteId: null,
    noteOpen: false
  };

  const header = pageHeader({
    eyebrow: 'Tangkap Cepat',
    title: 'Inbox',
    description: 'Catat dulu ide atau hal yang muncul dalam satu baris. Nanti tinggal kamu ubah jadi tugas atau tandai selesai.'
  });

  const feedback = feedbackNode();
  const titleInput = el('input', {
    id: 'inbox-title',
    type: 'text',
    className: 'quick-capture-input',
    placeholder: 'Apa yang ingin kamu catat? (Enter untuk simpan)',
    maxlength: '160',
    'aria-label': 'Judul item Inbox baru',
    required: true
  });
  const noteInput = el('textarea', {
    id: 'inbox-note',
    className: 'input textarea',
    rows: '2',
    placeholder: 'Catatan tambahan (opsional)',
    maxlength: '2000',
    'aria-label': 'Catatan tambahan Inbox'
  });
  const noteWrap = el('div', { className: 'quick-capture-extra' },
    el('label', { for: 'inbox-note', className: 'label', text: 'Catatan tambahan' }),
    noteInput
  );
  noteWrap.hidden = true;

  const noteToggleBtn = button({
    label: 'Catatan',
    variant: 'ghost',
    size: 'sm',
    onClick: () => {
      state.noteOpen = !state.noteOpen;
      noteWrap.hidden = !state.noteOpen;
      noteToggleBtn.setAttribute('aria-expanded', String(state.noteOpen));
      if (state.noteOpen) noteInput.focus();
    }
  });
  noteToggleBtn.setAttribute('aria-expanded', 'false');

  // Preserve one-line Inbox quick capture bar
  const captureForm = el(
    'form',
    {
      onSubmit: async (event) => {
        event.preventDefault();
        if (!ctx.db) return;
        try {
          await createInboxItem(ctx.db, { title: titleInput.value, note: noteInput.value });
          titleInput.value = '';
          noteInput.value = '';
          state.noteOpen = false;
          noteWrap.hidden = true;
          noteToggleBtn.setAttribute('aria-expanded', 'false');
          state.filter = 'pending';
          updateFilterButtons();
          showFeedback(feedback, 'Ditambahkan ke Inbox.', 'ok');
          await refreshList();
          titleInput.focus();
        } catch (err) {
          showFeedback(feedback, err.message, 'error');
        }
      }
    },
    el('div', { className: 'quick-capture-bar' },
      icon('inbox'),
      titleInput,
      noteToggleBtn,
      button({ label: 'Simpan', iconName: 'plus', variant: 'primary', size: 'sm', type: 'submit', disabled: !ctx.db })
    ),
    noteWrap,
    el('div', { className: 'mt-xs' }, feedback)
  );

  const filterBar = el('div', { className: 'filter-bar mt-md', role: 'group', 'aria-label': 'Filter item Inbox' });
  const filterButtons = new Map();
  for (const [key, label] of [
    ['pending', 'Belum diproses'],
    ['processed', 'Sudah diproses'],
    ['all', 'Semua']
  ]) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: label,
      onClick: async () => {
        state.filter = key;
        state.editingId = null;
        state.convertingId = null;
        state.confirmDeleteId = null;
        updateFilterButtons();
        await refreshList();
      }
    });
    filterButtons.set(key, btn);
    filterBar.append(btn);
  }
  function updateFilterButtons() {
    for (const [key, btn] of filterButtons.entries()) {
      const active = state.filter === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }
  updateFilterButtons();

  const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar item Inbox' });
  container.append(header, captureForm, filterBar, listWrap);

  if (!ctx.db) {
    listWrap.append(emptyState({
      iconName: 'inbox',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan Inbox.'
    }));
    return;
  }

  async function refreshList() {
    clear(listWrap);
    const [items, domains] = await Promise.all([
      listInboxItems(ctx.db, { filter: state.filter }),
      listDomains(ctx.db, { includeHidden: false })
    ]);

    if (!items.length) {
      listWrap.append(emptyState({
        iconName: 'inbox',
        title: state.filter === 'pending' ? 'Inbox bersih' : 'Belum ada item',
        description: state.filter === 'pending' ? 'Tidak ada catatan yang menunggu diproses.' : 'Belum ada item pada filter ini.'
      }));
      return;
    }

    for (const item of items) {
      if (state.editingId === item.id) {
        const eTitle = el('input', { type: 'text', className: 'input', value: item.title, maxlength: '160', 'aria-label': 'Edit judul Inbox', required: true });
        const eNote = el('textarea', { className: 'input textarea', rows: '2', maxlength: '2000', 'aria-label': 'Edit catatan Inbox' });
        eNote.value = item.note ?? '';
        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateInboxItem(ctx.db, item.id, { title: eTitle.value, note: eNote.value });
                state.editingId = null;
                showFeedback(feedback, 'Item Inbox diperbarui.', 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(feedback, err.message, 'error');
              }
            }
          },
            eTitle,
            eNote,
            el('div', { className: 'item-actions' },
              button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshList(); } })
            )
          )
        );
        continue;
      }

      const card = el('article', { className: `item-card ${item.processed_at ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: item.title }),
            item.processed_at ? badge('Diproses', 'ok') : null
          ),
          item.note ? el('p', { className: 'item-desc', text: item.note }) : null,
          el('p', { className: 'item-meta', text: `Dicatat ${formatShortDate(item.created_at)}` })
        ),
        el('div', { className: 'item-actions' },
          !item.processed_at
            ? button({
                label: 'Jadikan Tugas',
                iconName: 'tasks',
                variant: 'primary',
                size: 'sm',
                onClick: async () => {
                  state.convertingId = item.id;
                  state.editingId = null;
                  state.confirmDeleteId = null;
                  await refreshList();
                }
              })
            : null,
          button({
            label: item.processed_at ? 'Kembalikan' : 'Selesai',
            variant: 'secondary',
            size: 'sm',
            onClick: async () => {
              await setInboxProcessed(ctx.db, item.id, !item.processed_at);
              await refreshList();
            }
          }),
          button({
            iconName: 'edit',
            variant: 'ghost',
            size: 'sm',
            ariaLabel: `Ubah ${item.title}`,
            onClick: async () => {
              state.editingId = item.id;
              state.convertingId = null;
              state.confirmDeleteId = null;
              await refreshList();
            }
          }),
          button({
            iconName: 'trash',
            variant: 'danger-ghost',
            size: 'sm',
            ariaLabel: `Hapus ${item.title}`,
            onClick: async () => {
              state.confirmDeleteId = item.id;
              state.editingId = null;
              state.convertingId = null;
              await refreshList();
            }
          })
        )
      );

      if (state.convertingId === item.id) {
        const domainSelect = el('select', { className: 'input', 'aria-label': 'Pilih domain tugas' },
          el('option', { value: '', text: 'Tanpa domain' }),
          domains.map((d) => el('option', { value: d.id, text: d.name }))
        );
        const prioritySelect = el('select', { className: 'input', 'aria-label': 'Pilih prioritas tugas' },
          el('option', { value: 'normal', text: 'Prioritas: Normal', selected: true }),
          el('option', { value: 'high', text: 'Prioritas: Tinggi' }),
          el('option', { value: 'low', text: 'Prioritas: Rendah' })
        );
        const statusSelect = el('select', { className: 'input', 'aria-label': 'Pilih status tugas' },
          el('option', { value: 'next', text: 'Status: Berikutnya', selected: true }),
          el('option', { value: 'today', text: 'Status: Hari ini' })
        );

        card.append(
          el('form', {
            className: 'convert-bar',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await convertInboxToTask(ctx.db, item.id, {
                  domainId: domainSelect.value || null,
                  priority: prioritySelect.value,
                  status: statusSelect.value
                });
                state.convertingId = null;
                showFeedback(feedback, `"${item.title}" dipindahkan menjadi tugas.`, 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(feedback, err.message, 'error');
              }
            }
          },
            el('div', { className: 'field-row' }, domainSelect, prioritySelect, statusSelect),
            el('div', { className: 'item-actions' },
              button({ label: 'Buat Tugas', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.convertingId = null; await refreshList(); } })
            )
          )
        );
      }

      if (state.confirmDeleteId === item.id) {
        card.append(confirmBar({
          message: `Hapus "${item.title}" dari Inbox?`,
          onConfirm: async () => {
            await deleteInboxItem(ctx.db, item.id);
            state.confirmDeleteId = null;
            showFeedback(feedback, 'Item Inbox dihapus.', 'ok');
            await refreshList();
          },
          onCancel: async () => {
            state.confirmDeleteId = null;
            await refreshList();
          }
        }));
      }

      listWrap.append(card);
    }
  }

  await refreshList();
}
