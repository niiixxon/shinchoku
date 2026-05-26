# 進捗 Shinchoku — JLPT N3 Progress Tracker

A personal dashboard for tracking your path to JLPT N3, built on the WaniKani API. Self-contained static site — no build step, no backend, no analytics, no tracking. Drop it on any static host.

```
進
SHINCHOKU
JLPT N3 Tracker
```

---

## Features

### 🏠 Home page
- **Identity strip** — your name, motto, target, avatar (all editable via secret unlock mode)
- **Pace verdict** — traffic-light status (🟢 On pace / 🟡 Slightly behind / 🔴 Behind pace) with projected level by exam day
- **JLPT countdown** with composite readiness % (weighted WK / grammar / Tobira)
- **"What should I do today?"** — generates 3–6 prioritized recommendations
- **Daily kanji** — rotates through your known kanji deterministically each day
- **Quick stats** grid

### 📈 Practice page
- **Year-long streak heatmap** (GitHub-style) with current/best streak counters
- **Apprentice ceiling gauge** with health zones (the SRS pacing tool)
- **24-hour review forecast** chart
- **Danger zone** (leech list) — items below 75% accuracy from your review history
- **Kanji garden** — every kanji you've started, color-coded by SRS stage, with filter pills

### 🎯 Goals page
- **JLPT kanji coverage** cross-referenced against N5/N4/N3 lists
- Click any tier to see the actual learned vs. not-yet-learned kanji
- **JLPT vocabulary coverage** (estimated)
- **4-phase roadmap** (Foundations → N4 push → N3 core → Final stretch)
- **Custom milestones timeline** — add dated personal wins

### ⏱ Sessions page
- **Weekly study ring** (Apple Watch style) with category breakdown
- **Built-in stopwatch** — start, pause, resume, log to session history with category
- **Manual entry** form for backfilling sessions
- **Smart session parser** — paste any Claude session summary, auto-extracts grammar patterns, Tobira chapters, time spent, and vocabulary
- **Session log** — full history with category color-coding

### 🔗 Share page
- **Shareable status card** in 1200×675 (Twitter / OpenGraph size)
- **Download PNG** for any social platform
- **Public link** — URL with all your numbers embedded as parameters (no API key shared). Anyone opens it and sees a clean read-only view.

### 🎛 Extras
- **Bilingual** — toggle English ↔ 日本語 anytime, every label translates
- **Dark mode** — sumi-ink themed (☀/☾ button in header)
- **Secret edit mode** — triple-click the 進 brand mark to unlock inline editing for your name, motto, target, and avatar (gold underline appears on editable fields; press × on the ✎ badge to lock)
- **Mobile responsive** — hamburger nav, scaled typography
- **Offline-friendly** — caches your last sync; works without WaniKani briefly

---

## Setup

1. **Get a WaniKani API token.** Go to https://www.wanikani.com/settings/personal_access_tokens and click "Generate a new token." Read-only permissions are sufficient.
2. **Open the site.** Either host it (see below) or open `index.html` locally.
3. **Paste your token.** Confirm the JLPT exam date (defaults to December 6, 2026). Click **Connect WaniKani →**.

Your API token is stored only in your browser's `localStorage`. It is sent only to WaniKani's servers over HTTPS. No analytics, no third-party servers.

---

## Deployment

### Option 1 — GitHub Pages (recommended, free, custom domain support)

```bash
# 1. Create a new repo on GitHub (e.g. "shinchoku" or "japanese-tracker")
# 2. Clone it locally and copy all files in
git clone https://github.com/YOUR-USERNAME/shinchoku.git
cd shinchoku
cp -r /path/to/downloaded/* .

# 3. Push everything
git add .
git commit -m "Initial deploy"
git push origin main
```

Then in the GitHub web UI:
- Go to **Settings → Pages**
- **Source:** Deploy from a branch
- **Branch:** `main` / `(root)`
- Click **Save**

After about a minute, your site is live at `https://YOUR-USERNAME.github.io/shinchoku/`

To use a custom domain (e.g. `tracker.example.com`):
- Add a `CNAME` file at the repo root containing just your domain (one line)
- Configure DNS at your registrar: CNAME record pointing to `YOUR-USERNAME.github.io`
- In **Settings → Pages → Custom domain**, enter your domain

### Option 2 — Vercel (zero-config, ~30 seconds)

1. Go to https://vercel.com/new
2. Drag and drop the folder containing `index.html`
3. Done. Live URL printed immediately.

### Option 3 — Netlify Drop (no account needed)

1. Visit https://app.netlify.com/drop
2. Drag the folder onto the page
3. Live URL printed immediately. Optionally claim it with a free Netlify account to set a custom name.

### Option 4 — Local only

Double-click `index.html` and it opens in your browser. After your first WaniKani sync, all data caches locally and the app works offline (until the cache becomes stale).

### Option 5 — Self-hosted server (any static host)

`index.html` is the entry point. Serve the folder with any static file server:

```bash
# Python
python3 -m http.server 8000

# Node
npx serve .

# Caddy (one-line)
caddy file-server --listen :8000
```

Then visit http://localhost:8000

---

## File structure

```
shinchoku/
├── index.html              ← app shell + nav
├── README.md               ← this file
├── css/
│   ├── base.css           ← design tokens, themes, layout
│   ├── components.css     ← buttons, cards, tags, tooltips
│   └── pages.css          ← per-page styles
├── js/
│   ├── app.js             ← boot + wiring
│   ├── state.js           ← state + localStorage + pub/sub
│   ├── api.js             ← WaniKani fetcher (paginated)
│   ├── i18n.js            ← EN/JA translations
│   ├── router.js          ← hash router (lazy page loading)
│   ├── utils.js           ← shared helpers
│   ├── unlock.js          ← secret edit-mode unlock
│   ├── editable.js        ← contenteditable wiring
│   ├── parser.js          ← session text parser (regex engine)
│   └── pages/
│       ├── home.js
│       ├── practice.js
│       ├── goals.js
│       ├── sessions.js
│       └── share.js
└── data/
    └── jlpt-kanji.json    ← JLPT N5/N4/N3 kanji lists
```

External dependencies (all loaded from public CDNs, no install needed):
- **Chart.js 4.4** — bar charts (24h forecast)
- **html2canvas 1.4** — PNG export for share page
- **Google Fonts** — Fraunces, Geist, JetBrains Mono, Noto Serif/Sans JP

No build step, no bundler, no `package.json`, no `node_modules`. Just ES modules served as-is.

---

## Customization

| What | Where |
|------|-------|
| JLPT exam date | Settings → JLPT N3 Exam Date |
| Tobira version | Settings → Tobira book version |
| WaniKani target level | Settings → WaniKani level target |
| Weekly study target | edit `WEEKLY_TARGET_MINUTES` in `js/pages/sessions.js` |
| Default motto / target | edit `DEFAULTS.identity` in `js/state.js` |
| Add grammar patterns | type and Enter on Home or via the session parser |
| JLPT kanji lists | edit `data/jlpt-kanji.json` directly |
| Roadmap phases | edit `phases` array in `js/pages/goals.js` |
| Theme colors | edit CSS variables at the top of `css/base.css` |

---

## Secret edit mode

Triple-click the 進 brand mark in the top-left of the header (within ~700ms) to toggle edit mode. A gold ✎ badge appears in the bottom-right. While unlocked:
- Click your **name**, **motto**, or **target** on the Home page to edit inline (Enter saves, Escape cancels)
- Click your **avatar** to upload an image (auto-resized to 192×192 JPEG, kept in localStorage)
- Click × on the unlock badge to relock

Motto and target are stored separately per language — edit them in EN mode and again in JA mode for full bilingual display.

---

## Public sharing

On the **Share** page:

- **Download PNG** → exports the share card at 1200×675 (suitable for Twitter, LinkedIn, OpenGraph)
- **Copy public link** → generates a URL with all your displayed numbers embedded as query parameters. Example:
  ```
  https://you.github.io/shinchoku/?public=1&name=...&level=9&days=194&...
  ```
  Anyone who opens this URL sees a clean read-only view of your stats. **Your API token is NEVER included.** The page never even tries to call WaniKani in public mode.

- **Preview public view** → opens the public URL in a new tab so you can see what others will see

---

## Privacy & security

- API token lives in `localStorage` only, scoped to this origin
- No analytics, no telemetry, no third-party tracking scripts
- WaniKani API is the only external service contacted, and only when you sync
- `html2canvas` and `Chart.js` are loaded from public CDNs but do not transmit your data
- The public share URL contains numbers only — never your token, never identifying info beyond what you've added (name/motto/target are optional)
- Reset everything via **Settings → Disconnect & reset everything**

---

## Troubleshooting

**"Invalid API token"** — Regenerate at https://www.wanikani.com/settings/personal_access_tokens. Make sure you copied the full UUID format token.

**"Rate limited by WaniKani"** — Free tier allows 60 requests/minute. Initial sync makes several paginated requests; wait a minute and click the ↻ button.

**Initial sync is slow** — The kanji garden, leech list, and review-history streak heatmap require fetching review_statistics, all kanji/vocab subjects up to your level, and reviews. At higher WK levels this is a one-time multi-second load; subsequent syncs are incremental.

**PNG export looks blurry** — html2canvas exports at 2× by default. If you need higher resolution, edit the `scale: 2` value in `js/pages/share.js`.

**Public link is too long** — That's expected (all your stats are URL-encoded). Most messengers/social platforms handle 2,000-char URLs fine. For shorter links, run them through any URL shortener (bit.ly, tinyurl).

**Data export / import** — Settings → Export data downloads your manual logs (grammar, Tobira, milestones, sessions). To migrate to a new browser, paste the contents back into localStorage at key `shinchoku.v2`.

**Date picker / number input issues on iOS Safari** — known quirks of mobile Safari. Tap the field once to focus, again to open the native picker.

---

## Daily targets (the original plan)

| Activity | Time | Frequency |
|----------|------|-----------|
| WaniKani reviews | 20–30 min | Daily (non-negotiable) |
| Grammar sessions | 20–30 min | 4–5× per week |
| Tobira textbook | 20 min | 3× per week |
| Reading practice | 15–20 min | 3× per week |

Weekly study ring target defaults to **280 minutes** (≈4 hours, the floor for the above).

---

## Roadmap (the actual one — these are calendar dates, not features)

| Phase | When | Targets |
|-------|------|---------|
| 1. Foundations | May–Jun 2026 | N5 grammar complete, WaniKani L12, Tobira Ch. 1–4 |
| 2. N4 push | Jul–Aug 2026 | N4 grammar complete, WaniKani L19, Tobira 1 finish, JLPT registered |
| 3. N3 core | Sep–Oct 2026 | N3 grammar core, WaniKani L26, Tobira 2 started, weekly mocks |
| 4. Final stretch | Nov–Dec 2026 | Full mocks, weak-point drills, WaniKani L30, **exam day** |

**JLPT registration window opens August 2026.** The dashboard's pace verdict will turn yellow if you're projecting under L30 — that's your signal to push.

---

がんばって。
