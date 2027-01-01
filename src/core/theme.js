const STORAGE_KEY = 'an-nizam-theme-mode';
export const THEME_MODES = ['light', 'dark', 'system'];

let mediaQueryListenerBound = false;

function getSystemTheme() {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function getThemeMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

export function resolveTheme(mode = getThemeMode()) {
  if (mode === 'light' || mode === 'dark') return mode;
  return getSystemTheme();
}

export function applyThemeMode(mode) {
  const safeMode = THEME_MODES.includes(mode) ? mode : 'system';
  const resolved = resolveTheme(safeMode);

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themeMode = safeMode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#0f1613' : '#1f4e3d');
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, safeMode);
  } catch {
    // Ignore storage errors
  }

  bindSystemThemeListener();
  return { mode: safeMode, resolved };
}

export function cycleThemeMode() {
  const order = ['light', 'dark', 'system'];
  const current = getThemeMode();
  const next = order[(order.indexOf(current) + 1) % order.length];
  return applyThemeMode(next);
}

function bindSystemThemeListener() {
  if (mediaQueryListenerBound || typeof window === 'undefined' || !window.matchMedia) return;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (getThemeMode() === 'system') {
      const resolved = getSystemTheme();
      document.documentElement.dataset.theme = resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0f1613' : '#1f4e3d');
    }
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange);
  }
  mediaQueryListenerBound = true;
}
