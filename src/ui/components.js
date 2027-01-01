import { clear, el } from '../core/dom.js';
import { icon } from './icons.js';

const DOMAIN_COLOR_MAP = {
  spiritual: 'var(--dom-spiritual)',
  akademik: 'var(--dom-akademik)',
  skill: 'var(--dom-skill)',
  finansial: 'var(--dom-finansial)',
  kesehatan: 'var(--dom-kesehatan)',
  sosial: 'var(--dom-sosial)'
};

export function getDomainColor(nameOrSlug) {
  const key = String(nameOrSlug ?? '').toLowerCase().trim();
  return DOMAIN_COLOR_MAP[key] || 'var(--sage)';
}

export function domainDot(nameOrSlug) {
  const dot = el('span', { className: 'domain-dot', 'aria-hidden': 'true' });
  dot.style.backgroundColor = getDomainColor(nameOrSlug);
  return dot;
}

export function pageHeader({ eyebrow, title, description, actions = [] }) {
  const copy = el(
    'div',
    { className: 'page-header-copy' },
    eyebrow ? el('p', { className: 'eyebrow', text: eyebrow }) : null,
    el('h1', { text: title }),
    description ? el('p', { text: description }) : null
  );
  const actionWrap = actions.length ? el('div', { className: 'item-actions' }, actions) : null;
  return el('header', { className: 'page-header' }, copy, actionWrap);
}

export function sectionHeader(title, actionNode = null) {
  return el(
    'div',
    { className: 'panel-head' },
    el('h2', { className: 'panel-title', text: title }),
    actionNode
  );
}

export function statCard({ label, value, small = false, onClick = null }) {
  const tag = onClick ? 'button' : 'div';
  const attrs = onClick ? { type: 'button', className: 'stat-card', onClick } : { className: 'stat-card' };
  return el(
    tag,
    attrs,
    el('span', { className: small ? 'stat-value stat-value-sm' : 'stat-value', text: value }),
    el('span', { className: 'stat-label', text: label })
  );
}

export function badge(text, tone = 'neutral') {
  const cls = tone === 'ok'
    ? 'pill pill-ok'
    : tone === 'gold'
      ? 'pill pill-gold'
      : tone === 'warn'
        ? 'pill pill-warn'
        : tone === 'danger'
          ? 'pill pill-danger'
          : 'pill';
  return el('span', { className: cls, text });
}

export function domainBadge(name) {
  if (!name) return null;
  return el('span', { className: 'pill' }, domainDot(name), name);
}

export function progressBar({ value, max, tone = 'default', label = '' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const fillCls = tone === 'gold'
    ? 'progress-fill is-gold'
    : tone === 'warn'
      ? 'progress-fill is-warn'
      : tone === 'danger'
        ? 'progress-fill is-danger'
        : 'progress-fill';

  const fill = el('div', { className: fillCls });
  fill.style.width = `${pct}%`;

  return el(
    'div',
    { className: 'progress-wrap' },
    el(
      'div',
      {
        className: 'progress-track',
        role: 'progressbar',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': String(pct),
        'aria-label': label || `Progres ${pct}%`
      },
      fill
    ),
    el('span', { className: 'progress-label', text: label || `${pct}%` })
  );
}

export function button({ label, variant = 'secondary', size = '', iconName = '', type = 'button', onClick, disabled = false, ariaLabel = '' }) {
  const cls = [
    'btn',
    `btn-${variant}`,
    size === 'sm' ? 'btn-sm' : '',
    !label && iconName ? 'btn-icon' : ''
  ].filter(Boolean).join(' ');

  return el(
    'button',
    {
      type,
      className: cls,
      onClick,
      disabled,
      'aria-label': ariaLabel || undefined
    },
    iconName ? icon(iconName, size === 'sm' ? 'sm' : '') : null,
    label ? el('span', { text: label }) : null
  );
}

export function collapsibleForm({ triggerLabel, bodyNode, defaultOpen = false, disabled = false }) {
  let open = defaultOpen;
  const bodyWrap = el('div', { className: 'collapsible-body' }, bodyNode);
  bodyWrap.hidden = !open;

  const toggleBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary btn-sm',
    disabled,
    'aria-expanded': String(open)
  });

  function syncBtn() {
    clear(toggleBtn);
    toggleBtn.append(
      icon(open ? 'close' : 'plus', 'sm'),
      el('span', { text: open ? 'Tutup Form' : triggerLabel })
    );
    toggleBtn.className = open ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm';
    toggleBtn.setAttribute('aria-expanded', String(open));
    bodyWrap.hidden = !open;
  }

  toggleBtn.addEventListener('click', () => {
    open = !open;
    syncBtn();
    if (open) {
      const firstInput = bodyWrap.querySelector('input, textarea, select');
      firstInput?.focus();
    }
  });

  syncBtn();

  return {
    toggleBtn,
    bodyWrap,
    setOpen(next) {
      open = Boolean(next);
      syncBtn();
    }
  };
}

export function emptyState({ iconName = '', title, description = '', actionLabel = '', onAction = null }) {
  return el(
    'div',
    { className: 'empty-state' },
    iconName ? icon(iconName, 'lg') : null,
    el('p', { className: 'empty-state-title', text: title }),
    description ? el('p', { className: 'empty-state-desc', text: description }) : null,
    actionLabel && onAction
      ? button({ label: actionLabel, variant: 'secondary', size: 'sm', onClick: onAction })
      : null
  );
}

export function feedbackNode() {
  return el('p', { className: 'feedback', role: 'status', 'aria-live': 'polite' });
}

export function showFeedback(node, text, kind = 'ok') {
  node.textContent = text;
  node.className = `feedback ${kind === 'error' ? 'feedback-error' : 'feedback-ok'}`;
}

export function confirmBar({ message, confirmLabel = 'Ya, hapus', onConfirm, onCancel }) {
  return el(
    'div',
    { className: 'confirm-bar' },
    el('span', { text: message }),
    el(
      'div',
      { className: 'item-actions' },
      button({ label: confirmLabel, variant: 'danger', size: 'sm', onClick: onConfirm }),
      button({ label: 'Batal', variant: 'ghost', size: 'sm', onClick: onCancel })
    )
  );
}

export function statusRow(label, value, tone = 'status-muted') {
  return el(
    'div',
    { className: 'status-row' },
    el('span', { text: label }),
    el('strong', { className: tone, text: value })
  );
}
