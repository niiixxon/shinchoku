// pages/share.js — Step 6 — Shareable status

import { getState } from '../state.js';
import { t } from '../i18n.js';
import { $, escapeHtml, daysBetween, formatDate } from '../utils.js';
import { SRS_STAGES } from '../api.js';

// Detect public-mode override from URL search params
function getPublicData() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('public') !== '1') return null;
  // Check if any data params present
  const hasData = ['level','days','kanji','vocab','readiness','streak','verdict','name','motto','target','projected','wkTarget','avatar'].some(k => params.has(k));
  if (!hasData) return null;
  return {
    name: params.get('name') || '',
    motto: params.get('motto') || '',
    target: params.get('target') || '',
    avatar: params.get('avatar') || '',
    level: parseInt(params.get('level'), 10) || 0,
    wkTarget: parseInt(params.get('wkTarget'), 10) || 30,
    days: parseInt(params.get('days'), 10) || 0,
    kanji: parseInt(params.get('kanji'), 10) || 0,
    vocab: parseInt(params.get('vocab'), 10) || 0,
    readiness: parseInt(params.get('readiness'), 10) || 0,
    streak: parseInt(params.get('streak'), 10) || 0,
    verdict: params.get('verdict') || 'ok',
    projected: parseInt(params.get('projected'), 10) || 0
  };
}

export function isPublicMode() {
  const params = new URLSearchParams(window.location.search);
  return params.get('public') === '1';
}

// ---- Compute share data from live state ----
function computeShareData() {
  const s = getState();
  const cache = s.cache;
  if (!cache) return null;
  const lang = s.lang;
  const today = new Date();
  const daysToExam = Math.max(0, daysBetween(today, s.jlptDate));

  const assignmentMap = new Map();
  cache.assignments.forEach(a => assignmentMap.set(a.subject_id, a));
  const kanjiStarted = cache.assignments.filter(a => a.subject_type === 'kanji' && a.srs_stage > 0).length;
  const vocabStarted = cache.assignments.filter(a => a.subject_type === 'vocabulary' && a.srs_stage > 0).length;

  // Pace
  const completed = cache.levels.filter(l => l.passed_at).sort((a,b) => new Date(a.passed_at) - new Date(b.passed_at));
  const lastFive = completed.slice(-5);
  let avgDays = null;
  if (lastFive.length >= 2) {
    avgDays = lastFive.map(l => (new Date(l.passed_at) - new Date(l.unlocked_at)) / 86400000).reduce((a,b) => a+b, 0) / lastFive.length;
  } else if (completed.length >= 1) {
    const l = completed[completed.length - 1];
    avgDays = (new Date(l.passed_at) - new Date(l.unlocked_at)) / 86400000;
  }
  const projectedLevel = avgDays ? Math.min(60, cache.user.level + Math.floor(daysToExam / avgDays)) : cache.user.level;
  let verdict = 'ok';
  if (projectedLevel < s.wkTarget - 2) verdict = 'danger';
  else if (projectedLevel < s.wkTarget) verdict = 'warn';

  // Readiness
  const wkProgress = Math.min(1, cache.user.level / s.wkTarget);
  const grammarProgress = Math.min(1, s.manual.grammar.length / 250);
  const tobiraProgress = Math.min(1, s.manual.tobira.done.length / 10);
  const readiness = Math.round(((wkProgress * 0.5) + (grammarProgress * 0.3) + (tobiraProgress * 0.2)) * 100);

  // Streak from combined activity (review_statistics + studyLog + studyDays)
  const byDate = new Map();
  (cache.reviewStats || []).forEach(rs => {
    if (!rs.data_updated_at) return;
    const d = new Date(rs.data_updated_at);
    const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    byDate.set(k, (byDate.get(k) || 0) + 1);
  });
  (s.manual.studyLog || []).forEach(entry => {
    if (entry.date) byDate.set(entry.date, Math.max(byDate.get(entry.date) || 0, 1));
  });
  (s.manual.studyDays || []).forEach(k => {
    byDate.set(k, Math.max(byDate.get(k) || 0, 1));
  });
  let streak = 0;
  const probe = new Date(today); probe.setHours(0,0,0,0);
  while (true) {
    const k = `${probe.getFullYear()}-${String(probe.getMonth()+1).padStart(2,'0')}-${String(probe.getDate()).padStart(2,'0')}`;
    if ((byDate.get(k) || 0) > 0) {
      streak++;
      probe.setDate(probe.getDate() - 1);
    } else {
      if (streak === 0 && probe.getTime() === new Date(today.toDateString()).getTime()) {
        probe.setDate(probe.getDate() - 1);
        continue;
      }
      break;
    }
    if (streak > 999) break;
  }

  return {
    name: s.identity.name || cache.user.username || '',
    motto: lang === 'ja' ? s.identity.motto : s.identity.mottoEn,
    target: lang === 'ja' ? s.identity.target : s.identity.targetEn,
    avatar: s.identity.avatar || '',
    level: cache.user.level,
    wkTarget: s.wkTarget,
    days: daysToExam,
    kanji: kanjiStarted,
    vocab: vocabStarted,
    readiness,
    streak,
    verdict,
    projected: projectedLevel
  };
}

// ---- Card template ----
function cardTemplate(d) {
  const lang = getState().lang;
  if (!d) return '';
  const verdictText = d.verdict === 'ok'
    ? (lang === 'ja' ? '順調' : 'On pace')
    : d.verdict === 'warn'
    ? (lang === 'ja' ? 'やや遅れ' : 'Slightly behind')
    : (lang === 'ja' ? 'ペース不足' : 'Behind pace');

  const avatarStyle = d.avatar ? `background-image:url('${d.avatar}'); color:transparent;` : '';
  const avatarChar = d.name ? d.name.charAt(0).toUpperCase() : '人';

  return `
    <div class="share-card" id="shareCard">
      <div class="share-head">
        <div class="share-avatar" style="${avatarStyle}">${d.avatar ? '' : escapeHtml(avatarChar)}</div>
        <div>
          <div class="share-name">${escapeHtml(d.name || (lang === 'ja' ? '日本語学習者' : 'Japanese learner'))}</div>
          ${d.motto ? `<div class="share-motto">"${escapeHtml(d.motto)}"</div>` : ''}
        </div>
        <div class="share-brand"><span class="mark">進捗</span> Shinchoku</div>
      </div>

      <div class="share-stats">
        <div class="share-stat">
          <div class="share-stat-label">${lang === 'ja' ? 'レベル' : 'Level'}</div>
          <div class="share-stat-num">${d.level}</div>
          <div class="share-stat-sub">/ ${d.wkTarget} ${lang === 'ja' ? '目標' : 'target'}</div>
        </div>
        <div class="share-stat">
          <div class="share-stat-label">${lang === 'ja' ? '漢字' : 'Kanji'}</div>
          <div class="share-stat-num">${d.kanji}</div>
          <div class="share-stat-sub">${lang === 'ja' ? '習得済み' : 'learned'}</div>
        </div>
        <div class="share-stat">
          <div class="share-stat-label">${lang === 'ja' ? '試験まで' : 'Until JLPT'}</div>
          <div class="share-stat-num">${d.days}</div>
          <div class="share-stat-sub">${lang === 'ja' ? '日' : 'days'}</div>
        </div>
        <div class="share-stat">
          <div class="share-stat-label">${lang === 'ja' ? '準備度' : 'Readiness'}</div>
          <div class="share-stat-num">${d.readiness}<span style="font-size:0.5em;">%</span></div>
          <div class="share-stat-sub">${lang === 'ja' ? '総合' : 'overall'}</div>
        </div>
      </div>

      <div class="share-footer">
        <div>
          <div class="share-verdict ${d.verdict}"><span class="dot"></span>${escapeHtml(verdictText)}</div>
          <div class="share-verdict-meta">${lang === 'ja'
            ? `見込みレベル ${d.projected} · ${d.streak}日連続`
            : `Projected Level ${d.projected} · ${d.streak} day streak`}</div>
        </div>
        <div class="share-target">
          <strong>JLPT N3</strong>
          ${escapeHtml(d.target || (lang === 'ja' ? '日本語の旅' : 'Japanese journey'))}
        </div>
      </div>
    </div>
  `;
}

function buildPublicLink(d) {
  const base = window.location.origin + window.location.pathname;
  const params = new URLSearchParams({
    public: '1',
    name: d.name,
    motto: d.motto || '',
    target: d.target || '',
    level: String(d.level),
    wkTarget: String(d.wkTarget),
    days: String(d.days),
    kanji: String(d.kanji),
    vocab: String(d.vocab),
    readiness: String(d.readiness),
    streak: String(d.streak),
    verdict: d.verdict,
    projected: String(d.projected)
  });
  return `${base}?${params.toString()}`;
}

async function downloadPng() {
  const card = $('shareCard');
  if (!card || !window.html2canvas) return;

  // Force card to render at fixed 1200×675 for consistent export across devices
  const originalStyle = card.getAttribute('style') || '';
  card.style.width = '1200px';
  card.style.maxWidth = '1200px';
  card.style.height = '675px';
  card.style.aspectRatio = 'auto';
  card.style.position = 'fixed';
  card.style.top = '0';
  card.style.left = '-9999px';  // off-screen so user doesn't see the resize flash
  card.style.zIndex = '-1';

  try {
    const canvas = await window.html2canvas(card, {
      scale: 2,
      backgroundColor: null,
      useCORS: true,
      logging: false,
      width: 1200,
      height: 675
    });
    const a = document.createElement('a');
    a.download = `shinchoku-status-${new Date().toISOString().slice(0,10)}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  } finally {
    card.setAttribute('style', originalStyle);
  }
}

// ---- Render ----
export function render(outlet) {
  // Public mode override
  const publicData = getPublicData();
  const data = publicData || computeShareData();
  const lang = getState().lang;

  if (publicData) {
    document.body.classList.add('public-mode');
  } else {
    document.body.classList.remove('public-mode');
  }

  if (!data && !publicData) {
    outlet.innerHTML = `<div class="page-placeholder"><div class="big-ja">—</div><h2>${t('sync.syncing')}</h2></div>`;
    return () => {};
  }

  outlet.innerHTML = `
    <div class="page-title-row">
      <div>
        <span class="page-title">${lang === 'ja' ? '共有' : 'Share'} <em>·</em></span>
        ${lang === 'ja' ? '' : '<span class="page-title-jp">共有</span>'}
      </div>
      <div class="page-subtitle">${lang === 'ja' ? 'ステータスを世界に' : 'Your status, screenshot or link'}</div>
    </div>

    ${publicData ? '' : `
      <div class="share-actions">
        <button class="btn btn-primary" id="dlBtn">${lang === 'ja' ? 'PNG をダウンロード' : 'Download PNG'} ↓</button>
        <button class="btn" id="copyLinkBtn">${lang === 'ja' ? '公開リンクをコピー' : 'Copy public link'}</button>
        <button class="btn btn-sm" id="openPublicBtn">${lang === 'ja' ? 'プレビュー' : 'Preview public view'} →</button>
        <span class="meta">${lang === 'ja' ? '画像は1200×675で出力されます' : 'Exports at 1200×675 — Twitter/OG card size'}</span>
      </div>
    `}

    ${cardTemplate(data)}

    ${publicData ? '' : `
      <div class="public-link-area">
        <div style="font-family:'Fraunces',serif; font-size:1.05rem; margin-bottom:0.4rem;">${lang === 'ja' ? '公開リンク' : 'Your public link'}</div>
        <div style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--ink-mute); margin-bottom:0.85rem;">${lang === 'ja' ? 'すべての数値がURLに埋め込まれます。APIキーは含まれません。' : 'All numbers embedded in the URL itself. No API key included. Anyone can open it.'}</div>
        <div class="public-link-row">
          <input class="public-link-input" id="publicLinkInput" type="text" readonly value="${escapeHtml(buildPublicLink(data))}">
          <button class="btn btn-sm" id="copyLinkBtn2">${lang === 'ja' ? 'コピー' : 'Copy'}</button>
        </div>
      </div>
    `}
  `;

  // Wire actions (only in non-public mode)
  if (!publicData) {
    $('dlBtn')?.addEventListener('click', downloadPng);
    const copyHandler = async () => {
      const link = buildPublicLink(data);
      try {
        await navigator.clipboard.writeText(link);
        flashToast(lang === 'ja' ? 'コピーしました ✓' : 'Copied ✓');
      } catch (e) {
        $('publicLinkInput')?.select();
        document.execCommand('copy');
        flashToast(lang === 'ja' ? 'コピーしました ✓' : 'Copied ✓');
      }
    };
    $('copyLinkBtn')?.addEventListener('click', copyHandler);
    $('copyLinkBtn2')?.addEventListener('click', copyHandler);
    $('openPublicBtn')?.addEventListener('click', () => {
      window.open(buildPublicLink(data), '_blank');
    });
  }

  const onData = () => render(outlet);
  const onLang = () => render(outlet);
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', onLang);

  return () => {
    document.body.classList.remove('public-mode');
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', onLang);
  };
}

function flashToast(msg) {
  const el = document.createElement('div');
  el.textContent = msg;
  el.style.cssText = 'position:fixed; bottom:1.5rem; left:50%; transform:translateX(-50%); background:var(--ink); color:var(--paper); padding:0.6rem 1rem; border-radius:4px; font-family:JetBrains Mono,monospace; font-size:0.78rem; z-index:1000; opacity:0; transition:opacity 0.2s;';
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.style.opacity = '1'; });
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }, 1600);
}
