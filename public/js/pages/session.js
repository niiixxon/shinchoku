// pages/session.js — today's session: mistakes due, conjugation, reading, in timed blocks
//
// state.session holds { date, length, block, blockMs, activeMs, lessonMs, asked, right,
// readLast } on
// this device, so a session survives the phone reloading the page.

import { getState, set } from '../state.js';
import { escapeHtml, todayISO } from '../utils.js';
import { STEPS } from '../lessons.js';
import { buildSession, requeue } from '../drill.js';
import { dueMistakes, questionFor } from '../mistakes.js';
import { planSession, stepToDrill, lastWeek } from '../plan.js';
import { activityByDate } from '../activity.js';
import { openSession } from '../today.js';
import { nextPassage, passageError } from '../passages.js';
import { mountReader, passageLoading } from '../reader.js';
import { L, pair, progress, lessonCards, mountQuestion } from '../question.js';

const MIN = 60000;
const LONGEST_PAUSE = MIN; // time beyond this on one screen isn't counted as study
const BLOCKS = { mistakes: ['Mistakes', '間違いの復習'], conjugation: ['Conjugation', '活用'], reading: ['Reading', '読解'] };

export function render(outlet) {
  let session = openSession();
  if (!session) {
    session = { date: todayISO(), length: getState().sessionLength, block: 0, blockMs: 0, activeMs: 0, lessonMs: 0, asked: 0, right: 0, readLast: getState().readLast };
  }
  const unlockedBefore = progress().unlocked;
  const plan = planSession(session.length, { readLast: session.readLast });
  let queue = [], current = null, step = null, finished = null, screen = null;
  let introShown = 0;       // step whose lesson was shown in this session
  let lastTick = Date.now();
  const $ = sel => outlet.querySelector(sel);

  // ---- Time ----
  function sinceLast(limit) {
    const now = Date.now(), ms = Math.min(limit, Math.max(0, now - lastTick));
    lastTick = now;
    return ms;
  }
  const isReading = () => plan[session.block].kind === 'reading';
  function tick() {
    const ms = sinceLast(isReading() ? plan[session.block].minutes * MIN - session.blockMs : LONGEST_PAUSE);
    session.activeMs += ms;
    session.blockMs += ms;
  }
  const remember = () => set('session', { ...session });
  const blockMinutes = i => {
    // Conjugation also gets the time that mistakes didn't need
    const before = plan.slice(0, i + 1).reduce((sum, b) => sum + b.minutes, 0);
    return plan[i].kind === 'conjugation' ? before * MIN - (session.activeMs - session.blockMs) : plan[i].minutes * MIN;
  };
  const timeUp = () => session.blockMs >= blockMinutes(session.block);

  // ---- What comes next ----
  function fill() {
    const kind = plan[session.block].kind;
    if (kind === 'mistakes') queue = dueMistakes(getState().manual.mistakes, todayISO()).map(questionFor);
    if (kind === 'conjugation') { step = stepToDrill(progress()); queue = buildSession(step, progress()); }
  }

  function nextBlock() {
    session.block++;
    session.blockMs = 0;
    queue = [];
    if (session.block >= plan.length) return finish(true);
    advance();
  }

  function advance() {
    remember();
    const kind = plan[session.block].kind;
    if (kind === 'reading') return show(readingScreen);
    if (timeUp()) return nextBlock();
    if (!queue.length) fill();
    if (!queue.length) return nextBlock();
    if (kind === 'conjugation' && introShown !== step.id && !progress().steps[step.id]) {
      introShown = step.id;
      return show(lessonScreen);
    }
    [current, ...queue] = queue;
    show(questionScreen);
  }

  function finish(complete) {
    const minutes = Math.round((session.activeMs + session.lessonMs) / MIN);
    // A session belongs to the day it was started
    if (complete || minutes >= 1) {
      const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      set('manual.studyLog', [...getState().manual.studyLog, { id, date: session.date, minutes: Math.max(1, minutes), category: 'daily', note: '' }]);
    }
    if (complete && session.length === 15) set('readLast', plan.some(b => b.kind === 'reading'));
    set('session', null);
    finished = { minutes, saved: complete || minutes >= 1 };
    show(summaryScreen);
  }

  // ---- Screens ----
  let repaintCard = null;
  function show(next) {
    screen = next;
    repaintCard = null;
    next();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function frame(inner) {
    const percent = Math.min(100, Math.round(session.activeMs / (session.length * MIN) * 100));
    const left = Math.max(1, Math.ceil(session.length - session.activeMs / MIN));
    outlet.innerHTML = `<div class="vb">
      <div class="vb-top"><span>${escapeHtml(pair(BLOCKS[plan[session.block].kind]))} · ${L(`about ${left} min left`, `残り約${left}分`)}</span><button class="btn btn-ghost vb-end" id="ssEnd">${L('End', '終了')}</button></div>
      <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${percent}%"></div></div>
      ${inner}</div>`;
    $('#ssEnd').addEventListener('click', () => { tick(); finish(false); });
  }

  function questionScreen() {
    frame('<div id="ssCard"></div>');
    repaintCard = mountQuestion($('#ssCard'), current, {
      onAnswer(ok) {
        tick();
        if (!current.retry) { session.asked++; if (ok) session.right++; }
        if (!ok) queue = requeue(queue, current);
        remember();
      },
      onNext() { tick(); advance(); }
    });
  }

  function lessonScreen() {
    frame(`<h2 class="ss-title">${L(`Step ${step.id}: `, `ステップ${step.id}：`)}${escapeHtml(pair(step.title))}</h2>${lessonCards(step)}
      <button class="btn btn-primary td-start" id="ssGo">${L('Start drills', '練習を始める')}</button>`);
    $('#ssGo').addEventListener('click', () => {
      // Reading a lesson is study, but doesn't use up the time for drills
      session.lessonMs += sinceLast(3 * MIN);
      advance();
    });
  }

  // The passage is asked for when the session starts, so it is usually ready by now
  let passage = null, passageProblem = null, reader = null;
  let paper = false; // reading a book instead
  function fetchPassage() {
    passageProblem = null;
    nextPassage().then(p => { passage = p; }, e => { passageProblem = e; }).then(() => { if (screen === readingScreen && !paper && !reader) readingScreen(); });
  }

  function readingScreen() {
    if (paper) return paperScreen();
    if (passage) {
      if (reader) return reader.repaint();
      frame('<div id="ssReader"></div>');
      lastTick = Date.now();
      reader = mountReader($('#ssReader'), passage, { onDone() { tick(); reader.stop(); nextBlock(); }, doneLabel: () => L('Finish the session', '学習を終える') });
      return;
    }
    const usePaper = `<button class="btn vb-btn" id="ssPaper">${L('Read my own book', '自分の本を読む')}</button>`;
    if (!passageProblem) {
      frame(`${passageLoading(L('Claude is writing your passage. This can take up to a minute.', 'Claudeが文章を書いています。1分ほどかかることがあります。'))}<div class="vb-actions">${usePaper}</div>`);
    } else {
      frame(`<div class="card vb-block ss-read"><p>${escapeHtml(passageError(passageProblem))}</p></div><div class="vb-actions">${usePaper}<button class="btn btn-primary vb-btn" id="ssRetry">${L('Try again', 'もう一度')}</button></div>`);
      $('#ssRetry').addEventListener('click', () => { fetchPassage(); readingScreen(); });
    }
    $('#ssPaper').addEventListener('click', () => { paper = true; lastTick = Date.now(); readingScreen(); });
  }

  function paperScreen() {
    const minutes = plan[session.block].minutes;
    frame(`<div class="card vb-block ss-read"><h2 class="ss-title">${L(`Read for ${minutes} minutes`, `${minutes}分読む`)}</h2>
        <p>${L('Read something at your level, such as your Tobira book.', 'Tobiraなど、自分のレベルに合うものを読みましょう。')}</p></div>
      <div class="vb-actions"><button class="btn vb-btn" id="ssSkip">${L('Skip reading', '読まずに終わる')}</button><button class="btn btn-primary vb-btn" id="ssRead">${L("I'm done reading", '読み終わった')}</button></div>`);
    $('#ssRead').addEventListener('click', () => { tick(); nextBlock(); });
    $('#ssSkip').addEventListener('click', () => { lastTick = Date.now(); nextBlock(); });
  }

  function summaryScreen() {
    const { count } = lastWeek(activityByDate(), todayISO());
    const tomorrow = getState().manual.mistakes.filter(m => !m.gone && m.due > todayISO()).map(m => m.due).sort();
    const nextCount = tomorrow.filter(d => d === tomorrow[0]).length;
    const opened = progress().unlocked > unlockedBefore ? STEPS[progress().unlocked - 1] : null;
    outlet.innerHTML = `<div class="vb"><div class="card vb-block vb-summary ss-done">
        <div class="card-title">${finished.saved ? L('Done for today', '今日の学習はおしまい') : L('See you soon', 'またあとで')}</div>
        ${session.asked ? `<p class="vb-score">${L(`${session.right} of ${session.asked} right the first time`, `${session.asked}問中${session.right}問正解（1回目）`)}</p>` : ''}
        <p>${finished.saved ? L(`${Math.max(1, finished.minutes)} min studied. That makes ${count} ${count === 1 ? 'day' : 'days'} in the last 7.`, `${Math.max(1, finished.minutes)}分学習しました。直近7日で${count}日目です。`)
          : L('Your answers are saved. Come back any time.', '答えは保存されました。いつでも戻ってきてください。')}</p>
        ${opened ? `<p>${escapeHtml(L(`Step ${opened.id} is open: ${opened.title[0]}.`, `ステップ${opened.id}「${opened.title[1]}」が開きました。`))}</p>` : ''}
        ${nextCount ? `<p class="vb-note">${L(`${nextCount} ${nextCount === 1 ? 'item comes' : 'items come'} back on the next review day.`, `次の復習日に${nextCount}件出ます。`)} <a href="#/mistakes">${L('See the list', 'リストを見る')}</a></p>` : ''}
      </div><a class="btn btn-primary td-start" href="#/home">${L('Back to Today', '今日のページへ')}</a></div>`;
  }

  // Time away from the page isn't study time, except while reading a book
  const onVisible = () => {
    if (finished || (isReading() && paper) || screen === lessonScreen) return;
    if (document.visibilityState === 'hidden') { tick(); remember(); }
    else lastTick = Date.now();
  };
  const onLang = () => (repaintCard ? repaintCard() : screen?.());
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('langchange', onLang);
  if (plan.slice(session.block).some(b => b.kind === 'reading')) fetchPassage();
  advance();

  return () => {
    reader?.stop();
    screen = null;
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('langchange', onLang);
  };
}
