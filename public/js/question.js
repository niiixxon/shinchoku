// question.js — one question on screen: prompt, typed answer, feedback. Also saves the answer.
// Used by the Verbs page and by Today's session.

import { getState, set } from './state.js';
import { escapeHtml, todayISO, formatDate } from './utils.js';
import { conjugate, isVerb } from './conjugate.js';
import { FORM_NAMES, groupOf, groupName, ruleFor } from './lessons.js';
import { findWord } from './words.js';
import { check, answersFor, record } from './drill.js';
import { TYPES, addMistake, reviewMistake, checkRecall } from './mistakes.js';

export const L = (en, ja) => (getState().lang === 'ja' ? ja : en);
export const pair = ([en, ja]) => L(en, ja);
export const progress = () => getState().manual.conjugation;
export const percent = x => Math.round(x * 100) + '%';

// ---- Japanese text with readings ----
function ruby(k, r) {
  if (k === r) return escapeHtml(k);
  let same = 0; // kana shared at the end: 食べる / たべる
  while (same < k.length - 1 && k.at(-1 - same) === r.at(-1 - same)) same++;
  const cut = s => [s.slice(0, s.length - same), s.slice(s.length - same)];
  const [kanji, tail] = cut(k), [reading] = cut(r);
  return `<ruby>${escapeHtml(kanji)}<rt>${escapeHtml(reading)}</rt></ruby>${escapeHtml(tail)}`;
}
export const jp = html => `<span lang="ja">${html}</span>`;
export const word = w => jp(ruby(w.k, w.r));
export const sentence = (text, blank) => jp(escapeHtml(text)
  .replace(/([一-龯々]+)\[([ぁ-ん]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>').replace('＿', blank));

export function answerHtml(q) {
  if (q.drill === 'recall') return q.mistake.answers.map(a => jp(escapeHtml(a))).join(' / ');
  if (q.form === 'group') return escapeHtml(L(`${groupName(groupOf(q.word), 'en')} (${groupName(groupOf(q.word), 'ja')})`, groupName(groupOf(q.word), 'ja')));
  return answersFor(q).map(a => jp(ruby(a.k, a.r))).join(L(' or ', ' / '));
}

function promptTemplate(q) {
  if (q.drill === 'recall') {
    const m = q.mistake;
    const task = m.type === 'kanji' ? L('Type the reading', '読み方を入力') : m.type === 'word' ? L('Type the reading or meaning', '読み方か意味を入力') : m.options?.length ? L('Choose the answer', '答えを選ぶ') : L('Type the answer', '答えを入力');
    return `<div class="vb-task">${escapeHtml(pair(TYPES[m.type]))} · ${task}</div><div class="vb-word vb-recall${m.options?.length ? ' vb-asked' : ''}">${jp(escapeHtml(m.item))}</div>
      ${m.sentence ? `<div class="vb-sentence">${sentence(m.sentence, '')}</div>` : ''}`;
  }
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

function feedbackTemplate(q, r) {
  const full = q.drill === 'fill' ? `<div class="vb-full">${sentence(q.sentence.text, `<strong>${answerHtml({ ...q, drill: 'type' }).split(L(' or ', ' / '))[0]}</strong>`)}</div>` : '';
  const why = q.drill === 'recall' ? reasonText(q.mistake.reason) : pair(ruleFor(q.word, q.form));
  return `<div class="vb-feedback ${r.ok ? 'ok' : 'miss'}" role="status">
      <div class="vb-verdict">${r.ok ? L('Right', '正解') : r.skipped ? L("Good to know. Here's the answer.", '大丈夫。答えはこちらです。') : L('Not quite', '惜しい')}</div>
      ${r.typed && !r.ok ? `<div class="vb-typed">${q.mistake?.options?.length ? L('You chose', '選んだ答え') : L('You typed', '入力')}: <span lang="ja">${escapeHtml(r.typed)}</span></div>` : ''}
      <div class="vb-answer">${answerHtml(q)}</div>${full}
      ${r.hint ? `<p>${escapeHtml(hintText(r.hint))}</p>` : ''}
      ${why ? `<p>${escapeHtml(why)}</p>` : ''}
      ${r.note ? `<p class="vb-note">${escapeHtml(r.note)}</p>` : ''}
    </div>`;
}

// ---- Saving ----
const reasonFor = ({ hint, skipped }) => (skipped ? '@skip' : hint ? `@${hint.kind}${hint.form ? ':' + hint.form : ''}` : '');

// Reasons the app noticed itself are stored as codes, so they can be shown in either language
export function reasonText(reason) {
  if (reason === '@lookup') return L('Looked up in more than one passage', '二つ以上の文章で調べた言葉');
  if (reason === '@quiz') return L('Missed in a reading quiz', '読解クイズで間違えた');
  if (reason === '@skip') return L("Didn't know it yet", 'まだ知らなかった');
  const [, kind, form] = reason.match(/^@(form|group|ranuki)(?::(\w+))?$/) || [];
  return kind && (kind !== 'form' || FORM_NAMES[form]) ? hintText({ kind, form }) : reason;
}

// Saves a first try: verb accuracy and the mistake list. Returns a line for the feedback.
function saveAnswer(q, result) {
  const { ok } = result, today = todayISO();
  if (q.form) set('manual.conjugation', record(progress(), q, ok));
  const list = getState().manual.mistakes;
  if (q.mistakeId) {
    const next = reviewMistake(list, q.mistakeId, ok, today);
    set('manual.mistakes', next);
    const due = next.find(m => m.id === q.mistakeId)?.due;
    if (ok) return due ? L(`Next review: ${formatDate(due)}`, `次の復習：${formatDate(due)}`) : L('Learned. This one is off your list.', '覚えました。リストから外れます。');
  } else if (!ok) {
    set('manual.mistakes', addMistake(list, { type: 'conjugation', item: q.word.k, form: q.form, sentence: q.sentence?.text, reason: reasonFor(result) }, today));
  }
  return ok ? '' : L('This one comes back later in the session, and again tomorrow.', 'この問題はあとでもう一度、そして明日も出ます。');
}

// ---- Card ----
// Draws question `q` into `el`. `onAnswer(ok)` runs once per answer, before the feedback
// shows; `onNext()` when moving on. Returns a function that redraws it (language change).
export function mountQuestion(el, q, { onAnswer, onNext, nextLabel = () => L('Next', '次へ') }) {
  let result = null, revealed = false;
  const options = q.drill === 'recall' && q.mistake.options?.length ? [...q.mistake.options].sort(() => Math.random() - 0.5) : null;
  const find = sel => el.querySelector(sel);

  function submit(typed) {
    if (result) return; // no edits after submitting
    const skipped = typed === null;
    const { ok, hint } = skipped ? { ok: false, hint: null }
      : q.drill === 'recall' ? { ok: checkRecall(q.mistake, typed), hint: null } : check(q, typed);
    result = { ok, hint, typed, skipped };
    // A second try comes right after seeing the answer, so only first tries are saved
    if (!q.retry) result.note = saveAnswer(q, result);
    onAnswer(ok);
    paint();
  }

  function controls() {
    if (result) return `${feedbackTemplate(q, result)}<button class="btn btn-primary vb-btn" id="vbNext">${nextLabel()}</button>`;
    if (q.drill === 'aloud') {
      return revealed
        ? `<div class="vb-feedback"><div class="vb-answer">${answerHtml(q)}</div><p>${escapeHtml(pair(ruleFor(q.word, q.form)))}</p></div>
          <div class="vb-actions"><button class="btn vb-btn" data-mark="0">${L('Missed it', '言えなかった')}</button><button class="btn btn-primary vb-btn" data-mark="1">${L('Got it', '言えた')}</button></div>`
        : `<button class="btn btn-primary vb-btn" id="vbReveal">${L('Reveal', '答えを見る')}</button>`;
    }
    if (options) {
      return `<div class="rd-options">${options.map((o, i) => `<button class="btn rd-option" data-option="${i}">${jp(escapeHtml(o))}</button>`).join('')}</div>
        <button class="btn vb-btn" id="vbSkip">${L("I don't know", 'わからない')}</button>`;
    }
    const hint = q.form === 'group' ? L('ichidan / godan / irregular', '一段・五段・不規則')
      : q.drill === 'recall' ? L('Your answer', '答え') : L('Kana, kanji or romaji', 'かな・漢字・ローマ字');
    return `<form id="vbForm"><input id="vbInput" class="vb-input" type="text" lang="${q.form === 'group' ? 'en' : 'ja'}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"
        aria-label="${L('Your answer', '答え')}" placeholder="${hint}">
      <div class="vb-actions"><button class="btn vb-btn" type="button" id="vbSkip">${L("I don't know", 'わからない')}</button><button class="btn btn-primary vb-btn" type="submit">${L('Check', '確認')}</button></div></form>`;
  }

  function paint() {
    const typing = find('#vbInput')?.value || '';
    el.innerHTML = `<div class="card vb-drill">${q.retry ? `<div class="vb-retry">${L('Again', 'もう一度')}</div>` : ''}${promptTemplate(q)}${controls()}</div>`;
    const next = find('#vbNext'), input = find('#vbInput');
    next?.addEventListener('click', onNext);
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest' });
    find('#vbReveal')?.addEventListener('click', () => { revealed = true; paint(); });
    el.querySelectorAll('[data-mark]').forEach(b => b.addEventListener('click', () => { onAnswer(b.dataset.mark === '1'); onNext(); }));
    el.querySelectorAll('[data-option]').forEach(b => b.addEventListener('click', () => submit(options[b.dataset.option])));
    find('#vbSkip')?.addEventListener('click', () => submit(null));
    if (!input) return;
    input.value = typing;
    // Enter that confirms a kanji conversion must not submit the answer
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); });
    find('#vbForm').addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) submit(input.value.trim()); });
    input.focus({ preventScroll: true });
  }

  paint();
  return paint;
}

// The explanation and worked examples of one step
export function lessonCards(step) {
  const example = ([k, form]) => {
    const w = findWord(k), q = { drill: 'type', word: w, form };
    return `<li><div class="vb-ex">${word(w)} <span class="vb-arrow">→</span> <strong>${answerHtml(q)}</strong>
      <span class="vb-ex-form">${step.forms.length > 1 ? escapeHtml(pair(FORM_NAMES[form])) : escapeHtml(w.en)}</span></div>
      <div class="vb-why">${escapeHtml(pair(ruleFor(w, form)))}</div></li>`;
  };
  return `<div class="card vb-block"><ul class="vb-points">${step.points.map(x => `<li>${escapeHtml(pair(x))}</li>`).join('')}</ul></div>
    <div class="card vb-block"><div class="card-title">${L('Examples', '例')}</div><ol class="vb-examples">${step.examples.map(example).join('')}</ol></div>`;
}
