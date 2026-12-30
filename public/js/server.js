// server.js — talks to the Worker: loads and saves study data, runs the WaniKani sync

import { getState, set, persist, onSyncedChange, syncedData, replaceSynced } from './state.js';
import { mergeManual, hasStudyData } from './merge.js';
import { t } from './i18n.js';
import { escapeHtml } from './utils.js';

export class ApiError extends Error {
  constructor(message, { error, detail } = {}) { super(message); this.code = error; this.detail = detail; }
}

// `code` is the Worker's short name for the problem
export async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body)
  });
  if (res.status === 401) {
    location.reload(); // session ended: the Worker now serves the lock page
    return new Promise(() => {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 409) throw new ApiError(data.message || `${t('error.server')} (${res.status})`, data);
  return { status: res.status, data };
}

// ---- Study data ----
// localStorage keeps a copy, so nothing is lost offline. `sync.dirty` marks changes
// the server doesn't have yet; `sync.version` is the server version they are based on.

function reconcile({ version, state: remote }) {
  const local = getState();
  const { dirty } = local.sync;
  if (!remote) {
    local.sync = { version, dirty: dirty || hasStudyData(local.manual) };
  } else if (dirty && local.sync.version === version) {
    // Only this device changed: keep local and send it
  } else if (dirty || (local.sync.version === null && hasStudyData(local.manual))) {
    replaceSynced({ ...remote, manual: mergeManual(remote.manual, local.manual) });
    local.sync = { version, dirty: true };
  } else {
    replaceSynced(remote);
    local.sync = { version, dirty: false };
  }
  persist();
  if (local.sync.dirty) schedulePush();
}

let pushTimer = null;
let pushing = null;
let changes = 0; // counts edits, to notice one made while a save is in flight

function schedulePush(ms = 600) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => flush().catch(() => {}), ms);
}

async function push() {
  const sync = () => getState().sync;
  while (sync().dirty) {
    const sent = changes;
    const { status, data } = await api('PUT', '/api/state', { base: sync().version || 0, state: syncedData() });
    if (status === 409) {
      reconcile(data);
      window.dispatchEvent(new CustomEvent('datachange'));
      continue;
    }
    getState().sync = { version: data.version, dirty: changes !== sent };
    persist();
  }
}

// Saves unsent changes now. Rejects if the server can't be reached.
export function flush() {
  clearTimeout(pushTimer);
  pushing ??= push()
    .then(() => window.dispatchEvent(new CustomEvent('savestatus', { detail: { ok: true } })))
    .catch(e => {
      window.dispatchEvent(new CustomEvent('savestatus', { detail: { ok: false } }));
      schedulePush(30000);
      throw e;
    })
    .finally(() => { pushing = null; });
  return pushing;
}

onSyncedChange(() => { changes++; schedulePush(); });
window.addEventListener('online', () => { if (getState().sync.dirty) schedulePush(0); });

// Phones keep pages open for days: pick up changes from other devices on return
document.addEventListener('visibilitychange', async () => {
  if (getState().sync.version === null) return;
  if (document.visibilityState === 'hidden') {
    if (getState().sync.dirty) flush().catch(() => {});
    return;
  }
  try {
    const { data } = await api('GET', '/api/state');
    if (pushing || data.version === getState().sync.version) return;
    reconcile(data);
    window.dispatchEvent(new CustomEvent('datachange'));
  } catch { /* offline: try again next time */ }
});

export async function loadAll() {
  const { data } = await api('GET', '/api/data');
  if (!pushing) reconcile(data.saved);
  set('cache', data.wk);
}

export async function signOut(allDevices) {
  let saved = true;
  try { await flush(); } catch { saved = false; }
  await api('POST', allDevices ? '/api/signout-all' : '/api/signout');
  // Unsent changes stay on this device and are merged at the next sign-in
  if (saved) localStorage.removeItem('shinchoku.v2');
  location.reload();
}

// ---- WaniKani ----
let syncError = '';

export async function syncWaniKani(onStep) {
  try {
    for (const part of ['profile', 'assignments', 'reviewStats', 'kanji', 'vocabulary']) {
      onStep(part);
      while ((await api('POST', `/api/sync/${part}`)).data.more);
    }
    await loadAll();
    syncError = '';
  } catch (e) {
    syncError = e.message;
    throw e;
  }
}

// Shown on pages that need WaniKani data before there is any
export function noDataTemplate() {
  return `<div class="page-placeholder"><div class="big-ja">—</div><h2>${escapeHtml(t('sync.none'))}</h2>${
    syncError ? `<p>${escapeHtml(syncError)}</p>` : ''}</div>`;
}
