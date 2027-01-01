import './assets/app.css';
import { initializeDatabase, isTauriRuntime } from './core/database.js';
import { clear, el } from './core/dom.js';
import { applyTheme, getInitialTheme, toggleTheme } from './core/theme.js';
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

const NAV_ITEMS = [
  { id: 'overview', label: 'Dashboard' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'tasks', label: 'Tugas' },
  { id: 'projects', label: 'Proyek' },
  { id: 'activities', label: 'Kegiatan' },
  { id: 'calendar', label: 'Kalender' },
  { id: 'goals', label: 'Target' },
  { id: 'notes', label: 'Catatan' },
  { id: 'finance', label: 'Finansial' },
  { id: 'health', label: 'Kesehatan' },
  { id: 'reviews', label: 'Review' },
  { id: 'domains', label: 'Domain' },
  { id: 'settings', label: 'Pengaturan' }
];

const appRoot = document.getElementById('app');

const state = {
  route: 'overview',
  routeParams: {},
  db: null,
  modeLabel: 'Memeriksa…',
  networkLabel: navigator.onLine ? 'Online (tidak diperlukan)' : 'Offline',
  detailMessage: '',
  theme: applyTheme(getInitialTheme())
};

const navButtons = new Map();
const themeButtons = [];
const mainEl = el('main', { className: 'content', id: 'main-content' });

function themeButtonLabel() {
  return state.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap';
}

function updateThemeButtons() {
  const label = themeButtonLabel();
  for (const btn of themeButtons) {
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(state.theme === 'dark'));
    btn.setAttribute('aria-label', `Ganti ke ${label.toLowerCase()}`);
  }
}

function makeThemeButton(extraClass = '') {
  const btn = el('button', {
    type: 'button',
    className: `theme-btn ${extraClass}`.trim(),
    onClick: () => {
      state.theme = toggleTheme();
      updateThemeButtons();
    }
  });
  themeButtons.push(btn);
  return btn;
}

function buildShell() {
  const topbar = el(
    'div',
    { className: 'mobile-topbar' },
    el('div', {},
      el('div', { className: 'brand-name', text: 'An-Nizam OS' }),
      el('div', { className: 'brand-sub', text: 'Offline · M4' })
    ),
    makeThemeButton('theme-btn-mobile')
  );

  const navList = el('nav', { className: 'nav-list', 'aria-label': 'Navigasi utama' });
  for (const item of NAV_ITEMS) {
    const btn = el(
      'button',
      {
        type: 'button',
        className: 'nav-item',
        onClick: () => navigate(item.id)
      },
      el('span', { text: item.label }),
      item.tag ? el('span', { className: 'nav-tag', text: item.tag }) : null
    );
    navButtons.set(item.id, btn);
    navList.append(btn);
  }

  const sidebar = el(
    'aside',
    { className: 'sidebar' },
    el('div', { className: 'brand' },
      el('div', {},
        el('div', { className: 'brand-name', text: 'An-Nizam OS' }),
        el('div', { className: 'brand-sub', text: 'Offline · Lokal' })
      )
    ),
    navList,
    makeThemeButton()
  );

  updateThemeButtons();
  clear(appRoot);
  appRoot.append(topbar, sidebar, mainEl);
}

function updateNavActive() {
  for (const [id, btn] of navButtons.entries()) {
    const active = state.route === id;
    btn.classList.toggle('is-active', active);
    if (active) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  }
}

async function renderCurrentRoute() {
  updateNavActive();
  const ctx = {
    db: state.db,
    modeLabel: state.modeLabel,
    networkLabel: state.networkLabel,
    detailMessage: state.detailMessage,
    navigate,
    toggleTheme: () => {
      state.theme = toggleTheme();
      updateThemeButtons();
    }
  };

  if (state.route === 'overview') {
    await renderOverview(mainEl, ctx);
    return;
  }
  if (state.route === 'inbox') {
    await renderInboxView(mainEl, ctx);
    return;
  }
  if (state.route === 'tasks') {
    await renderTasksView(mainEl, ctx, state.routeParams);
    return;
  }
  if (state.route === 'projects') {
    await renderProjectsView(mainEl, ctx, state.routeParams);
    return;
  }
  if (state.route === 'activities') {
    await renderActivitiesView(mainEl, ctx, state.routeParams);
    return;
  }
  if (state.route === 'calendar') {
    await renderCalendarView(mainEl, ctx, state.routeParams);
    return;
  }
  if (state.route === 'goals') {
    await renderGoalsView(mainEl, ctx);
    return;
  }
  if (state.route === 'notes') {
    await renderNotesView(mainEl, ctx, state.routeParams);
    return;
  }
  if (state.route === 'finance') {
    await renderFinanceView(mainEl, ctx);
    return;
  }
  if (state.route === 'health') {
    await renderHealthView(mainEl, ctx);
    return;
  }
  if (state.route === 'reviews') {
    await renderReviewsView(mainEl, ctx);
    return;
  }
  if (state.route === 'domains') {
    await renderDomainsView(mainEl, ctx);
    return;
  }
  if (state.route === 'settings') {
    await renderSettingsView(mainEl, ctx);
    return;
  }
}

function navigate(route, params = {}) {
  const sameRoute = route === state.route && JSON.stringify(params) === JSON.stringify(state.routeParams);
  if (sameRoute && mainEl.childNodes.length) return;
  state.route = route;
  state.routeParams = params;
  renderCurrentRoute().catch((error) => {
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
