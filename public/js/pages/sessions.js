// pages/sessions.js — Step 5 — Sessions page

import { getState, set } from '../state.js';
import { t } from '../i18n.js';
import { $, escapeHtml, todayISO, toLocalISO, formatDate } from '../utils.js';
import { parseSessionText } from '../parser.js';

const CATEGORIES = [
  { id: 'daily',    en: 'Daily session', ja: '毎日の学習' },
  { id: 'wanikani', en: 'WaniKani', ja: 'WaniKani' },
  { id: 'grammar',  en: 'Grammar',  ja: '文法' },
  { id: 'tobira',   en: 'Tobira',   ja: 'Tobira' },
  { id: 'reading',  en: 'Reading',  ja: '読解' },
  { id: 'listening',en: 'Listening',ja: '聴解' },
  { id: 'writing',  en: 'Writing',  ja: '作文' },
  { id: 'speaking', en: 'Speaking', ja: '会話' },
  { id: 'session',  en: 'Claude session', ja: 'Claudeセッション' },
  { id: 'other',    en: 'Other',    ja: 'その他' }
];

const WEEKLY_TARGET_MINUTES = 280; // ~40 min/day average

// Stopwatch state (lives in module scope, not persisted)
// Elapsed time comes from a start timestamp, so throttled or missed ticks don't lose time.
let stopwatchStartedAt = null; // ms timestamp while running, null when paused
let stopwatchBankedMs = 0;     // time from earlier runs, before the last pause
let stopwatchInt = null;
let stopwatchCat = null;

function stopwatchSeconds() {
  const running = stopwatchStartedAt === null ? 0 : Date.now() - stopwatchStartedAt;
  return Math.floor((stopwatchBankedMs + running) / 1000);
}

// Pages are re-rendered while the stopwatch runs, so find the elements every time.
function tickStopwatch() {
  const display = $('stopwatchDisplay');
  if (!display) return;
  const sec = stopwatchSeconds();
  display.textContent = fmtTime(sec);
  $('swStop').disabled = sec === 0;
  $('swReset').disabled = sec === 0;
}

function startStopwatch() {
  stopwatchStartedAt = Date.now();
  stopwatchInt = setInterval(tickStopwatch, 500);
}

function pauseStopwatch() {
  if (stopwatchStartedAt !== null) stopwatchBankedMs += Date.now() - stopwatchStartedAt;
  stopwatchStartedAt = null;
  clearInterval(stopwatchInt);
  stopwatchInt = null;
}

function resetStopwatch() {
  pauseStopwatch();
  stopwatchBankedMs = 0;
}

// Current parser results being reviewed
let parsedResults = null;

// ---- Week boundaries (Mon→Sun) ----
function weekRange() {
  const today = new Date();
  today.setHours(0,0,0,0);
  const day = today.getDay();
  // Treat week starting Monday
  const diffToMonday = day === 0 ? 6 : day - 1;
  const start = new Date(today);
  start.setDate(today.getDate() - diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start: toLocalISO(start), end: toLocalISO(end) };
}

function computeStudyStats() {
  const log = getState().manual.studyLog || [];
  const { start, end } = weekRange();
  const thisWeek = log.filter(e => e.date >= start && e.date < end);
  const totalThisWeek = thisWeek.reduce((sum, e) => sum + (e.minutes || 0), 0);
  // By category
  const byCat = {};
  thisWeek.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + (e.minutes || 0); });
  // Last 7 days for comparison
  const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const last7 = log.filter(e => e.date > toLocalISO(sevenDaysAgo)).reduce((s, e) => s + (e.minutes || 0), 0);
  // Days studied this week
  const daysStudied = new Set(thisWeek.map(e => e.date)).size;
  return { totalThisWeek, byCat, last7, daysStudied };
}

function fmtTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  return `${m}:${String(s).padStart(2,'0')}`;
}

// ---- Templates ----
function ringTemplate(stats) {
  const lang = getState().lang;
  const pct = Math.min(1, stats.totalThisWeek / WEEKLY_TARGET_MINUTES);
  const overflow = stats.totalThisWeek > WEEKLY_TARGET_MINUTES;
  const r = 85;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - pct);

  // Top categories
  const catOrder = Object.entries(stats.byCat).sort((a,b) => b[1] - a[1]).slice(0, 5);
  const maxCat = Math.max(1, ...catOrder.map(c => c[1]));

  return `
    <div class="ring-card">
      <div class="study-ring">
        <svg viewBox="0 0 200 200">
          <circle class="ring-bg" cx="100" cy="100" r="${r}"/>
          <circle class="ring-fill ${overflow ? 'over' : ''}" cx="100" cy="100" r="${r}"
                  stroke-dasharray="${circumference}"
                  stroke-dashoffset="${dashOffset}"/>
        </svg>
        <div class="ring-center">
          <div class="ring-mins">${stats.totalThisWeek}</div>
          <div class="ring-of">/ ${WEEKLY_TARGET_MINUTES} ${lang === 'ja' ? '分' : 'min'}</div>
          <div class="ring-pct">${Math.round(pct * 100)}%</div>
        </div>
      </div>
      <div class="ring-stats">
        <div>
          <div class="ring-stat-label">${lang === 'ja' ? '今週' : 'This week'}</div>
          <div class="ring-stat-title">${stats.daysStudied}/7 ${lang === 'ja' ? '日勉強' : 'days studied'}</div>
        </div>
        <div class="cat-breakdown">
          ${catOrder.length === 0
            ? `<div style="font-family:'JetBrains Mono',monospace; font-size:0.75rem; color:var(--ink-mute);">${lang === 'ja' ? 'まだ記録なし' : 'No sessions logged yet'}</div>`
            : catOrder.map(([id, mins]) => {
                const cat = CATEGORIES.find(c => c.id === id);
                const label = cat ? (lang === 'ja' ? cat.ja : cat.en) : id;
                const w = (mins / maxCat) * 100;
                return `
                  <div class="cat-row">
                    <div class="cat-name">${escapeHtml(label)}</div>
                    <div class="cat-bar"><div class="cat-bar-fill" style="width:${w}%"></div></div>
                    <div class="cat-mins">${mins}m</div>
                  </div>
                `;
              }).join('')
          }
        </div>
      </div>
    </div>
  `;
}

function stopwatchTemplate() {
  const lang = getState().lang;
  const stopwatchRunning = stopwatchStartedAt !== null;
  const stopwatchSec = stopwatchSeconds();
  return `
    <div class="stopwatch-card">
      <div class="stopwatch-title">${lang === 'ja' ? 'ストップウォッチ' : 'Stopwatch'}</div>
      <div class="stopwatch-sub">${lang === 'ja' ? '今のセッションを計測' : 'Track this session live'}</div>
      <div class="stopwatch-display ${stopwatchRunning ? 'running' : ''}" id="stopwatchDisplay">${fmtTime(stopwatchSec)}</div>
      <div class="stopwatch-controls">
        <button class="btn ${stopwatchRunning ? '' : 'btn-primary'}" id="swStart">${
          stopwatchRunning
            ? (lang === 'ja' ? '一時停止' : 'Pause')
            : (stopwatchSec > 0 ? (lang === 'ja' ? '再開' : 'Resume') : (lang === 'ja' ? '開始' : 'Start'))
        }</button>
        <button class="btn" id="swStop" ${stopwatchSec === 0 ? 'disabled' : ''}>${lang === 'ja' ? '記録' : 'Log & reset'}</button>
        <button class="btn btn-sm" id="swReset" ${stopwatchSec === 0 ? 'disabled' : ''}>${lang === 'ja' ? 'リセット' : 'Reset'}</button>
      </div>
      <div class="stopwatch-cat">
        <label>${lang === 'ja' ? '種別' : 'Category'}</label>
        <select id="swCat">
          ${CATEGORIES.map(c => `<option value="${c.id}">${escapeHtml(lang === 'ja' ? c.ja : c.en)}</option>`).join('')}
        </select>
      </div>
    </div>
  `;
}

function manualEntryTemplate() {
  const lang = getState().lang;
  return `
    <div class="manual-entry-card">
      <div class="coverage-title" style="margin-bottom:1rem;">${lang === 'ja' ? '手動入力' : 'Log a session manually'} <span class="coverage-title-jp">手動</span></div>
      <div class="manual-entry-row">
        <input type="date" id="meDate" value="${todayISO()}">
        <select id="meCat">
          ${CATEGORIES.map(c => `<option value="${c.id}">${escapeHtml(lang === 'ja' ? c.ja : c.en)}</option>`).join('')}
        </select>
        <input type="number" id="meMins" min="1" max="999" placeholder="${lang === 'ja' ? '分' : 'min'}" value="">
        <input type="text" id="meNote" placeholder="${lang === 'ja' ? 'メモ（任意）' : 'Note (optional)'}" autocomplete="off">
        <button class="btn btn-primary btn-sm" id="meAdd">${lang === 'ja' ? '追加' : 'Add'}</button>
      </div>
    </div>
  `;
}

function parserTemplate() {
  const lang = getState().lang;
  const exampleEn = `Today we covered:
- Grammar: ～ながら, ～ば conditional, ても
- Tobira Chapter 4 sections 1-3
- Spent 25 min on grammar drills
- Vocab: 約束, 急ぐ, 走る

Practiced て-form on action verbs.`;
  const exampleJa = `今日のセッション：
- 文法: ～ながら、～ば、ても
- Tobira 第4章 1-3節
- 文法練習 30分
- 語彙: 約束、急ぐ、走る

て形を練習しました。`;

  return `
    <div class="parser-card">
      <div class="parser-head">
        <div>
          <div class="coverage-title">${lang === 'ja' ? 'セッション解析' : 'Smart session parser'} <span class="coverage-title-jp">解析</span></div>
          <div style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--ink-mute);">${lang === 'ja' ? 'Claudeとの会話をペースト→自動で文法・章・時間を抽出' : 'Paste your Claude session summary — extracts grammar, Tobira, time, vocab automatically'}</div>
        </div>
      </div>
      <textarea class="parser-textarea" id="parserText" placeholder="${escapeHtml(lang === 'ja' ? exampleJa : exampleEn)}"></textarea>
      <div class="parser-actions">
        <button class="btn btn-primary btn-sm" id="parseBtn">${lang === 'ja' ? '解析' : 'Parse'}</button>
        <button class="btn btn-sm" id="parseClearBtn">${lang === 'ja' ? 'クリア' : 'Clear'}</button>
        <span class="parser-hint">${lang === 'ja' ? 'プライバシー：すべてブラウザ内で実行' : 'Privacy: everything runs in your browser'}</span>
      </div>
      <div id="parserResults"></div>
    </div>
  `;
}

function parserResultsTemplate(r) {
  if (!r) return '';
  const lang = getState().lang;
  const grammarBlock = `
    <div class="parser-section ${r.grammar.length === 0 ? 'empty' : ''}">
      <div class="parser-section-head">
        <div class="parser-section-title">
          ${lang === 'ja' ? '文法項目' : 'Grammar patterns'}
          <span class="badge ${r.grammar.length === 0 ? 'zero' : ''}">${r.grammar.length}</span>
        </div>
      </div>
      ${r.grammar.length === 0
        ? `<div class="parser-empty">${lang === 'ja' ? '見つかりませんでした' : 'None detected'}</div>`
        : `<div class="parser-items">${r.grammar.map((g, i) => `
            <span class="parser-item">${escapeHtml(g)}<span class="x" data-rm="grammar:${i}">×</span></span>
          `).join('')}</div>`
      }
    </div>
  `;

  const tobiraBlock = `
    <div class="parser-section ${r.tobira.length === 0 ? 'empty' : ''}">
      <div class="parser-section-head">
        <div class="parser-section-title">
          ${lang === 'ja' ? 'Tobira 章' : 'Tobira chapters'}
          <span class="badge ${r.tobira.length === 0 ? 'zero' : ''}">${r.tobira.length}</span>
        </div>
      </div>
      ${r.tobira.length === 0
        ? `<div class="parser-empty">${lang === 'ja' ? '見つかりませんでした' : 'None detected'}</div>`
        : `<div class="parser-items">${r.tobira.map((c, i) => `
            <span class="parser-item">${lang === 'ja' ? '第' : 'Ch.'} ${escapeHtml(c)}<span class="x" data-rm="tobira:${i}">×</span></span>
          `).join('')}</div>`
      }
    </div>
  `;

  const minutesBlock = `
    <div class="parser-section ${r.minutes === 0 ? 'empty' : ''}">
      <div class="parser-section-head">
        <div class="parser-section-title">
          ${lang === 'ja' ? '学習時間' : 'Time spent'}
          <span class="badge ${r.minutes === 0 ? 'zero' : ''}">${r.minutes}m</span>
        </div>
      </div>
      <div class="parser-empty">${r.minutes === 0
        ? (lang === 'ja' ? '時間が検出されませんでした' : 'No minutes detected — you can add manually below')
        : (lang === 'ja' ? `${r.minutes}分が記録されます` : `Will log ${r.minutes} min as a Claude session`)
      }</div>
    </div>
  `;

  const vocabBlock = `
    <div class="parser-section ${r.vocab.length === 0 ? 'empty' : ''}">
      <div class="parser-section-head">
        <div class="parser-section-title">
          ${lang === 'ja' ? '新出語彙' : 'Vocabulary'}
          <span class="badge ${r.vocab.length === 0 ? 'zero' : ''}">${r.vocab.length}</span>
        </div>
      </div>
      ${r.vocab.length === 0
        ? `<div class="parser-empty">${lang === 'ja' ? '見つかりませんでした' : 'None detected'}</div>`
        : `<div class="parser-items">${r.vocab.map((v, i) => `
            <span class="parser-item">${escapeHtml(v)}<span class="x" data-rm="vocab:${i}">×</span></span>
          `).join('')}</div>`
      }
    </div>
  `;

  return `
    <div class="parser-results">
      ${grammarBlock}
      ${tobiraBlock}
      ${minutesBlock}
      ${vocabBlock}
      <div class="parser-confirm">
        <button class="btn btn-primary" id="parserApply">${lang === 'ja' ? 'すべて反映' : 'Apply all'} →</button>
        <button class="btn btn-sm" id="parserDiscard">${lang === 'ja' ? '破棄' : 'Discard'}</button>
        <span class="parser-hint">${lang === 'ja'
          ? '文法は文法リストに、章はTobiraリストに、時間はセッションログに追加されます'
          : 'Grammar → grammar list · Tobira → checklist · Time → study log'}</span>
      </div>
    </div>
  `;
}

function logTemplate() {
  const lang = getState().lang;
  const log = (getState().manual.studyLog || [])
    .slice()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return `
    <div class="log-card">
      <div class="log-head">
        <div>
          <div class="coverage-title">${lang === 'ja' ? '学習記録' : 'Session log'} <span class="coverage-title-jp">記録</span></div>
          <div style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--ink-mute);">${log.length} ${lang === 'ja' ? '件の記録' : 'sessions logged'} · ${log.reduce((s,e) => s + (e.minutes||0), 0)} ${lang === 'ja' ? '分合計' : 'min total'}</div>
        </div>
      </div>
      ${log.length === 0
        ? `<div class="log-empty">${lang === 'ja' ? 'まだ記録がありません。最初のセッションを記録しましょう。' : 'No sessions yet. Log your first one above.'}</div>`
        : `<div class="log-list">${log.slice(0, 50).map(e => {
            const cat = CATEGORIES.find(c => c.id === e.category);
            const catLabel = cat ? (lang === 'ja' ? cat.ja : cat.en) : e.category;
            return `
              <div class="log-row cat-${escapeHtml(e.category || 'other')}">
                <div class="log-date">${formatDate(e.date)}</div>
                <div class="log-mins">${e.minutes}<small>${lang === 'ja' ? '分' : 'm'}</small></div>
                <div>
                  <div class="log-cat">${escapeHtml(catLabel)}</div>
                  ${e.note ? `<div class="log-note">${escapeHtml(e.note)}</div>` : ''}
                </div>
                <div></div>
                <button class="log-delete" data-del="${escapeHtml(e.id)}" title="${lang === 'ja' ? '削除' : 'Delete'}">×</button>
              </div>
            `;
          }).join('')}</div>`
      }
    </div>
  `;
}

// ---- Actions ----
function addLogEntry({ date, minutes, category, note }) {
  if (!minutes || minutes < 1) return;
  const log = getState().manual.studyLog || [];
  log.push({
    id: 's' + Date.now() + Math.random().toString(36).slice(2, 6),
    date: date || todayISO(),
    minutes: Math.round(minutes),
    category: category || 'other',
    note: note || ''
  });
  set('manual.studyLog', log);
}

function deleteLogEntry(id) {
  const log = (getState().manual.studyLog || []).filter(e => e.id !== id);
  set('manual.studyLog', log);
}

function applyParseResults(r) {
  // Grammar → manual.grammar
  if (r.grammar.length > 0) {
    const existing = getState().manual.grammar || [];
    const existingNames = new Set(existing.map(g => g.name));
    const today = todayISO();
    r.grammar.forEach(name => {
      if (!existingNames.has(name)) {
        existing.push({ name, date: today, level: 'N4' });
      }
    });
    set('manual.grammar', existing);
  }
  // Tobira chapters → manual.tobira.done
  if (r.tobira.length > 0) {
    const done = new Set(getState().manual.tobira.done || []);
    r.tobira.forEach(ch => {
      const idx = parseInt(ch, 10) - 1;
      if (idx >= 0 && idx < 20) done.add(idx);
    });
    set('manual.tobira.done', Array.from(done).sort((a,b) => a-b));
  }
  // Time → studyLog as a Claude session
  if (r.minutes > 0) {
    addLogEntry({
      date: todayISO(),
      minutes: r.minutes,
      category: 'session',
      note: r.grammar.length ? `Grammar: ${r.grammar.slice(0, 3).join(', ')}` : 'Claude session'
    });
  }
  parsedResults = null;
}

// ---- Render ----
export function render(outlet) {
  function paint() {
    const cache = getState().cache;
    const lang = getState().lang;
    const stats = computeStudyStats();

    outlet.innerHTML = `
      <div class="page-title-row">
        <div>
          <span class="page-title">${lang === 'ja' ? '学習記録' : 'Sessions'} <em>·</em></span>
          ${lang === 'ja' ? '' : '<span class="page-title-jp">学習記録</span>'}
        </div>
        <div class="page-subtitle">${lang === 'ja' ? '時間を記録、セッションを解析' : 'Log your time. Parse your sessions.'}</div>
      </div>

      <div class="studytime-row">
        ${ringTemplate(stats)}
        ${stopwatchTemplate()}
      </div>

      ${manualEntryTemplate()}
      ${parserTemplate()}
      ${parsedResults ? `<style>#parserResults{}</style>` : ''}
      ${logTemplate()}
    `;

    // Inject parser results into the results div
    if (parsedResults) {
      $('parserResults').innerHTML = parserResultsTemplate(parsedResults);
    }

    wireStopwatch();
    wireManualEntry();
    wireParser();
    wireLog();
  }

  function wireStopwatch() {
    const startBtn = $('swStart');
    const stopBtn = $('swStop');
    const resetBtn = $('swReset');
    const catSel = $('swCat');
    if (!startBtn) return;

    // Keep the chosen category when the page re-renders
    if (stopwatchCat) catSel.value = stopwatchCat;
    catSel.addEventListener('change', () => { stopwatchCat = catSel.value; });

    startBtn.addEventListener('click', () => {
      if (stopwatchStartedAt !== null) pauseStopwatch();
      else startStopwatch();
      paint(); // re-render to update button label
    });

    if (stopBtn) stopBtn.addEventListener('click', () => {
      const mins = Math.max(1, Math.round(stopwatchSeconds() / 60));
      const cat = catSel ? catSel.value : 'session';
      addLogEntry({ date: todayISO(), minutes: mins, category: cat, note: '' });
      resetStopwatch();
      paint();
    });

    if (resetBtn) resetBtn.addEventListener('click', () => {
      resetStopwatch();
      paint();
    });
  }

  function wireManualEntry() {
    const btn = $('meAdd');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const date = $('meDate').value;
      const cat = $('meCat').value;
      const mins = parseInt($('meMins').value, 10);
      const note = $('meNote').value.trim();
      if (!mins || mins < 1) return;
      addLogEntry({ date, minutes: mins, category: cat, note });
      $('meMins').value = '';
      $('meNote').value = '';
      paint();
    });
    $('meNote').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); btn.click(); }
    });
  }

  function wireParser() {
    const btn = $('parseBtn');
    const clearBtn = $('parseClearBtn');
    const text = $('parserText');
    if (!btn || !text) return;

    btn.addEventListener('click', () => {
      const t = text.value.trim();
      if (!t) return;
      parsedResults = parseSessionText(t);
      paint();
    });
    if (clearBtn) clearBtn.addEventListener('click', () => {
      text.value = '';
      parsedResults = null;
      paint();
    });

    // Remove individual parsed items
    document.querySelectorAll('.parser-item .x').forEach(x => {
      x.addEventListener('click', () => {
        const [kind, idxStr] = x.dataset.rm.split(':');
        const idx = parseInt(idxStr, 10);
        if (parsedResults && parsedResults[kind]) {
          parsedResults[kind].splice(idx, 1);
          paint();
        }
      });
    });

    // Apply / discard
    const applyBtn = $('parserApply');
    const discardBtn = $('parserDiscard');
    if (applyBtn) applyBtn.addEventListener('click', () => {
      applyParseResults(parsedResults);
      text.value = '';
      paint();
    });
    if (discardBtn) discardBtn.addEventListener('click', () => {
      parsedResults = null;
      paint();
    });
  }

  function wireLog() {
    document.querySelectorAll('.log-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        deleteLogEntry(btn.dataset.del);
        paint();
      });
    });
  }

  paint();

  const onData = () => paint();
  const onLang = () => paint();
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', onLang);

  return () => {
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', onLang);
  };
}
