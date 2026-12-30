# 進捗 Shinchoku

A private, single-user Japanese study app built on the WaniKani API. One Cloudflare Worker serves the site and its API, with study data in a D1 database. Signed-out visitors see only 進. No analytics, no tracking.

```
進
SHINCHOKU
```

---

## Features

### 今 Today page
- **One button** starts a session of 5, 15 or 30 minutes: mistakes due, then conjugation, then reading. Five minutes counts as a full study day
- **Weekly goal** of 5 days out of 7, shown ahead of the streak
- **Mistake list** — what you miss comes back after 1, 3, 7, 14 and 30 days; another miss goes back to 1. You can add your own words, kanji, grammar and comprehension mistakes
- **Restart** after 3 or more days away: at most 15 reviews a day, the rest spread over two weeks
- **WaniKani advice** — no new lessons when Apprentice is over 100 or more than 50 reviews wait, otherwise 5 to 10

### 📖 Read and quiz
- **A short passage** at N5–N4 level with this week's WaniKani kanji and the verb form you're practising, or your own pasted text
- Read, write what it was about, answer four questions, then see the lines that prove each answer
- **Smart furigana** follows your WaniKani stages: shown for kanji you haven't started, on tap at Apprentice, hidden from Guru. The kanji check marks ones you know from elsewhere
- **Tap a word** for its reading, again for its meaning and how the verb was formed. Missed questions, and words you look up in more than one passage, join the mistake list
- Claude writes the text and the first three questions; plain code checks them and makes the verb question. At most 10 requests a day, and every passage is kept

### 🏠 Below Today
- **Identity strip** — your name, motto, target, avatar (all editable via secret unlock mode)
- **Pace verdict** — traffic-light status (🟢 On pace / 🟡 Slightly behind / 🔴 Behind pace) with projected level by exam day
- **JLPT countdown** with composite readiness % (weighted WK / grammar / Tobira)
- **Daily kanji** — rotates through your known kanji deterministically each day
- **Quick stats** grid

### 🔤 Verbs page
- **Eight steps**, from verb groups to the causative-passive. Each has a short explanation, five examples and typed drills
- The next step opens at **17 right in your last 20** (85%). Retries and "say aloud" don't count
- Drills: type the form, fill the blank, go back to the dictionary form, say aloud
- Answers in kana, kanji or romaji. A miss shows the rule, and the word comes back later
- **Weak spots** by form and verb ending. Conjugation is plain code with unit tests, not AI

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

### 🎛 Extras
- **Bilingual** — toggle English ↔ 日本語 anytime, every label translates
- **Dark mode** — sumi-ink themed (☀/☾ button in header)
- **Secret edit mode** — triple-click the 進 brand mark to unlock inline editing for your name, motto, target, and avatar (gold underline appears on editable fields; press × on the ✎ badge to lock)
- **Mobile responsive** — bottom tab bar, scaled typography
- **Offline-friendly** — keeps a copy in the browser; changes made offline are saved to the server later

---

## Setup

You need a free Cloudflare account and a [WaniKani API token](https://www.wanikani.com/settings/personal_access_tokens) (read-only is enough).

```bash
npm install
npx wrangler login
npx wrangler d1 create shinchoku      # copy the printed database_id into wrangler.jsonc
npx wrangler d1 migrations apply shinchoku --remote
npx wrangler deploy                   # locked until the secrets below are set
```

Then set the secrets, one at a time:

```bash
node scripts/hash-passphrase.mjs
openssl rand -base64 48 | npx wrangler secret put COOKIE_KEY
npx wrangler secret put WANIKANI_TOKEN
```

Optional, for Read and quiz: create a key in the [Claude Console](https://platform.claude.com/), which is billed separately from a claude.ai plan, and save it. Without it, everything else works.

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

The model is `CLAUDE_MODEL` in `wrangler.jsonc`.

Open the address `wrangler deploy` printed, triple-tap 進 and type the passphrase. To bring data over from v2, use Settings → Export data in the old copy and Settings → Import data in the new one.

- **Change the passphrase:** run `node scripts/hash-passphrase.mjs` again. This also signs out every device.
- **Deploy a new version:** `npx wrangler d1 migrations apply shinchoku --remote`, then `npx wrangler deploy`.

### Run it locally

Put `PASSPHRASE_HASH` (from `node scripts/hash-passphrase.mjs --print`), `COOKIE_KEY` and `WANIKANI_TOKEN` in a file named `.dev.vars` (ignored by git), as `NAME=value` lines. Add `ANTHROPIC_API_KEY` to try Read and quiz. Then:

```bash
npx wrangler d1 migrations apply shinchoku --local
npm run dev
npm test
```

Use Chrome or Firefox for `localhost`. Safari refuses secure cookies there.

---

## File structure

```
shinchoku/
├── wrangler.jsonc         ← Cloudflare configuration
├── migrations/            ← database schema
├── scripts/               ← passphrase hashing, dictionary, tokenizer files
├── test/                  ← unit tests (npm test)
├── worker/                ← runs on Cloudflare, before every file
│   ├── index.js           ← routes, daily sync
│   ├── auth.js            ← session cookie, sign-in, guess limit
│   ├── lock-page.js       ← what signed-out visitors see
│   ├── state.js           ← saves study data
│   ├── wanikani.js        ← WaniKani sync and daily review counts
│   ├── passages.js        ← asks Claude for passages, saves them, daily limit
│   └── quiz.js            ← what is asked of Claude, and the checks on its answer
└── public/                ← the app; only served when signed in
    ├── index.html
    ├── css/
    ├── data/              ← JLPT kanji lists, dictionary (words.json)
    ├── vendor/            ← tokenizer, copied from node_modules (not in git)
    └── js/
        ├── app.js         ← boot + wiring
        ├── state.js       ← state + browser copy
        ├── server.js      ← loads, saves and syncs through the Worker
        ├── merge.js       ← cleans and merges data (import, two devices)
        ├── import.js      ← import preview
        ├── activity.js    ← study days and streak
        ├── conjugate.js   ← conjugates verbs and adjectives
        ├── words.js       ← words and sentences for the drills
        ├── lessons.js     ← the eight steps and the rule behind each answer
        ├── drill.js       ← questions, answer checking, progress
        ├── question.js    ← the question card, and saving each answer
        ├── mistakes.js    ← mistake list and review schedule
        ├── plan.js        ← session blocks, weekly goal, WaniKani advice
        ├── today.js       ← the Today card
        ├── reader.js      ← a passage from reading to review
        ├── passages.js    ← gets passages, runs the tokenizer
        ├── reading.js     ← lookups, known kanji, corrected readings
        ├── japanese.js    ← words, verb forms and furigana rules
        ├── dictionary.js  ← word lookup
        └── pages/
```

Dictionary: [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project), the property of the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/), used under the Group's [licence](https://www.edrdg.org/edrdg/licence.html), by way of [jmdict-simplified](https://github.com/scriptin/jmdict-simplified). `scripts/build-dictionary.mjs` rebuilds the common-word subset. Word splitting: [kuromoji.js](https://github.com/takuyaa/kuromoji.js) (Apache 2.0) with the IPADIC dictionary; see `NOTICE.md` in the package.

Loaded from public CDNs:
- **Chart.js 4.4** — bar charts (24h forecast)
- **html2canvas 1.4** — PNG export for share page
- **Google Fonts** — Fraunces, Geist, JetBrains Mono, Noto Serif/Sans JP

No build step for the site: plain ES modules served as they are. npm is used for Wrangler (Cloudflare's tool), the Claude SDK in the Worker and the tokenizer files.

---

## Customization

| What | Where |
|------|-------|
| JLPT level and exam date | Settings |
| Tobira version | Settings → Tobira book version |
| WaniKani target level | Settings → WaniKani level target |
| Weekly study target | edit `WEEKLY_TARGET_MINUTES` in `public/js/pages/sessions.js` |
| Default motto / target | edit `DEFAULTS.identity` in `public/js/state.js` |
| Add grammar patterns | type and Enter on Home or via the session parser |
| JLPT kanji lists | edit `public/data/jlpt-kanji.json` directly |
| Roadmap phases | edit `phases` array in `public/js/pages/goals.js` |
| Theme colors | edit CSS variables at the top of `public/css/base.css` |

---

## Secret edit mode

Triple-click the 進 brand mark in the top-left of the header (within ~700ms) to toggle edit mode. A gold ✎ badge appears in the bottom-right. While unlocked:
- Click your **name**, **motto**, or **target** on the Home page to edit inline (Enter saves, Escape cancels)
- Click your **avatar** to upload an image (auto-resized to 192×192 JPEG, kept in localStorage)
- Click × on the unlock badge to relock

Motto and target are stored separately per language — edit them in EN mode and again in JA mode for full bilingual display.

---

## Share card

On the **Share** page:

- **Download PNG** → exports the share card at 1200×675 (suitable for Twitter, LinkedIn, OpenGraph)

---

## Privacy & security

- Every request goes through the Worker first. Without a valid session, all files and API routes are refused.
- The passphrase is stored only as a salted hash. Five wrong guesses block an address for 15 minutes.
- Sessions last 90 days. "Sign out all devices" in Settings ends them all at once.
- The WaniKani token is a Worker secret and never reaches the browser.
- The Claude API key is also a Worker secret. Claude is sent the conjugation you're on, this week's and known kanji, recent passage titles and any text you paste. Never your name, study history or what you wrote about a passage.
- The browser keeps a copy of your study data, which Sign out removes once it is saved. After "Sign out all devices", other devices keep their copy until they sign in and sign out.
- `html2canvas`, `Chart.js` and the fonts load from public CDNs.

---

## Troubleshooting

**"WaniKani rejected the API token"** — Create a new token and run `npx wrangler secret put WANIKANI_TOKEN` again.

**"Claude turned the request down"** — The message says why. If the credit balance is too low, add credits in the Claude Console.

**"Rate limited by WaniKani"** — Wait a minute and tap ↻.

**"The server isn't set up yet"** when signing in — `PASSPHRASE_HASH` or `COOKIE_KEY` is missing. See Setup.

**Error 1102 (exceeded resource limits)** — The free plan allows 10 ms of CPU per request. Try again; if it keeps happening at sign-in, lower `ITERATIONS` in `worker/passphrase.js`, use a longer passphrase and set `PASSPHRASE_HASH` again.

**PNG export looks blurry** — html2canvas exports at 2× by default. If you need higher resolution, edit the `scale: 2` value in `public/js/pages/share.js`.

**Data export / import** — Settings → Export data saves your sessions, milestones, grammar, Tobira chapters and settings. Import data previews a file, then adds only what is new.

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
