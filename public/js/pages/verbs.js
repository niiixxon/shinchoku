// pages/verbs.js — conjugation trainer: steps, lessons and typed drills
// #/verbs is the list of steps, #/verbs/4 is one step's lesson and its drills.

import { getState, set } from '../state.js';
import { escapeHtml, todayISO } from '../utils.js';
import { STEPS, FORM_NAMES, endingName } from '../lessons.js';
import { buildSession, requeue, stepStatus, breakdown, weakSpots } from '../drill.js';
import { L, pair, progress, percent, word, answerHtml, lessonCards, mountQuestion } from '../question.js';

// ---- List of steps ----
const title = extra => `
  <div class="page-title-row">
    <div><span class="page-title">${L('Verbs', '活用')} <em>·</em></span>${L('<span class="page-title-jp">活用</span>', '')}</div>
    <div class="page-subtitle">${extra}</div>
  </div>`;

function weakLine(w) {
  return L(`${FORM_NAMES[w.form][0]}: ${endingName(w.group, 'en')} are your weak spot`, `${FORM_NAMES[w.form][1]}：${endingName(w.group, 'ja')}が苦手です`);
}

function listTemplate() {
  const p = progress();
  const weak = weakSpots(p);
  const table = breakdown(p);
  const row = step => {
    const s = stepStatus(p, step.id);
    const note = !s.unlocked ? L(`Unlocks after step ${step.id - 1}`, `ステップ${step.id - 1}の後に開きます`)
      : s.done ? L('Passed. Practice any time.', '合格。いつでも練習できます。')
      : s.answered ? L(`${s.correct} right in your last ${s.answered}. ${s.needed} of ${s.of} unlocks the next step.`, `直近${s.answered}問で${s.correct}問正解。${s.of}問中${s.needed}問で次が開きます。`)
      : L('Start here', 'ここから始めましょう');
    const inner = `<span class="vb-num">${s.done && s.unlocked ? '✓' : step.id}</span>
      <span class="vb-step-text"><strong>${escapeHtml(pair(step.title))}</strong><span>${escapeHtml(note)}</span></span>`;
    return s.unlocked
      ? `<a class="vb-step${step.id === p.unlocked ? ' current' : ''}" href="#/verbs/${step.id}">${inner}<span class="vb-go">→</span></a>`
      : `<div class="vb-step locked">${inner}</div>`;
  };
  return `${title(L('Type every answer. No multiple choice.', '答えはすべて入力します。選択問題はありません。'))}
    ${weak.length ? `<div class="card vb-block"><div class="card-title">${L('Weak spots', '苦手なところ')}</div>
      <ul class="vb-weak">${weak.map(w => `<li>${escapeHtml(weakLine(w))} <span>${percent(w.accuracy)}</span></li>`).join('')}</ul>
      <p class="vb-note">${L('Drills already ask these more often.', '練習では自動的に多く出題されます。')}</p></div>` : ''}
    <div class="vb-steps">${STEPS.map(row).join('')}</div>
    ${table.length ? `<details class="card vb-block"><summary>${L('Accuracy by form and ending', '形と語尾ごとの正答率')}</summary>
      ${table.map(f => `<div class="vb-acc"><div class="vb-acc-head"><strong>${escapeHtml(pair(FORM_NAMES[f.form]))}</strong><span>${percent(f.accuracy)}</span></div>
        <div class="vb-acc-list">${f.endings.map(e => `<span>${escapeHtml(endingName(e.group, getState().lang))} ${percent(e.accuracy)} <small>(${e.answers})</small></span>`).join('')}</div></div>`).join('')}
      <p class="vb-note">${L('Based on your last 20 answers for each form and ending.', '形と語尾ごとの直近20問から計算しています。')}</p></details>` : ''}`;
}

// ---- Lesson ----
function lessonTemplate(step) {
  return `<a class="vb-back" href="#/verbs">← ${L('All steps', 'ステップ一覧')}</a>
    ${title(L(`Step ${step.id} of ${STEPS.length}`, `ステップ ${step.id} / ${STEPS.length}`)).replace(L('Verbs', '活用'), escapeHtml(pair(step.title))).replace('<span class="page-title-jp">活用</span>', '')}
    ${lessonCards(step)}
    <div class="vb-actions">
      <button class="btn btn-primary vb-btn" data-start="typed">${L('Start drills', '練習を始める')}</button>
      <button class="btn vb-btn" data-start="aloud">${L('Say aloud', '声に出す')}</button>
    </div>
    <p class="vb-note">${L("Say aloud is practice only. It doesn't count toward unlocking.", '「声に出す」は練習だけで、合格には数えません。')}</p>`;
}

// ---- Drill ----
function drillTemplate(d) {
  const total = d.done + d.queue.length + 1;
  return `<div class="vb-top"><span>${escapeHtml(pair(d.step.title))} · ${d.done + 1} / ${total}</span><button class="btn btn-ghost vb-end" id="vbEnd">${L('End', '終了')}</button></div>
    <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${Math.round(d.done / total * 100)}%"></div></div>
    <div id="vbCard"></div>`;
}

function summaryTemplate(d) {
  const s = stepStatus(progress(), d.step.id);
  const next = STEPS[d.step.id];
  const opened = d.unlockedBefore < progress().unlocked;
  const standing = d.aloud ? L("Practice only, so this doesn't change your progress.", '練習のみなので、進み具合は変わりません。')
    : opened ? L(`Step ${next.id} is open: ${next.title[0]}.`, `ステップ${next.id}「${next.title[1]}」が開きました。`)
    : s.done ? '' : L(`Last ${s.answered} answers: ${s.correct} right. ${s.needed} of ${s.of} unlocks the next step.`, `直近${s.answered}問で${s.correct}問正解。${s.of}問中${s.needed}問で次が開きます。`);
  const missed = [...new Map(d.missed.map(q => [`${q.form}|${q.word.k}`, q])).values()];
  return `<div class="card vb-block vb-summary"><div class="card-title">${L('Session finished', 'おつかれさまでした')}</div>
      <p class="vb-score">${L(`${d.right} of ${d.asked} right the first time`, `${d.asked}問中${d.right}問正解（1回目）`)}</p>
      ${standing ? `<p>${escapeHtml(standing)}</p>` : ''}
      ${missed.length ? `<div class="vb-missed"><strong>${L('To review', '復習')}</strong><ul>${missed.map(q => `<li>${word(q.word)} → ${answerHtml({ ...q, drill: 'type' })} <span class="vb-why">${escapeHtml(pair(FORM_NAMES[q.form]))}</span></li>`).join('')}</ul></div>` : ''}</div>
    <div class="vb-actions">
      <button class="btn vb-btn" id="vbAgain">${L('Another round', 'もう一回')}</button>
      ${opened ? `<a class="btn btn-primary vb-btn" href="#/verbs/${next.id}">${L('Next step', '次のステップ')}</a>` : `<a class="btn btn-primary vb-btn" href="#/verbs">${L('Done', '完了')}</a>`}
    </div>`;
}

// ---- Page ----
export function render(outlet) {
  let drill = null; // the running session, or null
  let repaintCard = null;
  const $ = sel => outlet.querySelector(sel);

  const currentStep = () => {
    const id = Number(location.hash.match(/^#\/verbs\/(\d+)$/)?.[1]);
    return STEPS.find(s => s.id === id && id <= progress().unlocked) || null;
  };

  function paint() {
    const step = currentStep();
    outlet.innerHTML = `<div class="vb">${drill ? (drill.finished ? summaryTemplate(drill) : drillTemplate(drill)) : step ? lessonTemplate(step) : listTemplate()}</div>`;
    repaintCard = null;
    if (!drill) {
      outlet.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => start(step, b.dataset.start === 'aloud')));
    } else if (drill.finished) {
      $('#vbAgain').addEventListener('click', () => start(drill.step, drill.aloud));
    } else {
      $('#vbEnd').addEventListener('click', () => { drill = null; paint(); });
      repaintCard = mountQuestion($('#vbCard'), drill.current, {
        onAnswer, onNext, nextLabel: () => (drill.queue.length ? L('Next', '次へ') : L('Finish', '終わる'))
      });
    }
  }

  function start(step, aloud) {
    const [current, ...queue] = buildSession(step, progress(), { aloud });
    drill = { step, aloud, current, queue, done: 0, asked: 0, right: 0, missed: [], finished: false, unlockedBefore: progress().unlocked };
    paint();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function onAnswer(ok) {
    const q = drill.current;
    if (!q.retry) {
      drill.asked++;
      if (ok) drill.right++;
    }
    if (!ok) { drill.missed.push(q); drill.queue = requeue(drill.queue, q); }
  }

  function onNext() {
    drill.done++;
    if (drill.queue.length) [drill.current, ...drill.queue] = drill.queue;
    else finish();
    paint();
  }

  function finish() {
    drill.finished = true;
    const today = todayISO();
    const days = getState().manual.studyDays;
    if (!drill.aloud && !days.includes(today)) set('manual.studyDays', [...days, today].sort());
  }

  const onHash = () => {
    if (!location.hash.startsWith('#/verbs')) return;
    drill = null;
    paint();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const onData = () => { if (!drill) paint(); }; // don't disturb a question being answered
  const onLang = () => (repaintCard ? repaintCard() : paint());
  window.addEventListener('hashchange', onHash);
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', onLang);
  paint();

  return () => {
    window.removeEventListener('hashchange', onHash);
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', onLang);
  };
}
