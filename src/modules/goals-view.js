import { clear, el } from '../core/dom.js';
import { listDomains } from '../core/repositories/domains.js';
import {
  createGoal,
  deleteGoal,
  listGoals,
  setGoalStatus,
  updateGoal
} from '../core/repositories/goals.js';
import {
  badge,
  button,
  collapsibleForm,
  confirmBar,
  domainBadge,
  emptyState,
  feedbackNode,
  pageHeader,
  progressBar,
  showFeedback
} from '../ui/components.js';

const STATUS_LABELS = {
  active: 'Aktif',
  paused: 'Dijeda',
  achieved: 'Tercapai',
  archived: 'Diarsipkan'
};

export async function renderGoalsView(container, ctx) {
  clear(container);

  const state = {
    statusFilter: 'active',
    editingId: null,
    confirmDeleteId: null
  };

  const feedback = feedbackNode();
  const titleInput = el('input', { id: 'goal-title', type: 'text', className: 'input', placeholder: 'Mis. Membangun portofolio software', maxlength: '160', required: true });
  const domainSelect = el('select', { id: 'goal-domain', className: 'input' });
  const timeframeInput = el('input', { id: 'goal-timeframe', type: 'text', className: 'input', placeholder: 'Mis. 2027 / Semester 1', maxlength: '80' });
  const targetDateInput = el('input', { id: 'goal-date', type: 'date', className: 'input' });
  const descInput = el('textarea', { id: 'goal-desc', className: 'input textarea', rows: '2', placeholder: 'Alasan atau gambaran hasil (opsional)', maxlength: '2000' });

  const addForm = el('form', {
    className: 'panel',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!ctx.db) return;
      try {
        await createGoal(ctx.db, {
          title: titleInput.value,
          domainId: domainSelect.value || null,
          timeframe: timeframeInput.value,
          targetDate: targetDateInput.value || null,
          description: descInput.value
        });
        titleInput.value = ''; timeframeInput.value = ''; targetDateInput.value = ''; descInput.value = '';
        state.statusFilter = 'active';
        updateFilterButtons();
        formToggle.setOpen(false);
        showFeedback(feedback, 'Target ditambahkan.', 'ok');
        await refreshList();
      } catch (err) { showFeedback(feedback, err.message, 'error'); }
    }
  },
    el('h2', { className: 'panel-title', text: 'Target baru' }),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'goal-title', className: 'label', text: 'Judul target' }), titleInput),
      el('div', { className: 'field' }, el('label', { for: 'goal-domain', className: 'label', text: 'Domain' }), domainSelect),
      el('div', { className: 'field' }, el('label', { for: 'goal-timeframe', className: 'label', text: 'Rentang waktu' }), timeframeInput),
      el('div', { className: 'field' }, el('label', { for: 'goal-date', className: 'label', text: 'Tanggal sasaran' }), targetDateInput)
    ),
    el('div', { className: 'field mt-sm' }, el('label', { for: 'goal-desc', className: 'label', text: 'Deskripsi' }), descInput),
    el('div', { className: 'form-actions' },
      button({ label: 'Simpan Target', variant: 'primary', type: 'submit', disabled: !ctx.db }),
      button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
    )
  );

  const formToggle = collapsibleForm({ triggerLabel: 'Tambah Target', bodyNode: addForm, disabled: !ctx.db });
  const header = pageHeader({
    eyebrow: 'Arah Jangka Panjang',
    title: 'Target',
    description: 'Hubungkan Tujuan → Proyek → Tugas agar arah jangka panjang tetap nyata.',
    actions: [formToggle.toggleBtn]
  });

  const filterBar = el('div', { className: 'filter-bar', role: 'group', 'aria-label': 'Filter status target' });
  const filterBtns = new Map();
  for (const [key, label] of [
    ['active', 'Aktif'],
    ['paused', 'Dijeda'],
    ['achieved', 'Tercapai'],
    ['archived', 'Diarsipkan'],
    ['all', 'Semua']
  ]) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: label,
      onClick: async () => { state.statusFilter = key; state.editingId = null; state.confirmDeleteId = null; updateFilterButtons(); await refreshList(); }
    });
    filterBtns.set(key, btn);
    filterBar.append(btn);
  }
  function updateFilterButtons() {
    for (const [key, btn] of filterBtns.entries()) {
      const active = state.statusFilter === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }
  updateFilterButtons();

  const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar target' });
  container.append(
    header,
    el('div', { className: 'collapsible-wrap' }, formToggle.bodyWrap),
    el('div', { className: 'filter-bar' }, filterBar, feedback),
    listWrap
  );

  if (!ctx.db) {
    listWrap.append(emptyState({ iconName: 'goals', title: 'Database lokal belum aktif', description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola target.' }));
    return;
  }

  function fillDomains(sel, domains, selected = '') {
    clear(sel);
    sel.append(el('option', { value: '', text: 'Tanpa domain' }));
    for (const d of domains) sel.append(el('option', { value: d.id, text: d.name, selected: d.id === selected }));
  }

  async function refreshList() {
    const [domains, goals] = await Promise.all([
      listDomains(ctx.db, { includeHidden: false }),
      listGoals(ctx.db, { status: state.statusFilter })
    ]);
    fillDomains(domainSelect, domains, domainSelect.value);

    clear(listWrap);
    if (!goals.length) {
      listWrap.append(emptyState({
        iconName: 'goals',
        title: 'Belum ada target pada filter ini',
        description: 'Tambahkan arah jangka panjang yang ingin kamu bangun.',
        actionLabel: 'Tambah Target',
        onAction: () => formToggle.setOpen(true)
      }));
      return;
    }

    for (const g of goals) {
      if (state.editingId === g.id) {
        const eTitle = el('input', { type: 'text', className: 'input', value: g.title, required: true });
        const eDomain = el('select', { className: 'input' });
        fillDomains(eDomain, domains, g.domain_id || '');
        const eTime = el('input', { type: 'text', className: 'input', value: g.timeframe ?? '', placeholder: 'Rentang waktu' });
        const eDate = el('input', { type: 'date', className: 'input', value: g.target_date ?? '' });
        const eStatus = el('select', { className: 'input' }, Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === g.status })));
        const eDesc = el('textarea', { className: 'input textarea', rows: '2' });
        eDesc.value = g.description ?? '';

        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateGoal(ctx.db, g.id, {
                  title: eTitle.value, domainId: eDomain.value || null, timeframe: eTime.value,
                  targetDate: eDate.value || null, status: eStatus.value, description: eDesc.value
                });
                state.editingId = null;
                showFeedback(feedback, 'Target diperbarui.', 'ok');
                await refreshList();
              } catch (err) { showFeedback(feedback, err.message, 'error'); }
            }
          },
            el('div', { className: 'field-row' }, eTitle, eDomain, eTime, eDate, eStatus),
            eDesc,
            el('div', { className: 'item-actions' },
              button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshList(); } })
            )
          )
        );
        continue;
      }

      const statusSel = el('select', {
        className: 'input input-compact',
        'aria-label': `Status target ${g.title}`,
        onChange: async (e) => { await setGoalStatus(ctx.db, g.id, e.target.value); await refreshList(); }
      }, Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === g.status })));

      const card = el('article', { className: `item-card ${g.status === 'achieved' || g.status === 'archived' ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: g.title }),
            badge(STATUS_LABELS[g.status] || g.status, g.status === 'achieved' ? 'ok' : g.status === 'active' ? 'gold' : 'neutral'),
            domainBadge(g.domain_name),
            g.timeframe ? badge(g.timeframe) : null,
            g.target_date ? badge(`Sasaran ${g.target_date}`) : null
          ),
          g.description ? el('p', { className: 'item-desc', text: g.description }) : null,
          g.task_total > 0
            ? progressBar({ value: g.task_done, max: g.task_total, tone: 'gold', label: `${g.project_count} proyek · ${g.task_done}/${g.task_total} tugas selesai` })
            : el('p', { className: 'item-meta', text: `Terhubung: ${g.project_count} proyek` })
        ),
        el('div', { className: 'item-actions' },
          button({ label: 'Lihat Proyek', iconName: 'projects', variant: 'primary', size: 'sm', onClick: () => ctx.navigate('projects', { goalId: g.id }) }),
          statusSel,
          button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${g.title}`, onClick: async () => { state.editingId = g.id; state.confirmDeleteId = null; await refreshList(); } }),
          button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${g.title}`, onClick: async () => { state.confirmDeleteId = g.id; state.editingId = null; await refreshList(); } })
        )
      );

      if (state.confirmDeleteId === g.id) {
        card.append(confirmBar({
          message: `Hapus target "${g.title}"? Proyek terhubung tetap tersimpan.`,
          onConfirm: async () => { await deleteGoal(ctx.db, g.id); state.confirmDeleteId = null; showFeedback(feedback, 'Target dihapus.', 'ok'); await refreshList(); },
          onCancel: async () => { state.confirmDeleteId = null; await refreshList(); }
        }));
      }
      listWrap.append(card);
    }
  }

  await refreshList();
}
