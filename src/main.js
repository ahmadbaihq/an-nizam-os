import './assets/fonts/fonts.css';
import './assets/tokens.css';
import './assets/app.css';
import logoUrl from './assets/logo.png';
import { initializeDatabase, isTauriRuntime } from './core/database.js';
import { parseIsoDate } from './core/calendar-utils.js';
import { clear, el } from './core/dom.js';
import { getTodayIsoDate } from './core/repositories/activities.js';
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
    id: 'utama',
    label: 'Utama',
    items: [
      { id: 'overview', label: 'Hari ini', icon: 'overview' },
      { id: 'inbox', label: 'Inbox', icon: 'inbox' },
      { id: 'tasks', label: 'Tugas', icon: 'tasks' }
    ]
  },
  {
    id: 'perencanaan',
    label: 'Perencanaan',
    items: [
      { id: 'calendar', label: 'Kalender', icon: 'calendar' },
      { id: 'notes', label: 'Catatan', icon: 'notes' },
      { id: 'projects', label: 'Proyek', icon: 'projects' },
      { id: 'activities', label: 'Aktivitas', icon: 'activities' }
    ]
  },
  {
    id: 'pilar',
    label: 'Pilar Hidup',
    items: [
      { id: 'goals', label: 'Target', icon: 'goals' },
      { id: 'finance', label: 'Keuangan', icon: 'finance' },
      { id: 'health', label: 'Kesehatan', icon: 'health' },
      { id: 'domains', label: 'Domain', icon: 'domains' }
    ]
  },
  {
    id: 'sistem',
    label: 'Sistem',
    items: [
      { id: 'reviews', label: 'Refleksi', icon: 'reviews' },
      { id: 'settings', label: 'Pengaturan', icon: 'settings' }
    ]
  }
];

const MOBILE_PRIMARY_TABS = [
  { id: 'overview', label: 'Hari ini', icon: 'overview' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'tasks', label: 'Tugas', icon: 'tasks' },
  { id: 'activities', label: 'Aktivitas', icon: 'activities' }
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

function formatShortToday() {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(parseIsoDate(getTodayIsoDate()));
}

function createThemeSegmented() {
  const wrap = el('div', { className: 'theme-segmented', role: 'group', 'aria-label': 'Pilih tema tampilan' });
  const options = [
    { mode: 'light', label: 'Terang' },
    { mode: 'dark', label: 'Gelap' },
    { mode: 'system', label: 'Sistem' }
  ];
  const btns = [];

  for (const opt of options) {
    const btn = el('button', {
      type: 'button',
      className: 'theme-seg-btn',
      text: opt.label,
      'aria-label': `Tema ${opt.label}`,
      onClick: () => setThemeMode(opt.mode)
    });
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

function buildShell() {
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
    el('div', { className: 'brand' },
      el('img', { className: 'brand-logo', src: logoUrl, alt: '', width: '26', height: '26' }),
      el('span', { className: 'brand-name', text: 'An-Nizam' })
    ),
    navGroupsWrap,
    el('div', { className: 'sidebar-footer' }, createThemeSegmented())
  );

  // Mobile sticky top bar ("An-Nizam" left, "Jum, 1 Jan" right)
  const mobileTopbar = el(
    'header',
    { className: 'mobile-topbar' },
    el('div', { className: 'brand-inline' },
      el('img', { className: 'brand-logo', src: logoUrl, alt: '', width: '24', height: '24' }),
      el('span', { className: 'brand-name', text: 'An-Nizam' })
    ),
    el('span', { className: 'mobile-date-label', text: formatShortToday() })
  );

  // Mobile 5-slot bottom nav (Hari ini, Inbox, Tugas, Aktivitas, Menu)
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

  // Mobile full-module bottom sheet drawer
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
    drawerEl.append(
      el('div', { className: 'nav-group' },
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
      )
    );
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
