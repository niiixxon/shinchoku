// pages/practice.js — Step 3 — Practice dashboard

import { getState, set } from '../state.js';
import { t } from '../i18n.js';
import { $, $$, escapeHtml, daysBetween, formatDate } from '../utils.js';
import { SRS_STAGES, SRS_BUCKETS, SRS_COLORS } from '../api.js';

let forecastChart = null;
let currentFilter = 'all';

function toggleStudyDay(key) {
  const days = new Set(getState().manual.studyDays || []);
  if (days.has(key)) days.delete(key);
  else days.add(key);
  set('manual.studyDays', Array.from(days).sort());
}

// ---- STREAK + HEATMAP ----
function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildActivityMap() {
  const cache = getState().cache;
  const map = new Map();
  const sources = new Map(); // key → 'wk' | 'log' | 'manual' (whichever set it first)

  // 1. From review_statistics (auto-detected WaniKani activity)
  if (cache?.reviewStats) {
    cache.reviewStats.forEach(rs => {
      if (!rs.data_updated_at) return;
      const d = new Date(rs.data_updated_at);
      const key = dateKey(d);
      map.set(key, (map.get(key) || 0) + 1);
      if (!sources.has(key)) sources.set(key, 'wk');
    });
  }

  // 2. From manual studyLog (sessions you logged with category/minutes)
  const log = getState().manual.studyLog || [];
  log.forEach(entry => {
    if (!entry.date) return;
    map.set(entry.date, Math.max(map.get(entry.date) || 0, 1));
    if (!sources.has(entry.date)) sources.set(entry.date, 'log');
  });

  // 3. From explicit "I studied today" marks
  const manualDays = getState().manual.studyDays || [];
  manualDays.forEach(key => {
    map.set(key, Math.max(map.get(key) || 0, 1));
    if (!sources.has(key)) sources.set(key, 'manual');
  });

  return { map, sources };
}

function buildHeatmapData() {
  const cache = getState().cache;
  if (!cache) return null;

  const { map: byDate, sources } = buildActivityMap();
  const wkCount = cache.reviewStats?.length || 0;
  console.log(`[Shinchoku Practice] Activity sources: ${wkCount} review_statistics records, ${(getState().manual.studyLog || []).length} log entries, ${(getState().manual.studyDays || []).length} manual marks → ${byDate.size} unique active days`);

  // Build 53-week grid ending today
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const totalDays = 53 * 7;
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - totalDays + 1);
  while (startDate.getDay() !== 0) startDate.setDate(startDate.getDate() - 1);

  const cells = [];
  const cursor = new Date(startDate);
  while (cells.length < 53 * 7) {
    const key = dateKey(cursor);
    const count = byDate.get(key) || 0;
    const isFuture = cursor > today;
    const source = sources.get(key) || null;
    cells.push({ date: new Date(cursor), key, count, isFuture, source });
    cursor.setDate(cursor.getDate() + 1);
  }

  // Streak: today is OK to be empty (still in progress); break only at first prior gap
  let streak = 0;
  const checkDate = new Date(today);
  while (true) {
    const key = dateKey(checkDate);
    if ((byDate.get(key) || 0) > 0) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      if (checkDate.getTime() === today.getTime()) {
        checkDate.setDate(checkDate.getDate() - 1);
        continue;
      }
      break;
    }
    if (streak > 9999) break;
  }

  // Longest within window
  let longest = 0, current = 0;
  cells.forEach(c => {
    if (c.isFuture) return;
    if (c.count > 0) { current++; longest = Math.max(longest, current); }
    else current = 0;
  });

  const thirtyDayCount = cells.filter(c => !c.isFuture && daysBetween(c.date, today) <= 30).reduce((a, c) => a + c.count, 0);
  const sevenDayCount = cells.filter(c => !c.isFuture && daysBetween(c.date, today) <= 7).reduce((a, c) => a + c.count, 0);

  return {
    cells, streak, longest, thirtyDayCount, sevenDayCount,
    totalReviews: cache.reviews?.length || 0,
    activeDayCount: byDate.size,
    todayMarked: byDate.has(dateKey(today)),
    reviewsAvailable: byDate.size > 0
  };
}

function getLevelForCount(count) {
  if (count === 0) return 0;
  if (count <= 10) return 1;
  if (count <= 30) return 2;
  if (count <= 80) return 3;
  return 4;
}

function streakTemplate(d) {
  const lang = getState().lang;
  const labelText = lang === 'ja' ? '日連続' : `day${d.streak === 1 ? '' : 's'} streak`;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  const monthLabels = [];
  let prevMonth = -1;
  for (let w = 0; w < 53; w++) {
    const cell = d.cells[w * 7];
    if (!cell) continue;
    const m = cell.date.getMonth();
    if (m !== prevMonth) {
      monthLabels.push({ week: w, label: months[m], year: cell.date.getFullYear() });
      prevMonth = m;
    }
  }

  // "Mark today" button — primary CTA if today not yet recorded
  const markBtn = d.todayMarked
    ? `<button class="btn btn-sm" id="markTodayBtn" data-marked="1">
         ${lang === 'ja' ? '✓ 今日は勉強済み' : '✓ Studied today'}
       </button>`
    : `<button class="btn btn-primary btn-sm" id="markTodayBtn" data-marked="0">
         ${lang === 'ja' ? '今日は勉強した ✓' : 'Mark today as studied ✓'}
       </button>`;

  return `
    <div class="streak-card">
      <div class="streak-header">
        <div class="streak-display">
          <div class="streak-num">${d.streak}</div>
          <div class="streak-label">
            ${escapeHtml(labelText)}
            <span class="ja">${lang === 'ja' ? '今日も続けよう' : 'keep it going'}</span>
          </div>
        </div>
        <div class="streak-stats">
          <div class="streak-stat-block">
            <div class="streak-stat-val">${d.sevenDayCount}</div>
            <div class="streak-stat-lab">${lang === 'ja' ? '今週の活動' : 'Last 7 days'}</div>
          </div>
          <div class="streak-stat-block">
            <div class="streak-stat-val">${d.thirtyDayCount}</div>
            <div class="streak-stat-lab">${lang === 'ja' ? '直近30日' : 'Last 30 days'}</div>
          </div>
          <div class="streak-stat-block">
            <div class="streak-stat-val">${d.longest}</div>
            <div class="streak-stat-lab">${lang === 'ja' ? '最長記録' : 'Best streak'}</div>
          </div>
        </div>
      </div>

      <div style="margin: 1rem 0 0.5rem; display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
        ${markBtn}
        <button class="btn btn-sm" id="backfillBtn">
          ${lang === 'ja' ? '過去の連続記録を埋める ←' : 'Backfill past streak ←'}
        </button>
        <span style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--ink-mute);">
          ${lang === 'ja' ? '・セルをクリックして個別の日を記録' : '· or click cells individually to toggle days'}
        </span>
      </div>

      <div class="heatmap-wrap">
        <div class="heatmap-months" style="position: relative; height: 14px; width: ${53 * 15}px;">
          ${(() => {
            let html = '';
            monthLabels.forEach((ml, i) => {
              // Add year suffix on first label, on every January, and on last label
              const showYear = i === 0 || ml.label === 'Jan' || i === monthLabels.length - 1;
              const yearShort = ml.year ? "'" + String(ml.year).slice(-2) : '';
              const label = showYear ? `${ml.label} ${yearShort}` : ml.label;
              html += `<span style="position:absolute; left:${ml.week * 15}px;">${label}</span>`;
            });
            return html;
          })()}
        </div>
        <div class="heatmap" id="heatmap">
          ${d.cells.map(c => `
            <div class="hm-cell ${c.isFuture ? 'future' : ''} ${c.source === 'manual' ? 'manual-only' : ''}"
                 data-level="${getLevelForCount(c.count)}"
                 data-date="${c.key}"
                 data-count="${c.count}"
                 data-source="${c.source || ''}"
                 title="${c.isFuture ? '' : c.key + (c.count > 0 ? ' · active' : '') + (c.source === 'manual' ? ' (manually marked)' : c.source === 'log' ? ' (study log)' : c.source === 'wk' ? ' (WaniKani)' : '')}"></div>
          `).join('')}
        </div>
        <div class="heatmap-legend">
          <span>${lang === 'ja' ? '少ない' : 'Less'}</span>
          <span class="swatch" style="background:var(--surface)"></span>
          <span class="swatch" style="background:var(--accent-soft); opacity:0.35"></span>
          <span class="swatch" style="background:var(--accent-soft); opacity:0.65"></span>
          <span class="swatch" style="background:var(--accent)"></span>
          <span class="swatch" style="background:var(--accent-deep)"></span>
          <span>${lang === 'ja' ? '多い' : 'More'}</span>
          <span style="margin-left:auto;">${d.activeDayCount} ${lang === 'ja' ? '日の活動を記録中' : 'active days tracked'}</span>
        </div>
      </div>
    </div>
  `;
}

// ---- APPRENTICE CEILING ----
function ceilingTemplate() {
  const cache = getState().cache;
  const lang = getState().lang;
  if (!cache) return '';

  const apprenticeCount = cache.assignments.filter(a => a.srs_stage >= 1 && a.srs_stage <= 4).length;
  // Gauge scale: 0 to 150 (or current + 20, whichever is larger)
  const scaleMax = Math.max(150, apprenticeCount + 20);
  const greenEnd = 80;
  const yellowEnd = 100;

  const greenPct = (greenEnd / scaleMax) * 100;
  const yellowPct = ((yellowEnd - greenEnd) / scaleMax) * 100;
  const redPct = ((scaleMax - yellowEnd) / scaleMax) * 100;
  const pointerPct = Math.min(100, (apprenticeCount / scaleMax) * 100);

  let status, explainer;
  if (apprenticeCount <= 80) {
    status = 'ok';
    explainer = lang === 'ja'
      ? `余裕があります。新しいレッスンを進めても OK。`
      : `Sweet spot. Take new lessons freely — the SRS can absorb them.`;
  } else if (apprenticeCount <= 100) {
    status = 'warn';
    explainer = lang === 'ja'
      ? `そろそろ上限。新規レッスンは控えめに、復習に集中しましょう。`
      : `Approaching the ceiling. Throttle new lessons. Hammer reviews instead.`;
  } else {
    status = 'danger';
    explainer = lang === 'ja'
      ? `Apprentice が多すぎ。レッスンを完全に止めて、復習で消化しましょう。`
      : `Apprentice overload. Stop all new lessons — only do reviews until this drops below 80.`;
  }
  const statusLabel = status === 'ok' ? (lang === 'ja' ? '余裕' : 'In the zone') : status === 'warn' ? (lang === 'ja' ? '上限近し' : 'Near ceiling') : (lang === 'ja' ? '危険' : 'Overload');

  return `
    <div class="ceiling-card">
      <div class="card-title">${lang === 'ja' ? 'Apprentice 上限' : 'Apprentice ceiling'}</div>
      <div class="card-sub">${lang === 'ja' ? '余裕を保つ目安 80–100' : 'Healthy range: 80–100 items'}</div>

      <div class="ceiling-display">
        <div class="ceiling-num ${status}">${apprenticeCount}</div>
        <div class="ceiling-ofmax">/ 100</div>
        <span class="ceiling-status-pill ${status}">${escapeHtml(statusLabel)}</span>
      </div>

      <div class="gauge">
        <div class="gauge-zone green" style="left:0; width:${greenPct}%"></div>
        <div class="gauge-zone yellow" style="left:${greenPct}%; width:${yellowPct}%"></div>
        <div class="gauge-zone red" style="left:${greenPct + yellowPct}%; width:${redPct}%"></div>
        <div class="gauge-pointer" style="left:${pointerPct}%"></div>
      </div>
      <div class="gauge-marks">
        <span class="gauge-mark">0</span>
        <span class="gauge-mark" style="margin-left:${greenPct - 5}%">80</span>
        <span class="gauge-mark" style="margin-left:${(yellowPct) - 5}%">100</span>
        <span class="gauge-mark" style="margin-left:${redPct - 5}%">${scaleMax}</span>
      </div>

      <div class="ceiling-explainer">${escapeHtml(explainer)}</div>
    </div>
  `;
}

// ---- 24h FORECAST ----
function forecastCardTemplate() {
  const lang = getState().lang;
  return `
    <div class="forecast-card">
      <div class="card-title">${lang === 'ja' ? '24時間予報' : 'Next 24 hours'}</div>
      <div class="card-sub">${lang === 'ja' ? '時間ごとに到来する復習' : 'Reviews unlocking by the hour'}</div>
      <div class="chart-wrap"><canvas id="forecastChart"></canvas></div>
    </div>
  `;
}

function renderForecastChart() {
  const cache = getState().cache;
  if (!cache) return;
  const canvas = $('forecastChart');
  if (!canvas) return;

  const now = new Date();
  const hours = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(now); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + i); return d;
  });
  const counts = hours.map(h => {
    const next = new Date(h); next.setHours(next.getHours() + 1);
    return cache.assignments.filter(a => {
      if (!a.available_at) return false;
      const t = new Date(a.available_at);
      return t >= h && t < next;
    }).length;
  });

  if (forecastChart) forecastChart.destroy();
  forecastChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: hours.map(h => h.getHours() + 'h'),
      datasets: [{
        data: counts,
        backgroundColor: counts.map(c => c > 0 ? getCssVar('--accent') : getCssVar('--line-soft')),
        borderRadius: 2,
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { title: items => `+${items[0].label}`, label: item => `${item.raw} review${item.raw === 1 ? '' : 's'}` } } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { family: 'JetBrains Mono', size: 9 }, color: getCssVar('--ink-mute'), maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
        y: { grid: { color: getCssVar('--line-soft') }, ticks: { font: { family: 'JetBrains Mono', size: 10 }, color: getCssVar('--ink-mute'), precision: 0 } }
      }
    }
  });
}

function getCssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

// ---- LEECH LIST ----
function computeLeeches() {
  const cache = getState().cache;
  if (!cache) return [];

  const subjectMap = new Map();
  cache.kanjiSubjects.forEach(s => subjectMap.set(s.id, { ...s, type: 'kanji' }));
  cache.vocabSubjects.forEach(s => subjectMap.set(s.id, { ...s, type: 'vocabulary' }));

  const items = cache.reviewStats.map(rs => {
    const subj = subjectMap.get(rs.subject_id);
    if (!subj) return null;
    const totalCorrect = (rs.meaning_correct || 0) + (rs.reading_correct || 0);
    const totalIncorrect = (rs.meaning_incorrect || 0) + (rs.reading_incorrect || 0);
    const attempts = totalCorrect + totalIncorrect;
    if (attempts < 4) return null; // skip rare items
    const accuracy = totalCorrect / attempts;
    if (accuracy >= 0.75) return null; // only show below 75%
    return {
      id: subj.id,
      char: subj.characters || (subj.character_images?.[0] || '?'),
      meaning: subj.meanings?.find(m => m.primary)?.meaning || subj.meanings?.[0]?.meaning || '',
      accuracy,
      attempts,
      type: subj.type,
      incorrect: totalIncorrect
    };
  }).filter(Boolean);

  items.sort((a, b) => a.accuracy - b.accuracy);
  return items.slice(0, 18);
}

function leechTemplate() {
  const leeches = computeLeeches();
  const lang = getState().lang;

  if (leeches.length === 0) {
    return `
      <div class="leech-card">
        <div class="leech-card-head">
          <div>
            <div class="leech-card-title">${lang === 'ja' ? '苦手な項目' : 'Danger zone'}</div>
            <div class="leech-card-sub">${lang === 'ja' ? '正答率の低い項目（精度75%未満、4回以上挑戦）' : 'Items below 75% accuracy with 4+ attempts'}</div>
          </div>
        </div>
        <div class="leech-empty">
          ${lang === 'ja' ? '苦手な項目はありません。お見事！' : 'No leeches in sight. Solid form.'}
        </div>
      </div>
    `;
  }

  return `
    <div class="leech-card">
      <div class="leech-card-head">
        <div>
          <div class="leech-card-title">${lang === 'ja' ? '苦手な項目' : 'Danger zone'} <span style="color:var(--accent); font-style:italic;">·</span></div>
          <div class="leech-card-sub">${lang === 'ja' ? '正答率の低い項目（4回以上挑戦） — 復習で重点的に' : 'Worst-accuracy items (4+ attempts) — your true weak points'}</div>
        </div>
        <div class="leech-card-sub">${leeches.length} ${lang === 'ja' ? '個' : 'items'}</div>
      </div>
      <div class="leech-grid">
        ${leeches.map(l => `
          <div class="leech-item">
            <div class="leech-char">${escapeHtml(l.char)}</div>
            <div class="leech-info">
              <div class="leech-meaning">${escapeHtml(l.meaning)}</div>
              <div class="leech-stats">${l.incorrect} ${lang === 'ja' ? '誤答' : 'wrong'} / ${l.attempts} ${lang === 'ja' ? '回' : 'tries'}</div>
            </div>
            <div class="leech-accuracy">${Math.round(l.accuracy * 100)}%</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// ---- KANJI GARDEN ----
function kanjiGardenTemplate() {
  const lang = getState().lang;
  return `
    <div class="section">
      <div class="section-head">
        <div>
          <span class="section-title">${lang === 'ja' ? '漢字の庭' : 'Kanji garden'} <em>·</em></span>
          ${lang === 'ja' ? '' : '<span class="section-title-jp">漢字の庭</span>'}
        </div>
        <div class="section-sub">${lang === 'ja' ? 'これまでに学習した全ての漢字' : 'Every kanji you\'ve ever started — hover for details'}</div>
      </div>
      <div class="garden-controls" id="gardenControls">
        <div class="filter-pill active" data-filter="all">${lang === 'ja' ? '全て' : 'All'} <span id="filt-all">—</span></div>
        <div class="filter-pill" data-filter="apprentice"><span class="stat-dot" style="background:var(--apprentice)"></span>Apprentice <span id="filt-apprentice">—</span></div>
        <div class="filter-pill" data-filter="guru"><span class="stat-dot" style="background:var(--guru)"></span>Guru <span id="filt-guru">—</span></div>
        <div class="filter-pill" data-filter="master"><span class="stat-dot" style="background:var(--master)"></span>Master <span id="filt-master">—</span></div>
        <div class="filter-pill" data-filter="enlightened"><span class="stat-dot" style="background:var(--enlight)"></span>Enlightened <span id="filt-enlightened">—</span></div>
        <div class="filter-pill" data-filter="burned"><span class="stat-dot" style="background:var(--burned)"></span>Burned <span id="filt-burned">—</span></div>
      </div>
      <div class="kanji-grid" id="kanjiGrid"></div>
    </div>
  `;
}

function renderKanjiGarden() {
  const cache = getState().cache;
  if (!cache) return;

  const assignmentMap = new Map();
  cache.assignments.forEach(a => assignmentMap.set(a.subject_id, a));

  const items = cache.kanjiSubjects.map(k => {
    const a = assignmentMap.get(k.id);
    const stage = a ? a.srs_stage : 0;
    const bucket = SRS_STAGES[stage] || 'locked';
    return {
      char: k.characters,
      meaning: k.meanings?.find(m => m.primary)?.meaning || k.meanings?.[0]?.meaning || '',
      onyomi: (k.readings || []).filter(r => r.type === 'onyomi').map(r => r.reading).join(', '),
      kunyomi: (k.readings || []).filter(r => r.type === 'kunyomi').map(r => r.reading).join(', '),
      level: k.level,
      stage,
      bucket
    };
  }).filter(x => x.bucket !== 'locked');

  const counts = { all: items.length, apprentice: 0, guru: 0, master: 0, enlightened: 0, burned: 0 };
  items.forEach(i => counts[i.bucket]++);
  Object.entries(counts).forEach(([k, v]) => {
    const el = document.getElementById('filt-' + k);
    if (el) el.textContent = v;
  });

  const filtered = currentFilter === 'all' ? items : items.filter(i => i.bucket === currentFilter);
  filtered.sort((a, b) => a.level - b.level || b.stage - a.stage);

  const grid = $('kanjiGrid');
  if (!grid) return;
  grid.innerHTML = filtered.map(i => `
    <div class="kanji-cell" data-srs="${i.bucket}" data-char="${escapeHtml(i.char)}" data-meaning="${escapeHtml(i.meaning)}" data-on="${escapeHtml(i.onyomi)}" data-kun="${escapeHtml(i.kunyomi)}" data-stage="${i.bucket}" data-level="${i.level}">${escapeHtml(i.char)}</div>
  `).join('');

  attachKanjiHovers();
}

function attachKanjiHovers() {
  const tt = $('kanjiTooltip');
  if (!tt) return;
  document.querySelectorAll('#kanjiGrid .kanji-cell').forEach(cell => {
    cell.addEventListener('mouseenter', () => {
      const c = cell.dataset;
      tt.innerHTML = `
        <span class="tt-char">${escapeHtml(c.char)}</span>
        <div class="tt-meaning">${escapeHtml(c.meaning)}</div>
        <div class="tt-reading">on: ${escapeHtml(c.on || '—')}</div>
        <div class="tt-reading">kun: ${escapeHtml(c.kun || '—')}</div>
        <div class="tt-srs">${escapeHtml(c.stage)} · L${escapeHtml(c.level)}</div>
      `;
      tt.style.display = 'block';
    });
    cell.addEventListener('mousemove', e => {
      const x = Math.min(window.innerWidth - 260, e.clientX + 14);
      const y = Math.min(window.innerHeight - tt.offsetHeight - 10, e.clientY + 14);
      tt.style.left = x + 'px';
      tt.style.top = y + 'px';
    });
    cell.addEventListener('mouseleave', () => { tt.style.display = 'none'; });
  });
}

// ---- RENDER ----
export function render(outlet) {
  function paint() {
    const cache = getState().cache;
    const lang = getState().lang;
    if (!cache) {
      outlet.innerHTML = `<div class="page-placeholder"><div class="big-ja">—</div><h2>${t('sync.syncing')}</h2></div>`;
      return;
    }
    const hm = buildHeatmapData();

    outlet.innerHTML = `
      <div class="page-title-row">
        <div>
          <span class="page-title">${lang === 'ja' ? '練習' : 'Practice'} <em>·</em></span>
          ${lang === 'ja' ? '' : '<span class="page-title-jp">練習</span>'}
        </div>
        <div class="page-subtitle">${lang === 'ja' ? '習慣・弱点・予定' : 'Your habits, your weak points, your queue'}</div>
      </div>

      ${streakTemplate(hm)}

      <div class="two-col">
        ${ceilingTemplate()}
        ${forecastCardTemplate()}
      </div>

      ${leechTemplate()}
      ${kanjiGardenTemplate()}
    `;

    // Chart needs the canvas to exist before drawing
    setTimeout(() => renderForecastChart(), 0);
    renderKanjiGarden();

    // Filter pills
    document.querySelectorAll('.filter-pill').forEach(p => {
      p.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
        currentFilter = p.dataset.filter;
        renderKanjiGarden();
      });
    });

    // Mark Today button
    const markBtn = document.getElementById('markTodayBtn');
    if (markBtn) {
      markBtn.addEventListener('click', () => {
        const today = new Date();
        today.setHours(0,0,0,0);
        const key = dateKey(today);
        toggleStudyDay(key);
        paint();
      });
    }

    // Backfill button — prompt for start date, mark every day from then through today
    const backfillBtn = document.getElementById('backfillBtn');
    if (backfillBtn) {
      backfillBtn.addEventListener('click', () => {
        const lang = getState().lang;
        const promptMsg = lang === 'ja'
          ? '連続記録の開始日を入力 (YYYY-MM-DD)\n例: 2026-02-13'
          : 'Enter the start date of your streak (YYYY-MM-DD)\nExample: 2026-02-13';
        const input = window.prompt(promptMsg);
        if (!input) return;
        const start = new Date(input);
        if (isNaN(start.getTime())) {
          alert(lang === 'ja' ? '無効な日付' : 'Invalid date');
          return;
        }
        start.setHours(0,0,0,0);
        const today = new Date();
        today.setHours(0,0,0,0);
        if (start > today) {
          alert(lang === 'ja' ? '開始日が未来です' : 'Start date is in the future');
          return;
        }
        const daySpan = Math.round((today - start) / 86400000);
        if (daySpan > 1000) {
          if (!confirm(lang === 'ja' ? `${daySpan}日間をマークします。続けますか？` : `Will mark ${daySpan} days. Continue?`)) return;
        }
        const days = new Set(getState().manual.studyDays || []);
        const cursor = new Date(start);
        while (cursor <= today) {
          days.add(dateKey(cursor));
          cursor.setDate(cursor.getDate() + 1);
        }
        set('manual.studyDays', Array.from(days).sort());
        paint();
      });
    }

    // Heatmap cell clicks — toggle manual marking for past days
    document.querySelectorAll('#heatmap .hm-cell').forEach(cell => {
      if (cell.classList.contains('future')) return;
      cell.style.cursor = 'pointer';
      cell.addEventListener('click', () => {
        const key = cell.dataset.date;
        if (key) {
          toggleStudyDay(key);
          paint();
        }
      });
    });
  }

  paint();

  const onData = () => paint();
  const onLang = () => paint();
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', onLang);

  return () => {
    if (forecastChart) { forecastChart.destroy(); forecastChart = null; }
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', onLang);
  };
}
