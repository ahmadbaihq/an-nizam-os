import './assets/tokens.css';
import './assets/app.css';
import { initializeDatabase, isTauriRuntime } from './core/database.js';
import { clear, el } from './core/dom.js';
import { applyThemeMode, getThemeMode } from './core/theme.js';
import { renderActivitiesView } from './modules/activities-view.js';
import { renderCalendarView } from './modules/calendar-view.js';
import { renderDomainsView } from './modules/domains-view.js';
import { renderFinanceView } from './modules/finance-view.js';
import { renderGoalsView } from './modules/goals-view.js';
import { renderHealthView } from './modules/health-view.js';
import { renderInboxView } from './modules/inbox-view.js';
import { renderNotesView } from './modules/notes-view.js';
import { renderOverview } from './modules/overview.js';
import { renderProjectsView } from './modules/projects-view.js';
import { renderReviewsView } from './modules/reviews-view.js';
import { renderSettingsView } from './modules/settings-view.js';
import { renderTasksView } from './modules/tasks-view.js';
import { icon } from './ui/icons.js';

export const NAV_GROUPS = [
  {
    id: 'daily',
    label: 'Harian',
    items: [
      { id: 'overview', label: 'Dashboard', icon: 'overview' },
      { id: 'inbox', label: 'Inbox', icon: 'inbox' },
      { id: 'calendar', label: 'Kalender', icon: 'calendar' },
      { id: 'notes', label: 'Catatan', icon: 'notes' }
    ]
  },
  {
    id: 'execution',
    label: 'Eksekusi',
    items: [
      { id: 'tasks', label: 'Tugas', icon: 'tasks' },
      { id: 'projects', label: 'Proyek', icon: 'projects' },
      { id: 'activities', label: 'Kegiatan', icon: 'activities' }
    ]
  },
  {
    id: 'life',
    label: 'Kehidupan',
    items: [
      { id: 'goals', label: 'Target', icon: 'goals' },
      { id: 'finance', label: 'Finansial', icon: 'finance' },
      { id: 'health', label: 'Kesehatan', icon: 'health' },
      { id: 'domains', label: 'Domain', icon: 'domains' }
    ]
  },
  {
    id: 'reflection',
    label: 'Refleksi',
    items: [
      { id: 'reviews', label: 'Review', icon: 'reviews' },
      { id: 'settings', label: 'Pengaturan', icon: 'settings' }
    ]
  }
];

const MOBILE_PRIMARY_TABS = [
  { id: 'overview', label: 'Beranda', icon: 'overview' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'tasks', label: 'Tugas', icon: 'tasks' },
  { id: 'calendar', label: 'Kalender', icon: 'calendar' }
];

const ROUTE_RENDERERS = {
  overview: renderOverview,
  inbox: renderInboxView,
  tasks: renderTasksView,
  projects: renderProjectsView,
  activities: renderActivitiesView,
  calendar: renderCalendarView,
  goals: renderGoalsView,
  notes: renderNotesView,
  finance: renderFinanceView,
  health: renderHealthView,
  reviews: renderReviewsView,
  domains: renderDomainsView,
  settings: renderSettingsView
};

const appRoot = document.getElementById('app');

const initialTheme = applyThemeMode(getThemeMode());
const state = {
  route: 'overview',
  routeParams: {},
  db: null,
  modeLabel: 'Memeriksa…',
  networkLabel: navigator.onLine ? 'Online (tidak diperlukan)' : 'Offline',
  detailMessage: '',
  themeMode: initialTheme.mode,
  drawerOpen: false
};

const navButtons = new Map();
const bottomButtons = new Map();
const themeControls = [];
const mainEl = el('main', { className: 'content', id: 'main-content', tabindex: '-1' });
let drawerBackdrop;
let drawerEl;

function createThemeSegmented() {
  const wrap = el('div', { className: 'theme-segmented', role: 'group', 'aria-label': 'Pilih tema tampilan' });
  const options = [
    { mode: 'light', label: 'Terang', icon: 'sun' },
    { mode: 'dark', label: 'Gelap', icon: 'moon' },
    { mode: 'system', label: 'Sistem', icon: 'monitor' }
  ];
  const btns = [];

  for (const opt of options) {
    const btn = el(
      'button',
      {
        type: 'button',
        className: 'theme-seg-btn',
        'aria-label': `Tema ${opt.label}`,
        onClick: () => setThemeMode(opt.mode)
      },
      icon(opt.icon, 'sm'),
      el('span', { text: opt.label })
    );
    btns.push({ mode: opt.mode, btn });
    wrap.append(btn);
  }

  themeControls.push(btns);
  return wrap;
}

function syncThemeControls() {
  for (const group of themeControls) {
    for (const { mode, btn } of group) {
      const active = state.themeMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }
}

function setThemeMode(mode) {
  const res = applyThemeMode(mode);
  state.themeMode = res.mode;
  syncThemeControls();
}

function setDrawerOpen(next) {
  state.drawerOpen = Boolean(next);
  if (drawerBackdrop) drawerBackdrop.hidden = !state.drawerOpen;
  if (drawerEl) drawerEl.hidden = !state.drawerOpen;
}

function buildBrandBlock(subText = 'Offline · Lokal') {
  return el(
    'div',
    { className: 'brand' },
    el('span', { className: 'brand-mark', text: 'N', 'aria-hidden': 'true' }),
    el('div', {},
      el('div', { className: 'brand-name', text: 'An-Nizam OS' }),
      el('div', { className: 'brand-sub', text: subText })
    )
  );
}

function buildShell() {
  // Desktop sidebar with 4 groups
  const navGroupsWrap = el('nav', { className: 'nav-groups', 'aria-label': 'Navigasi utama' });
  for (const group of NAV_GROUPS) {
    const groupEl = el('div', { className: 'nav-group' },
      el('span', { className: 'nav-group-label', text: group.label })
    );
    for (const item of group.items) {
      const btn = el(
        'button',
        {
          type: 'button',
          className: 'nav-item',
          onClick: () => navigate(item.id)
        },
        icon(item.icon),
        el('span', { text: item.label })
      );
      if (!navButtons.has(item.id)) navButtons.set(item.id, []);
      navButtons.get(item.id).push(btn);
      groupEl.append(btn);
    }
    navGroupsWrap.append(groupEl);
  }

  const sidebar = el(
    'aside',
    { className: 'sidebar' },
    buildBrandBlock('Offline · Lokal'),
    navGroupsWrap,
    el('div', { className: 'sidebar-footer' }, createThemeSegmented())
  );

  // Mobile sticky topbar
  const mobileTopbar = el(
    'header',
    { className: 'mobile-topbar' },
    buildBrandBlock('Offline'),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-ghost btn-sm btn-icon',
        'aria-label': 'Buka semua menu',
        onClick: () => setDrawerOpen(true)
      },
      icon('menu')
    )
  );

  // Mobile 5-slot bottom navigation bar
  const bottomNav = el('nav', { className: 'mobile-bottomnav', 'aria-label': 'Navigasi cepat' });
  for (const tab of MOBILE_PRIMARY_TABS) {
    const btn = el(
      'button',
      {
        type: 'button',
        className: 'bottomnav-item',
        onClick: () => navigate(tab.id)
      },
      icon(tab.icon),
      el('span', { text: tab.label })
    );
    bottomButtons.set(tab.id, btn);
    bottomNav.append(btn);
  }
  const moreBtn = el(
    'button',
    {
      type: 'button',
      className: 'bottomnav-item',
      'aria-label': 'Buka menu modul lainnya',
      onClick: () => setDrawerOpen(true)
    },
    icon('menu'),
    el('span', { text: 'Menu' })
  );
  bottomButtons.set('more', moreBtn);
  bottomNav.append(moreBtn);

  // Mobile full-module drawer sheet
  drawerBackdrop = el('div', {
    className: 'drawer-backdrop',
    hidden: true,
    onClick: () => setDrawerOpen(false)
  });

  drawerEl = el(
    'aside',
    {
      className: 'mobile-drawer',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Semua modul An-Nizam OS',
      hidden: true
    },
    el('div', { className: 'panel-head' },
      el('strong', { className: 'panel-title', text: 'Semua Modul' }),
      el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm btn-icon',
        'aria-label': 'Tutup menu',
        onClick: () => setDrawerOpen(false)
      }, icon('close', 'sm'))
    )
  );

  for (const group of NAV_GROUPS) {
    const gEl = el('div', { className: 'nav-group' },
      el('span', { className: 'nav-group-label', text: group.label }),
      el('div', { className: 'drawer-grid' },
        group.items.map((item) => {
          const btn = el(
            'button',
            {
              type: 'button',
              className: 'nav-item',
              onClick: () => {
                setDrawerOpen(false);
                navigate(item.id);
              }
            },
            icon(item.icon),
            el('span', { text: item.label })
          );
          if (!navButtons.has(item.id)) navButtons.set(item.id, []);
          navButtons.get(item.id).push(btn);
          return btn;
        })
      )
    );
    drawerEl.append(gEl);
  }
  drawerEl.append(
    el('div', { className: 'sidebar-footer' },
      el('span', { className: 'nav-group-label', text: 'Tema' }),
      createThemeSegmented()
    )
  );

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.drawerOpen) setDrawerOpen(false);
  });

  syncThemeControls();
  clear(appRoot);
  appRoot.append(mobileTopbar, sidebar, mainEl, bottomNav, drawerBackdrop, drawerEl);
}

function updateNavActive() {
  for (const [id, btns] of navButtons.entries()) {
    const active = state.route === id;
    for (const btn of btns) {
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }
  }
  const primaryIds = new Set(MOBILE_PRIMARY_TABS.map((t) => t.id));
  for (const [id, btn] of bottomButtons.entries()) {
    const active = id === 'more' ? !primaryIds.has(state.route) : state.route === id;
    btn.classList.toggle('is-active', active);
    if (active && id !== 'more') btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
}

async function renderCurrentRoute() {
  updateNavActive();
  const ctx = {
    db: state.db,
    modeLabel: state.modeLabel,
    networkLabel: state.networkLabel,
    detailMessage: state.detailMessage,
    themeMode: state.themeMode,
    setThemeMode,
    navigate
  };
  const render = ROUTE_RENDERERS[state.route] || renderOverview;
  await render(mainEl, ctx, state.routeParams);
}

function navigate(route, params = {}) {
  const sameRoute = route === state.route && JSON.stringify(params) === JSON.stringify(state.routeParams);
  if (sameRoute && mainEl.childNodes.length) return;
  state.route = route;
  state.routeParams = params;
  setDrawerOpen(false);
  renderCurrentRoute()
    .then(() => window.scrollTo?.({ top: 0 }))
    .catch((error) => {
      console.error(error);
      clear(mainEl);
      mainEl.append(
        el('section', { className: 'panel' },
          el('h2', { className: 'panel-title', text: 'Terjadi kesalahan' }),
          el('p', { className: 'muted small', text: error?.message ?? String(error) })
        )
      );
    });
}

async function boot() {
  buildShell();

  const onNetworkChange = () => {
    state.networkLabel = navigator.onLine ? 'Online (tidak diperlukan)' : 'Offline';
    if (state.route === 'overview') renderCurrentRoute();
  };
  window.addEventListener('online', onNetworkChange);
  window.addEventListener('offline', onNetworkChange);

  if (!isTauriRuntime()) {
    state.modeLabel = 'Mode preview browser';
    state.detailMessage = 'Jalankan lewat `npm run tauri -- dev` untuk menguji SQLite lokal.';
    await renderCurrentRoute();
    return;
  }

  try {
    state.db = await initializeDatabase();
    state.modeLabel = 'Siap';
    await renderCurrentRoute();
  } catch (error) {
    state.db = null;
    state.modeLabel = 'Perlu konfigurasi';
    state.detailMessage = `Database belum siap: ${error?.message ?? String(error)}`;
    console.error(error);
    await renderCurrentRoute();
  }
}

boot();
