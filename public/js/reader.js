// reader.js — one passage from start to finish: read, recall, quiz, review.
// Used by the Read page and by Today's session.
//
// state.reading holds { id, stage, recall, answers } on this device, so that reloading
// neither loses the reader's place nor gives a second try at a question.

import { getState, set } from './state.js';
import { escapeHtml, todayISO } from './utils.js';
import { alignReading, dictionaryForm, endingChange, explainForm, furiganaFor, isKanji, sentenceAt, MORE_NAMES } from './japanese.js';
import { toHiragana } from './dictionary.js';
import { FORM_NAMES } from './lessons.js';
import { findWord } from './words.js';
import { addMistake } from './mistakes.js';
import { addLookup, saveRepeats } from './reading.js';
import { kanjiStages, prepare, saveResult } from './passages.js';
import { L, pair, jp } from './question.js';

// Grammar words, which a dictionary explains badly
const SMALL_WORDS = { は: 'topic marker', が: 'subject marker', を: 'object marker', に: 'to, at, in, on', で: 'at, in, by (where or how)', と: 'and, with; also marks a quote', も: 'also, too', の: "'s, of", へ: 'to, towards',
  から: 'from; because', まで: 'until, as far as', より: 'than', か: 'question marker; or', ね: "isn't it?", よ: 'emphasis', な: 'links a な-adjective to a noun', ので: 'because', けど: 'but', や: 'and (among others)', て: 'and (て form)',
  です: 'is, am, are (polite)', でした: 'was, were (polite)', だ: 'is, am, are', だった: 'was, were', でしょう: 'probably', だろう: 'probably', じゃ: 'part of "is not"', ながら: 'while doing', ない: 'not', なかった: 'was not, did not' };
// Verbs that add to the て form before them, where their own meaning would mislead
const AFTER_TE = { いる: 'is doing; is in that state', ある: 'has been done, and stays that way', しまう: 'does it completely, or by mistake and regrets it', くれる: 'does it for me or us', くださる: 'does it for me or us (respectful)',
  もらう: 'gets someone to do it', いただく: 'gets someone to do it (humble)', あげる: 'does it for someone', おく: 'does it in advance', みる: 'tries doing it', いく: 'goes on doing it; does it and goes', くる: 'has come to; does it and comes back' };
const KIND_NAMES = { main: ['Main point', '主旨'], detail: ['Detail', '内容'], reference: ['Pointing word', '指示語'], verb: ['Verb form', '動詞の形'] };
const MODES = { smart: ['Smart', '自動'], all: ['All', '全部'], none: ['None', 'なし'] };
const NUMBERS = '①②③④';

export const passageLoading = text => `<div class="card vb-block rd-wait" role="status"><div class="rd-spinner"></div><p>${escapeHtml(text)}</p></div>`;

// Draws into `el`. `onDone()` runs after the review. Returns { repaint, stop }.
export function mountReader(el, passage, { onDone, doneLabel = () => L('Done', '終了') }) {
  const saved = getState().reading;
  const at = !passage.result && saved?.id === passage.id ? saved : { id: passage.id, stage: 'read', recall: '', answers: [] };
  let tools = null, failed = false, stopped = false;
  let result = passage.result; // answers from an earlier day: reading again doesn't score again
  let picked = null, tapped = null, fixing = false;
  const stages = kanjiStages();
  const find = sel => el.querySelector(sel);

  const go = stage => {
    at.stage = stage;
    tapped = picked = null;
    fixing = false;
    if (!result) set('reading', { ...at });
    paint();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  async function load() {
    failed = false;
    paint();
    try { tools = await prepare(passage); } catch (e) { console.error(e); failed = true; }
    if (!stopped) paint();
  }

  // ---- Japanese text ----
  function wordHtml(word) {
    const mode = getState().furigana;
    const show = mode === 'all' ? 'show' : mode === 'none' ? 'none' : furiganaFor(word.text, stages, getState().manual.known);
    const parts = alignReading(word.text, word.reading).map(p => (p.r ? `<ruby>${escapeHtml(p.t)}<rt>${escapeHtml(p.r)}</rt></ruby>` : escapeHtml(p.t)));
    return { html: parts.join(''), show };
  }

  // Text with furigana but without taps, for questions and options
  const plainText = text => jp(tools.words(text).map(w => { const { html, show } = wordHtml(w); return `<span class="f-${show}">${html}</span>`; }).join(''));

  // The passage. `marks` are [from, to, number] ranges to highlight.
  function passageHtml({ taps = true, marks = [] } = {}) {
    const words = tools.words(passage.text);
    const started = new Set();
    const body = words.map((w, i) => {
      if (/^\s+$/.test(w.text)) return w.text.includes('\n') ? '<br>' : ' ';
      const { html, show } = wordHtml(w);
      const hits = marks.filter(([from, to]) => w.start < to && w.start + w.text.length > from);
      const numbers = hits.filter(m => !started.has(m) && started.add(m)).map(m => `<sup class="rd-number">${NUMBERS[m[2]]}</sup>`).join('');
      const classes = `f-${show}${hits.length ? ' rd-mark' : ''}${taps && tapped?.start === w.start ? ' open' : ''}`;
      return numbers + (taps && w.isWord ? `<span class="rd-word ${classes}" role="button" tabindex="0" data-word="${i}">${html}</span>` : `<span class="${classes}">${html}</span>`);
    }).join('');
    return `<div class="rd-text" lang="ja">${body}</div>`;
  }

  const furiganaSwitch = () => `<div class="rd-modes" role="group" aria-label="${L('Furigana', 'ふりがな')}"><span>${L('Furigana', 'ふりがな')}</span>${Object.entries(MODES).map(([k, names]) =>
    `<button class="filter-pill${getState().furigana === k ? ' active' : ''}" data-mode="${k}" aria-pressed="${getState().furigana === k}">${escapeHtml(pair(names))}</button>`).join('')}</div>`;

  // ---- Tapping a word ----
  function describe(word) {
    const base = dictionaryForm(word, tools.lookup);
    const words = tools.words(passage.text), before = words[words.findIndex(w => w.start === word.start) - 1];
    const small = SMALL_WORDS[word.text] || (before?.type && /[てで]$/.test(before.text) && !isKanji(word.text[0]) && AFTER_TE[base.base]) || '';
    const entry = small ? null : tools.lookup(base.base, base.baseReading, base.type)
      || (base.type === 'suru' && tools.lookup(base.base.slice(0, -2), base.baseReading.slice(0, -2))) || null;
    return { base, small, steps: explainForm(base), meanings: small ? [[small]] : entry?.senses || [] };
  }

  function tap(index) {
    const word = tools.words(passage.text)[index];
    const hasReading = [...word.text].some(isKanji);
    const first = tapped?.start !== word.start;
    // A word in kana already shows its reading, so its first tap gives the meaning
    tapped = { start: word.start, word, meaning: first ? !hasReading : true };
    fixing = false;
    const { base, small, meanings } = describe(word);
    if (!result && at.stage === 'read' && !small) {
      set('manual.lookups', addLookup(getState().manual.lookups, { w: base.base, r: base.baseReading, need: tapped.meaning ? 'meaning' : 'reading',
        s: sentenceAt(passage.text, word.start), p: passage.id, date: todayISO(), g: meanings.flat().slice(0, 6) }));
    }
    paint();
    find(`[data-word="${index}"]`)?.focus({ preventScroll: true });
  }

  function sheetHtml() {
    if (!tapped) return '';
    const { word, meaning } = tapped;
    const { base, steps, meanings } = describe(word);
    const name = f => pair(FORM_NAMES[f] || MORE_NAMES[f]);
    const hasReading = [...word.text].some(isKanji);
    const stepHtml = steps.map(s => {
      const [from, to] = endingChange(s.from.k, s.to);
      return `<li>${jp(`${escapeHtml(s.to)} ← ${escapeHtml(s.from.k)}`)} <span class="vb-why">${jp(`${escapeHtml(from)} → ${escapeHtml(to)}`)} · ${escapeHtml(name(s.form))}${s.also ? escapeHtml(L(' or ', '・') + name(s.also)) : ''}</span></li>`;
    }).reverse().join('');
    return `<div class="rd-sheet" role="dialog" aria-label="${L('Word', '言葉')}"><div class="rd-sheet-in">
      <button class="btn btn-ghost rd-close" id="rdClose" aria-label="${L('Close', '閉じる')}">×</button>
      <div class="rd-sheet-word">${jp(escapeHtml(word.text))}${hasReading ? ` <span>${jp(escapeHtml(word.reading))}</span>` : ''}</div>
      ${meaning ? `${meanings.length ? `<ol class="rd-senses">${meanings.map(m => `<li>${escapeHtml(m.join('; '))}</li>`).join('')}</ol>` : `<p>${L('Not in the dictionary.', '辞書にありません。')}</p>`}
        ${stepHtml ? `<ul class="rd-steps">${stepHtml}</ul>` : base.base !== word.text && base.type ? `<ul class="rd-steps"><li>${jp(`${escapeHtml(word.text)} ← ${escapeHtml(base.base)}`)} <span class="vb-why">${L('dictionary form', '辞書形')}</span></li></ul>` : ''}`
        : `<p class="vb-why">${L('Tap the word again for its meaning', 'もう一度タップすると意味が出ます')}</p>`}
      ${!hasReading ? '' : fixing ? `<form class="rd-fix" id="rdFix"><input class="vb-input" id="rdFixInput" lang="ja" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="30" aria-label="${L('Correct reading in kana', '正しい読み（かな）')}" placeholder="${L('Correct reading in kana', '正しい読み（かな）')}"><button class="btn btn-primary vb-btn">${L('Save', '保存')}</button></form>`
        : `<button class="btn btn-ghost rd-wrong" id="rdWrong">${L('Wrong reading?', '読み方が違う？')}</button>`}
    </div></div>`;
  }

  // ---- Stages ----
  const heading = (title, note) => `<h2 class="ss-title">${escapeHtml(title)}</h2>${note ? `<p class="vb-why rd-note">${note}</p>` : ''}`;

  function readStage() {
    return `${heading(L('Read', '読む'), L("Tap a word for its reading, and again for its meaning. Questions come after.", '言葉をタップすると読み方、もう一度で意味が出ます。質問はあとで出ます。'))}
      ${furiganaSwitch()}<article class="card vb-block"><h3 class="rd-title">${plainText(passage.title)}</h3>${passageHtml()}</article>
      <button class="btn btn-primary td-start" id="rdNext">${result ? L('See the questions', '問題を見る') : L("I've read it", '読み終わった')}</button>${sheetHtml()}`;
  }

  function recallStage() {
    return `${heading(L('What was it about?', 'どんな話でしたか'), L('One or two sentences, in English or Japanese. You can compare it with a summary at the end.', '1〜2文で書きましょう。英語でも日本語でもかまいません。最後に要約と比べられます。'))}
      <textarea class="vb-input rd-recall" id="rdRecall" rows="4" maxlength="1000" aria-label="${L('What was it about?', 'どんな話でしたか')}"></textarea>
      <div class="vb-actions"><button class="btn vb-btn" id="rdSkip">${L("I don't remember", '思い出せない')}</button><button class="btn btn-primary vb-btn" id="rdNext">${L('Go to the questions', '問題へ')}</button></div>`;
  }

  function quizStage() {
    const n = at.answers.length, q = passage.questions[n];
    const option = o => (q.kind === 'verb' && o[0] !== o[1] ? escapeHtml(pair(o)) : plainText(o[1]));
    return `${heading(L(`Question ${n + 1} of ${passage.questions.length}`, `問題 ${n + 1} / ${passage.questions.length}`), escapeHtml(pair(KIND_NAMES[q.kind])))}
      <div class="card vb-block"><div class="rd-question">${plainText(q.question[1])}</div>
        <details class="rd-english"><summary>${L('In English', '英語で見る')}</summary>${escapeHtml(q.question[0])}</details>
        <div class="rd-options" role="group">${q.options.map((o, i) => `<button class="btn rd-option${picked === i ? ' on' : ''}" data-pick="${i}" aria-pressed="${picked === i}">${option(o)}</button>`).join('')}</div>
        <button class="btn btn-primary vb-btn rd-submit" id="rdNext"${picked === null ? ' disabled' : ''}>${n + 1 < passage.questions.length ? L('Answer', '答える') : L('Answer and see the review', '答えて確認する')}</button></div>
      <details class="card vb-block"><summary>${L('Look at the passage again', '文章をもう一度見る')}</summary>${passageHtml({ taps: false })}</details>`;
  }

  function reviewStage() {
    const { answers, recall } = result;
    const right = passage.questions.filter((q, i) => answers[i] === q.answer).length;
    const marks = passage.questions.map((q, i) => { const from = passage.text.indexOf(q.evidence); return [from, from + q.evidence.length, i]; });
    const option = (q, i) => (q.options[i] ? (q.kind === 'verb' && q.options[i][0] !== q.options[i][1] ? escapeHtml(pair(q.options[i])) : plainText(q.options[i][1])) : '');
    return `${heading(L('Review', '確認'))}<p class="vb-score">${L(`${right} of ${passage.questions.length} right`, `${passage.questions.length}問中${right}問正解`)}</p>
      ${furiganaSwitch()}<article class="card vb-block"><h3 class="rd-title">${plainText(passage.title)}</h3>${passageHtml({ marks })}
        <p class="vb-note">${L('The marked parts prove the answers below.', '印のところが下の答えの根拠です。')}</p></article>
      ${passage.questions.map((q, i) => {
        const ok = answers[i] === q.answer;
        return `<div class="card vb-block"><div class="vb-why">${NUMBERS[i]} ${escapeHtml(pair(KIND_NAMES[q.kind]))}</div><div class="rd-question">${plainText(q.question[1])}</div>
          ${L(`<div class="vb-en">${escapeHtml(q.question[0])}</div>`, '')}
          <div class="vb-feedback ${ok ? 'ok' : 'miss'}"><div class="vb-verdict">${ok ? L('Right', '正解') : L('Not quite', '惜しい')}</div>
            ${ok ? '' : `<div class="vb-typed">${L('You chose', 'あなたの答え')}: ${option(q, answers[i])}</div>`}<div class="rd-answer">${option(q, q.answer)}</div>
            <p>${escapeHtml(pair(q.why))}</p><p class="rd-quote">${jp(escapeHtml(q.evidence))}</p></div></div>`;
      }).join('')}
      <div class="card vb-block"><div class="card-title">${L('What it was about', 'どんな話だったか')}</div>
        ${recall ? `<p class="vb-why">${L('You wrote', 'あなたの文')}</p><p class="rd-mine">${escapeHtml(recall)}</p>` : ''}<p class="vb-why">${L('Summary', '要約')}</p><p>${escapeHtml(pair(passage.summary))}</p></div>
      <button class="btn btn-primary td-start" id="rdNext">${doneLabel()}</button>${sheetHtml()}`;
  }

  // ---- Finishing ----
  function finishQuiz() {
    result = { day: todayISO(), recall: at.recall, answers: at.answers };
    let list = getState().manual.mistakes;
    passage.questions.forEach((q, i) => {
      if (at.answers[i] === q.answer) return;
      if (q.kind === 'verb' && findWord(q.verb.k)) {
        list = addMistake(list, { type: 'conjugation', item: q.verb.k, form: q.verb.form, reason: '@quiz' }, todayISO());
      } else {
        const text = o => (q.kind === 'verb' && o[0] !== o[1] ? pair(o) : o[1]);
        const sentence = q.kind === 'verb' ? sentenceAt(passage.text, passage.text.indexOf(q.evidence)) : q.evidence;
        list = addMistake(list, { type: q.kind === 'verb' ? 'grammar' : 'comprehension', item: `${passage.title}：${q.question[1]}`.slice(0, 200), sentence, reason: '@quiz',
          answers: [text(q.options[q.answer])], options: q.options.map(text) }, todayISO());
      }
    });
    set('manual.mistakes', saveRepeats(list, getState().manual.lookups, passage.id, todayISO()));
    passage.result = result;
    saveResult(passage.id, { recall: result.recall, answers: result.answers });
    set('reading', null);
  }

  function next() {
    if (at.stage === 'read') return go(result ? 'review' : 'recall');
    if (at.stage === 'recall') { at.recall = find('#rdRecall').value.trim(); return go('quiz'); }
    if (at.stage === 'quiz') {
      if (picked === null) return;
      at.answers = [...at.answers, picked];
      if (at.answers.length < passage.questions.length) return go('quiz');
      finishQuiz();
      return go('review');
    }
    onDone();
  }

  function paint() {
    if (failed) {
      el.innerHTML = `<div class="card vb-block"><p>${L("Couldn't load the dictionary. Check your connection.", '辞書を読み込めませんでした。接続を確認してください。')}</p><button class="btn btn-primary td-start" id="rdRetry">${L('Try again', 'もう一度')}</button></div>`;
      find('#rdRetry').addEventListener('click', load);
      return;
    }
    if (!tools) {
      el.innerHTML = passageLoading(L('Loading the dictionary. The first time on a device downloads about 18 MB.', '辞書を読み込んでいます。この端末で初めてのときは約18MBをダウンロードします。'));
      return;
    }
    const recall = find('#rdRecall')?.value ?? at.recall;
    el.innerHTML = `<div class="rd${tapped ? ' has-sheet' : ''}">${{ read: readStage, recall: recallStage, quiz: quizStage, review: reviewStage }[at.stage]()}</div>`;
    if (find('#rdRecall')) {
      find('#rdRecall').value = recall;
      find('#rdRecall').addEventListener('input', e => { at.recall = e.target.value; });
    }
    find('#rdNext')?.addEventListener('click', next);
    find('#rdSkip')?.addEventListener('click', () => { find('#rdRecall').value = ''; next(); });
    find('#rdClose')?.addEventListener('click', () => { tapped = null; paint(); });
    find('#rdWrong')?.addEventListener('click', () => { fixing = true; paint(); find('#rdFixInput').focus(); });
    find('#rdFix')?.addEventListener('submit', e => {
      e.preventDefault();
      const reading = toHiragana(find('#rdFixInput').value.trim());
      if (!/^[ぁ-んー]+$/.test(reading)) return;
      set('manual.fixes', { ...getState().manual.fixes, [tapped.word.text]: reading });
      tapped.word = tools.words(passage.text).find(w => w.start === tapped.start);
      fixing = false;
      paint();
    });
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { set('furigana', b.dataset.mode); paint(); }));
    el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      picked = Number(b.dataset.pick);
      el.querySelectorAll('[data-pick]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      find('#rdNext').disabled = false;
    }));
    el.querySelectorAll('[data-word]').forEach(w => {
      w.addEventListener('click', () => tap(Number(w.dataset.word)));
      w.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(Number(w.dataset.word)); } });
    });
  }

  load();
  return { repaint: paint, stop() { stopped = true; } };
}
