// pages/verbs.js — conjugation trainer: steps, lessons and typed drills
// #/verbs is the list of steps, #/verbs/4 is one step's lesson and its drills.

import { getState, set } from '../state.js';
import { escapeHtml, todayISO } from '../utils.js';
import { conjugate, isVerb } from '../conjugate.js';
import { findWord } from '../words.js';
import { STEPS, FORM_NAMES, groupOf, groupName, ruleFor, endingName } from '../lessons.js';
import { buildSession, check, answersFor, record, requeue, stepStatus, breakdown, weakSpots } from '../drill.js';

const L = (en, ja) => (getState().lang === 'ja' ? ja : en);
const pair = ([en, ja]) => L(en, ja);
const progress = () => getState().manual.conjugation;
const percent = x => Math.round(x * 100) + '%';

// ---- Japanese text with readings ----
function ruby(k, r) {
  if (k === r) return escapeHtml(k);
  let same = 0; // kana shared at the end: 食べる / たべる
  while (same < k.length - 1 && k.at(-1 - same) === r.at(-1 - same)) same++;
  const cut = s => [s.slice(0, s.length - same), s.slice(s.length - same)];
  const [kanji, tail] = cut(k), [reading] = cut(r);
  return `<ruby>${escapeHtml(kanji)}<rt>${escapeHtml(reading)}</rt></ruby>${escapeHtml(tail)}`;
}
const jp = html => `<span lang="ja">${html}</span>`;
const word = w => jp(ruby(w.k, w.r));
const sentence = (text, blank) => jp(escapeHtml(text)
  .replace(/([一-龯々]+)\[([ぁ-ん]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>').replace('＿', blank));

function answerHtml(q) {
  if (q.form === 'group') return escapeHtml(L(`${groupName(groupOf(q.word), 'en')} (${groupName(groupOf(q.word), 'ja')})`, groupName(groupOf(q.word), 'ja')));
  return answersFor(q).map(a => jp(ruby(a.k, a.r))).join(L(' or ', ' / '));
}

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
  const example = ([k, form]) => {
    const w = findWord(k), q = { drill: 'type', word: w, form };
    return `<li><div class="vb-ex">${word(w)} <span class="vb-arrow">→</span> <strong>${answerHtml(q)}</strong>
      <span class="vb-ex-form">${step.forms.length > 1 ? escapeHtml(pair(FORM_NAMES[form])) : escapeHtml(w.en)}</span></div>
      <div class="vb-why">${escapeHtml(pair(ruleFor(w, form)))}</div></li>`;
  };
  return `<a class="vb-back" href="#/verbs">← ${L('All steps', 'ステップ一覧')}</a>
    ${title(L(`Step ${step.id} of ${STEPS.length}`, `ステップ ${step.id} / ${STEPS.length}`)).replace(L('Verbs', '活用'), escapeHtml(pair(step.title))).replace('<span class="page-title-jp">活用</span>', '')}
    <div class="card vb-block"><ul class="vb-points">${step.points.map(x => `<li>${escapeHtml(pair(x))}</li>`).join('')}</ul></div>
    <div class="card vb-block"><div class="card-title">${L('Examples', '例')}</div><ol class="vb-examples">${step.examples.map(example).join('')}</ol></div>
    <div class="vb-actions">
      <button class="btn btn-primary vb-btn" data-start="typed">${L('Start drills', '練習を始める')}</button>
      <button class="btn vb-btn" data-start="aloud">${L('Say aloud', '声に出す')}</button>
    </div>
    <p class="vb-note">${L("Say aloud is practice only. It doesn't count toward unlocking.", '「声に出す」は練習だけで、合格には数えません。')}</p>`;
}

// ---- Drill ----
function promptTemplate(q) {
  const form = `<strong>${escapeHtml(pair(FORM_NAMES[q.form]))}</strong>`;
  if (q.drill === 'reverse') {
    const shown = conjugate(q.word, q.form)[0];
    return `<div class="vb-task">${L('Type the dictionary form', '辞書形を入力')}</div><div class="vb-word">${jp(ruby(shown.k, shown.r))}</div>`;
  }
  if (q.drill === 'fill') {
    return `<div class="vb-task">${L('Fill the blank', '空所を埋める')} · ${form}</div>
      <div class="vb-sentence">${sentence(q.sentence.text, '<span class="vb-blank"></span>')}</div>
      <div class="vb-en">${escapeHtml(q.sentence.en)}</div>
      <div class="vb-given">${L(isVerb(q.word) ? 'Verb' : 'Adjective', isVerb(q.word) ? '動詞' : '形容詞')}: ${word(q.word)}</div>`;
  }
  const task = q.form === 'group' ? L('Which group? ichidan, godan or irregular', 'どのグループ？ 一段・五段・不規則')
    : (q.drill === 'aloud' ? L('Say the ', '声に出す：') : L('Type the ', '入力：')) + form;
  return `<div class="vb-task">${task}</div><div class="vb-word">${word(q.word)}</div><div class="vb-en">${escapeHtml(q.word.en)}</div>`;
}

function hintText(hint) {
  if (!hint) return '';
  if (hint.kind === 'form') return L(`You typed the ${FORM_NAMES[hint.form][0]} instead.`, `それは「${FORM_NAMES[hint.form][1]}」です。`);
  if (hint.kind === 'group') return L('You used the rule for the other verb group.', 'もう一つのグループの規則を使っています。');
  return L('Common in speech, but tests want られる.', '話し言葉ではよく使いますが、試験では「られる」です。');
}

function feedbackTemplate(d) {
  const q = d.current, r = d.result;
  const full = q.drill === 'fill' ? `<div class="vb-full">${sentence(q.sentence.text, `<strong>${answerHtml({ ...q, drill: 'type' }).split(L(' or ', ' / '))[0]}</strong>`)}</div>` : '';
  return `<div class="vb-feedback ${r.ok ? 'ok' : 'miss'}" role="status">
      <div class="vb-verdict">${r.ok ? L('Right', '正解') : r.skipped ? L("Good to know. Here's the answer.", '大丈夫。答えはこちらです。') : L('Not quite', '惜しい')}</div>
      ${r.typed && !r.ok ? `<div class="vb-typed">${L('You typed', '入力')}: <span lang="ja">${escapeHtml(r.typed)}</span></div>` : ''}
      <div class="vb-answer">${answerHtml(q)}</div>${full}
      ${r.hint ? `<p>${escapeHtml(hintText(r.hint))}</p>` : ''}
      <p>${escapeHtml(pair(ruleFor(q.word, q.form)))}</p>
      ${r.ok ? '' : `<p class="vb-note">${L('This one comes back later in the session.', 'この問題はあとでもう一度出ます。')}</p>`}
    </div>`;
}

function drillTemplate(d) {
  const q = d.current, total = d.done + d.queue.length + 1;
  const controls = d.result
    ? `${feedbackTemplate(d)}<button class="btn btn-primary vb-btn" id="vbNext">${d.queue.length || !d.result.ok ? L('Next', '次へ') : L('Finish', '終わる')}</button>`
    : q.drill === 'aloud'
      ? (d.revealed
        ? `<div class="vb-feedback"><div class="vb-answer">${answerHtml(q)}</div><p>${escapeHtml(pair(ruleFor(q.word, q.form)))}</p></div>
          <div class="vb-actions"><button class="btn vb-btn" data-mark="0">${L('Missed it', '言えなかった')}</button><button class="btn btn-primary vb-btn" data-mark="1">${L('Got it', '言えた')}</button></div>`
        : `<button class="btn btn-primary vb-btn" id="vbReveal">${L('Reveal', '答えを見る')}</button>`)
      : `<form id="vbForm"><input id="vbInput" class="vb-input" type="text" lang="${q.form === 'group' ? 'en' : 'ja'}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"
            aria-label="${L('Your answer', '答え')}" placeholder="${q.form === 'group' ? L('ichidan / godan / irregular', '一段・五段・不規則') : L('Kana, kanji or romaji', 'かな・漢字・ローマ字')}">
          <div class="vb-actions"><button class="btn vb-btn" type="button" id="vbSkip">${L("I don't know", 'わからない')}</button><button class="btn btn-primary vb-btn" type="submit">${L('Check', '確認')}</button></div></form>`;
  return `<div class="vb-top"><span>${escapeHtml(pair(d.step.title))} · ${d.done + 1} / ${total}</span><button class="btn btn-ghost vb-end" id="vbEnd">${L('End', '終了')}</button></div>
    <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${Math.round(d.done / total * 100)}%"></div></div>
    <div class="card vb-drill">${q.retry ? `<div class="vb-retry">${L('Again', 'もう一度')}</div>` : ''}${promptTemplate(q)}${controls}</div>`;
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
  const $ = sel => outlet.querySelector(sel);

  const currentStep = () => {
    const id = Number(location.hash.match(/^#\/verbs\/(\d+)$/)?.[1]);
    return STEPS.find(s => s.id === id && id <= progress().unlocked) || null;
  };

  function paint() {
    const step = currentStep();
    outlet.innerHTML = `<div class="vb">${drill ? (drill.finished ? summaryTemplate(drill) : drillTemplate(drill)) : step ? lessonTemplate(step) : listTemplate()}</div>`;
    if (!drill) {
      outlet.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => start(step, b.dataset.start === 'aloud')));
    } else if (drill.finished) {
      $('#vbAgain').addEventListener('click', () => start(drill.step, drill.aloud));
    } else {
      wireDrill();
    }
  }

  function start(step, aloud) {
    const [current, ...queue] = buildSession(step, progress(), { aloud });
    drill = { step, aloud, current, queue, done: 0, asked: 0, right: 0, missed: [], result: null, revealed: false, finished: false, unlockedBefore: progress().unlocked };
    paint();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function score(ok) {
    const q = drill.current;
    if (!q.retry) {
      drill.asked++;
      if (ok) drill.right++;
      // A second try comes right after seeing the answer, so only first tries count
      if (!drill.aloud) set('manual.conjugation', record(progress(), q, ok));
    }
    if (!ok) { drill.missed.push(q); drill.queue = requeue(drill.queue, q); }
  }

  function submit(typed) {
    if (drill.result) return; // no edits after submitting
    const skipped = typed === null;
    const { ok, hint } = skipped ? { ok: false, hint: null } : check(drill.current, typed);
    score(ok);
    drill.result = { ok, hint, typed, skipped };
    paint();
  }

  function next() {
    drill.done++;
    drill.result = null;
    drill.revealed = false;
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

  function wireDrill() {
    $('#vbEnd').addEventListener('click', () => { drill = null; paint(); });
    $('#vbNext')?.addEventListener('click', next);
    $('#vbNext')?.focus({ preventScroll: true });
    $('#vbNext')?.scrollIntoView({ block: 'nearest' });
    $('#vbReveal')?.addEventListener('click', () => { drill.revealed = true; paint(); });
    outlet.querySelectorAll('[data-mark]').forEach(b => b.addEventListener('click', () => { score(b.dataset.mark === '1'); next(); }));
    const input = $('#vbInput');
    if (!input) return;
    // Enter that confirms a kanji conversion must not submit the answer
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); });
    $('#vbForm').addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) submit(input.value.trim()); });
    $('#vbSkip').addEventListener('click', () => submit(null));
    input.focus({ preventScroll: true });
  }

  const onHash = () => {
    if (!location.hash.startsWith('#/verbs')) return;
    drill = null;
    paint();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const onData = () => { if (!drill) paint(); }; // don't disturb a question being answered
  window.addEventListener('hashchange', onHash);
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', paint);
  paint();

  return () => {
    window.removeEventListener('hashchange', onHash);
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', paint);
  };
}
