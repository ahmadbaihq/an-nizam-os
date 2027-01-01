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
import {
  badge,
  button,
  collapsibleForm,
  confirmBar,
  domainDot,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback
} from '../ui/components.js';

export async function renderDomainsView(container, ctx) {
  clear(container);

  const state = { editingId: null, confirmDeleteId: null, usageSummary: null };

  const feedback = feedbackNode();
  const nameInput = el('input', { id: 'domain-name', type: 'text', className: 'input', placeholder: 'Nama domain baru (mis. Keluarga, Karya)', maxlength: '60', required: true });
  const descInput = el('input', { id: 'domain-desc', type: 'text', className: 'input', placeholder: 'Deskripsi singkat (opsional)', maxlength: '200' });

  const addForm = el('form', {
    className: 'panel',
    onSubmit: async (event) => {
      event.preventDefault();
      if (!ctx.db) return;
      try {
        await createDomain(ctx.db, { name: nameInput.value, description: descInput.value });
        nameInput.value = ''; descInput.value = '';
        formToggle.setOpen(false);
        showFeedback(feedback, 'Domain berhasil ditambahkan.', 'ok');
        await refreshList();
      } catch (err) { showFeedback(feedback, err.message, 'error'); }
    }
  },
    el('h2', { className: 'panel-title', text: 'Domain baru' }),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'domain-name', className: 'label', text: 'Nama' }), nameInput),
      el('div', { className: 'field' }, el('label', { for: 'domain-desc', className: 'label', text: 'Deskripsi' }), descInput)
    ),
    el('div', { className: 'form-actions' },
      button({ label: 'Tambah Domain', variant: 'primary', type: 'submit', disabled: !ctx.db }),
      button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
    )
  );

  const formToggle = collapsibleForm({ triggerLabel: 'Tambah Domain', bodyNode: addForm, disabled: !ctx.db });
  const header = pageHeader({
    eyebrow: 'Bidang Kehidupan',
    title: 'Domain',
    description: 'Enam kategori awal bisa diubah nama, disembunyikan, diurutkan, ditambah, atau dihapus sesuai kebutuhan.',
    actions: [formToggle.toggleBtn]
  });

  const listWrap = el('section', { className: 'list-stack', 'aria-label': 'Daftar domain' });
  container.append(
    header,
    el('div', { className: 'collapsible-wrap' }, formToggle.bodyWrap),
    feedback,
    listWrap
  );

  if (!ctx.db) {
    listWrap.append(emptyState({ iconName: 'domains', title: 'Database lokal belum aktif', description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola domain.' }));
    return;
  }

  async function refreshList() {
    clear(listWrap);
    const rows = await listDomains(ctx.db, { includeHidden: true });
    if (!rows.length) {
      listWrap.append(emptyState({ iconName: 'domains', title: 'Belum ada domain', actionLabel: 'Tambah Domain', onAction: () => formToggle.setOpen(true) }));
      return;
    }

    rows.forEach((domain, idx) => {
      if (state.editingId === domain.id) {
        const editName = el('input', { type: 'text', className: 'input', value: domain.name, maxlength: '60', 'aria-label': 'Edit nama domain', required: true });
        const editDesc = el('input', { type: 'text', className: 'input', value: domain.description ?? '', placeholder: 'Deskripsi (opsional)', maxlength: '200', 'aria-label': 'Edit deskripsi domain' });
        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateDomain(ctx.db, domain.id, { name: editName.value, description: editDesc.value });
                state.editingId = null;
                showFeedback(feedback, 'Perubahan domain disimpan.', 'ok');
                await refreshList();
              } catch (err) { showFeedback(feedback, err.message, 'error'); }
            }
          },
            el('div', { className: 'field-row' }, editName, editDesc),
            el('div', { className: 'item-actions' },
              button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshList(); } })
            )
          )
        );
        return;
      }

      const card = el('article', { className: `item-card ${domain.is_active ? '' : 'is-hidden'}` },
        el('div', { className: 'dashboard-row' },
          el('div', { className: 'item-main' },
            el('div', { className: 'item-title-row' },
              el('span', { className: 'order-badge', text: String(idx + 1) }),
              domainDot(domain.slug || domain.name),
              el('h3', { className: 'item-title', text: domain.name }),
              !domain.is_active ? badge('Tersembunyi') : null
            ),
            domain.description ? el('p', { className: 'item-desc', text: domain.description }) : null
          ),
          el('div', { className: 'item-actions' },
            button({ iconName: 'arrowUp', variant: 'ghost', size: 'sm', ariaLabel: `Geser ${domain.name} ke atas`, disabled: idx === 0, onClick: async () => { await moveDomain(ctx.db, domain.id, 'up'); await refreshList(); } }),
            button({ iconName: 'arrowDown', variant: 'ghost', size: 'sm', ariaLabel: `Geser ${domain.name} ke bawah`, disabled: idx === rows.length - 1, onClick: async () => { await moveDomain(ctx.db, domain.id, 'down'); await refreshList(); } }),
            button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${domain.name}`, onClick: async () => { state.editingId = domain.id; state.confirmDeleteId = null; await refreshList(); } }),
            button({ label: domain.is_active ? 'Sembunyikan' : 'Tampilkan', variant: 'secondary', size: 'sm', onClick: async () => { await setDomainActive(ctx.db, domain.id, !domain.is_active); await refreshList(); } }),
            button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${domain.name}`, onClick: async () => { state.confirmDeleteId = domain.id; state.editingId = null; state.usageSummary = await getDomainUsageCount(ctx.db, domain.id); await refreshList(); } })
          )
        )
      );

      if (state.confirmDeleteId === domain.id) {
        const u = state.usageSummary || { tasks: 0, projects: 0, templates: 0, schedules: 0, logs: 0 };
        const linked = u.tasks + u.projects + u.templates + u.schedules + u.logs;
        const note = linked > 0 ? `${linked} catatan terkait tetap disimpan tanpa domain.` : 'Tidak ada catatan terkait.';
        card.append(confirmBar({
          message: `Hapus "${domain.name}"? ${note}`,
          onConfirm: async () => { await deleteDomain(ctx.db, domain.id); state.confirmDeleteId = null; state.usageSummary = null; showFeedback(feedback, `Domain "${domain.name}" dihapus.`, 'ok'); await refreshList(); },
          onCancel: async () => { state.confirmDeleteId = null; await refreshList(); }
        }));
      }

      listWrap.append(card);
    });
  }

  await refreshList();
}
