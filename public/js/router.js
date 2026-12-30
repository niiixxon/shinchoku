// router.js — hash-based router

import { $, escapeHtml } from './utils.js';

const ROUTES = {
  home: () => import('./pages/home.js'),
  session: () => import('./pages/session.js'),
  read: () => import('./pages/read.js'),
  mistakes: () => import('./pages/mistakes.js'),
  verbs: () => import('./pages/verbs.js'),
  practice: () => import('./pages/practice.js'),
  goals: () => import('./pages/goals.js'),
  sessions: () => import('./pages/sessions.js'),
  share: () => import('./pages/share.js')
};

let currentRoute = null;
let currentCleanup = null;

export async function navigate(route) {
  if (!ROUTES[route]) route = 'home';
  if (route === currentRoute) return;

  // Clean up previous page
  if (typeof currentCleanup === 'function') {
    try { currentCleanup(); } catch (e) { console.error(e); }
  }
  currentCleanup = null;

  const outlet = $('routerOutlet');
  if (!outlet) return;
  outlet.innerHTML = '';

  // Update nav (both desktop top nav and mobile bottom tab bar)
  const tab = ['session', 'mistakes', 'read'].includes(route) ? 'home' : route;
  document.querySelectorAll('.navlink, .bnavlink').forEach(a => {
    a.classList.toggle('active', a.dataset.route === tab);
  });

  try {
    const mod = await ROUTES[route]();
    if (typeof mod.render === 'function') {
      const result = mod.render(outlet);
      if (typeof result === 'function') currentCleanup = result;
      else if (result && typeof result.then === 'function') {
        const r = await result;
        if (typeof r === 'function') currentCleanup = r;
      }
    }
  } catch (e) {
    console.error('Route error:', e);
    outlet.innerHTML = `<div class="page-placeholder"><div class="big-ja">×</div><h2>Page failed to load</h2><p>${escapeHtml(e.message)}</p></div>`;
  }

  currentRoute = route;
  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function getRouteFromHash() {
  const hash = window.location.hash || '#/home';
  const match = hash.match(/^#\/([a-z]+)/);
  return match ? match[1] : 'home';
}

export function initRouter() {
  window.addEventListener('hashchange', () => navigate(getRouteFromHash()));
  navigate(getRouteFromHash());
}

export function getCurrentRoute() { return currentRoute; }
