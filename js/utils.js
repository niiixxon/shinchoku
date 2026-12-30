// utils.js — shared helpers

export const $ = id => document.getElementById(id);
export const $$ = sel => document.querySelectorAll(sel);

export function daysBetween(a, b) {
  const da = new Date(a); da.setHours(0,0,0,0);
  const db = new Date(b); db.setHours(0,0,0,0);
  return Math.round((db - da) / 86400000);
}

export function daysSince(iso) {
  return daysBetween(iso, new Date());
}

export function formatDate(iso, full) {
  const d = new Date(iso);
  if (full) return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortDate(iso) {
  const d = new Date(iso);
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
  return new Date().toISOString().slice(0, 10);
}

export function clamp(x, min, max) { return Math.max(min, Math.min(max, x)); }
