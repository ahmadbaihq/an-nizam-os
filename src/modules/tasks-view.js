import { clear, el } from '../core/dom.js';
import { listDomains } from '../core/repositories/domains.js';
import { listProjects } from '../core/repositories/projects.js';
import {
  createTask,
  deleteTask,
  listTasks,
  setTaskStatus,
  updateTask
} from '../core/repositories/tasks.js';
import {
  badge,
  button,
  collapsibleForm,
  confirmBar,
  domainBadge,
  emptyState,
  feedbackNode,
  pageHeader,
  showFeedback
} from '../ui/components.js';

const STATUS_LABELS = {
  inbox: 'Inbox',
  next: 'Berikutnya',
  today: 'Hari ini',
  in_progress: 'Berjalan',
  done: 'Selesai',
  archived: 'Diarsipkan'
};

const PRIORITY_LABELS = {
  high: 'Tinggi',
  normal: 'Normal',
  low: 'Rendah'
};

export async function renderTasksView(container, ctx, params = {}) {
  clear(container);

  const state = {
    statusFilter: params.status || 'active',
    domainFilter: params.domainId || '',
    projectFilter: params.projectId || '',
    editingId: null,
    confirmDeleteId: null
  };

  const feedback = feedbackNode();
  const titleInput = el('input', { id: 'task-title', type: 'text', className: 'input', placeholder: 'Judul tugas baru', maxlength: '160', required: true });
  const domainSelect = el('select', { id: 'task-domain', className: 'input' });
  const projectSelect = el('select', { id: 'task-project', className: 'input' });
  const statusSelect = el('select', { id: 'task-status', className: 'input' },
    Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === 'next' }))
  );
  const prioritySelect = el('select', { id: 'task-priority', className: 'input' },
    Object.entries(PRIORITY_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === 'normal' }))
  );
  const dueInput = el('input', { id: 'task-due', type: 'date', className: 'input' });
  const estInput = el('input', { id: 'task-est', type: 'number', min: '0', step: '5', className: 'input', placeholder: 'Menit' });
  const nextActionInput = el('input', { id: 'task-next', type: 'text', className: 'input', placeholder: 'Langkah kecil pertama (opsional)', maxlength: '240' });
  const blockerInput = el('input', { id: 'task-blocker', type: 'text', className: 'input', placeholder: 'Hambatan jika ada (opsional)', maxlength: '500' });
  const descInput = el('textarea', { id: 'task-desc', className: 'input textarea', rows: '2', placeholder: 'Catatan atau detail (opsional)', maxlength: '2000' });

  const addForm = el('form', {
    className: 'panel',
    onSubmit: async (event) => {
      event.preventDefault();
      if (!ctx.db) return;
      try {
        await createTask(ctx.db, {
          title: titleInput.value,
          description: descInput.value,
          domainId: domainSelect.value || null,
          projectId: projectSelect.value || null,
          status: statusSelect.value,
          priority: prioritySelect.value,
          dueDate: dueInput.value || null,
          estimatedMinutes: estInput.value,
          nextAction: nextActionInput.value,
          blockerNote: blockerInput.value
        });
        titleInput.value = '';
        descInput.value = '';
        dueInput.value = '';
        estInput.value = '';
        nextActionInput.value = '';
        blockerInput.value = '';
        formToggle.setOpen(false);
        showFeedback(feedback, 'Tugas ditambahkan.', 'ok');
        await refreshList();
      } catch (err) {
        showFeedback(feedback, err.message, 'error');
      }
    }
  },
    el('h2', { className: 'panel-title', text: 'Tugas baru' }),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'task-title', className: 'label', text: 'Judul tugas' }), titleInput),
      el('div', { className: 'field' }, el('label', { for: 'task-domain', className: 'label', text: 'Domain' }), domainSelect),
      el('div', { className: 'field' }, el('label', { for: 'task-project', className: 'label', text: 'Proyek' }), projectSelect)
    ),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'task-status', className: 'label', text: 'Status' }), statusSelect),
      el('div', { className: 'field' }, el('label', { for: 'task-priority', className: 'label', text: 'Prioritas' }), prioritySelect),
      el('div', { className: 'field' }, el('label', { for: 'task-due', className: 'label', text: 'Deadline' }), dueInput),
      el('div', { className: 'field' }, el('label', { for: 'task-est', className: 'label', text: 'Estimasi (mnt)' }), estInput)
    ),
    el('div', { className: 'field-row mt-sm' },
      el('div', { className: 'field' }, el('label', { for: 'task-next', className: 'label', text: 'Langkah berikutnya' }), nextActionInput),
      el('div', { className: 'field' }, el('label', { for: 'task-blocker', className: 'label', text: 'Hambatan' }), blockerInput)
    ),
    el('div', { className: 'field mt-sm' }, el('label', { for: 'task-desc', className: 'label', text: 'Deskripsi' }), descInput),
    el('div', { className: 'form-actions' },
      button({ label: 'Simpan Tugas', variant: 'primary', type: 'submit', disabled: !ctx.db }),
      button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
    )
  );

  const formToggle = collapsibleForm({
    triggerLabel: 'Tambah Tugas',
    bodyNode: addForm,
    disabled: !ctx.db
  });

  const header = pageHeader({
    eyebrow: 'Tindak Lanjut',
    title: 'Tugas',
    description: 'Hal yang perlu diselesaikan. Isi kolom seperlunya saja.',
    actions: [formToggle.toggleBtn]
  });

  const filterBar = el('div', { className: 'filter-bar', role: 'group', 'aria-label': 'Filter status tugas' });
  const filterBtns = new Map();
  for (const [key, label] of [
    ['active', 'Aktif'],
    ['today', 'Hari ini'],
    ['next', 'Berikutnya'],
    ['in_progress', 'Berjalan'],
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

  const domainFilterSel = el('select', {
    className: 'input input-compact',
    'aria-label': 'Filter domain',
    onChange: async (e) => { state.domainFilter = e.target.value; await refreshList(); }
  });
  const projectFilterSel = el('select', {
    className: 'input input-compact',
    'aria-label': 'Filter proyek',
    onChange: async (e) => { state.projectFilter = e.target.value; await refreshList(); }
  });

  const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar tugas' });
  container.append(
    header,
    el('div', { className: 'collapsible-wrap' }, formToggle.bodyWrap),
    filterBar,
    el('div', { className: 'filter-bar mt-sm' }, domainFilterSel, projectFilterSel, feedback),
    listWrap
  );

  if (!ctx.db) {
    listWrap.append(emptyState({
      iconName: 'tasks',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola tugas.'
    }));
    return;
  }

  function populateOptions(selectEl, items, emptyLabel, selectedId = '', labelKey = 'name') {
    clear(selectEl);
    selectEl.append(el('option', { value: '', text: emptyLabel }));
    for (const item of items) {
      selectEl.append(el('option', { value: item.id, text: item[labelKey], selected: item.id === selectedId }));
    }
  }

  async function refreshList() {
    const [domains, projects, tasks] = await Promise.all([
      listDomains(ctx.db, { includeHidden: false }),
      listProjects(ctx.db, { status: 'all' }),
      listTasks(ctx.db, {
        status: state.statusFilter,
        domainId: state.domainFilter,
        projectId: state.projectFilter
      })
    ]);

    populateOptions(domainSelect, domains, 'Tanpa domain', domainSelect.value, 'name');
    populateOptions(projectSelect, projects.filter((p) => p.status !== 'archived'), 'Tanpa proyek', state.projectFilter || projectSelect.value, 'title');
    populateOptions(domainFilterSel, domains, 'Semua domain', state.domainFilter, 'name');
    populateOptions(projectFilterSel, projects, 'Semua proyek', state.projectFilter, 'title');

    clear(listWrap);
    if (!tasks.length) {
      listWrap.append(emptyState({
        iconName: 'tasks',
        title: 'Belum ada tugas pada filter ini',
        description: 'Gunakan tombol Tambah Tugas atau pindahkan item dari Inbox.',
        actionLabel: 'Tambah Tugas',
        onAction: () => formToggle.setOpen(true)
      }));
      return;
    }

    for (const task of tasks) {
      if (state.editingId === task.id) {
        const eTitle = el('input', { type: 'text', className: 'input', value: task.title, maxlength: '160', required: true });
        const eDomain = el('select', { className: 'input' });
        populateOptions(eDomain, domains, 'Tanpa domain', task.domain_id || '', 'name');
        const eProject = el('select', { className: 'input' });
        populateOptions(eProject, projects, 'Tanpa proyek', task.project_id || '', 'title');
        const eStatus = el('select', { className: 'input' },
          Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === task.status }))
        );
        const ePriority = el('select', { className: 'input' },
          Object.entries(PRIORITY_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === task.priority }))
        );
        const eDue = el('input', { type: 'date', className: 'input', value: task.due_date ?? '' });
        const eEst = el('input', { type: 'number', min: '0', className: 'input', value: task.estimated_minutes ?? '' });
        const eNext = el('input', { type: 'text', className: 'input', value: task.next_action ?? '', placeholder: 'Langkah berikutnya' });
        const eBlocker = el('input', { type: 'text', className: 'input', value: task.blocker_note ?? '', placeholder: 'Hambatan' });
        const eDesc = el('textarea', { className: 'input textarea', rows: '2', maxlength: '2000' });
        eDesc.value = task.description ?? '';

        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateTask(ctx.db, task.id, {
                  title: eTitle.value,
                  description: eDesc.value,
                  domainId: eDomain.value || null,
                  projectId: eProject.value || null,
                  status: eStatus.value,
                  priority: ePriority.value,
                  dueDate: eDue.value || null,
                  estimatedMinutes: eEst.value,
                  nextAction: eNext.value,
                  blockerNote: eBlocker.value
                });
                state.editingId = null;
                showFeedback(feedback, 'Tugas diperbarui.', 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(feedback, err.message, 'error');
              }
            }
          },
            el('div', { className: 'field-row' }, eTitle, eDomain, eProject),
            el('div', { className: 'field-row' }, eStatus, ePriority, eDue, eEst),
            el('div', { className: 'field-row' }, eNext, eBlocker),
            eDesc,
            el('div', { className: 'item-actions' },
              button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
              button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshList(); } })
            )
          )
        );
        continue;
      }

      const quickStatus = el('select', {
        className: 'input input-compact',
        'aria-label': `Status tugas ${task.title}`,
        onChange: async (e) => {
          await setTaskStatus(ctx.db, task.id, e.target.value);
          await refreshList();
        }
      }, Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === task.status })));

      const card = el('article', { className: `item-card ${task.status === 'done' || task.status === 'archived' ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: task.title }),
            badge(STATUS_LABELS[task.status] || task.status, task.status === 'done' ? 'ok' : task.status === 'today' ? 'gold' : 'neutral'),
            task.priority === 'high' ? badge('Tinggi', 'gold') : null,
            domainBadge(task.domain_name),
            task.project_title ? badge(task.project_title) : null,
            task.due_date ? badge(task.due_date) : null,
            task.estimated_minutes !== null && task.estimated_minutes !== undefined ? badge(`${task.estimated_minutes} mnt`) : null
          ),
          task.description ? el('p', { className: 'item-desc', text: task.description }) : null,
          task.next_action ? el('p', { className: 'item-meta', text: `Langkah berikutnya: ${task.next_action}` }) : null,
          task.blocker_note ? el('p', { className: 'item-meta', text: `Hambatan: ${task.blocker_note}` }) : null
        ),
        el('div', { className: 'item-actions' },
          button({
            label: task.status === 'done' ? 'Buka lagi' : 'Selesai',
            iconName: task.status === 'done' ? '' : 'check',
            variant: task.status === 'done' ? 'secondary' : 'primary',
            size: 'sm',
            onClick: async () => {
              await setTaskStatus(ctx.db, task.id, task.status === 'done' ? 'next' : 'done');
              await refreshList();
            }
          }),
          quickStatus,
          button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${task.title}`, onClick: async () => { state.editingId = task.id; state.confirmDeleteId = null; await refreshList(); } }),
          button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${task.title}`, onClick: async () => { state.confirmDeleteId = task.id; state.editingId = null; await refreshList(); } })
        )
      );

      if (state.confirmDeleteId === task.id) {
        card.append(confirmBar({
          message: `Hapus tugas "${task.title}"?`,
          onConfirm: async () => {
            await deleteTask(ctx.db, task.id);
            state.confirmDeleteId = null;
            showFeedback(feedback, 'Tugas dihapus.', 'ok');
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
