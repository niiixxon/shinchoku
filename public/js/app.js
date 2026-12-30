// app.js — main entry point

import { getState, set, resetAll, subscribe } from './state.js';
import { loadAll, syncWaniKani, flush, signOut } from './server.js';
import { activityByDate, currentStreak } from './activity.js';
import { t, applyTranslations, setLanguage } from './i18n.js';
import { $, todayISO, APP_VERSION } from './utils.js';
import { initRouter } from './router.js';
import { initUnlock } from './unlock.js';
import { wireImport } from './import.js';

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
  if (dot) dot.title = text;
}
function setLoading(show, titleKey, detail) {
  $('loading').style.display = show ? 'flex' : 'none';
  if (show) {
    if (titleKey) $('loadingText').textContent = t(titleKey, titleKey);
    if (detail !== undefined) $('loadingDetail').textContent = detail;
  }
}

// --- Sync orchestration ---
async function sync() {
  const firstTime = !getState().cache;
  setSyncStatus('syncing', t('sync.syncing'));
  if (firstTime) setLoading(true, 'loading.syncing', '…');
  try {
    await syncWaniKani(part => { if (firstTime) setLoading(true, 'loading.' + part); });
    setSyncStatus('ok', t('sync.synced'));
  } catch (e) {
    console.error(e);
    setSyncStatus('error', e.message || t('sync.error'));
  }
  setLoading(false);
  window.dispatchEvent(new CustomEvent('datachange'));
}

// --- Settings modal ---
function wireSettings() {
  const modal = $('settingsModal');
  $('settingsBtn').addEventListener('click', () => {
    $('settingsExamLevel').value = getState().examLevel;
    $('settingsJlptDate').value = getState().jlptDate;
    $('settingsTobiraBook').value = getState().tobiraBook;
    $('settingsWkTarget').value = getState().wkTarget;
    modal.classList.add('open');
  });
  $('settingsCancel').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => { if (e.target.id === 'settingsModal') modal.classList.remove('open'); });
  $('settingsSave').addEventListener('click', () => {
    if ($('settingsJlptDate').value) set('jlptDate', $('settingsJlptDate').value);
    set('examLevel', $('settingsExamLevel').value);
    set('tobiraBook', $('settingsTobiraBook').value);
    set('wkTarget', parseInt($('settingsWkTarget').value) || 30);
    modal.classList.remove('open');
    applyTranslations();
    window.dispatchEvent(new CustomEvent('datachange'));
  });
  $('resetBtn').addEventListener('click', async () => {
    if (!confirm(t('settings.resetConfirm'))) return;
    resetAll();
    modal.classList.remove('open');
    applyTheme();
    setLanguage(getState().lang);
    try { await flush(); } catch { alert(t('save.offline')); }
  });
  const leave = async allDevices => {
    try { await signOut(allDevices); } catch (e) { alert(e.message); }
  };
  $('signOutBtn').addEventListener('click', () => leave(false));
  $('signOutAllBtn').addEventListener('click', () => leave(true));
  wireImport(() => window.dispatchEvent(new CustomEvent('datachange')));
  $('exportBtn').addEventListener('click', () => {
    const s = getState();
    const data = {
      exported: new Date().toISOString(),
      manual: s.manual,
      identity: s.identity,
      jlptDate: s.jlptDate,
      examLevel: s.examLevel,
      wkTarget: s.wkTarget,
      tobiraBook: s.tobiraBook
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shinchoku-export-${todayISO()}.json`;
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
  window.addEventListener('savestatus', e => {
    if (!e.detail.ok) setSyncStatus('error', t('save.offline'));
    else if ($('syncDot').classList.contains('error')) setSyncStatus('ok', t('sync.synced'));
  });
}
function updateFooter() {
  const s = getState();
  if (s.cache) {
    if ($('footerSync')) $('footerSync').textContent = 'synced ' + new Date(s.cache.syncedAt).toLocaleString();
    if ($('footerCount')) $('footerCount').textContent = s.cache.assignments.length.toLocaleString() + ' ' + t('footer.tracked');
  }
}

// --- Boot ---
// --- Streak protection banner ---
function wireStreakBanner() {
  const banner = $('streakBanner');
  const text = $('streakBannerText');
  const markBtn = $('streakBannerMark');
  const closeBtn = $('streakBannerClose');
  if (!banner || !text) return;

  function dismissKey() { return `shinchoku.streakBannerDismissed.${todayISO()}`; }

  function checkAndShow() {
    // Don't show if dismissed for today
    if (localStorage.getItem(dismissKey())) {
      banner.style.display = 'none';
      return;
    }
    // Only show after 8pm local time
    const hour = new Date().getHours();
    if (hour < 20) {
      banner.style.display = 'none';
      return;
    }
    // Only show if today not yet logged
    if (activityByDate().has(todayISO())) {
      banner.style.display = 'none';
      return;
    }
    // Build message — include WK review count if available
    const cache = getState().cache;
    const reviewsAvailable = cache?.summary?.availableNow || 0;
    const lang = getState().lang;

    const streakLen = currentStreak();

    const msg = lang === 'ja'
      ? `${streakLen > 0 ? `${streakLen}日連続が危ない — ` : ''}今日はまだ勉強記録なし${reviewsAvailable > 0 ? ` · WK復習 ${reviewsAvailable} 件待ち` : ''}`
      : `${streakLen > 0 ? `${streakLen}-day streak at risk — ` : ''}today not yet logged${reviewsAvailable > 0 ? ` · ${reviewsAvailable} WK reviews waiting` : ''}`;
    text.textContent = msg;
    markBtn.textContent = lang === 'ja' ? '今日勉強した ✓' : 'Mark today studied ✓';
    banner.style.display = '';
  }

  // Mark today studied → close banner
  markBtn.addEventListener('click', () => {
    const tk = todayISO();
    const days = new Set(getState().manual?.studyDays || []);
    if (!days.has(tk)) {
      days.add(tk);
      set('manual.studyDays', Array.from(days).sort());
    }
    banner.style.display = 'none';
  });

  // Dismiss for today (resets at midnight)
  closeBtn.addEventListener('click', () => {
    localStorage.setItem(dismissKey(), '1');
    banner.style.display = 'none';
  });

  // Check now + every 5 minutes
  checkAndShow();
  setInterval(checkAndShow, 5 * 60 * 1000);
}


const STALE_MS = 60 * 60 * 1000;

async function boot() {
  $('appVersion').textContent = 'v' + APP_VERSION;
  applyTheme();
  applyTranslations();
  wireLanguage();
  wireTheme();
  wireSettings();
  wireSyncButton();
  initUnlock();

  let online = true;
  try {
    await loadAll();
  } catch (e) {
    console.error(e);
    online = false; // carry on with this browser's copy
  }
  applyTheme();
  applyTranslations();
  setLoading(false);
  $('appView').style.display = 'block';
  wireStreakBanner();
  initRouter();

  const { cache } = getState();
  if (!online) setSyncStatus('error', t('save.offline'));
  else if (!cache || Date.now() - new Date(cache.syncedAt) > STALE_MS) await sync();
  else setSyncStatus('ok', t('sync.synced'));
}

// Re-apply translations on language change
window.addEventListener('langchange', () => {
  applyTranslations();
  updateFooter();
});
window.addEventListener('datachange', updateFooter);
subscribe(updateFooter);

boot();
