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

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'TUJUAN BERSAMA' }),
    el('h1', { text: 'Proyek' }),
    el('p', {
      className: 'muted',
      text: 'Kumpulkan tugas-tugas yang punya tujuan sama agar perkembangan tetap terlihat.'
    })
  );

  const feedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const titleInput = el('input', {
    id: 'prj-title',
    type: 'text',
    className: 'input',
    placeholder: 'Nama proyek baru',
    maxlength: '140',
    required: true
  });
  const descInput = el('textarea', {
    id: 'prj-desc',
    className: 'input textarea',
    rows: '2',
    placeholder: 'Deskripsi atau tujuan singkat (opsional)',
    maxlength: '2000'
  });
  const domainSelect = el('select', { id: 'prj-domain', className: 'input' });
  const goalSelect = el('select', { id: 'prj-goal', className: 'input' });
  const deadlineInput = el('input', { id: 'prj-deadline', type: 'date', className: 'input' });

  const addForm = el(
    'form',
    {
      className: 'panel form-card',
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
          showFeedback(feedback, 'Proyek berhasil dibuat.', 'ok');
          await refreshList();
        } catch (err) {
          showFeedback(feedback, err.message, 'error');
        }
      }
    },
    el('h2', { className: 'panel-title', text: 'Buat proyek' }),
    el('div', { className: 'field-row' },
      el('div', { className: 'field' },
        el('label', { for: 'prj-title', className: 'label', text: 'Judul proyek' }),
        titleInput
      ),
      el('div', { className: 'field' },
        el('label', { for: 'prj-domain', className: 'label', text: 'Domain' }),
        domainSelect
      ),
      el('div', { className: 'field' },
        el('label', { for: 'prj-goal', className: 'label', text: 'Target (opsional)' }),
        goalSelect
      ),
      el('div', { className: 'field' },
        el('label', { for: 'prj-deadline', className: 'label', text: 'Deadline' }),
        deadlineInput
      )
    ),
    el('div', { className: 'field mt-sm' },
      el('label', { for: 'prj-desc', className: 'label', text: 'Deskripsi' }),
      descInput
    ),
    el('div', { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Proyek', disabled: !ctx.db }),
      feedback
    )
  );

  const filterBar = el('div', { className: 'filter-bar mt-lg', role: 'group', 'aria-label': 'Filter status proyek' });
  const filters = [
    { key: 'active', label: 'Aktif' },
    { key: 'paused', label: 'Dijeda' },
    { key: 'done', label: 'Selesai' },
    { key: 'archived', label: 'Diarsipkan' },
    { key: 'all', label: 'Semua' }
  ];
  const filterBtns = new Map();
  for (const f of filters) {
    const btn = el('button', {
      type: 'button',
      className: 'chip',
      text: f.label,
      onClick: async () => {
        state.statusFilter = f.key;
        state.editingId = null;
        state.confirmDeleteId = null;
        updateFilterButtons();
        await refreshList();
      }
    });
    filterBtns.set(f.key, btn);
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
  container.append(header, addForm, filterBar, listWrap);

  if (!ctx.db) {
    listWrap.append(
      el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola proyek.' })
    );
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
      listWrap.append(el('div', { className: 'empty-state', text: 'Belum ada proyek pada filter ini.' }));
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
        const eStatus = el(
          'select',
          { className: 'input' },
          Object.entries(STATUS_LABELS).map(([k, label]) =>
            el('option', { value: k, text: label, selected: k === prj.status })
          )
        );

        const editForm = el(
          'form',
          {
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

      const progressPct = prj.total_tasks > 0 ? Math.round((prj.done_tasks / prj.total_tasks) * 100) : 0;
      const statusSel = el(
        'select',
        {
          className: 'input input-compact',
          'aria-label': `Status proyek ${prj.title}`,
          onChange: async (e) => {
            await setProjectStatus(ctx.db, prj.id, e.target.value);
            await refreshList();
          }
        },
        Object.entries(STATUS_LABELS).map(([k, label]) =>
          el('option', { value: k, text: label, selected: k === prj.status })
        )
      );

      const card = el(
        'article',
        { className: `item-card ${prj.status === 'done' || prj.status === 'archived' ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: prj.title }),
            el('span', { className: 'pill pill-ok', text: STATUS_LABELS[prj.status] || prj.status }),
            prj.domain_name ? el('span', { className: 'pill', text: prj.domain_name }) : null,
            prj.goal_title ? el('span', { className: 'pill', text: `Target: ${prj.goal_title}` }) : null,
            prj.deadline ? el('span', { className: 'pill', text: `Target ${prj.deadline}` }) : null
          ),
          prj.description ? el('p', { className: 'item-desc', text: prj.description }) : null,
          el('p', {
            className: 'item-meta',
            text: prj.total_tasks > 0
              ? `Progres tugas: ${prj.done_tasks}/${prj.total_tasks} selesai (${progressPct}%)`
              : 'Belum ada tugas terkait.'
          })
        ),
        el('div', { className: 'item-actions' },
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: 'Lihat Tugas',
            onClick: () => ctx.navigate('tasks', { projectId: prj.id })
          }),
          statusSel,
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: 'Ubah',
            onClick: async () => {
              state.editingId = prj.id;
              state.confirmDeleteId = null;
              await refreshList();
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger-ghost btn-sm',
            text: 'Hapus',
            onClick: async () => {
              state.confirmDeleteId = prj.id;
              state.editingId = null;
              state.deleteTaskCount = await getProjectTaskCount(ctx.db, prj.id);
              await refreshList();
            }
          })
        )
      );

      if (state.confirmDeleteId === prj.id) {
        const linkedMsg = state.deleteTaskCount > 0
          ? `${state.deleteTaskCount} tugas terkait akan tetap disimpan tanpa proyek.`
          : 'Tidak ada tugas terkait.';
        card.append(
          el('div', { className: 'confirm-bar' },
            el('span', { text: `Hapus proyek "${prj.title}"? ${linkedMsg}` }),
            el('div', { className: 'item-actions' },
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Ya, hapus',
                onClick: async () => {
                  await deleteProject(ctx.db, prj.id);
                  state.confirmDeleteId = null;
                  showFeedback(feedback, 'Proyek dihapus.', 'ok');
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
