// index.js — runs before every file and API route. Nothing passes without a valid session.

import { isConfigured, isSignedIn, signIn, signOut, clearOldAttempts } from './auth.js';
import { lockPage } from './lock-page.js';
import { json } from './http.js';
import { readState, writeState } from './state.js';
import { passagesApi } from './passages.js';
import { isPart, syncPart, readWaniKani, SyncError } from './wanikani.js';

const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
].join('; ');

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const { pathname } = url;
  const isRead = request.method === 'GET' || request.method === 'HEAD';

  // Never take a passphrase over an unencrypted connection
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    if (!isRead) return json({ error: 'https_required' }, 403);
    url.protocol = 'https:';
    return new Response(null, { status: 301, headers: { 'Location': url.href } });
  }

  // Changes must come from the app's own pages
  if (!isRead && request.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);

  const configured = isConfigured(env);
  if (pathname === '/login' && request.method === 'POST') {
    return configured ? signIn(request, env) : json({ error: 'not_configured' }, 503);
  }
  if (!configured || !await isSignedIn(request, env)) {
    return isRead && pathname === '/' ? lockPage() : json({ error: 'signed_out' }, 401);
  }

  if (pathname.startsWith('/api/')) return api(request, env, ctx, pathname);
  if (!isRead) return json({ error: 'method_not_allowed' }, 405);

  const asset = await env.ASSETS.fetch(request);
  const res = new Response(asset.body, asset);
  // Always check the session again, except for the tokenizer's large public files
  res.headers.set('Cache-Control', pathname.startsWith('/vendor/') && asset.ok ? 'private, max-age=2592000' : 'private, no-cache');
  res.headers.set('Content-Security-Policy', APP_CSP);
  return res;
}

async function api(request, env, ctx, pathname) {
  const route = `${request.method} ${pathname}`;
  if (route === 'GET /api/data') {
    const [state, wk] = await Promise.all([readState(env), readWaniKani(env)]);
    return json(`{"saved":${state},"wk":${wk}}`);
  }
  if (route === 'GET /api/state') return json(await readState(env));
  if (route === 'PUT /api/state') return writeState(request, env);
  if (pathname.startsWith('/api/passages')) return passagesApi(request, env, ctx, pathname);
  if (route === 'POST /api/signout') return signOut(env, false);
  if (route === 'POST /api/signout-all') return signOut(env, true);

  const part = pathname.slice('/api/sync/'.length);
  if (request.method === 'POST' && pathname.startsWith('/api/sync/') && isPart(part)) {
    try {
      return json({ more: await syncPart(env, part) });
    } catch (e) {
      if (!(e instanceof SyncError)) throw e;
      return json({ error: 'sync_failed', message: e.message }, 502);
    }
  }
  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    let res;
    try {
      res = await handle(request, env, ctx);
    } catch (e) {
      console.error(e);
      res = json({ error: 'server_error' }, 500);
    }
    res.headers.set('Strict-Transport-Security', 'max-age=31536000');
    res.headers.set('X-Content-Type-Options', 'nosniff');
    res.headers.set('Referrer-Policy', 'same-origin');
    res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  },

  // Three runs a day, matching "crons" in wrangler.jsonc
  async scheduled(event, env) {
    if (event.cron.startsWith('0 ')) {
      await syncPart(env, 'profile');
      await syncPart(env, 'kanji');
      await syncPart(env, 'vocabulary');
    } else if (event.cron.startsWith('10 ')) {
      await syncPart(env, 'assignments');
    } else {
      await syncPart(env, 'reviewStats');
      await clearOldAttempts(env);
    }
  }
};
