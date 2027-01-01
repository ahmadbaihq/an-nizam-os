import { clear, el } from '../core/dom.js';
import {
  createActivityLog,
  createSchedule,
  createScheduleFromTemplate,
  createTemplate,
  deleteActivityLog,
  deleteSchedule,
  deleteTemplate,
  getTodayIsoDate,
  listActivityLogs,
  listSchedules,
  listTemplates,
  logActualFromSchedule,
  setScheduleStatus,
  setTemplateActive,
  updateActivityLog,
  updateSchedule,
  updateTemplate
} from '../core/repositories/activities.js';
import { listDomains } from '../core/repositories/domains.js';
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

const SCHEDULE_STATUS_LABELS = {
  planned: 'Direncanakan',
  running: 'Berjalan',
  done: 'Selesai',
  postponed: 'Ditunda',
  cancelled: 'Dibatalkan'
};

const RECURRENCE_LABELS = {
  none: 'Satu kali',
  daily: 'Harian',
  weekly: 'Mingguan'
};

export async function renderActivitiesView(container, ctx, params = {}) {
  clear(container);

  const state = {
    tab: params.tab || 'schedules',
    dateFilter: getTodayIsoDate(),
    showAllDates: true,
    scheduleStatus: 'all',
    logType: 'all',
    editingId: null,
    loggingScheduleId: null,
    confirmDeleteId: null,
    prefillTemplateId: params.templateId || ''
  };

  const header = pageHeader({
    eyebrow: 'Tiga Lapisan Terpisah',
    title: 'Kegiatan',
    description: 'Template (biasa dilakukan), Jadwal (rencana), dan Aktivitas Aktual (yang terjadi) dipisahkan agar tidak saling menimpa.'
  });

  const tabBar = el('div', { className: 'filter-bar', role: 'tablist', 'aria-label': 'Lapisan kegiatan' });
  const tabBtns = new Map();
  const body = el('div', { className: 'mt-md' });

  for (const t of [
    { id: 'schedules', label: 'Jadwal (Rencana)' },
    { id: 'logs', label: 'Aktivitas Aktual' },
    { id: 'templates', label: 'Template' }
  ]) {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      className: 'chip',
      text: t.label,
      onClick: async () => {
        state.tab = t.id;
        state.editingId = null;
        state.loggingScheduleId = null;
        state.confirmDeleteId = null;
        updateTabButtons();
        await renderActiveTab();
      }
    });
    tabBtns.set(t.id, btn);
    tabBar.append(btn);
  }

  function updateTabButtons() {
    for (const [id, btn] of tabBtns.entries()) {
      const active = state.tab === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  container.append(header, tabBar, body);
  updateTabButtons();

  if (!ctx.db) {
    body.append(emptyState({
      iconName: 'activities',
      title: 'Database lokal belum aktif',
      description: 'Buka aplikasi lewat `npm run tauri -- dev` untuk mengelola kegiatan.'
    }));
    return;
  }

  function fillDomainSelect(selectEl, domains, selected = '', emptyLabel = 'Tanpa domain') {
    clear(selectEl);
    selectEl.append(el('option', { value: '', text: emptyLabel }));
    for (const d of domains) {
      selectEl.append(el('option', { value: d.id, text: d.name, selected: d.id === selected }));
    }
  }

  async function renderActiveTab() {
    clear(body);
    if (state.tab === 'schedules') await renderSchedulesTab();
    else if (state.tab === 'logs') await renderLogsTab();
    else await renderTemplatesTab();
  }

  async function renderSchedulesTab() {
    const [domains, templates] = await Promise.all([
      listDomains(ctx.db, { includeHidden: false }),
      listTemplates(ctx.db, { includeHidden: false })
    ]);

    const feedback = feedbackNode();
    const tplSelect = el('select', { id: 'sch-template', className: 'input' });
    tplSelect.append(el('option', { value: '', text: 'Buat manual (tanpa template)' }));
    for (const tpl of templates) {
      tplSelect.append(el('option', {
        value: tpl.id,
        text: `${tpl.title}${tpl.estimated_minutes ? ` (${tpl.estimated_minutes} mnt)` : ''}`,
        selected: tpl.id === state.prefillTemplateId
      }));
    }

    const titleInput = el('input', { id: 'sch-title', type: 'text', className: 'input', placeholder: 'Judul jadwal', maxlength: '160', required: true });
    const domainSelect = el('select', { id: 'sch-domain', className: 'input' });
    fillDomainSelect(domainSelect, domains);
    const dateInput = el('input', { id: 'sch-date', type: 'date', className: 'input', value: state.dateFilter, required: true });
    const timeInput = el('input', { id: 'sch-time', type: 'time', className: 'input' });
    const minInput = el('input', { id: 'sch-minutes', type: 'number', min: '0', step: '5', className: 'input', placeholder: 'Menit' });
    const recSelect = el('select', { id: 'sch-recurrence', className: 'input' },
      Object.entries(RECURRENCE_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === 'none' }))
    );
    const notesInput = el('input', { id: 'sch-notes', type: 'text', className: 'input', placeholder: 'Catatan rencana (opsional)', maxlength: '1000' });

    function applyTemplate(tplId) {
      const tpl = templates.find((t) => t.id === tplId);
      if (!tpl) return;
      titleInput.value = tpl.title;
      domainSelect.value = tpl.domain_id || '';
      minInput.value = tpl.estimated_minutes ?? '';
      if (!notesInput.value && tpl.description) notesInput.value = tpl.description;
    }

    tplSelect.addEventListener('change', () => applyTemplate(tplSelect.value));
    const openImmediately = Boolean(state.prefillTemplateId);
    if (state.prefillTemplateId) {
      applyTemplate(state.prefillTemplateId);
      state.prefillTemplateId = '';
    }

    const addForm = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          if (tplSelect.value) {
            await createScheduleFromTemplate(ctx.db, tplSelect.value, {
              title: titleInput.value,
              domainId: domainSelect.value || null,
              scheduledDate: dateInput.value,
              startTime: timeInput.value,
              plannedMinutes: minInput.value,
              recurrence: recSelect.value,
              notes: notesInput.value
            });
          } else {
            await createSchedule(ctx.db, {
              title: titleInput.value,
              domainId: domainSelect.value || null,
              scheduledDate: dateInput.value,
              startTime: timeInput.value,
              plannedMinutes: minInput.value,
              recurrence: recSelect.value,
              notes: notesInput.value
            });
          }
          tplSelect.value = '';
          titleInput.value = '';
          timeInput.value = '';
          minInput.value = '';
          notesInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Jadwal rencana ditambahkan (template tidak berubah).', 'ok');
          await refreshSchedules();
        } catch (err) {
          showFeedback(feedback, err.message, 'error');
        }
      }
    },
      el('h2', { className: 'panel-title', text: 'Rencanakan jadwal' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'sch-template', className: 'label', text: 'Dari template' }), tplSelect),
        el('div', { className: 'field' }, el('label', { for: 'sch-title', className: 'label', text: 'Judul jadwal' }), titleInput),
        el('div', { className: 'field' }, el('label', { for: 'sch-domain', className: 'label', text: 'Domain' }), domainSelect)
      ),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'sch-date', className: 'label', text: 'Tanggal' }), dateInput),
        el('div', { className: 'field' }, el('label', { for: 'sch-time', className: 'label', text: 'Jam mulai' }), timeInput),
        el('div', { className: 'field' }, el('label', { for: 'sch-minutes', className: 'label', text: 'Durasi (mnt)' }), minInput),
        el('div', { className: 'field' }, el('label', { for: 'sch-recurrence', className: 'label', text: 'Pengulangan' }), recSelect)
      ),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'sch-notes', className: 'label', text: 'Catatan rencana' }), notesInput),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Jadwal', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Tambah Jadwal', bodyNode: addForm, defaultOpen: openImmediately });

    const dateToggleBtn = el('button', {
      type: 'button',
      className: `chip ${state.showAllDates ? 'is-active' : ''}`,
      text: 'Semua tanggal',
      onClick: async () => { state.showAllDates = true; updateDateUi(); await refreshSchedules(); }
    });
    const filterDateInput = el('input', {
      type: 'date',
      className: 'input input-compact',
      value: state.dateFilter,
      'aria-label': 'Filter tanggal jadwal',
      onChange: async (e) => { state.dateFilter = e.target.value || getTodayIsoDate(); state.showAllDates = false; updateDateUi(); await refreshSchedules(); }
    });
    const statusFilterSel = el('select', {
      className: 'input input-compact',
      'aria-label': 'Filter status jadwal',
      onChange: async (e) => { state.scheduleStatus = e.target.value; await refreshSchedules(); }
    },
      el('option', { value: 'all', text: 'Semua status', selected: state.scheduleStatus === 'all' }),
      Object.entries(SCHEDULE_STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: state.scheduleStatus === k }))
    );

    function updateDateUi() {
      dateToggleBtn.classList.toggle('is-active', state.showAllDates);
      dateToggleBtn.setAttribute('aria-pressed', String(state.showAllDates));
    }
    updateDateUi();

    const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar jadwal' });
    body.append(
      el('div', { className: 'calendar-controls' },
        el('div', { className: 'filter-bar' }, dateToggleBtn, filterDateInput, statusFilterSel),
        formToggle.toggleBtn
      ),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );

    async function refreshSchedules() {
      clear(listWrap);
      const rows = await listSchedules(ctx.db, {
        date: state.showAllDates ? '' : state.dateFilter,
        status: state.scheduleStatus
      });

      if (!rows.length) {
        listWrap.append(emptyState({
          iconName: 'activities',
          title: 'Belum ada jadwal rencana',
          description: 'Tambahkan jadwal baru atau salin dari Template.',
          actionLabel: 'Tambah Jadwal',
          onAction: () => formToggle.setOpen(true)
        }));
        return;
      }

      for (const sch of rows) {
        if (state.editingId === sch.id) {
          const eTitle = el('input', { type: 'text', className: 'input', value: sch.title, required: true });
          const eDomain = el('select', { className: 'input' });
          fillDomainSelect(eDomain, domains, sch.domain_id || '');
          const eDate = el('input', { type: 'date', className: 'input', value: sch.scheduled_date, required: true });
          const eTime = el('input', { type: 'time', className: 'input', value: sch.start_time ?? '' });
          const eMin = el('input', { type: 'number', min: '0', className: 'input', value: sch.planned_minutes ?? '' });
          const eRec = el('select', { className: 'input' }, Object.entries(RECURRENCE_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === sch.recurrence })));
          const eStatus = el('select', { className: 'input' }, Object.entries(SCHEDULE_STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === sch.status })));
          const eNotes = el('input', { type: 'text', className: 'input', value: sch.notes ?? '', placeholder: 'Catatan rencana' });

          listWrap.append(
            el('form', {
              className: 'item-card editing',
              onSubmit: async (e) => {
                e.preventDefault();
                try {
                  await updateSchedule(ctx.db, sch.id, {
                    title: eTitle.value, domainId: eDomain.value || null, scheduledDate: eDate.value,
                    startTime: eTime.value, plannedMinutes: eMin.value, recurrence: eRec.value,
                    status: eStatus.value, notes: eNotes.value
                  });
                  state.editingId = null;
                  showFeedback(feedback, 'Jadwal diperbarui tanpa mengubah template.', 'ok');
                  await refreshSchedules();
                } catch (err) { showFeedback(feedback, err.message, 'error'); }
              }
            },
              el('div', { className: 'field-row' }, eTitle, eDomain, eDate, eTime),
              el('div', { className: 'field-row' }, eMin, eRec, eStatus, eNotes),
              el('div', { className: 'item-actions' },
                button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
                button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshSchedules(); } })
              )
            )
          );
          continue;
        }

        const statusSel = el('select', {
          className: 'input input-compact',
          'aria-label': `Status jadwal ${sch.title}`,
          onChange: async (e) => { await setScheduleStatus(ctx.db, sch.id, e.target.value); await refreshSchedules(); }
        }, Object.entries(SCHEDULE_STATUS_LABELS).map(([k, label]) => el('option', { value: k, text: label, selected: k === sch.status })));

        const card = el('article', { className: `item-card ${sch.status === 'cancelled' || sch.status === 'done' ? 'is-processed' : ''}` },
          el('div', { className: 'item-main' },
            el('div', { className: 'item-title-row' },
              el('h3', { className: 'item-title', text: sch.title }),
              badge(SCHEDULE_STATUS_LABELS[sch.status] || sch.status, sch.status === 'done' ? 'ok' : 'neutral'),
              badge(sch.start_time ? `${sch.scheduled_date} · ${sch.start_time}` : sch.scheduled_date),
              sch.planned_minutes !== null ? badge(`Rencana ${sch.planned_minutes} mnt`) : null,
              sch.recurrence !== 'none' ? badge(RECURRENCE_LABELS[sch.recurrence], 'gold') : null,
              domainBadge(sch.domain_name)
            ),
            sch.notes ? el('p', { className: 'item-desc', text: sch.notes }) : null,
            Number(sch.log_count) > 0 ? el('p', { className: 'item-meta', text: `${sch.log_count} catatan aktivitas aktual terhubung.` }) : null
          ),
          el('div', { className: 'item-actions' },
            button({ label: 'Catat Aktual', iconName: 'check', variant: 'primary', size: 'sm', onClick: async () => { state.loggingScheduleId = sch.id; state.editingId = null; state.confirmDeleteId = null; await refreshSchedules(); } }),
            statusSel,
            button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${sch.title}`, onClick: async () => { state.editingId = sch.id; state.loggingScheduleId = null; state.confirmDeleteId = null; await refreshSchedules(); } }),
            button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${sch.title}`, onClick: async () => { state.confirmDeleteId = sch.id; state.editingId = null; state.loggingScheduleId = null; await refreshSchedules(); } })
          )
        );

        if (state.loggingScheduleId === sch.id) {
          const lDate = el('input', { type: 'date', className: 'input', value: sch.scheduled_date, required: true });
          const lStart = el('input', { type: 'time', className: 'input', value: sch.start_time ?? '', 'aria-label': 'Jam mulai aktual' });
          const lEnd = el('input', { type: 'time', className: 'input', 'aria-label': 'Jam selesai aktual' });
          const lMin = el('input', { type: 'number', min: '0', className: 'input', placeholder: 'Otomatis jika jam diisi' });
          const lNotes = el('input', { type: 'text', className: 'input', placeholder: 'Catatan pelaksanaan aktual' });

          card.append(
            el('form', {
              className: 'convert-bar',
              onSubmit: async (e) => {
                e.preventDefault();
                try {
                  await logActualFromSchedule(ctx.db, sch.id, {
                    logDate: lDate.value, actualStart: lStart.value, actualEnd: lEnd.value,
                    actualMinutes: lMin.value, notes: lNotes.value
                  });
                  state.loggingScheduleId = null;
                  showFeedback(feedback, 'Aktivitas aktual dicatat terpisah — jadwal rencana tetap utuh.', 'ok');
                  await refreshSchedules();
                } catch (err) { showFeedback(feedback, err.message, 'error'); }
              }
            },
              el('span', { className: 'small muted', text: 'Mencatat pelaksanaan aktual tidak mengubah jadwal rencana.' }),
              el('div', { className: 'field-row' }, lDate, lStart, lEnd, lMin),
              lNotes,
              el('div', { className: 'item-actions' },
                button({ label: 'Simpan Aktual', variant: 'primary', size: 'sm', type: 'submit' }),
                button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.loggingScheduleId = null; await refreshSchedules(); } })
              )
            )
          );
        }

        if (state.confirmDeleteId === sch.id) {
          card.append(confirmBar({
            message: `Hapus jadwal "${sch.title}"? Catatan aktual tetap tersimpan.`,
            onConfirm: async () => { await deleteSchedule(ctx.db, sch.id); state.confirmDeleteId = null; showFeedback(feedback, 'Jadwal dihapus.', 'ok'); await refreshSchedules(); },
            onCancel: async () => { state.confirmDeleteId = null; await refreshSchedules(); }
          }));
        }

        listWrap.append(card);
      }
    }

    await refreshSchedules();
  }

  async function renderLogsTab() {
    const domains = await listDomains(ctx.db, { includeHidden: false });
    const feedback = feedbackNode();

    const titleInput = el('input', { id: 'alog-title', type: 'text', className: 'input', placeholder: 'Aktivitas spontan', maxlength: '160', required: true });
    const domainSelect = el('select', { id: 'alog-domain', className: 'input' });
    fillDomainSelect(domainSelect, domains);
    const dateInput = el('input', { id: 'alog-date', type: 'date', className: 'input', value: getTodayIsoDate(), required: true });
    const startInput = el('input', { id: 'alog-start', type: 'time', className: 'input' });
    const endInput = el('input', { id: 'alog-end', type: 'time', className: 'input' });
    const minInput = el('input', { id: 'alog-minutes', type: 'number', min: '0', className: 'input', placeholder: 'Otomatis' });
    const notesInput = el('textarea', { id: 'alog-notes', className: 'input textarea', rows: '2', placeholder: 'Catatan pelaksanaan (opsional)' });

    const addForm = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await createActivityLog(ctx.db, {
            title: titleInput.value, domainId: domainSelect.value || null, logDate: dateInput.value,
            actualStart: startInput.value, actualEnd: endInput.value, actualMinutes: minInput.value,
            isSpontaneous: true, notes: notesInput.value
          });
          titleInput.value = ''; startInput.value = ''; endInput.value = ''; minInput.value = ''; notesInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Aktivitas spontan tercatat.', 'ok');
          await refreshLogs();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: 'Catat aktivitas spontan' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'alog-title', className: 'label', text: 'Aktivitas' }), titleInput),
        el('div', { className: 'field' }, el('label', { for: 'alog-domain', className: 'label', text: 'Domain' }), domainSelect),
        el('div', { className: 'field' }, el('label', { for: 'alog-date', className: 'label', text: 'Tanggal' }), dateInput)
      ),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'alog-start', className: 'label', text: 'Mulai' }), startInput),
        el('div', { className: 'field' }, el('label', { for: 'alog-end', className: 'label', text: 'Selesai' }), endInput),
        el('div', { className: 'field' }, el('label', { for: 'alog-minutes', className: 'label', text: 'Durasi (mnt)' }), minInput)
      ),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'alog-notes', className: 'label', text: 'Catatan' }), notesInput),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Aktual', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Catat Spontan', bodyNode: addForm });
    const typeSel = el('select', {
      className: 'input input-compact',
      'aria-label': 'Filter jenis aktivitas',
      onChange: async (e) => { state.logType = e.target.value; await refreshLogs(); }
    },
      el('option', { value: 'all', text: 'Semua jenis', selected: state.logType === 'all' }),
      el('option', { value: 'scheduled', text: 'Dari jadwal', selected: state.logType === 'scheduled' }),
      el('option', { value: 'spontaneous', text: 'Spontan', selected: state.logType === 'spontaneous' })
    );

    const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Riwayat aktivitas aktual' });
    body.append(
      el('div', { className: 'calendar-controls' }, typeSel, formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );

    async function refreshLogs() {
      clear(listWrap);
      const rows = await listActivityLogs(ctx.db, { type: state.logType });
      if (!rows.length) {
        listWrap.append(emptyState({
          iconName: 'activities',
          title: 'Belum ada aktivitas aktual',
          description: 'Catat dari jadwal rencana atau tambahkan aktivitas spontan.',
          actionLabel: 'Catat Spontan',
          onAction: () => formToggle.setOpen(true)
        }));
        return;
      }

      for (const log of rows) {
        if (state.editingId === log.id) {
          const eTitle = el('input', { type: 'text', className: 'input', value: log.title, required: true });
          const eDomain = el('select', { className: 'input' });
          fillDomainSelect(eDomain, domains, log.domain_id || '');
          const eDate = el('input', { type: 'date', className: 'input', value: log.log_date, required: true });
          const eStart = el('input', { type: 'time', className: 'input', value: log.actual_start ?? '' });
          const eEnd = el('input', { type: 'time', className: 'input', value: log.actual_end ?? '' });
          const eMin = el('input', { type: 'number', min: '0', className: 'input', value: log.actual_minutes ?? '' });
          const eNotes = el('textarea', { className: 'input textarea', rows: '2' });
          eNotes.value = log.notes ?? '';

          listWrap.append(
            el('form', {
              className: 'item-card editing',
              onSubmit: async (e) => {
                e.preventDefault();
                try {
                  await updateActivityLog(ctx.db, log.id, {
                    title: eTitle.value, domainId: eDomain.value || null, logDate: eDate.value,
                    actualStart: eStart.value, actualEnd: eEnd.value, actualMinutes: eMin.value, notes: eNotes.value
                  });
                  state.editingId = null;
                  showFeedback(feedback, 'Catatan aktual diperbarui.', 'ok');
                  await refreshLogs();
                } catch (err) { showFeedback(feedback, err.message, 'error'); }
              }
            },
              el('div', { className: 'field-row' }, eTitle, eDomain, eDate),
              el('div', { className: 'field-row' }, eStart, eEnd, eMin),
              eNotes,
              el('div', { className: 'item-actions' },
                button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
                button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshLogs(); } })
              )
            )
          );
          continue;
        }

        const timeRange = log.actual_start && log.actual_end ? `${log.actual_start}–${log.actual_end}` : (log.actual_start || '');
        const planNote = log.schedule_id && (log.planned_start || log.planned_minutes !== null)
          ? `Rencana awal: ${log.planned_date || ''}${log.planned_start ? ` ${log.planned_start}` : ''}${log.planned_minutes !== null ? ` (${log.planned_minutes} mnt)` : ''}`
          : null;

        const card = el('article', { className: 'item-card' },
          el('div', { className: 'item-main' },
            el('div', { className: 'item-title-row' },
              el('h3', { className: 'item-title', text: log.title }),
              badge(log.is_spontaneous ? 'Spontan' : 'Dari jadwal', log.is_spontaneous ? 'gold' : 'ok'),
              badge(timeRange ? `${log.log_date} · ${timeRange}` : log.log_date),
              log.actual_minutes !== null ? badge(`${log.actual_minutes} mnt`) : null,
              domainBadge(log.domain_name)
            ),
            log.notes ? el('p', { className: 'item-desc', text: log.notes }) : null,
            planNote ? el('p', { className: 'item-meta', text: planNote }) : null
          ),
          el('div', { className: 'item-actions' },
            button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${log.title}`, onClick: async () => { state.editingId = log.id; state.confirmDeleteId = null; await refreshLogs(); } }),
            button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${log.title}`, onClick: async () => { state.confirmDeleteId = log.id; state.editingId = null; await refreshLogs(); } })
          )
        );

        if (state.confirmDeleteId === log.id) {
          card.append(confirmBar({
            message: `Hapus catatan aktual "${log.title}"?`,
            onConfirm: async () => { await deleteActivityLog(ctx.db, log.id); state.confirmDeleteId = null; await refreshLogs(); },
            onCancel: async () => { state.confirmDeleteId = null; await refreshLogs(); }
          }));
        }

        listWrap.append(card);
      }
    }

    await refreshLogs();
  }

  async function renderTemplatesTab() {
    const domains = await listDomains(ctx.db, { includeHidden: false });
    const feedback = feedbackNode();

    const titleInput = el('input', { id: 'tpl-title', type: 'text', className: 'input', placeholder: 'Mis. Mengaji, Belajar, Olahraga', maxlength: '160', required: true });
    const domainSelect = el('select', { id: 'tpl-domain', className: 'input' });
    fillDomainSelect(domainSelect, domains);
    const minInput = el('input', { id: 'tpl-minutes', type: 'number', min: '0', step: '5', className: 'input', placeholder: 'Estimasi menit' });
    const descInput = el('input', { id: 'tpl-desc', type: 'text', className: 'input', placeholder: 'Catatan default (opsional)' });

    const addForm = el('form', {
      className: 'panel',
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await createTemplate(ctx.db, {
            title: titleInput.value, domainId: domainSelect.value || null,
            estimatedMinutes: minInput.value, description: descInput.value
          });
          titleInput.value = ''; minInput.value = ''; descInput.value = '';
          formToggle.setOpen(false);
          showFeedback(feedback, 'Template kegiatan disimpan.', 'ok');
          await refreshTemplates();
        } catch (err) { showFeedback(feedback, err.message, 'error'); }
      }
    },
      el('h2', { className: 'panel-title', text: 'Template kegiatan baru' }),
      el('div', { className: 'field-row mt-sm' },
        el('div', { className: 'field' }, el('label', { for: 'tpl-title', className: 'label', text: 'Nama kegiatan' }), titleInput),
        el('div', { className: 'field' }, el('label', { for: 'tpl-domain', className: 'label', text: 'Domain' }), domainSelect),
        el('div', { className: 'field' }, el('label', { for: 'tpl-minutes', className: 'label', text: 'Estimasi (mnt)' }), minInput)
      ),
      el('div', { className: 'field mt-sm' }, el('label', { for: 'tpl-desc', className: 'label', text: 'Catatan default' }), descInput),
      el('div', { className: 'form-actions' },
        button({ label: 'Simpan Template', variant: 'primary', type: 'submit' }),
        button({ label: 'Batal', variant: 'ghost', onClick: () => formToggle.setOpen(false) })
      )
    );

    const formToggle = collapsibleForm({ triggerLabel: 'Tambah Template', bodyNode: addForm });
    const listWrap = el('section', { className: 'list-stack mt-md', 'aria-label': 'Daftar template kegiatan' });
    body.append(
      el('div', { className: 'calendar-controls' }, el('span', { className: 'muted small', text: 'Template adalah definisi yang bisa dipakai berulang kali.' }), formToggle.toggleBtn),
      el('div', { className: 'collapsible-wrap mt-sm' }, formToggle.bodyWrap),
      feedback,
      listWrap
    );

    async function refreshTemplates() {
      clear(listWrap);
      const rows = await listTemplates(ctx.db, { includeHidden: true });
      if (!rows.length) {
        listWrap.append(emptyState({
          iconName: 'activities',
          title: 'Belum ada template kegiatan',
          description: 'Buat template sesuai rutinitas yang kamu tentukan sendiri.',
          actionLabel: 'Tambah Template',
          onAction: () => formToggle.setOpen(true)
        }));
        return;
      }

      for (const tpl of rows) {
        if (state.editingId === tpl.id) {
          const eTitle = el('input', { type: 'text', className: 'input', value: tpl.title, required: true });
          const eDomain = el('select', { className: 'input' });
          fillDomainSelect(eDomain, domains, tpl.domain_id || '');
          const eMin = el('input', { type: 'number', min: '0', className: 'input', value: tpl.estimated_minutes ?? '' });
          const eDesc = el('input', { type: 'text', className: 'input', value: tpl.description ?? '', placeholder: 'Catatan default' });

          listWrap.append(
            el('form', {
              className: 'item-card editing',
              onSubmit: async (e) => {
                e.preventDefault();
                try {
                  await updateTemplate(ctx.db, tpl.id, {
                    title: eTitle.value, domainId: eDomain.value || null,
                    estimatedMinutes: eMin.value, description: eDesc.value
                  });
                  state.editingId = null;
                  showFeedback(feedback, 'Template diperbarui (jadwal lama tidak ikut berubah).', 'ok');
                  await refreshTemplates();
                } catch (err) { showFeedback(feedback, err.message, 'error'); }
              }
            },
              el('div', { className: 'field-row' }, eTitle, eDomain, eMin),
              eDesc,
              el('div', { className: 'item-actions' },
                button({ label: 'Simpan', variant: 'primary', size: 'sm', type: 'submit' }),
                button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: async () => { state.editingId = null; await refreshTemplates(); } })
              )
            )
          );
          continue;
        }

        const card = el('article', { className: `item-card ${tpl.is_active ? '' : 'is-hidden'}` },
          el('div', { className: 'item-main' },
            el('div', { className: 'item-title-row' },
              el('h3', { className: 'item-title', text: tpl.title }),
              !tpl.is_active ? badge('Tersembunyi') : null,
              domainBadge(tpl.domain_name),
              tpl.estimated_minutes !== null ? badge(`± ${tpl.estimated_minutes} mnt`) : null
            ),
            tpl.description ? el('p', { className: 'item-desc', text: tpl.description }) : null
          ),
          el('div', { className: 'item-actions' },
            button({ label: 'Jadwalkan', iconName: 'calendar', variant: 'primary', size: 'sm', onClick: async () => { state.prefillTemplateId = tpl.id; state.tab = 'schedules'; updateTabButtons(); await renderActiveTab(); } }),
            button({ iconName: 'edit', variant: 'ghost', size: 'sm', ariaLabel: `Ubah ${tpl.title}`, onClick: async () => { state.editingId = tpl.id; state.confirmDeleteId = null; await refreshTemplates(); } }),
            button({ label: tpl.is_active ? 'Sembunyikan' : 'Tampilkan', variant: 'ghost', size: 'sm', onClick: async () => { await setTemplateActive(ctx.db, tpl.id, !tpl.is_active); await refreshTemplates(); } }),
            button({ iconName: 'trash', variant: 'danger-ghost', size: 'sm', ariaLabel: `Hapus ${tpl.title}`, onClick: async () => { state.confirmDeleteId = tpl.id; state.editingId = null; await refreshTemplates(); } })
          )
        );

        if (state.confirmDeleteId === tpl.id) {
          card.append(confirmBar({
            message: `Hapus template "${tpl.title}"? Jadwal & catatan aktual tetap tersimpan.`,
            onConfirm: async () => { await deleteTemplate(ctx.db, tpl.id); state.confirmDeleteId = null; await refreshTemplates(); },
            onCancel: async () => { state.confirmDeleteId = null; await refreshTemplates(); }
          }));
        }

        listWrap.append(card);
      }
    }

    await refreshTemplates();
  }

  await renderActiveTab();
}
