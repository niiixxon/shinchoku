// app.js — main entry point

import { getState, set, save, resetAll, subscribe } from './state.js';
import { syncAll } from './api.js';
import { t, applyTranslations, setLanguage } from './i18n.js';
import { $, escapeHtml } from './utils.js';
import { initRouter, navigate } from './router.js';
import { initUnlock } from './unlock.js';

// --- Public-mode detection ---
function isPublicMode() {
  const params = new URLSearchParams(window.location.search);
  return params.get('public') === '1';
}

// --- Theme ---
function applyTheme() {
  const theme = getState().theme || 'light';
  document.body.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1f1e1d' : '#f5f1e8');
}
function toggleTheme() {
  const next = (getState().theme || 'light') === 'light' ? 'dark' : 'light';
  set('theme', next);
  applyTheme();
  // Charts read CSS vars — trigger redraw for current page
  window.dispatchEvent(new CustomEvent('datachange'));
}

// --- Sync status UI ---
function setSyncStatus(status, text) {
  const dot = $('syncDot');
  if (dot) dot.className = 'sync-dot' + (status === 'syncing' ? ' syncing' : status === 'error' ? ' error' : '');
  if ($('syncText')) $('syncText').textContent = text;
}
function setLoading(show, titleKey, detail) {
  $('loading').style.display = show ? 'flex' : 'none';
  if (show) {
    if (titleKey) $('loadingText').textContent = t(titleKey, titleKey);
    if (detail !== undefined) $('loadingDetail').textContent = detail;
  }
}
function showSetupError(msg) {
  const el = $('setupError');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
}

// --- Sync orchestration ---
export async function sync() {
  setSyncStatus('syncing', t('sync.syncing'));
  setLoading(true, 'loading.syncing', '…');
  try {
    const cache = await syncAll((step, detail) => {
      setLoading(true, 'loading.' + step, detail);
    });
    set('cache', cache);
    setLoading(false);
    setSyncStatus('ok', t('sync.synced'));
    // Notify all pages that data refreshed
    window.dispatchEvent(new CustomEvent('datachange'));
  } catch (e) {
    console.error(e);
    setLoading(false);
    setSyncStatus('error', e.message || t('sync.error'));
    if (!getState().cache) {
      // No cache, show setup again
      $('appView').style.display = 'none';
      $('setupView').style.display = 'block';
      showSetupError(e.message);
    }
  }
}

// --- Setup flow ---
function showSetup() {
  $('setupView').style.display = 'block';
  $('appView').style.display = 'none';
  setLoading(false);
}
function showApp() {
  $('setupView').style.display = 'none';
  $('appView').style.display = 'block';
}

function wireSetup() {
  $('connectBtn').addEventListener('click', async () => {
    const key = $('apiKeyInput').value.trim();
    const date = $('jlptDateInput').value;
    if (!key) { showSetupError('Please paste your API token.'); return; }
    set('apiKey', key);
    if (date) set('jlptDate', date);
    await sync();
    if (getState().cache) {
      showApp();
      initRouter();
    }
  });
}

// --- Settings modal ---
function wireSettings() {
  const modal = $('settingsModal');
  $('settingsBtn').addEventListener('click', () => {
    $('settingsApiKey').value = getState().apiKey || '';
    $('settingsJlptDate').value = getState().jlptDate;
    $('settingsTobiraBook').value = getState().tobiraBook;
    $('settingsWkTarget').value = getState().wkTarget;
    modal.classList.add('open');
  });
  $('settingsCancel').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => { if (e.target.id === 'settingsModal') modal.classList.remove('open'); });
  $('settingsSave').addEventListener('click', async () => {
    const newKey = $('settingsApiKey').value.trim();
    const keyChanged = newKey !== getState().apiKey;
    set('apiKey', newKey);
    set('jlptDate', $('settingsJlptDate').value);
    set('tobiraBook', $('settingsTobiraBook').value);
    set('wkTarget', parseInt($('settingsWkTarget').value) || 30);
    modal.classList.remove('open');
    if (keyChanged) await sync();
    else window.dispatchEvent(new CustomEvent('datachange'));
  });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('Disconnect WaniKani and erase all local progress data? This cannot be undone.')) return;
    resetAll();
    location.reload();
  });
  $('exportBtn').addEventListener('click', () => {
    const s = getState();
    const data = {
      exported: new Date().toISOString(),
      manual: s.manual,
      identity: s.identity,
      jlptDate: s.jlptDate,
      wkTarget: s.wkTarget,
      tobiraBook: s.tobiraBook
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shinchoku-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
  });
}

// --- Language toggle ---
function wireLanguage() {
  $('langToggle').addEventListener('click', (e) => {
    // Allow clicking specific lang options
    const opt = e.target.closest('.lang-opt');
    if (opt) {
      setLanguage(opt.dataset.lang);
    } else {
      // Click toggle background flips it
      setLanguage(getState().lang === 'en' ? 'ja' : 'en');
    }
  });
}

// --- Theme toggle ---
function wireTheme() {
  const btn = $('themeToggle');
  if (btn) btn.addEventListener('click', toggleTheme);
}

// --- (Bottom tab bar uses plain hash links; no menu wiring needed) ---

// --- Sync button + footer ---
function wireSyncButton() {
  $('syncBtn').addEventListener('click', () => sync());
}
function updateFooter() {
  const s = getState();
  if (s.cache) {
    if ($('footerSync')) $('footerSync').textContent = 'synced ' + new Date(s.cache.syncedAt).toLocaleString();
    if ($('footerCount')) $('footerCount').textContent = s.cache.assignments.length.toLocaleString() + ' ' + t('footer.tracked');
  }
}

// --- Boot ---
async function boot() {
  applyTheme();
  applyTranslations();
  wireLanguage();
  wireTheme();
  wireSetup();
  wireSettings();
  initUnlock();

  // Public-mode: render share page directly, skip API entirely
  if (isPublicMode()) {
    document.body.classList.add('public-mode');
    setLoading(false);
    showApp();
    // Force-route to share
    window.location.hash = '#/share';
    initRouter();
    return;
  }

  if (!getState().apiKey) {
    showSetup();
    return;
  }

  showApp();
  wireSyncButton();

  if (getState().cache) {
    // Show cached data immediately, sync in background
    initRouter();
    setSyncStatus('ok', t('sync.synced'));
    sync().catch(e => console.error('Background sync failed:', e));
  } else {
    await sync();
    if (getState().cache) initRouter();
    else showSetup();
  }
}

// Re-apply translations on language change
window.addEventListener('langchange', () => {
  applyTranslations();
  updateFooter();
});
window.addEventListener('datachange', updateFooter);
subscribe(updateFooter);

boot();
