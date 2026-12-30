// utils.js — shared helpers

export const APP_VERSION = '3.0-beta';

export const $ = id => document.getElementById(id);
export const $$ = sel => document.querySelectorAll(sel);

// Study dates are local 'YYYY-MM-DD' strings. `new Date('YYYY-MM-DD')` reads them
// as UTC (the previous day in the Americas), so always go through these helpers.
export function toLocalISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Date strings become local midnight; timestamps and Date objects pass through.
// Impossible dates such as 2026-02-31 give an Invalid Date.
export function parseLocalDate(value) {
  const m = typeof value === 'string' && value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return new Date(value);
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : new Date(NaN);
}

export function daysBetween(a, b) {
  const da = parseLocalDate(a); da.setHours(0,0,0,0);
  const db = parseLocalDate(b); db.setHours(0,0,0,0);
  return Math.round((db - da) / 86400000);
}

export function daysSince(iso) {
  return daysBetween(iso, new Date());
}

export function formatDate(iso, full) {
  const d = parseLocalDate(iso);
  if (full) return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortDate(iso) {
  const d = parseLocalDate(iso);
  return d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
}

export function relativeTime(iso) {
  const sec = (Date.now() - new Date(iso)) / 1000;
  if (sec < 60) return 'just now';
  if (sec < 3600) return Math.floor(sec / 60) + ' min ago';
  if (sec < 86400) return Math.floor(sec / 3600) + ' h ago';
  return Math.floor(sec / 86400) + ' d ago';
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]
  ));
}

// Only inline base64 images may go into a CSS url(); anything else returns ''.
export function safeImageUrl(url) {
  return /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(url || '') ? url : '';
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function todayISO() {
  return toLocalISO(new Date());
}

export function clamp(x, min, max) { return Math.max(min, Math.min(max, x)); }
