import { clear, el } from '../core/dom.js';
import { getTodayIsoDate } from '../core/repositories/activities.js';
import {
  createFinanceCategory,
  createFinanceTransaction,
  createSavingsGoal,
  deleteFinanceBudget,
  deleteFinanceCategory,
  deleteFinanceTransaction,
  deleteSavingsGoal,
  formatRupiah,
  getFinanceSummary,
  listFinanceBudgets,
  listFinanceCategories,
  listFinanceTransactions,
  listSavingsGoals,
  updateSavingsAmount,
  upsertFinanceBudget
} from '../core/repositories/finance.js';
import {
  badge,
  button,
  collapsibleForm,
  confirmBar,
  emptyState,
  feedbackNode,
  pageHeader,
  progressBar,
  showFeedback,
  statCard
} from '../ui/components.js';

export async function renderFinanceView(container, ctx) {
  clear(container);

  const today = getTodayIsoDate();
  const state = {
    monthKey: today.slice(0, 7),
    tab: 'transactions',
    confirmDeleteId: null
  };

  const header = pageHeader({
    eyebrow: 'Domain Finansial',
    title: 'Finansial',
    description: 'Catat pemasukan, pengeluaran, anggaran bulanan, dan tabungan secara sederhana dan lokal.'
  });

  const summaryWrap = el('section', { className: 'stats-grid', 'aria-label': 'Ringkasan keuangan' });
  const monthInput = el('input', {
    type: 'month',
    className: 'input input-compact',
    value: state.monthKey,
    'aria-label': 'Pilih bulan ringkasan',
    onChange: async (e) => {
      if (!e.target.value) return;
      state.monthKey = e.target.value;
      await renderAll();
    }
  });

  const tabBar = el('div', { className: 'filter-bar', role: 'tablist' });
  const tabBtns = new Map();
  for (const [id, label] of [
    ['transactions', 'Transaksi'],
    ['budgets', 'Anggaran'],
    ['savings', 'Tabungan'],
    ['categories', 'Kategori']
  ]) {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      className: 'chip',
      text: label,
      onClick: async () => { state.tab = id; state.confirmDeleteId = null; updateTabUi(); await renderTabBody(); }
    });
    tabBtns.set(id, btn);
    tabBar.append(btn);
  }
  function updateTabUi() {
    for (const [id, btn] of tabBtns.entries()) {
      const active = state.tab === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  const controls = el('div', { className: 'calendar-controls mt-lg' }, tabBar, monthInput);
  const body = el('div', { className: 'mt-md' });
  container.append(header, summaryWrap, controls, body);
  updateTabUi();

  if (!ctx.db) {
    body.append(emptyState({ iconName: 'finance', title: 'Database lokal belum aktif', description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola finansial.' }));
    return;
  }

  async function refreshSummary() {
    clear(summaryWrap);
    const s = await getFinanceSummary(ctx.db, state.monthKey);
    summaryWrap.append(
      statCard({ label: 'Saldo total', value: formatRupiah(s.balance), small: true }),
      statCard({ label: `Pemasukan (${state.monthKey})`, value: formatRupiah(s.monthIncome), small: true }),
      statCard({ label: `Pengeluaran (${state.monthKey})`, value: formatRupiah(s.monthExpense), small: true }),
      statCard({ label: `Selisih (${state.monthKey})`, value: formatRupiah(s.monthNet), small: true })
    );
  }

  async function renderAll() {
    await refreshSummary();
    await renderTabBody();
  }

  async function renderTabBody() {
    clear(body);
    if (state.tab === 'transactions') await renderTransactions();
    else if (state.tab === 'budgets') await renderBudgets();
    else if (state.tab === 'savings') await renderSavings();
    else await renderCategories();
  }

  async function renderTransactions() {
    const categories = await listFinanceCategories(ctx.db, { includeHidden: false });
    const feedback = feedbackNode();

    const typeSel = el('select', { id: 'tx-type', className: 'input' },
      el('option', { value: 'expense', text: 'Pengeluaran', selected: true }),
      el('option', { value: 'income', text: 'Pemasukan' })
    );
    const catSel = el('select', { id: 'tx-cat', className: 'input' });
    const amountInput = el('input', { id: 'tx-amount', type: 'number', min: '1', step: '1', className: 'input', placeholder: 'Nominal (Rp)', required: true });
    const dateInput = el('input', { id: 'tx-date', type: 'date', className: 'input', value: today, required: true });
    const noteInput = el('input', { id: 'tx-note', type: 'text', className: 'input', placeholder: 'Keterangan (opsional)', maxlength: '500' });

    function populateCats() {
      clear(catSel);
      catSel.append(el('option', { value: '', text: 'Tanpa kategori' }));
      for (const c of categories.filter((c) => c.kind === typeSel.value)) {
        catSel.append(el('option', { value: c.id, text: c.name }));
      }
    }
    typeSel.addEventListener('change', populateCats);
    populateCats();

    const form = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await createFinanceTransaction(ctx.db, {
            txType: typeSel.value, categoryId: catSel.value || null,
            amount: amountInput.value, txDate: dateInput.value, note: noteInput.value
          });
          amountInput.value = ''; noteInput.value = '';
          state.monthKey = dateInput.value.slice(0, 7);
          monthInput.value = state.monthKey;
          formToggle.setOpen(false);
          showFeedback(feedback, 'Transaksi tercatat.', 'ok');
          await renderAll();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: 'Catat transaksi' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'tx-type', className: 'label', text: 'Jenis' }), typeSel),
        el('div', { className: 'field' }, el('label', { for: 'tx-cat', className: 'label', text: 'Kategori' }), catSel),
        el('div', { className: 'field' }, el('label', { for: 'tx-amount', className: 'label', text: 'Nominal (Rp)' }), amountInput),
        el('div', { className: 'field' }, el('label', { for: 'tx-date', className: 'label', text: 'Tanggal' }), dateInput)
      ),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'tx-note', className: 'label', text: 'Catatan' }), noteInput),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Transaksi', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Catat Transaksi', bodyNode: form });
    const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar transaksi' });
    const txs = await listFinanceTransactions(ctx.db, { monthKey: state.monthKey });

    if (!txs.length) {
      listWrap.append(emptyState({
        iconName: 'finance',
        title: `Belum ada transaksi pada ${state.monthKey}`,
        description: 'Catat pemasukan atau pengeluaran untuk melihat ringkasan saldo.',
        actionLabel: 'Catat Transaksi',
        onAction: () => formToggle.setOpen(true)
      }));
    } else {
      for (const tx of txs) {
        const isIncome = tx.tx_type === 'income';
        const card = el('article', { className: 'item-card' },
          el('div', { className: 'dashboard-row' },
            el('div', { className: 'item-main' },
              el('div', { className: 'item-title-row' },
                el('strong', { text: tx.note || (isIncome ? 'Pemasukan' : 'Pengeluaran') }),
                badge(isIncome ? 'Masuk' : 'Keluar', isIncome ? 'ok' : 'neutral'),
                tx.category_name ? badge(tx.category_name) : null
              ),
              el('p', { className: 'item-meta', text: tx.tx_date })
            ),
            el('div', { className: 'item-actions' },
              el('strong', { className: isIncome ? 'status-ok' : 'status-warn', text: `${isIncome ? '+' : '-'}${formatRupiah(tx.amount)}` }),
              button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: 'Hapus transaksi', onClick: async () => { state.confirmDeleteId = tx.id; await renderTabBody(); } })
            )
          )
        );
        if (state.confirmDeleteId === tx.id) {
          card.append(confirmBar({
            message: 'Hapus transaksi ini?',
            onConfirm: async () => { await deleteFinanceTransaction(ctx.db, tx.id); state.confirmDeleteId = null; await renderAll(); },
            onCancel: async () => { state.confirmDeleteId = null; await renderTabBody(); }
          }));
        }
        listWrap.append(card);
      }
    }

    body.append(
      el('div', { className: 'calendar-controls' }, el('span', { className: 'muted small', text: `Menampilkan ${txs.length} transaksi.` }), formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );
  }

  async function renderBudgets() {
    const expenseCats = await listFinanceCategories(ctx.db, { kind: 'expense', includeHidden: false });
    const budgets = await listFinanceBudgets(ctx.db, state.monthKey);
    const feedback = feedbackNode();

    if (!expenseCats.length) {
      body.append(emptyState({
        iconName: 'finance',
        title: 'Belum ada kategori Pengeluaran',
        description: 'Buat minimal satu kategori Pengeluaran terlebih dahulu sebelum mengatur anggaran.',
        actionLabel: 'Buka Kategori',
        onAction: async () => { state.tab = 'categories'; updateTabUi(); await renderTabBody(); }
      }));
      return;
    }

    const catSel = el('select', { id: 'bud-cat', className: 'input' }, expenseCats.map((c) => el('option', { value: c.id, text: c.name })));
    const limitInput = el('input', { id: 'bud-limit', type: 'number', min: '1', className: 'input', placeholder: 'Batas anggaran (Rp)', required: true });

    const form = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await upsertFinanceBudget(ctx.db, { categoryId: catSel.value, monthKey: state.monthKey, limitAmount: limitInput.value });
          limitInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Anggaran disimpan.', 'ok');
          await renderTabBody();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: `Atur anggaran (${state.monthKey})` }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'bud-cat', className: 'label', text: 'Kategori pengeluaran' }), catSel),
        el('div', { className: 'field' }, el('label', { for: 'bud-limit', className: 'label', text: 'Batas (Rp)' }), limitInput)
      ),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Anggaran', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Atur Anggaran', bodyNode: form });
    const listWrap = el('section', { className: 'list-stack mt-md' });
    if (!budgets.length) {
      listWrap.append(emptyState({ iconName: 'finance', title: `Belum ada anggaran ${state.monthKey}`, actionLabel: 'Atur Anggaran', onAction: () => formToggle.setOpen(true) }));
    } else {
      for (const b of budgets) {
        const over = b.spent_amount > b.limit_amount;
        listWrap.append(
          el('article', { className: 'item-card' },
            el('div', { className: 'dashboard-row' },
              el('div', { className: 'item-main' },
                el('div', { className: 'item-title-row' },
                  el('strong', { text: b.category_name }),
                  over ? badge('Melebihi batas', 'danger') : badge('Terkendali', 'ok')
                ),
                progressBar({
                  value: b.spent_amount,
                  max: b.limit_amount,
                  tone: over ? 'danger' : 'default',
                  label: `${formatRupiah(b.spent_amount)} / ${formatRupiah(b.limit_amount)}`
                })
              ),
              button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus anggaran ${b.category_name}`, onClick: async () => { await deleteFinanceBudget(ctx.db, b.id); await renderTabBody(); } })
            )
          )
        );
      }
    }

    body.append(
      el('div', { className: 'calendar-controls' }, el('span', { className: 'muted small', text: `Anggaran bulan ${state.monthKey}.` }), formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );
  }

  async function renderSavings() {
    const goals = await listSavingsGoals(ctx.db);
    const feedback = feedbackNode();
    const titleInput = el('input', { id: 'sav-title', type: 'text', className: 'input', placeholder: 'Mis. Dana darurat', required: true });
    const targetInput = el('input', { id: 'sav-target', type: 'number', min: '1', className: 'input', placeholder: 'Target (Rp)', required: true });
    const savedInput = el('input', { id: 'sav-current', type: 'number', min: '0', className: 'input', placeholder: 'Saat ini (Rp)' });
    const dateInput = el('input', { id: 'sav-date', type: 'date', className: 'input' });

    const form = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await createSavingsGoal(ctx.db, { title: titleInput.value, targetAmount: targetInput.value, savedAmount: savedInput.value, targetDate: dateInput.value || null });
          titleInput.value = ''; targetInput.value = ''; savedInput.value = ''; dateInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Target tabungan ditambahkan.', 'ok');
          await renderTabBody();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: 'Target tabungan baru' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'sav-title', className: 'label', text: 'Nama' }), titleInput),
        el('div', { className: 'field' }, el('label', { for: 'sav-target', className: 'label', text: 'Target (Rp)' }), targetInput),
        el('div', { className: 'field' }, el('label', { for: 'sav-current', className: 'label', text: 'Saat ini (Rp)' }), savedInput),
        el('div', { className: 'field' }, el('label', { for: 'sav-date', className: 'label', text: 'Sasaran' }), dateInput)
      ),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Tabungan', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Tambah Tabungan', bodyNode: form });
    const listWrap = el('section', { className: 'list-stack mt-md' });
    if (!goals.length) {
      listWrap.append(emptyState({ iconName: 'finance', title: 'Belum ada target tabungan', actionLabel: 'Tambah Tabungan', onAction: () => formToggle.setOpen(true) }));
    } else {
      for (const s of goals) {
        const amtEdit = el('input', { type: 'number', min: '0', className: 'input input-compact', value: String(s.saved_amount), 'aria-label': `Nominal tabungan ${s.title}` });
        listWrap.append(
          el('article', { className: 'item-card' },
            el('div', { className: 'item-main' },
              el('div', { className: 'item-title-row' },
                el('strong', { text: s.title }),
                badge(s.status === 'achieved' ? 'Tercapai' : 'Berjalan', s.status === 'achieved' ? 'ok' : 'gold'),
                s.target_date ? badge(s.target_date) : null
              ),
              progressBar({ value: s.saved_amount, max: s.target_amount, tone: s.status === 'achieved' ? 'default' : 'gold', label: `${formatRupiah(s.saved_amount)} / ${formatRupiah(s.target_amount)}` })
            ),
            el('form', {
              className: 'item-actions',
              onSubmit: async (e) => {
                e.preventDefault();
                try { await updateSavingsAmount(ctx.db, s.id, amtEdit.value); await renderTabBody(); }
                catch (err) { showFeedback(feedback, err.message, 'error'); }
              }
            },
              amtEdit,
              button({ label: 'Perbarui', variant: 'secondary', size: 'sm', type: 'submit' }),
              button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${s.title}`, onClick: async () => { await deleteSavingsGoal(ctx.db, s.id); await renderTabBody(); } })
            )
          )
        );
      }
    }

    body.append(
      el('div', { className: 'calendar-controls' }, el('span', { className: 'muted small', text: `${goals.length} target tabungan.` }), formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );
  }

  async function renderCategories() {
    const categories = await listFinanceCategories(ctx.db, { includeHidden: true });
    const feedback = feedbackNode();
    const nameInput = el('input', { id: 'fcat-name', type: 'text', className: 'input', placeholder: 'Mis. Uang saku, Makan, Buku', maxlength: '60', required: true });
    const kindSel = el('select', { id: 'fcat-kind', className: 'input' },
      el('option', { value: 'expense', text: 'Pengeluaran' }),
      el('option', { value: 'income', text: 'Pemasukan' })
    );

    const form = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await createFinanceCategory(ctx.db, { name: nameInput.value, kind: kindSel.value });
          nameInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Kategori ditambahkan.', 'ok');
          await renderTabBody();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: 'Kategori transaksi baru' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'fcat-name', className: 'label', text: 'Nama kategori' }), nameInput),
        el('div', { className: 'field' }, el('label', { for: 'fcat-kind', className: 'label', text: 'Jenis' }), kindSel)
      ),
      el('div', { className: 'form-actions' },
        button({ label: 'Tambah Kategori', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Tambah Kategori', bodyNode: form });
    const listWrap = el('section', { className: 'list-stack mt-md' });
    if (!categories.length) {
      listWrap.append(emptyState({ iconName: 'finance', title: 'Belum ada kategori transaksi', description: 'Tambahkan kategori sesuai kebutuhanmu sendiri.', actionLabel: 'Tambah Kategori', onAction: () => formToggle.setOpen(true) }));
    } else {
      for (const c of categories) {
        listWrap.append(
          el('article', { className: 'item-card dashboard-row' },
            el('div', { className: 'item-title-row' },
              el('strong', { text: c.name }),
              badge(c.kind === 'income' ? 'Pemasukan' : 'Pengeluaran', c.kind === 'income' ? 'ok' : 'neutral')
            ),
            button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${c.name}`, onClick: async () => { await deleteFinanceCategory(ctx.db, c.id); await renderTabBody(); } })
          )
        );
      }
    }

    body.append(
      el('div', { className: 'calendar-controls' }, el('span', { className: 'muted small', text: `${categories.length} kategori tersimpan.` }), formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );
  }

  await renderAll();
}
