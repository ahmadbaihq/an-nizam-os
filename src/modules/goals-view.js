import { clear, el } from '../core/dom.js';
import { listDomains } from '../core/repositories/domains.js';
import {
  createGoal,
  deleteGoal,
  listGoals,
  setGoalStatus,
  updateGoal
} from '../core/repositories/goals.js';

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

  const header = el(
    'header',
    { className: 'page-header' },
    el('p', { className: 'eyebrow', text: 'ARAH JANGKA PANJANG' }),
    el('h1', { text: 'Target' }),
    el('p', {
      className: 'muted',
      text: 'Hubungkan Tujuan → Proyek → Tugas agar arah jangka panjang tetap nyata dalam aktivitas sehari-hari.'
    })
  );

  const feedback = el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
  const titleInput = el('input', { id: 'goal-title', type: 'text', className: 'input', placeholder: 'Mis. Membangun portofolio software', maxlength: '160', required: true });
  const domainSelect = el('select', { id: 'goal-domain', className: 'input' });
  const timeframeInput = el('input', { id: 'goal-timeframe', type: 'text', className: 'input', placeholder: 'Mis. 2027 / Semester 1', maxlength: '80' });
  const targetDateInput = el('input', { id: 'goal-date', type: 'date', className: 'input' });
  const descInput = el('textarea', { id: 'goal-desc', className: 'input textarea', rows: '2', placeholder: 'Alasan atau gambaran hasil (opsional)', maxlength: '2000' });

  const addForm = el(
    'form',
    {
      className: 'panel form-card',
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
          titleInput.value = '';
          timeframeInput.value = '';
          targetDateInput.value = '';
          descInput.value = '';
          state.statusFilter = 'active';
          updateFilterButtons();
          showFeedback(feedback, 'Target ditambahkan.', 'ok');
          await refreshList();
        } catch (err) {
          showFeedback(feedback, err.message, 'error');
        }
      }
    },
    el('h2', { className: 'panel-title', text: 'Tambah target' }),
    el('div', { className: 'field-row' },
      el('div', { className: 'field' }, el('label', { for: 'goal-title', className: 'label', text: 'Judul target' }), titleInput),
      el('div', { className: 'field' }, el('label', { for: 'goal-domain', className: 'label', text: 'Domain' }), domainSelect),
      el('div', { className: 'field' }, el('label', { for: 'goal-timeframe', className: 'label', text: 'Rentang waktu' }), timeframeInput),
      el('div', { className: 'field' }, el('label', { for: 'goal-date', className: 'label', text: 'Tanggal sasaran' }), targetDateInput)
    ),
    el('div', { className: 'field mt-sm' },
      el('label', { for: 'goal-desc', className: 'label', text: 'Deskripsi' }),
      descInput
    ),
    el('div', { className: 'form-actions' },
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Target', disabled: !ctx.db }),
      feedback
    )
  );

  const filterBar = el('div', { className: 'filter-bar mt-lg', role: 'group', 'aria-label': 'Filter status target' });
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

  const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar target' });
  container.append(header, addForm, filterBar, listWrap);

  if (!ctx.db) {
    listWrap.append(el('div', { className: 'empty-state', text: 'Database lokal belum aktif. Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola target.' }));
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
      listWrap.append(el('div', { className: 'empty-state', text: 'Belum ada target pada filter ini.' }));
      return;
    }

    for (const g of goals) {
      if (state.editingId === g.id) {
        const eTitle = el('input', { type: 'text', className: 'input', value: g.title, required: true });
        const eDomain = el('select', { className: 'input' });
        fillDomains(eDomain, domains, g.domain_id || '');
        const eTime = el('input', { type: 'text', className: 'input', value: g.timeframe ?? '', placeholder: 'Rentang waktu' });
        const eDate = el('input', { type: 'date', className: 'input', value: g.target_date ?? '' });
        const eStatus = el('select', { className: 'input' },
          Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === g.status }))
        );
        const eDesc = el('textarea', { className: 'input textarea', rows: '2' });
        eDesc.value = g.description ?? '';

        listWrap.append(
          el('form', {
            className: 'item-card editing',
            onSubmit: async (e) => {
              e.preventDefault();
              try {
                await updateGoal(ctx.db, g.id, {
                  title: eTitle.value,
                  domainId: eDomain.value || null,
                  timeframe: eTime.value,
                  targetDate: eDate.value || null,
                  status: eStatus.value,
                  description: eDesc.value
                });
                state.editingId = null;
                showFeedback(feedback, 'Target diperbarui.', 'ok');
                await refreshList();
              } catch (err) {
                showFeedback(feedback, err.message, 'error');
              }
            }
          },
            el('div', { className: 'field-row' }, eTitle, eDomain, eTime, eDate, eStatus),
            eDesc,
            el('div', { className: 'item-actions' },
              el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Simpan' }),
              el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Batal', onClick: async () => { state.editingId = null; await refreshList(); } })
            )
          )
        );
        continue;
      }

      const statusSel = el('select', {
        className: 'input input-compact',
        'aria-label': `Status target ${g.title}`,
        onChange: async (e) => {
          await setGoalStatus(ctx.db, g.id, e.target.value);
          await refreshList();
        }
      }, Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === g.status })));

      const card = el('article', { className: `item-card ${g.status === 'achieved' || g.status === 'archived' ? 'is-processed' : ''}` },
        el('div', { className: 'item-main' },
          el('div', { className: 'item-title-row' },
            el('h3', { className: 'item-title', text: g.title }),
            el('span', { className: 'pill pill-ok', text: STATUS_LABELS[g.status] || g.status }),
            g.domain_name ? el('span', { className: 'pill', text: g.domain_name }) : null,
            g.timeframe ? el('span', { className: 'pill', text: g.timeframe }) : null,
            g.target_date ? el('span', { className: 'pill', text: `Sasaran ${g.target_date}` }) : null
          ),
          g.description ? el('p', { className: 'item-desc', text: g.description }) : null,
          el('p', {
            className: 'item-meta',
            text: `Terhubung: ${g.project_count} proyek · ${g.task_done}/${g.task_total} tugas selesai`
          })
        ),
        el('div', { className: 'item-actions' },
          el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: 'Lihat Proyek', onClick: () => ctx.navigate('projects', { goalId: g.id }) }),
          statusSel,
          el('button', { type: 'button', className: 'btn btn-secondary btn-sm', text: 'Ubah', onClick: async () => { state.editingId = g.id; state.confirmDeleteId = null; await refreshList(); } }),
          el('button', { type: 'button', className: 'btn btn-danger-ghost btn-sm', text: 'Hapus', onClick: async () => { state.confirmDeleteId = g.id; state.editingId = null; await refreshList(); } })
        )
      );

      if (state.confirmDeleteId === g.id) {
        card.append(
          el('div', { className: 'confirm-bar' },
            el('span', { text: `Hapus target "${g.title}"? Proyek yang terhubung tetap tersimpan.` }),
            el('div', { className: 'item-actions' },
              el('button', { type: 'button', className: 'btn btn-danger btn-sm', text: 'Ya, hapus', onClick: async () => { await deleteGoal(ctx.db, g.id); state.confirmDeleteId = null; showFeedback(feedback, 'Target dihapus.', 'ok'); await refreshList(); } }),
              el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Batal', onClick: async () => { state.confirmDeleteId = null; await refreshList(); } })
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
