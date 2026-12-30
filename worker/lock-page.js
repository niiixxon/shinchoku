// lock-page.js — all a signed-out visitor ever sees: 進, and a passphrase box after three taps

const PAGE = nonce => `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>進</title>
<style nonce="${nonce}">
  :root { color-scheme: light dark; --bg: #f5f1e8; --ink: #1a1612; --accent: #c8463a; --line: #d8cfb8; }
  @media (prefers-color-scheme: dark) { :root { --bg: #1f1e1d; --ink: #ece6d8; --accent: #e07a5f; --line: #4a4640; } }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; background: var(--bg); color: var(--ink); font-family: system-ui, sans-serif; }
  #mark { background: none; border: 0; padding: 1rem; font: 500 6rem/1 "Hiragino Mincho ProN", "Noto Serif JP", serif; color: var(--accent); touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
  #mark:focus:not(:focus-visible) { outline: none; }
  form { display: flex; gap: 0.5rem; margin-top: 1rem; }
  [hidden] { display: none !important; }
  input, form button { font-size: 16px; min-height: 44px; box-sizing: border-box; border: 1px solid var(--line); border-radius: 3px; background: transparent; color: inherit; padding: 0 0.8rem; }
  input { width: min(60vw, 16rem); }
  form button { background: var(--accent); border-color: var(--accent); color: #fff; min-width: 44px; }
  #msg { min-height: 1.5rem; margin: 0.8rem 1rem 0; font-size: 0.9rem; text-align: center; }
</style>
</head>
<body>
<button id="mark" type="button">進</button>
<form id="form" hidden>
  <input id="pass" type="password" autocomplete="current-password" aria-label="合言葉 / Passphrase" required>
  <button type="submit" aria-label="Sign in">→</button>
</form>
<p id="msg" role="status"></p>
<script nonce="${nonce}">
  const $ = id => document.getElementById(id);
  let taps = 0, timer;
  $('mark').addEventListener('click', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 700);
    if (++taps < 3) return;
    taps = 0;
    $('form').hidden = false;
    $('pass').focus();
  });
  const ja = (navigator.language || '').startsWith('ja');
  const messages = {
    wrong: ja ? '合言葉が違います' : 'Not the right passphrase',
    blocked: ja ? '15分後にもう一度お試しください' : 'Too many tries. Wait 15 minutes.',
    not_configured: ja ? 'サーバーの設定が未完了です' : "The server isn't set up yet"
  };
  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const button = $('form').querySelector('button');
    button.disabled = true;
    $('msg').textContent = '';
    try {
      const res = await fetch('/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: $('pass').value })
      });
      if (res.ok) { location.reload(); return; }
      const { error } = await res.json().catch(() => ({}));
      $('msg').textContent = messages[error] || (ja ? 'エラーが発生しました' : 'Something went wrong. Try again.');
    } catch {
      $('msg').textContent = ja ? '接続できません' : "Can't connect. Try again.";
    }
    button.disabled = false;
    $('pass').select();
  });
</script>
</body>
</html>`;

export function lockPage() {
  const nonce = crypto.randomUUID();
  return new Response(PAGE(nonce), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`
    }
  });
}
