import { clear, el } from '../core/dom.js';
import {
  createDomain,
  deleteDomain,
  getDomainUsageCount,
  listDomains,
  moveDomain,
  setDomainActive,
  updateDomain
} from '../core/repositories/domains.js';

export async function renderDomainsView(container, ctx) {
  clear(container);

  const state = {
    editingId: null,
    confirmDeleteId: null,
    usageSummary: null
  };

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'BIDANG KEHIDUPAN' }),
    el('h1', { text: 'Domain' }),
    el('p', {
      className: 'muted',
      text: 'Enam kategori awal bisa kamu ubah nama, sembunyikan, urutkan, tambah baru, atau hapus sesuai kebutuhan.'
    })
  );

  const formMsg = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const nameInput = el('input', {
    id: 'domain-name',
    type: 'text',
    className: 'input',
    placeholder: 'Nama domain baru (mis. Keluarga, Karya)',
    maxlength: '60',
    required: true
  });
  const descInput = el('input', {
    id: 'domain-desc',
    type: 'text',
    className: 'input',
    placeholder: 'Deskripsi singkat (opsional)',
    maxlength: '200'
  });

  const addForm = el(
    'form',
    {
      className: 'panel form-card',
      onSubmit: async (event) => {
        event.preventDefault();
        if (!ctx.db) return;
        try {
          await createDomain(ctx.db, {
            name: nameInput.value,
            description: descInput.value
          });
          nameInput.value = '';
          descInput.value = '';
          showFeedback(formMsg, 'Domain berhasil ditambahkan.', 'ok');
          await refreshList();
        } catch (err) {
          showFeedback(formMsg, err.message, 'error');
        }
      }
    },
    el('h2', { className: 'panel-title', text: 'Tambah domain' }),
    el(
      'div',
      { className: 'field-row' },
      el('div', { className: 'field' },
        el('label', { for: 'domain-name', className: 'label', text: 'Nama' }),
        nameInput
      ),
      el('div', { className: 'field' },
        el('label', { for: 'domain-desc', className: 'label', text: 'Deskripsi' }),
        descInput
      )
    ),
    el(
      'div',
      { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Tambah Domain', disabled: !ctx.db }),
      formMsg
    )
  );

  const listWrap = el('section', { className: 'list-stack mt-lg', 'aria-label': 'Daftar domain' });
  container.append(header, addForm, listWrap);

  if (!ctx.db) {
    listWrap.append(
      el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola domain.' })
    );
    return;
  }

  async function refreshList() {
    clear(listWrap);
    const rows = await listDomains(ctx.db, { includeHidden: true });

    if (!rows.length) {
      listWrap.append(
        el('div', { className: 'empty-state', text: 'Belum ada domain. Tambahkan domain pertama kamu di atas.' })
      );
      return;
    }

    rows.forEach((domain, idx) => {
      const isEditing = state.editingId === domain.id;
      const isConfirming = state.confirmDeleteId === domain.id;

      if (isEditing) {
        const editName = el('input', {
          type: 'text',
          className: 'input',
          value: domain.name,
          maxlength: '60',
          'aria-label': 'Edit nama domain',
          required: true
        });
        const editDesc = el('input', {
          type: 'text',
          className: 'input',
          value: domain.description ?? '',
          placeholder: 'Deskripsi (opsional)',
          maxlength: '200',
          'aria-label': 'Edit deskripsi domain'
        });
        const editForm = el(
          'form',
          {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateDomain(ctx.db, domain.id, {
                  name: editName.value,
                  description: editDesc.value
                });
                state.editingId = null;
                showFeedback(formMsg, 'Perubahan domain disimpan.', 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(formMsg, err.message, 'error');
              }
            }
          },
          el('div', { className: 'field-row' }, editName, editDesc),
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
        return;
      }

      const card = el(
        'article',
        { className: `item-card ${domain.is_active ? '' : 'is-hidden'}` },
        el(
          'div',
          { className: 'item-main' },
          el(
            'div',
            { className: 'item-title-row' },
            el('span', { className: 'order-badge', text: String(idx + 1) }),
            el('h3', { className: 'item-title', text: domain.name }),
            !domain.is_active ? el('span', { className: 'pill', text: 'Tersembunyi' }) : null
          ),
          domain.description ? el('p', { className: 'item-desc', text: domain.description }) : null
        ),
        el(
          'div',
          { className: 'item-actions' },
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: '↑',
            'aria-label': `Geser ${domain.name} ke atas`,
            disabled: idx === 0,
            onClick: async () => {
              await moveDomain(ctx.db, domain.id, 'up');
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: '↓',
            'aria-label': `Geser ${domain.name} ke bawah`,
            disabled: idx === rows.length - 1,
            onClick: async () => {
              await moveDomain(ctx.db, domain.id, 'down');
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: 'Ubah',
            onClick: async () => {
              state.editingId = domain.id;
              state.confirmDeleteId = null;
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: domain.is_active ? 'Sembunyikan' : 'Tampilkan',
            onClick: async () => {
              await setDomainActive(ctx.db, domain.id, !domain.is_active);
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger-ghost btn-sm',
            text: 'Hapus',
            onClick: async () => {
              state.confirmDeleteId = domain.id;
              state.editingId = null;
              state.usageSummary = await getDomainUsageCount(ctx.db, domain.id);
              await refreshList();
            }
          })
        )
      );

      if (isConfirming) {
        const u = state.usageSummary || { tasks: 0, projects: 0, templates: 0, schedules: 0, logs: 0 };
        const linked = u.tasks + u.projects + u.templates + u.schedules + u.logs;
        const note = linked > 0
          ? `${linked} catatan terkait akan tetap disimpan tanpa domain.`
          : 'Tidak ada catatan terkait.';
        card.append(
          el(
            'div',
            { className: 'confirm-bar' },
            el('span', { text: `Hapus "${domain.name}"? ${note}` }),
            el(
              'div',
              { className: 'item-actions' },
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Ya, hapus',
                onClick: async () => {
                  await deleteDomain(ctx.db, domain.id);
                  state.confirmDeleteId = null;
                  state.usageSummary = null;
                  showFeedback(formMsg, `Domain "${domain.name}" dihapus.`, 'ok');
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
    });
  }

  await refreshList();
}

function showFeedback(node, text, kind) {
  node.textContent = text;
  node.className = `feedback ${kind === 'error' ? 'feedback-error' : 'feedback-ok'}`;
}
