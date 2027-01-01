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

export async function renderInboxView(container, ctx) {
  clear(container);

  const state = {
    filter: 'pending',
    editingId: null,
    convertingId: null,
    confirmDeleteId: null
  };

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'TANGKAP CEPAT' }),
    el('h1', { text: 'Inbox' }),
    el('p', {
      className: 'muted',
      text: 'Catat dulu ide atau hal yang muncul. Nanti tinggal kamu ubah menjadi tugas atau tandai selesai.'
    })
  );

  const feedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const titleInput = el('input', {
    id: 'inbox-title',
    type: 'text',
    className: 'input',
    placeholder: 'Apa yang ingin kamu catat?',
    maxlength: '160',
    required: true
  });
  const noteInput = el('textarea', {
    id: 'inbox-note',
    className: 'input textarea',
    rows: '2',
    placeholder: 'Catatan tambahan (opsional)',
    maxlength: '2000'
  });

  const captureForm = el(
    'form',
    {
      className: 'panel form-card',
      onSubmit: async (event) => {
        event.preventDefault();
        if (!ctx.db) return;
        try {
          await createInboxItem(ctx.db, {
            title: titleInput.value,
            note: noteInput.value
          });
          titleInput.value = '';
          noteInput.value = '';
          state.filter = 'pending';
          updateFilterButtons();
          showFeedback(feedback, 'Ditambahkan ke Inbox.', 'ok');
          await refreshList();
        } catch (err) {
          showFeedback(feedback, err.message, 'error');
        }
      }
    },
    el('h2', { className: 'panel-title', text: 'Catat baru' }),
    el('div', { className: 'field' },
      el('label', { for: 'inbox-title', className: 'label', text: 'Judul' }),
      titleInput
    ),
    el('div', { className: 'field mt-sm' },
      el('label', { for: 'inbox-note', className: 'label', text: 'Catatan' }),
      noteInput
    ),
    el(
      'div',
      { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan ke Inbox', disabled: !ctx.db }),
      feedback
    )
  );

  const filterBar = el('div', { className: 'filter-bar mt-lg', role: 'group', 'aria-label': 'Filter item Inbox' });
  const filters = [
    { key: 'pending', label: 'Belum diproses' },
    { key: 'processed', label: 'Sudah diproses' },
    { key: 'all', label: 'Semua' }
  ];
  const filterButtons = new Map();

  for (const f of filters) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: f.label,
      'aria-pressed': String(state.filter === f.key),
      onClick: async () => {
        state.filter = f.key;
        state.editingId = null;
        state.convertingId = null;
        state.confirmDeleteId = null;
        updateFilterButtons();
        await refreshList();
      }
    });
    filterButtons.set(f.key, btn);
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
    listWrap.append(
      el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk menggunakan Inbox.' })
    );
    return;
  }

  async function refreshList() {
    clear(listWrap);
    const [items, domains] = await Promise.all([
      listInboxItems(ctx.db, { filter: state.filter }),
      listDomains(ctx.db, { includeHidden: false })
    ]);

    if (!items.length) {
      const msg = state.filter === 'pending'
        ? 'Inbox bersih. Tidak ada item yang menunggu diproses.'
        : 'Belum ada item pada filter ini.';
      listWrap.append(el('div', { className: 'empty-state', text: msg }));
      return;
    }

    for (const item of items) {
      if (state.editingId === item.id) {
        const eTitle = el('input', {
          type: 'text',
          className: 'input',
          value: item.title,
          maxlength: '160',
          'aria-label': 'Edit judul Inbox',
          required: true
        });
        const eNote = el('textarea', {
          className: 'input textarea',
          rows: '2',
          maxlength: '2000',
          'aria-label': 'Edit catatan Inbox'
        });
        eNote.value = item.note ?? '';
        const editForm = el(
          'form',
          {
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
            el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Simpan' }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              text: 'Batal',
              onClick: async () => {
                state.editingId = null;
                await refreshList();
              }
            })
          )
        );
        listWrap.append(editForm);
        continue;
      }

      const card = el(
        'article',
        { className: `item-card ${item.processed_at ? 'is-processed' : ''}` },
        el(
          'div',
          { className: 'item-main' },
          el(
            'div',
            { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: item.title }),
            item.processed_at ? el('span', { className: 'pill pill-ok', text: 'Diproses' }) : null
          ),
          item.note ? el('p', { className: 'item-desc', text: item.note }) : null,
          el('p', { className: 'item-meta', text: `Dicatat ${formatShortDate(item.created_at)}` })
        ),
        el(
          'div',
          { className: 'item-actions' },
          !item.processed_at
            ? el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                text: 'Jadikan Tugas',
                onClick: async () => {
                  state.convertingId = item.id;
                  state.editingId = null;
                  state.confirmDeleteId = null;
                  await refreshList();
                }
              })
            : null,
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: item.processed_at ? 'Kembalikan' : 'Tandai selesai',
            onClick: async () => {
              await setInboxProcessed(ctx.db, item.id, !item.processed_at);
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Ubah',
            onClick: async () => {
              state.editingId = item.id;
              state.convertingId = null;
              state.confirmDeleteId = null;
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger-ghost btn-sm',
            text: 'Hapus',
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
        const domainSelect = el(
          'select',
          { className: 'input', 'aria-label': 'Pilih domain tugas' },
          el('option', { value: '', text: 'Tanpa domain' }),
          domains.map((d) => el('option', { value: d.id, text: d.name }))
        );
        const prioritySelect = el(
          'select',
          { className: 'input', 'aria-label': 'Pilih prioritas tugas' },
          el('option', { value: 'normal', text: 'Prioritas: Normal', selected: true }),
          el('option', { value: 'high', text: 'Prioritas: Tinggi' }),
          el('option', { value: 'low', text: 'Prioritas: Rendah' })
        );
        const statusSelect = el(
          'select',
          { className: 'input', 'aria-label': 'Pilih status tugas' },
          el('option', { value: 'next', text: 'Status: Langkah berikutnya', selected: true }),
          el('option', { value: 'today', text: 'Status: Hari ini' })
        );

        const convertBox = el(
          'form',
          {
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
            el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Buat Tugas' }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              text: 'Batal',
              onClick: async () => {
                state.convertingId = null;
                await refreshList();
              }
            })
          )
        );
        card.append(convertBox);
      }

      if (state.confirmDeleteId === item.id) {
        card.append(
          el(
            'div',
            { className: 'confirm-bar' },
            el('span', { text: `Hapus "${item.title}" dari Inbox?` }),
            el('div', { className: 'item-actions' },
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Ya, hapus',
                onClick: async () => {
                  await deleteInboxItem(ctx.db, item.id);
                  state.confirmDeleteId = null;
                  showFeedback(feedback, 'Item Inbox dihapus.', 'ok');
                  await refreshList();
                }
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                text: 'Batal',
                onClick: async () => {
                  state.confirmDeleteId = null;
                  await refreshList();
                }
              })
            )
          )
        );
      }

      listWrap.append(card);
    }
  }

  await refreshList();
}

function showFeedback(node, text, kind) {
  node.textContent = text;
  node.className = `feedback ${kind === 'error' ? 'feedback-error' : 'feedback-ok'}`;
}
