import { clear, el } from '../core/dom.js';
import { listDomains } from '../core/repositories/domains.js';
import { listGoals } from '../core/repositories/goals.js';
import {
  createProject,
  deleteProject,
  getProjectTaskCount,
  listProjects,
  setProjectStatus,
  updateProject
} from '../core/repositories/projects.js';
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
  done: 'Selesai',
  archived: 'Diarsipkan'
};

export async function renderProjectsView(container, ctx, params = {}) {
  clear(container);

  const state = {
    statusFilter: 'active',
    goalFilter: params.goalId || '',
    editingId: null,
    confirmDeleteId: null,
    deleteTaskCount: 0
  };

  const feedback = feedbackNode();
  const titleInput = el('input', { id: 'prj-title', type: 'text', className: 'input', placeholder: 'Nama proyek baru', maxlength: '140', required: true });
  const descInput = el('textarea', { id: 'prj-desc', className: 'input textarea', rows: '2', placeholder: 'Tujuan singkat (opsional)', maxlength: '2000' });
  const domainSelect = el('select', { id: 'prj-domain', className: 'input' });
  const goalSelect = el('select', { id: 'prj-goal', className: 'input' });
  const deadlineInput = el('input', { id: 'prj-deadline', type: 'date', className: 'input' });

  const addForm = el('form', {
    className: 'panel',
    onSubmit: async (event) => {
      event.preventDefault();
      if (!ctx.db) return;
      try {
        await createProject(ctx.db, {
          title: titleInput.value,
          description: descInput.value,
          domainId: domainSelect.value || null,
          goalId: goalSelect.value || null,
          deadline: deadlineInput.value || null
        });
        titleInput.value = '';
        descInput.value = '';
        deadlineInput.value = '';
        state.statusFilter = 'active';
        updateFilterButtons();
        formToggle.setOpen(false);
        showFeedback(feedback, 'Proyek berhasil dibuat.', 'ok');
        await refreshList();
      } catch (err) {
        showFeedback(feedback, err.message, 'error');
      }
    }
  },
    el('h2', { className: 'panel-title', text: 'Proyek baru' }),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'prj-title', className: 'label', text: 'Judul proyek' }), titleInput),
      el('div', { className: 'field' }, el('label', { for: 'prj-domain', className: 'label', text: 'Domain' }), domainSelect),
      el('div', { className: 'field' }, el('label', { for: 'prj-goal', className: 'label', text: 'Target (opsional)' }), goalSelect),
      el('div', { className: 'field' }, el('label', { for: 'prj-deadline', className: 'label', text: 'Deadline' }), deadlineInput)
    ),
    el('div', { className: 'field mt-sm' }, el('label', { for: 'prj-desc', className: 'label', text: 'Deskripsi' }), descInput),
    el('div', { className: 'form-actions' },
      button({ label: 'Simpan Proyek', variant: 'primary', type: 'submit', disabled: !ctx.db }),
      button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
    )
  );

  const formToggle = collapsibleForm({
    triggerLabel: 'Buat Proyek',
    bodyNode: addForm,
    disabled: !ctx.db
  });

  const header = pageHeader({
    eyebrow: 'Tujuan Bersama',
    title: 'Proyek',
    description: 'Kumpulkan tugas-tugas yang punya tujuan sama agar progres tetap terlihat.',
    actions: [formToggle.toggleBtn]
  });

  const filterBar = el('div', { className: 'filter-bar', role: 'group', 'aria-label': 'Filter status proyek' });
  const filterBtns = new Map();
  for (const [key, label] of [
    ['active', 'Aktif'],
    ['paused', 'Dijeda'],
    ['done', 'Selesai'],
    ['archived', 'Diarsipkan'],
    ['all', 'Semua']
  ]) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: label,
      onClick: async () => {
        state.statusFilter = key;
        state.editingId = null;
        state.confirmDeleteId = null;
        updateFilterButtons();
        await refreshList();
      }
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

  const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar proyek' });
  container.append(
    header,
    el('div', { className: 'collapsible-wrap' }, formToggle.bodyWrap),
    el('div', { className: 'filter-bar' }, filterBar, feedback),
    listWrap
  );

  if (!ctx.db) {
    listWrap.append(emptyState({
      iconName: 'projects',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola proyek.'
    }));
    return;
  }

  function populateSelect(selectEl, items, emptyLabel, selectedId = '', labelKey = 'name') {
    clear(selectEl);
    selectEl.append(el('option', { value: '', text: emptyLabel }));
    for (const item of items) {
      selectEl.append(el('option', { value: item.id, text: item[labelKey], selected: item.id === selectedId }));
    }
  }

  async function refreshList() {
    const [domains, goals, projects] = await Promise.all([
      listDomains(ctx.db, { includeHidden: false }),
      listGoals(ctx.db, { status: 'all' }),
      listProjects(ctx.db, { status: state.statusFilter, goalId: state.goalFilter })
    ]);
    populateSelect(domainSelect, domains, 'Tanpa domain', domainSelect.value, 'name');
    populateSelect(goalSelect, goals.filter((g) => g.status !== 'archived'), 'Tanpa target', state.goalFilter || goalSelect.value, 'title');

    clear(listWrap);
    if (!projects.length) {
      listWrap.append(emptyState({
        iconName: 'projects',
        title: 'Belum ada proyek pada filter ini',
        description: 'Buat proyek untuk mengelompokkan tugas-tugasmu.',
        actionLabel: 'Buat Proyek',
        onAction: () => formToggle.setOpen(true)
      }));
      return;
    }

    for (const prj of projects) {
      if (state.editingId === prj.id) {
        const eTitle = el('input', { type: 'text', className: 'input', value: prj.title, maxlength: '140', required: true });
        const eDesc = el('textarea', { className: 'input textarea', rows: '2', maxlength: '2000' });
        eDesc.value = prj.description ?? '';
        const eDomain = el('select', { className: 'input' });
        populateSelect(eDomain, domains, 'Tanpa domain', prj.domain_id || '', 'name');
        const eGoal = el('select', { className: 'input' });
        populateSelect(eGoal, goals, 'Tanpa target', prj.goal_id || '', 'title');
        const eDeadline = el('input', { type: 'date', className: 'input', value: prj.deadline ?? '' });
        const eStatus = el('select', { className: 'input' },
          Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === prj.status }))
        );

        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateProject(ctx.db, prj.id, {
                  title: eTitle.value,
                  description: eDesc.value,
                  domainId: eDomain.value || null,
                  goalId: eGoal.value || null,
                  deadline: eDeadline.value || null,
                  status: eStatus.value
                });
                state.editingId = null;
                showFeedback(feedback, 'Proyek diperbarui.', 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(feedback, err.message, 'error');
              }
            }
          },
            el('div', { className: 'field-row' }, eTitle, eDomain, eGoal, eDeadline, eStatus),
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
        'aria-label': `Status proyek ${prj.title}`,
        onChange: async (e) => { await setProjectStatus(ctx.db, prj.id, e.target.value); await refreshList(); }
      }, Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === prj.status })));

      const card = el('article', { className: `item-card ${prj.status === 'done' || prj.status === 'archived' ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: prj.title }),
            badge(STATUS_LABELS[prj.status] || prj.status, prj.status === 'done' ? 'ok' : prj.status === 'active' ? 'gold' : 'neutral'),
            domainBadge(prj.domain_name),
            prj.goal_title ? badge(`Target: ${prj.goal_title}`) : null,
            prj.deadline ? badge(prj.deadline) : null
          ),
          prj.description ? el('p', { className: 'item-desc', text: prj.description }) : null,
          prj.total_tasks > 0
            ? progressBar({ value: prj.done_tasks, max: prj.total_tasks, label: `${prj.done_tasks}/${prj.total_tasks} tugas selesai` })
            : el('p', { className: 'item-meta', text: 'Belum ada tugas terkait.' })
        ),
        el('div', { className: 'item-actions' },
          button({ label: 'Lihat Tugas', iconName: 'tasks', variant: 'primary', size: 'sm', onClick: () => ctx.navigate('tasks', { projectId: prj.id }) }),
          statusSel,
          button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${prj.title}`, onClick: async () => { state.editingId = prj.id; state.confirmDeleteId = null; await refreshList(); } }),
          button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${prj.title}`, onClick: async () => { state.confirmDeleteId = prj.id; state.editingId = null; state.deleteTaskCount = await getProjectTaskCount(ctx.db, prj.id); await refreshList(); } })
        )
      );

      if (state.confirmDeleteId === prj.id) {
        const linkedMsg = state.deleteTaskCount > 0
          ? `${state.deleteTaskCount} tugas terkait tetap disimpan tanpa proyek.`
          : 'Tidak ada tugas terkait.';
        card.append(confirmBar({
          message: `Hapus proyek "${prj.title}"? ${linkedMsg}`,
          onConfirm: async () => {
            await deleteProject(ctx.db, prj.id);
            state.confirmDeleteId = null;
            showFeedback(feedback, 'Proyek dihapus.', 'ok');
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
