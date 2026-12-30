// pages/goals.js — Step 4 — Goals page

import { getState, set, save } from '../state.js';
import { noDataTemplate } from '../server.js';
import { t } from '../i18n.js';
import { $, escapeHtml, formatDate, todayISO } from '../utils.js';
import { SRS_STAGES } from '../api.js';

// ---- Load JLPT kanji list (vocab uses WK data only) ----
let JLPT_KANJI = null;
async function loadJlptData() {
  if (JLPT_KANJI) return JLPT_KANJI;
  try {
    const res = await fetch('data/jlpt-kanji.json');
    JLPT_KANJI = await res.json();
  } catch (e) {
    console.error('Failed to load JLPT data:', e);
    JLPT_KANJI = { n5: [], n4: [], n3: [] };
  }
  return JLPT_KANJI;
}

// ---- Compute kanji coverage by JLPT level ----
function computeKanjiCoverage() {
  const cache = getState().cache;
  if (!cache || !JLPT_KANJI) return null;

  // Build set of kanji the user has started (any SRS stage > 0)
  const assignmentMap = new Map();
  cache.assignments.forEach(a => assignmentMap.set(a.subject_id, a));
  const learnedSet = new Set();
  cache.kanjiSubjects.forEach(k => {
    const a = assignmentMap.get(k.id);
    if (a && a.srs_stage > 0) learnedSet.add(k.characters);
  });

  function classify(list) {
    const learned = list.filter(k => learnedSet.has(k));
    const missing = list.filter(k => !learnedSet.has(k));
    return { total: list.length, learned, missing, pct: list.length > 0 ? Math.round((learned.length / list.length) * 100) : 0 };
  }

  const n5 = classify(JLPT_KANJI.n5);
  const n4 = classify(JLPT_KANJI.n4);
  const n3 = classify(JLPT_KANJI.n3);

  // Cumulative N3 total = N5 + N4 + N3
  const cumulativeTotal = n5.total + n4.total + n3.total;
  const cumulativeLearned = n5.learned.length + n4.learned.length + n3.learned.length;
  const cumulativePct = Math.round((cumulativeLearned / cumulativeTotal) * 100);

  return { n5, n4, n3, cumulativeTotal, cumulativeLearned, cumulativePct };
}

// ---- Compute WK vocab progress (uses WK data only, with band totals from WK's full content) ----
// WK has ~6,500 vocab across all 60 levels. Per-band totals from WaniKani's published level data:
//   L1–10  ≈ 870 vocab   (≈N5 territory)
//   L11–20 ≈ 1100 vocab  (≈N4 territory)
//   L21–30 ≈ 1200 vocab  (≈N3 territory — for this project)
// Reaching the end of WK L30 ≈ JLPT N3 readiness.
const WK_BAND_TOTALS = { n5: 870, n4: 1100, n3: 1200 };

function computeVocabCoverage() {
  const cache = getState().cache;
  if (!cache) return null;

  const assignmentMap = new Map();
  cache.assignments.forEach(a => assignmentMap.set(a.subject_id, a));

  const bands = {
    n5: { learned: 0, total: WK_BAND_TOTALS.n5, label: 'L1–10', jlpt: 'N5' },
    n4: { learned: 0, total: WK_BAND_TOTALS.n4, label: 'L11–20', jlpt: 'N4' },
    n3: { learned: 0, total: WK_BAND_TOTALS.n3, label: 'L21–30', jlpt: 'N3' }
  };

  (cache.vocabSubjects || []).forEach(v => {
    const a = assignmentMap.get(v.id);
    if (!a || a.srs_stage <= 0) return;
    if (v.level <= 10) bands.n5.learned++;
    else if (v.level <= 20) bands.n4.learned++;
    else if (v.level <= 30) bands.n3.learned++;
  });

  function withPct(b) {
    return { ...b, pct: b.total > 0 ? Math.round((b.learned / b.total) * 100) : 0 };
  }

  const cumulativeTotal = bands.n5.total + bands.n4.total + bands.n3.total;
  const cumulativeLearned = bands.n5.learned + bands.n4.learned + bands.n3.learned;
  const cumulativePct = Math.round((cumulativeLearned / cumulativeTotal) * 100);

  return {
    n5: withPct(bands.n5),
    n4: withPct(bands.n4),
    n3: withPct(bands.n3),
    cumulativeTotal,
    cumulativeLearned,
    cumulativePct,
    wkLevel: cache.user.level
  };
}

// ---- Templates ----
let kanjiOpenTier = null;
function kanjiCoverageTemplate(c) {
  const lang = getState().lang;
  if (!c) return '';

  // Segment widths (% of cumulativeTotal)
  const n5W = (c.n5.learned.length / c.cumulativeTotal) * 100;
  const n4W = (c.n4.learned.length / c.cumulativeTotal) * 100;
  const n3W = (c.n3.learned.length / c.cumulativeTotal) * 100;
  const remW = 100 - n5W - n4W - n3W;

  return `
    <div class="coverage-card">
      <div class="coverage-header">
        <div>
          <div class="coverage-title">${lang === 'ja' ? 'JLPT 漢字 進捗' : 'JLPT Kanji coverage'} <span class="coverage-title-jp">漢字</span></div>
        </div>
        <div class="coverage-overall">
          <strong>${c.cumulativeLearned}</strong> / ${c.cumulativeTotal} ${lang === 'ja' ? '漢字' : 'kanji'} · ${c.cumulativePct}%
        </div>
      </div>

      <div class="coverage-stack">
        ${n5W > 0 ? `<div class="coverage-seg n5" data-tier="n5" style="width:${n5W}%" title="N5: ${c.n5.learned.length}/${c.n5.total}">N5</div>` : ''}
        ${n4W > 0 ? `<div class="coverage-seg n4" data-tier="n4" style="width:${n4W}%" title="N4: ${c.n4.learned.length}/${c.n4.total}">N4</div>` : ''}
        ${n3W > 0 ? `<div class="coverage-seg n3" data-tier="n3" style="width:${n3W}%" title="N3: ${c.n3.learned.length}/${c.n3.total}">N3</div>` : ''}
        ${remW > 0 ? `<div class="coverage-seg remaining" style="width:${remW}%">${lang === 'ja' ? '残り' : 'remaining'}</div>` : ''}
      </div>

      <div class="coverage-legend">
        <div class="coverage-legend-item ${kanjiOpenTier === 'n5' ? 'active' : ''}" data-tier="n5">
          <span class="stat-dot" style="background:var(--green)"></span>
          N5 <strong>${c.n5.learned.length}/${c.n5.total}</strong> · ${c.n5.pct}%
        </div>
        <div class="coverage-legend-item ${kanjiOpenTier === 'n4' ? 'active' : ''}" data-tier="n4">
          <span class="stat-dot" style="background:var(--gold)"></span>
          N4 <strong>${c.n4.learned.length}/${c.n4.total}</strong> · ${c.n4.pct}%
        </div>
        <div class="coverage-legend-item ${kanjiOpenTier === 'n3' ? 'active' : ''}" data-tier="n3">
          <span class="stat-dot" style="background:var(--accent)"></span>
          N3 <strong>${c.n3.learned.length}/${c.n3.total}</strong> · ${c.n3.pct}%
        </div>
      </div>

      <div class="coverage-detail ${kanjiOpenTier ? 'open' : ''}" id="coverageDetail">
        ${kanjiOpenTier ? renderTierDetail(c[kanjiOpenTier], kanjiOpenTier) : ''}
      </div>
    </div>
  `;
}

let coverageShowMode = 'learned'; // 'learned' | 'missing'
function renderTierDetail(tier, tierKey) {
  const lang = getState().lang;
  const tierName = tierKey.toUpperCase();
  const cells = (coverageShowMode === 'learned' ? tier.learned : tier.missing)
    .map(k => `<div class="cov-cell ${coverageShowMode === 'learned' ? 'learned' : 'missing'}">${escapeHtml(k)}</div>`)
    .join('');

  return `
    <div class="coverage-detail-head">
      <div class="coverage-detail-title">${tierName} ${lang === 'ja' ? '漢字' : 'kanji'} — ${coverageShowMode === 'learned' ? (lang === 'ja' ? '習得済み' : 'learned') : (lang === 'ja' ? '未習' : 'not yet learned')}</div>
      <div class="coverage-detail-stats">${coverageShowMode === 'learned' ? tier.learned.length : tier.missing.length} ${lang === 'ja' ? '個' : 'kanji'}</div>
    </div>
    <div class="coverage-toggle">
      <div class="filter-pill ${coverageShowMode === 'learned' ? 'active' : ''}" data-mode="learned">${lang === 'ja' ? '習得済み' : 'Learned'} (${tier.learned.length})</div>
      <div class="filter-pill ${coverageShowMode === 'missing' ? 'active' : ''}" data-mode="missing">${lang === 'ja' ? '未習' : 'Not yet'} (${tier.missing.length})</div>
    </div>
    <div class="coverage-kanji-grid">${cells}</div>
  `;
}

function vocabCoverageTemplate(v) {
  const lang = getState().lang;
  if (!v) return '';
  // Bar shows progress as fraction of full N3-readiness target
  const n5W = (v.n5.learned / v.cumulativeTotal) * 100;
  const n4W = (v.n4.learned / v.cumulativeTotal) * 100;
  const n3W = (v.n3.learned / v.cumulativeTotal) * 100;
  const remW = Math.max(0, 100 - n5W - n4W - n3W);

  return `
    <div class="coverage-card">
      <div class="coverage-header">
        <div>
          <div class="coverage-title">${lang === 'ja' ? 'WaniKani 語彙 進捗' : 'WaniKani Vocab progress'} <span class="coverage-title-jp">語彙</span></div>
        </div>
        <div class="coverage-overall">
          <strong>${v.cumulativeLearned}</strong> / ${v.cumulativeTotal} ${lang === 'ja' ? 'N3 までの語彙' : 'vocab to N3'} · ${v.cumulativePct}%
        </div>
      </div>

      <div class="coverage-stack">
        ${n5W > 0 ? `<div class="coverage-seg n5" style="width:${n5W}%" title="N5 band">N5</div>` : ''}
        ${n4W > 0 ? `<div class="coverage-seg n4" style="width:${n4W}%" title="N4 band">N4</div>` : ''}
        ${n3W > 0 ? `<div class="coverage-seg n3" style="width:${n3W}%" title="N3 band">N3</div>` : ''}
        ${remW > 0 ? `<div class="coverage-seg remaining" style="width:${remW}%">${lang === 'ja' ? '残り' : 'remaining'}</div>` : ''}
      </div>

      <div class="coverage-legend">
        <div class="coverage-legend-item"><span class="stat-dot" style="background:var(--green)"></span>${v.n5.label} (≈${v.n5.jlpt}) <strong>${v.n5.learned}/${v.n5.total}</strong> · ${v.n5.pct}%</div>
        <div class="coverage-legend-item"><span class="stat-dot" style="background:var(--gold)"></span>${v.n4.label} (≈${v.n4.jlpt}) <strong>${v.n4.learned}/${v.n4.total}</strong> · ${v.n4.pct}%</div>
        <div class="coverage-legend-item"><span class="stat-dot" style="background:var(--accent)"></span>${v.n3.label} (≈${v.n3.jlpt}) <strong>${v.n3.learned}/${v.n3.total}</strong> · ${v.n3.pct}%</div>
      </div>

      <div style="margin-top: 1rem; font-size: 0.78rem; color: var(--ink-mute); font-family: 'JetBrains Mono', monospace; line-height: 1.55;">
        ${lang === 'ja'
          ? `※ WaniKani レベル → JLPT 級の対応: L1–10 ≈ N5, L11–20 ≈ N4, L21–30 ≈ N3。<br>WK L30 到達 ≒ JLPT N3 語彙の準備完了。あなたは現在 WK L${v.wkLevel}。`
          : `※ WK levels map to JLPT bands: L1–10 ≈ N5, L11–20 ≈ N4, L21–30 ≈ N3.<br>Reaching WK L30 ≈ N3 vocab readiness. You're currently at WK L${v.wkLevel}.`}
      </div>
    </div>
  `;
}

function roadmapTemplate() {
  const s = getState();
  const cache = s.cache;
  if (!cache) return '';
  const lang = s.lang;
  const today = todayISO();

  const phases = [
    { num: '01', titleEn: 'Foundations', titleJa: '基礎固め', dates: 'May – Jun 2026', targetLevel: 12,
      itemsEn: ['Complete N5 grammar', 'WaniKani L12', 'Tobira Ch. 1–4'],
      itemsJa: ['N5 文法完了', 'WaniKani L12', 'Tobira 第1-4章'],
      end: '2026-06-30' },
    { num: '02', titleEn: 'N4 push', titleJa: 'N4 集中', dates: 'Jul – Aug 2026', targetLevel: 19,
      itemsEn: ['Complete N4 grammar', 'WaniKani L19', 'Finish Tobira 1', 'Register JLPT'],
      itemsJa: ['N4 文法完了', 'WaniKani L19', 'Tobira 1 完走', 'JLPT 申込'],
      end: '2026-08-31' },
    { num: '03', titleEn: 'N3 core', titleJa: 'N3 主力', dates: 'Sep – Oct 2026', targetLevel: 26,
      itemsEn: ['N3 grammar core', 'WaniKani L26', 'Start Tobira 2', 'Weekly mock tests'],
      itemsJa: ['N3 文法核心', 'WaniKani L26', 'Tobira 2 開始', '週次模試'],
      end: '2026-10-31' },
    { num: '04', titleEn: 'Final stretch', titleJa: '最終段階', dates: 'Nov – Dec 2026', targetLevel: 30,
      itemsEn: ['Full mock tests', 'Weak point drills', 'WaniKani L30', 'Exam day'],
      itemsJa: ['本格模試', '弱点練習', 'WaniKani L30', '試験当日'],
      end: '2026-12-31' }
  ];

  const phasesHtml = phases.map((p, idx) => {
    let cls = '';
    if (today > p.end) cls = 'done';
    else if (idx === 0 || today > phases[idx - 1].end) cls = 'current';
    return `
      <div class="phase ${cls}">
        <div class="phase-marker"></div>
        <div class="phase-num">${lang === 'ja' ? '段階' : 'Phase'} ${p.num}</div>
        <div class="phase-title">${escapeHtml(lang === 'ja' ? p.titleJa : p.titleEn)}</div>
        <div class="phase-dates">${escapeHtml(p.dates)}</div>
        <div class="phase-items">
          ${(lang === 'ja' ? p.itemsJa : p.itemsEn).map(i => `<div>${escapeHtml(i)}</div>`).join('')}
        </div>
      </div>
    `;
  }).join('');

  // Goal bars
  const wkTarget = s.wkTarget;
  const wkPct = Math.min(100, Math.round((cache.user.level / wkTarget) * 100));
  const grammarTarget = 250;
  const grammarPct = Math.min(100, Math.round((s.manual.grammar.length / grammarTarget) * 100));
  const tobiraTotal = 10;
  const tobiraPct = Math.min(100, Math.round((s.manual.tobira.done.length / tobiraTotal) * 100));

  const cls = (p) => p >= 90 ? 'success' : p >= 50 ? 'warn' : 'danger';

  return `
    <div class="roadmap-card">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <span class="coverage-title">${lang === 'ja' ? 'JLPT への道' : 'Roadmap to'} <em>${s.examLevel}</em></span>
        </div>
        <div class="section-sub">${formatDate(s.jlptDate, true)}</div>
      </div>
      <div class="roadmap-timeline">${phasesHtml}</div>

      <div class="goal-bars">
        <div class="goal-bar ${cls(wkPct)}">
          <div class="goal-bar-title">${lang === 'ja' ? 'WaniKani レベル' : 'WaniKani Level'} <em>${wkTarget}</em></div>
          <div class="goal-bar-value">${cache.user.level} / ${wkTarget} · ${wkPct}%</div>
          <div class="goal-bar-track"><div class="goal-bar-fill" style="width:${wkPct}%"></div></div>
        </div>
        <div class="goal-bar ${cls(grammarPct)}">
          <div class="goal-bar-title">${lang === 'ja' ? '文法項目' : 'Grammar patterns'}</div>
          <div class="goal-bar-value">${s.manual.grammar.length} / ${grammarTarget} · ${grammarPct}%</div>
          <div class="goal-bar-track"><div class="goal-bar-fill" style="width:${grammarPct}%"></div></div>
        </div>
        <div class="goal-bar ${cls(tobiraPct)}">
          <div class="goal-bar-title">${lang === 'ja' ? 'Tobira 章' : 'Tobira chapters'}</div>
          <div class="goal-bar-value">${s.manual.tobira.done.length} / ${tobiraTotal} · ${tobiraPct}%</div>
          <div class="goal-bar-track"><div class="goal-bar-fill" style="width:${tobiraPct}%"></div></div>
        </div>
      </div>
    </div>
  `;
}

function milestonesTemplate() {
  const lang = getState().lang;
  const ms = (getState().manual.milestones || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const listHtml = ms.length === 0 ? `
    <div class="milestones-empty">${lang === 'ja' ? 'まだマイルストーンがありません。最初の達成を記録しましょう。' : 'No milestones yet. Log your first win.'}</div>
  ` : `
    <div class="milestone-list">
      ${ms.map(m => `
        <div class="milestone" data-id="${escapeHtml(m.id)}">
          <div class="milestone-date">${m.date ? formatDate(m.date, true) : ''}</div>
          <div class="milestone-title">${escapeHtml(m.title || '')}</div>
          <div class="milestone-actions">
            <button class="milestone-delete" data-del="${escapeHtml(m.id)}" title="${lang === 'ja' ? '削除' : 'Delete'}">×</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  return `
    <div class="milestones-card">
      <div class="milestones-head">
        <div>
          <div class="coverage-title">${lang === 'ja' ? 'マイルストーン' : 'Milestones'} <span class="coverage-title-jp">節目</span></div>
          <div style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--ink-mute);">${lang === 'ja' ? '個人的な達成記録' : 'Your story, dated'}</div>
        </div>
      </div>
      <div class="milestone-form">
        <input type="date" id="mDate" value="${todayISO()}">
        <input type="text" id="mTitle" placeholder="${lang === 'ja' ? '何を達成しましたか？' : 'What did you accomplish?'}" autocomplete="off">
        <button class="btn btn-primary btn-sm" id="mAdd">${lang === 'ja' ? '追加' : 'Add'}</button>
      </div>
      ${listHtml}
    </div>
  `;
}

// ---- Render ----
export function render(outlet) {
  let kanjiCoverageCache = null;
  let vocabCoverageCache = null;

  async function paint() {
    const cache = getState().cache;
    const lang = getState().lang;
    if (!cache) {
      outlet.innerHTML = noDataTemplate();
      return;
    }
    await loadJlptData();
    kanjiCoverageCache = computeKanjiCoverage();
    vocabCoverageCache = computeVocabCoverage();

    outlet.innerHTML = `
      <div class="page-title-row">
        <div>
          <span class="page-title">${lang === 'ja' ? '目標' : 'Goals'} <em>·</em></span>
          ${lang === 'ja' ? '' : '<span class="page-title-jp">目標</span>'}
        </div>
        <div class="page-subtitle">${lang === 'ja' ? `JLPT ${getState().examLevel} まで` : `Your road to JLPT ${getState().examLevel}`}</div>
      </div>

      ${kanjiCoverageTemplate(kanjiCoverageCache)}
      ${vocabCoverageTemplate(vocabCoverageCache)}
      ${roadmapTemplate()}
      ${milestonesTemplate()}
    `;

    wireKanjiCoverage();
    wireMilestones();
  }

  function wireKanjiCoverage() {
    // Click on segment or legend item to open detail
    document.querySelectorAll('.coverage-seg[data-tier], .coverage-legend-item[data-tier]').forEach(el => {
      el.addEventListener('click', () => {
        const tier = el.dataset.tier;
        kanjiOpenTier = (kanjiOpenTier === tier) ? null : tier;
        coverageShowMode = 'learned';
        paint();
      });
    });
    // Toggle learned/missing inside detail
    document.querySelectorAll('.coverage-toggle .filter-pill').forEach(el => {
      el.addEventListener('click', () => {
        coverageShowMode = el.dataset.mode;
        paint();
      });
    });
  }

  function wireMilestones() {
    const addBtn = $('mAdd');
    const dateEl = $('mDate');
    const titleEl = $('mTitle');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const title = titleEl.value.trim();
        const date = dateEl.value;
        if (!title) return;
        const ms = getState().manual.milestones || [];
        ms.push({ id: 'm' + Date.now(), title, date });
        set('manual.milestones', ms);
        paint();
      });
      if (titleEl) {
        titleEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); }
        });
      }
    }
    document.querySelectorAll('.milestone-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.del;
        const ms = (getState().manual.milestones || []).filter(m => m.id !== id);
        set('manual.milestones', ms);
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