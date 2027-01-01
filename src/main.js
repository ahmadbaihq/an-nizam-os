import './assets/app.css';
import { initializeDatabase, isTauriRuntime } from './core/database.js';
import { clear, el } from './core/dom.js';
import { applyTheme, getInitialTheme, toggleTheme } from './core/theme.js';
import { renderDomainsView } from './modules/domains-view.js';
import { renderInboxView } from './modules/inbox-view.js';
import { renderOverview } from './modules/overview.js';

const NAV_ITEMS = [
  { id: 'overview', label: 'Ringkasan' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'domains', label: 'Domain' },
  { id: 'tasks', label: 'Tugas', tag: 'M1.3' },
  { id: 'projects', label: 'Proyek', tag: 'M1.3' },
  { id: 'activities', label: 'Kegiatan', tag: 'M1.4' }
];

const UPCOMING_INFO = {
  tasks: {
    eyebrow: 'TAHAP M1.3',
    title: 'Tugas',
    description: 'Modul Tugas (prioritas, deadline, estimasi, langkah berikutnya, hambatan, dan relasi ke proyek) akan dibangun di tahap M1.3. Item yang kamu ubah dari Inbox sudah tersimpan di tabel `tasks`.'
  },
  projects: {
    eyebrow: 'TAHAP M1.3',
    title: 'Proyek',
    description: 'Modul Proyek (kumpulan tugas dengan tujuan bersama dan progres otomatis) akan dibangun di tahap M1.3. Tabel `projects` sudah siap di skema v2.'
  },
  activities: {
    eyebrow: 'TAHAP M1.4',
    title: 'Kegiatan (3 Lapisan)',
    description: 'Modul Kegiatan akan memisahkan Template kegiatan, Jadwal rencana, dan Aktivitas aktual/spontan. Ketiga tabelnya sudah siap di skema v2.'
  }
};

const appRoot = document.getElementById('app');

const state = {
  route: 'overview',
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
      el('div', { className: 'brand-sub', text: 'Offline · M1.2' })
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
    navigate
  };

  if (state.route === 'overview') {
    await renderOverview(mainEl, ctx);
    return;
  }
  if (state.route === 'inbox') {
    await renderInboxView(mainEl, ctx);
    return;
  }
  if (state.route === 'domains') {
    await renderDomainsView(mainEl, ctx);
    return;
  }

  const info = UPCOMING_INFO[state.route];
  clear(mainEl);
  mainEl.append(
    el('header', { className: 'page-header' },
      el('p', { className: 'eyebrow', text: info.eyebrow }),
      el('h1', { text: info.title }),
      el('p', { className: 'muted', text: info.description })
    ),
    el('section', { className: 'panel mt-lg' },
      el('p', {
        className: 'muted small',
        text: 'Tidak ada data contoh bawaan yang dipaksakan. Semua isi sistem akan ditentukan sendiri oleh pengguna.'
      }),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary mt-sm',
        text: 'Kembali ke Ringkasan',
        onClick: () => navigate('overview')
      })
    )
  );
}

function navigate(route) {
  if (route === state.route && mainEl.childNodes.length) return;
  state.route = route;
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
