// today.js — the Today card at the top of Home: start a session, weekly goal, restart, WaniKani advice

import { getState, set } from './state.js';
import { activityByDate, currentStreak } from './activity.js';
import { escapeHtml, parseLocalDate, todayISO } from './utils.js';
import { activeMistakes, dueMistakes, spreadMistakes, MAX_PER_DAY } from './mistakes.js';
import { LENGTHS, WEEKLY_GOAL, lastWeek, missedDays, lessonAdvice, waniKaniCounts } from './plan.js';
import { L } from './question.js';

// An unfinished session can be continued on the day it was started
export function openSession() {
  const s = getState().session;
  return s && s.date === todayISO() ? s : null;
}

let keptAsIs = false; // "Keep my list as it is", until the page is reloaded

function restartTemplate(missed, due) {
  if (missed < 3) return '';
  if (due <= MAX_PER_DAY || keptAsIs) {
    return `<p class="td-welcome">${L('Welcome back. Five minutes is a good way to start.', 'おかえりなさい。まずは5分から始めましょう。')}</p>`;
  }
  return `<div class="td-restart"><strong>${L('Welcome back', 'おかえりなさい')}</strong>
    <p>${L(`${due} items are ready for review. Want a lighter restart? You'd get ${MAX_PER_DAY} a day at most, with the rest spread over the next two weeks.`,
      `復習が${due}件あります。少しずつ再開しますか？ 1日最大${MAX_PER_DAY}件にして、残りは2週間に分けます。`)}</p>
    <div class="vb-actions"><button class="btn vb-btn" id="tdKeep">${L('Keep my list as it is', 'そのままにする')}</button>
    <button class="btn btn-primary vb-btn" id="tdSpread">${L('Restart gently', '少しずつ再開')}</button></div></div>`;
}

function waniKaniTemplate() {
  const { cache } = getState();
  if (!cache?.user) return '';
  const { apprentice, reviews } = waniKaniCounts(cache);
  const [low, high] = lessonAdvice(apprentice, reviews);
  const lessons = high
    ? L(`${low} to ${high} new lessons today is a good pace.`, `今日の新しいレッスンは${low}〜${high}個がおすすめです。`)
    : L('Skip new lessons today and just do reviews.', '今日は新しいレッスンを休んで、復習だけにしましょう。');
  return `<div class="td-wk"><span><strong>WaniKani</strong> · ${L(`${reviews} reviews waiting, ${apprentice} in Apprentice. `, `復習 ${reviews}件、Apprentice ${apprentice}個。`)}${lessons}</span>
    <a href="https://www.wanikani.com/dashboard" target="_blank" rel="noopener">${L('Open', '開く')} →</a></div>`;
}

export function todayTemplate() {
  const { manual, sessionLength, lang } = getState();
  const today = todayISO();
  const days = activityByDate();
  const { week, count } = lastWeek(days, today);
  const streak = currentStreak(days);
  const due = dueMistakes(manual.mistakes, today).length;
  const open = openSession();
  const left = open ? Math.max(1, Math.ceil(open.length - open.activeMs / 60000)) : 0;
  const locale = lang === 'ja' ? 'ja' : 'en';
  const goal = count >= WEEKLY_GOAL ? L('Weekly goal met', '今週の目標達成') : L(`Goal: ${WEEKLY_GOAL} days out of 7`, `目標：7日のうち${WEEKLY_GOAL}日`);

  return `<section class="card td">
    <div class="td-head"><h1 class="page-title">${L('Today', '今日')}</h1>
      <span class="page-subtitle">${escapeHtml(new Date().toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' }))}</span></div>
    <div class="td-week">
      <div class="td-count"><strong>${count}</strong> ${L(count === 1 ? 'day in the last 7' : 'days in the last 7', '日 / 直近7日')}<span>${goal}</span></div>
      <div class="td-dots">${week.map(d => `<span class="td-dot${d.studied ? ' on' : ''}${d.date === today ? ' today' : ''}"><i>${d.studied ? '✓' : ''}</i>${escapeHtml(parseLocalDate(d.date).toLocaleDateString(locale, { weekday: 'narrow' }))}</span>`).join('')}</div>
    </div>
    ${streak > 1 ? `<div class="td-streak">${L(`${streak} days in a row`, `${streak}日連続`)}</div>` : ''}
    ${restartTemplate(missedDays(days.keys(), today), due)}
    ${open ? `<a class="btn btn-primary td-start" href="#/session">${L(`Continue today's session (${left} min left)`, `今日の学習を続ける（残り${left}分）`)}</a>` : `
    <div class="td-lengths" role="group" aria-label="${L('Session length', '学習時間')}">${LENGTHS.map(n => `<button class="btn${n === sessionLength ? ' on' : ''}" data-length="${n}" aria-pressed="${n === sessionLength}">${n} ${L('min', '分')}</button>`).join('')}</div>
    <a class="btn btn-primary td-start" href="#/session">${L("Start today's session", '今日の学習を始める')}</a>`}
    <a class="td-list" href="#/mistakes"><span>${due ? L(`${due} ${due === 1 ? 'mistake' : 'mistakes'} to review today`, `今日の復習：${due}件`) : L('No mistakes to review today', '今日の復習はありません')}</span><span>${L(`Mistake list (${activeMistakes(manual.mistakes).length})`, `間違いリスト（${activeMistakes(manual.mistakes).length}）`)} →</span></a>
    <a class="td-list td-read" href="#/read"><span>${L('Read a short passage', '短い文章を読む')}</span><span>${L('Read and quiz', '読解とクイズ')} →</span></a>
    ${waniKaniTemplate()}
  </section>`;
}

export function wireToday(outlet, repaint) {
  outlet.querySelectorAll('[data-length]').forEach(b => b.addEventListener('click', () => { set('sessionLength', Number(b.dataset.length)); repaint(); }));
  outlet.querySelector('#tdSpread')?.addEventListener('click', () => { set('manual.mistakes', spreadMistakes(getState().manual.mistakes, todayISO())); repaint(); });
  outlet.querySelector('#tdKeep')?.addEventListener('click', () => { keptAsIs = true; repaint(); });
}
