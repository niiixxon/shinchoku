// pages/home.js — Step 2 — Home dashboard

import { getState } from '../state.js';
import { t } from '../i18n.js';
import { $, escapeHtml, safeImageUrl, daysBetween, formatDate } from '../utils.js';
import { SRS_STAGES } from '../api.js';
import { bindEditable, bindAvatar } from '../editable.js';

// ---- Compute everything we need from state.cache + state.manual ----
function computeMetrics() {
  const s = getState();
  const cache = s.cache;
  if (!cache) return null;

  const today = new Date();
  const daysToExam = Math.max(0, daysBetween(today, s.jlptDate));

  // Avg days per level (last 5 completed)
  const completed = cache.levels.filter(l => l.passed_at).sort((a, b) => new Date(a.passed_at) - new Date(b.passed_at));
  const lastFive = completed.slice(-5);
  let avgDays = null;
  if (lastFive.length >= 2) {
    const each = lastFive.map(l => (new Date(l.passed_at) - new Date(l.unlocked_at)) / 86400000);
    avgDays = each.reduce((a, b) => a + b, 0) / each.length;
  } else if (completed.length >= 1) {
    const l = completed[completed.length - 1];
    avgDays = (new Date(l.passed_at) - new Date(l.unlocked_at)) / 86400000;
  }

  // Required pace
  const levelsNeeded = Math.max(0, s.wkTarget - cache.user.level);
  const requiredPace = levelsNeeded > 0 ? daysToExam / levelsNeeded : null;

  // Projection
  const projectedLevel = avgDays ? Math.min(60, cache.user.level + Math.floor(daysToExam / avgDays)) : cache.user.level;

  // Verdict: green if projected meets target; yellow if within 2 of target; red otherwise
  let verdict = 'ok';
  if (projectedLevel < s.wkTarget - 2) verdict = 'danger';
  else if (projectedLevel < s.wkTarget) verdict = 'warn';

  // SRS buckets
  const buckets = { apprentice: 0, guru: 0, master: 0, enlightened: 0, burned: 0 };
  cache.assignments.forEach(a => {
    const b = SRS_STAGES[a.srs_stage];
    if (b) buckets[b]++;
  });

  // Counts
  const kanjiAssigned = cache.assignments.filter(a => a.subject_type === 'kanji');
  const kanjiStarted = kanjiAssigned.filter(a => a.srs_stage > 0).length;
  const vocabAssigned = cache.assignments.filter(a => a.subject_type === 'vocabulary');
  const vocabStarted = vocabAssigned.filter(a => a.srs_stage > 0).length;

  const reviewsNow = cache.summary.reviews?.[0]?.subject_ids?.length || 0;
  const lessonsNow = cache.summary.lessons?.[0]?.subject_ids?.length || 0;

  // Readiness
  const wkProgress = Math.min(1, cache.user.level / s.wkTarget);
  const grammarProgress = Math.min(1, s.manual.grammar.length / 250);
  const tobiraProgress = Math.min(1, s.manual.tobira.done.length / 10);
  const readiness = Math.round(((wkProgress * 0.5) + (grammarProgress * 0.3) + (tobiraProgress * 0.2)) * 100);

  return {
    user: cache.user,
    daysToExam,
    avgDays,
    requiredPace,
    levelsNeeded,
    projectedLevel,
    verdict,
    buckets,
    kanjiStarted,
    kanjiTotal: kanjiAssigned.length,
    vocabStarted,
    vocabTotal: vocabAssigned.length,
    reviewsNow,
    lessonsNow,
    readiness,
    apprenticeCount: buckets.apprentice,
    burnedCount: buckets.burned
  };
}

// ---- Daily kanji rotation ----
function pickDailyKanji() {
  const s = getState();
  const cache = s.cache;
  if (!cache) return null;
  const assignmentMap = new Map();
  cache.assignments.forEach(a => assignmentMap.set(a.subject_id, a));
  const started = cache.kanjiSubjects
    .filter(k => {
      const a = assignmentMap.get(k.id);
      return a && a.srs_stage > 0;
    })
    .sort((a, b) => a.id - b.id);
  if (!started.length) return null;
  // Rotate by day of year
  const d = new Date();
  const start = new Date(d.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((d - start) / 86400000);
  const k = started[dayOfYear % started.length];
  const a = assignmentMap.get(k.id);
  return {
    char: k.characters,
    meaning: k.meanings?.find(m => m.primary)?.meaning || k.meanings?.[0]?.meaning || '',
    onyomi: (k.readings || []).filter(r => r.type === 'onyomi').map(r => r.reading).join(', '),
    kunyomi: (k.readings || []).filter(r => r.type === 'kunyomi').map(r => r.reading).join(', '),
    level: k.level,
    srs: a ? (SRS_STAGES[a.srs_stage] || 'locked') : 'locked',
    mnemonic: k.meaning_mnemonic || ''
  };
}

// ---- "What should I do today" recommendations ----
function buildRecommendations(m) {
  const items = [];
  const lang = getState().lang;

  if (m.reviewsNow > 0) {
    const min = Math.round(m.reviewsNow / 5);
    items.push({
      icon: '復',
      priority: m.reviewsNow > 50 ? 'high' : 'ok',
      title: lang === 'ja'
        ? `${m.reviewsNow} 個の復習が待っています`
        : `${m.reviewsNow} reviews waiting`,
      meta: lang === 'ja' ? `約 ${min} 分` : `~${min} min`,
      action: 'WaniKani',
      href: 'https://www.wanikani.com/review'
    });
  } else {
    items.push({
      icon: '◯',
      priority: 'ok',
      title: lang === 'ja' ? '復習はゼロ ' : 'Inbox zero — no reviews waiting',
      meta: lang === 'ja' ? 'よくできました' : 'Nice work staying on top',
      action: ''
    });
  }

  // Apprentice ceiling check
  if (m.apprenticeCount > 100) {
    items.push({
      icon: '注',
      priority: 'warn',
      title: lang === 'ja'
        ? `Apprentice が ${m.apprenticeCount} 個に達しています`
        : `${m.apprenticeCount} items in Apprentice`,
      meta: lang === 'ja' ? 'レッスンを控えて、復習に集中' : 'Hold off on lessons — focus on reviews',
      action: ''
    });
  } else if (m.lessonsNow > 0 && m.apprenticeCount < 80) {
    items.push({
      icon: '習',
      priority: 'ok',
      title: lang === 'ja'
        ? `新しいレッスンが ${m.lessonsNow} 個`
        : `${m.lessonsNow} new lessons available`,
      meta: lang === 'ja' ? 'Apprentice にまだ余裕あり' : 'Apprentice ceiling has room',
      action: 'WaniKani',
      href: 'https://www.wanikani.com/lesson'
    });
  }

  // Weak point rotation (day-of-week based)
  const weakPoints = [
    { en: 'Drill similar-looking kanji', ja: '形が似た漢字を練習する' },
    { en: 'Quiz yourself on on\'yomi vs kun\'yomi readings', ja: '音読み・訓読みのクイズ' },
    { en: 'Conjugate verbs in て-form', ja: '動詞のて形を活用する' },
    { en: 'Review particles に vs で', ja: '助詞「に」「で」を復習' },
    { en: 'Practice sentence-ending patterns', ja: '文末表現を練習する' }
  ];
  const dayIdx = new Date().getDay() % weakPoints.length;
  const wp = weakPoints[dayIdx];
  items.push({
    icon: '弱',
    priority: 'warn',
    title: lang === 'ja' ? wp.ja : wp.en,
    meta: lang === 'ja' ? '弱点ローテーション' : 'Weak-point of the day',
    action: ''
  });

  // Next Tobira chapter
  const tobiraDone = getState().manual.tobira.done;
  const nextCh = [...Array(10).keys()].find(i => !tobiraDone.includes(i));
  if (nextCh !== undefined) {
    items.push({
      icon: '読',
      priority: 'ok',
      title: lang === 'ja'
        ? `Tobira 第${nextCh + 1}章を進める`
        : `Continue Tobira Chapter ${nextCh + 1}`,
      meta: lang === 'ja' ? '20分目安' : '~20 min target',
      action: ''
    });
  }

  // Pace warning
  if (m.verdict === 'danger') {
    items.push({
      icon: '急',
      priority: 'high',
      title: lang === 'ja'
        ? `試験まで ${m.requiredPace?.toFixed(1)} 日/レベル のペースが必要`
        : `Need to hit ${m.requiredPace?.toFixed(1)} days/level to make it`,
      meta: lang === 'ja'
        ? `現在は ${m.avgDays?.toFixed(1)} 日/レベル`
        : `Currently averaging ${m.avgDays?.toFixed(1)} days/level`,
      action: ''
    });
  }

  return items;
}

// ---- Templates ----
function identityTemplate() {
  const s = getState();
  const lang = s.lang;
  const id = s.identity;
  const name = id.name || (s.cache?.user?.username ?? '');
  const motto = lang === 'ja' ? id.motto : id.mottoEn;
  const target = lang === 'ja' ? id.target : id.targetEn;
  const avatar = safeImageUrl(id.avatar);
  const avatarStyle = avatar ? `background-image:url('${avatar}');` : '';
  const avatarChar = name ? name.charAt(0).toUpperCase() : '人';

  return `
    <div class="identity">
      <div class="avatar" id="avatar" style="${avatarStyle}" title="${escapeHtml(t('unlock.active'))}">
        ${avatar ? '' : escapeHtml(avatarChar)}
      </div>
      <div class="identity-text">
        <div class="greeting">${lang === 'ja' ? 'ようこそ' : 'Welcome back'}</div>
        <div class="identity-name" id="identityName" data-placeholder="${lang === 'ja' ? '名前' : 'Your name'}">${escapeHtml(name || (lang === 'ja' ? '名前' : 'Your name'))}</div>
        <div class="identity-motto ${lang === 'ja' ? '' : 'en'}" id="identityMotto">${escapeHtml(motto || (lang === 'ja' ? 'モットーをここに' : 'Your motto here'))}</div>
        <div class="identity-target" id="identityTarget">${escapeHtml(target || (lang === 'ja' ? '目標を入力' : 'Your target'))}</div>
      </div>
      <div class="identity-meta">
        <strong>${s.cache?.user?.level ?? '—'}</strong>
        ${lang === 'ja' ? 'レベル' : 'Level'}
      </div>
    </div>
  `;
}

function headlineTemplate(m) {
  const lang = getState().lang;
  const verdictLight =
    m.verdict === 'ok'   ? (lang === 'ja' ? '順調' : 'On pace') :
    m.verdict === 'warn' ? (lang === 'ja' ? 'やや遅れ' : 'Slightly behind') :
                           (lang === 'ja' ? 'ペース不足' : 'Behind pace');

  const verdictMessage =
    m.verdict === 'ok'
      ? (lang === 'ja'
          ? `現在のペース（<strong>${m.avgDays?.toFixed(1) ?? '—'} 日/レベル</strong>）で、試験までに <strong>レベル ${m.projectedLevel}</strong> に到達する見込みです。`
          : `At your current pace of <strong>${m.avgDays?.toFixed(1) ?? '—'} days/level</strong>, you'll hit <strong>Level ${m.projectedLevel}</strong> by exam day.`)
      : m.verdict === 'warn'
      ? (lang === 'ja'
          ? `あと <strong>${m.levelsNeeded} レベル</strong>。目標達成にはペースを <strong>${m.requiredPace?.toFixed(1)} 日/レベル</strong> に上げる必要があります。`
          : `You need to clip <strong>${m.requiredPace?.toFixed(1)} days/level</strong> to hit Level ${getState().wkTarget}. Currently averaging ${m.avgDays?.toFixed(1)}.`)
      : (lang === 'ja'
          ? `現在のペース（${m.avgDays?.toFixed(1)} 日/レベル）では <strong>レベル ${m.projectedLevel}</strong> 止まり。目標まで急ぐ必要があります。`
          : `Current pace gets you to <strong>Level ${m.projectedLevel}</strong>. To hit Level ${getState().wkTarget} you'd need ${m.requiredPace?.toFixed(1)} days/level — a serious push.`);

  return `
    <div class="headline-row">
      <div class="pace-verdict ${m.verdict === 'ok' ? '' : m.verdict}">
        <div class="verdict-top">
          <div class="verdict-light">
            <span class="dot"></span>${escapeHtml(verdictLight)}
          </div>
          <div class="verdict-sub">${lang === 'ja' ? 'ペース判定' : 'Pace verdict'}</div>
        </div>
        <div class="verdict-stats">
          <div class="verdict-stat">
            <div class="verdict-stat-label">${lang === 'ja' ? '現在ペース' : 'Current pace'}</div>
            <div class="verdict-stat-value">${m.avgDays ? m.avgDays.toFixed(1) : '—'}<small>${lang === 'ja' ? '日/Lv' : 'd/lv'}</small></div>
          </div>
          <div class="verdict-stat">
            <div class="verdict-stat-label">${lang === 'ja' ? '必要ペース' : 'Required'}</div>
            <div class="verdict-stat-value">${m.requiredPace ? m.requiredPace.toFixed(1) : '—'}<small>${lang === 'ja' ? '日/Lv' : 'd/lv'}</small></div>
          </div>
          <div class="verdict-stat">
            <div class="verdict-stat-label">${lang === 'ja' ? '見込みLv' : 'Projected'}</div>
            <div class="verdict-stat-value">${m.projectedLevel}<small>/${getState().wkTarget}</small></div>
          </div>
        </div>
        <div class="verdict-message">${verdictMessage}</div>
      </div>

      <div class="countdown-card">
        <div class="label-jp">日本語能力試験 N3</div>
        <h2>${lang === 'ja' ? '試験日まで' : 'Until the exam'}</h2>
        <div class="target-date">${formatDate(getState().jlptDate, true)}</div>
        <div class="countdown-big">
          <div class="countdown-num">${m.daysToExam}</div>
          <div class="countdown-label">${lang === 'ja' ? '日' : 'days'}<small>${lang === 'ja' ? '残り' : 'remaining'}</small></div>
        </div>
        <div class="readiness">
          <div class="readiness-label">
            <span>${lang === 'ja' ? '総合準備度' : 'Overall readiness'}</span>
            <span>${m.readiness}%</span>
          </div>
          <div class="readiness-bar"><div class="readiness-fill" style="width:${m.readiness}%"></div></div>
        </div>
      </div>
    </div>
  `;
}

function todayTemplate(items) {
  const lang = getState().lang;
  return `
    <div class="today-widget">
      <div class="today-widget-head">
        <div class="today-widget-title">${lang === 'ja' ? '今日のタスク' : 'What should I do today?'}</div>
        <div class="today-widget-sub">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
      </div>
      <div class="today-list">
        ${items.map(it => `
          <div class="today-item priority-${it.priority}">
            <div class="today-icon">${escapeHtml(it.icon)}</div>
            <div class="today-body">
              <div class="today-body-title">${escapeHtml(it.title)}</div>
              ${it.meta ? `<div class="today-body-meta">${escapeHtml(it.meta)}</div>` : ''}
            </div>
            <div class="today-action">
              ${it.action && it.href ? `<a href="${it.href}" target="_blank" rel="noopener">${escapeHtml(it.action)} →</a>` : escapeHtml(it.action || '')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function statsTemplate(m) {
  const lang = getState().lang;
  return `
    <div class="quick-stats">
      <div class="stat-card">
        <div class="stat-card-label"><span class="stat-dot" style="background:var(--accent)"></span>${lang === 'ja' ? '漢字' : 'Kanji learned'}</div>
        <div class="stat-card-num">${m.kanjiStarted}</div>
        <div class="stat-card-meta"><strong>${m.kanjiTotal}</strong> ${lang === 'ja' ? '中 / N3目標 ~650' : 'total · N3 ~650'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label"><span class="stat-dot" style="background:var(--teal)"></span>${lang === 'ja' ? '語彙' : 'Vocabulary'}</div>
        <div class="stat-card-num">${m.vocabStarted}</div>
        <div class="stat-card-meta"><strong>${m.vocabTotal}</strong> ${lang === 'ja' ? '個' : 'in queue'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label"><span class="stat-dot" style="background:var(--gold)"></span>${lang === 'ja' ? '復習待ち' : 'Reviews waiting'}</div>
        <div class="stat-card-num">${m.reviewsNow}</div>
        <div class="stat-card-meta"><strong>${m.lessonsNow}</strong> ${lang === 'ja' ? '個のレッスン' : 'lessons'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label"><span class="stat-dot" style="background:var(--burned)"></span>${lang === 'ja' ? '焼却済' : 'Burned'}</div>
        <div class="stat-card-num">${m.burnedCount}</div>
        <div class="stat-card-meta">${lang === 'ja' ? '完全習得' : 'Mastered & retired'}</div>
      </div>
    </div>
  `;
}

function dailyKanjiTemplate(k) {
  const lang = getState().lang;
  if (!k) {
    return `
      <div class="daily-kanji">
        <div class="daily-kanji-char">—</div>
        <div class="daily-kanji-info">
          <div class="daily-kanji-label">${lang === 'ja' ? '今日の漢字' : 'Today\'s kanji'}</div>
          <div class="daily-kanji-meaning">${lang === 'ja' ? 'まだ漢字を学習していません' : 'No kanji learned yet'}</div>
          <div class="daily-kanji-footer">${lang === 'ja' ? 'WaniKani でレッスンを始めましょう' : 'Start a lesson on WaniKani to begin'}</div>
        </div>
      </div>
    `;
  }
  return `
    <div class="daily-kanji">
      <div class="daily-kanji-char">${escapeHtml(k.char)}</div>
      <div class="daily-kanji-info">
        <div class="daily-kanji-label">${lang === 'ja' ? '今日の漢字' : 'Kanji of the day'}</div>
        <div class="daily-kanji-meaning">${escapeHtml(k.meaning)}</div>
        <div class="daily-kanji-readings">
          <div class="daily-kanji-reading-row">
            <div class="dkr-label">on</div>
            <div class="dkr-value">${escapeHtml(k.onyomi || '—')}</div>
          </div>
          <div class="daily-kanji-reading-row">
            <div class="dkr-label">kun</div>
            <div class="dkr-value">${escapeHtml(k.kunyomi || '—')}</div>
          </div>
        </div>
        <div class="daily-kanji-footer">
          <span>${lang === 'ja' ? 'レベル' : 'Level'} ${k.level}</span>
          <span style="text-transform:uppercase; letter-spacing:0.1em;">${k.srs}</span>
        </div>
      </div>
    </div>
  `;
}

// ---- Render ----
export function render(outlet) {
  function paint() {
    const m = computeMetrics();
    if (!m) {
      outlet.innerHTML = `<div class="page-placeholder"><div class="big-ja">—</div><h2>${t('sync.syncing')}</h2></div>`;
      return;
    }
    const dailyK = pickDailyKanji();
    const recs = buildRecommendations(m);

    outlet.innerHTML = `
      ${identityTemplate()}
      ${headlineTemplate(m)}
      ${todayTemplate(recs)}
      ${statsTemplate(m)}
      ${dailyKanjiTemplate(dailyK)}
    `;

    // Bind editable fields
    bindEditable($('identityName'), 'identity.name');
    const motto = $('identityMotto');
    const target = $('identityTarget');
    const lang = getState().lang;
    bindEditable(motto, lang === 'ja' ? 'identity.motto' : 'identity.mottoEn');
    bindEditable(target, lang === 'ja' ? 'identity.target' : 'identity.targetEn');
    bindAvatar($('avatar'), 'identity.avatar', () => paint());
  }

  paint();

  const onData = () => paint();
  const onLang = () => paint();
  const onUnlock = () => paint();
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', onLang);
  window.addEventListener('unlockchange', onUnlock);

  // Cleanup
  return () => {
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', onLang);
    window.removeEventListener('unlockchange', onUnlock);
  };
}
