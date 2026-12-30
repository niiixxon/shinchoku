// pages/mistakes.js — the mistake list: what comes back and when, plus adding your own

import { getState, set } from '../state.js';
import { escapeHtml, formatDate, todayISO } from '../utils.js';
import { FORM_NAMES } from '../lessons.js';
import { TYPES, activeMistakes, addMistake, removeMistake, splitAnswers, questionFor } from '../mistakes.js';
import { L, pair, jp, sentence, answerHtml, reasonText } from '../question.js';

export function render(outlet) {
  let filter = 'all', adding = false;
  const $ = sel => outlet.querySelector(sel);
  const list = () => getState().manual.mistakes;

  function rowTemplate(m, today) {
    const due = m.due <= today ? L('Today', '今日') : formatDate(m.due);
    const q = questionFor(m);
    const label = pair(TYPES[m.type]) + (m.form ? ` · ${pair(FORM_NAMES[m.form])}` : '');
    const text = m.sentence && sentence(m.sentence, q.drill === 'fill' ? '<span class="vb-blank"></span>' : '＿');
    const reason = reasonText(m.reason);
    // The answer stays hidden so that reading the list doesn't give it away
    return `<li class="card ms-row"><div class="ms-head"><strong>${jp(escapeHtml(m.item))}</strong><span class="ms-due">${escapeHtml(due)}</span></div>
      <div class="vb-why">${escapeHtml(label)}</div>
      ${text ? `<div class="ms-sentence">${text}</div>` : ''}${reason ? `<div class="vb-why">${escapeHtml(reason)}</div>` : ''}
      <div class="ms-foot"><details><summary>${L('Show answer', '答えを見る')}</summary>${answerHtml({ ...q, drill: m.type === 'conjugation' ? 'type' : 'recall' })}</details>
      ${m.manual ? `<button class="btn btn-ghost" data-remove="${escapeHtml(m.id)}">${L('Remove', '削除')}</button>` : ''}</div></li>`;
  }

  const field = (id, label, extra = '') => `<div class="input-group"><label for="${id}">${label}</label><input id="${id}" type="text" autocomplete="off" autocapitalize="off" ${extra}></div>`;
  const formTemplate = () => `<form class="card vb-block" id="msForm">
      <div class="input-group"><label for="msType">${L('Type', '種類')}</label><select id="msType">${Object.entries(TYPES).filter(([k]) => k !== 'conjugation').map(([k, names]) => `<option value="${k}">${escapeHtml(pair(names))}</option>`).join('')}</select></div>
      ${field('msItem', L('What you missed', '間違えたもの'), 'required maxlength="200"')}
      ${field('msAnswer', L('Answer (use / between several)', '答え（複数は / で区切る）'), 'required maxlength="300"')}
      ${field('msSentence', L('Sentence (optional)', '文（任意）'), 'maxlength="500"')}
      ${field('msReason', L('Why you missed it (optional)', '間違えた理由（任意）'), 'maxlength="300"')}
      <div class="vb-actions"><button type="button" class="btn vb-btn" id="msCancel">${L('Cancel', 'キャンセル')}</button><button class="btn btn-primary vb-btn">${L('Add', '追加')}</button></div></form>`;

  function paint() {
    const today = todayISO(), active = activeMistakes(list());
    const shown = active.filter(m => filter === 'all' || m.type === filter);
    const used = Object.keys(TYPES).filter(k => active.some(m => m.type === k));
    outlet.innerHTML = `<div class="vb"><a class="vb-back" href="#/home">← ${L('Today', '今日')}</a>
      <div class="page-title-row"><div><span class="page-title">${L('Mistake list', '間違いリスト')}</span></div>
        <div class="page-subtitle">${L('Each comes back after 1, 3, 7, 14 and 30 days', '1・3・7・14・30日後に復習')}</div></div>
      ${adding ? formTemplate() : `<button class="btn td-start ms-add" id="msAdd">+ ${L('Add a mistake from elsewhere', 'ほかの間違いを追加')}</button>`}
      ${used.length > 1 ? `<div class="ms-filters">${['all', ...used].map(k => `<button class="filter-pill${filter === k ? ' active' : ''}" data-filter="${k}">${k === 'all' ? L('All', 'すべて') : escapeHtml(pair(TYPES[k]))}</button>`).join('')}</div>` : ''}
      ${shown.length ? `<ul class="ms-list">${shown.map(m => rowTemplate(m, today)).join('')}</ul>`
        : `<p class="card">${L('Nothing here yet. Answers you miss in drills show up here by themselves.', 'まだありません。練習で間違えた問題は自動的にここに入ります。')}</p>`}</div>`;

    $('#msAdd')?.addEventListener('click', () => { adding = true; paint(); $('#msItem').focus(); });
    $('#msCancel')?.addEventListener('click', () => { adding = false; paint(); });
    $('#msForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const value = id => $(id).value.trim();
      const answers = splitAnswers(value('#msAnswer'));
      if (!value('#msItem') || !answers.length) return;
      set('manual.mistakes', addMistake(list(), { type: $('#msType').value, item: value('#msItem'), sentence: value('#msSentence'), reason: value('#msReason'), answers, manual: true }, todayISO()));
      adding = false;
      paint();
    });
    outlet.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.filter; paint(); }));
    outlet.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => {
      if (!confirm(L('Remove this from your list?', 'リストから削除しますか？'))) return;
      set('manual.mistakes', removeMistake(list(), b.dataset.remove));
      paint();
    }));
  }

  const onData = () => { if (!adding) paint(); };
  window.addEventListener('datachange', onData);
  window.addEventListener('langchange', paint);
  paint();
  return () => {
    window.removeEventListener('datachange', onData);
    window.removeEventListener('langchange', paint);
  };
}
