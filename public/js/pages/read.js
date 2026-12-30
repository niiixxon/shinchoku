// pages/read.js — passages: a new one, your own text, earlier ones, and the kanji check

import { getState, set } from '../state.js';
import { escapeHtml, formatDate } from '../utils.js';
import { isKnown, setKnown } from '../japanese.js';
import { getPassage, kanjiStages, listPassages, newPassage, nextPassage, passageError, passageFrom } from '../passages.js';
import { mountReader, passageLoading } from '../reader.js';
import { L, jp } from '../question.js';

const PER_SCREEN = 20;

export function render(outlet) {
  let view = null, reader = null, list = null, error = '';
  let run = 0; // tells an answer for a page that has since been left
  let check = null; // { kanji, page }
  const $ = sel => outlet.querySelector(sel);
  const page = inner => { outlet.innerHTML = `<div class="vb">${inner}</div>`; };
  const back = (href, label) => `<a class="vb-back" href="${href}">← ${label}</a>`;

  // ---- List ----
  function row(p) {
    const status = p.result ? formatDate(p.result.day) : L('Not read yet', '未読');
    return `<li><a class="vb-step" href="#/read/${p.id}"><span class="vb-step-text"><strong>${jp(escapeHtml(p.title))}</strong><span>${escapeHtml(status)}${p.source === 'own' ? ` · ${L('Your text', '自分の文章')}` : ''}</span></span><span class="vb-go">→</span></a></li>`;
  }

  function listView() {
    const unread = list?.passages.some(p => !p.result && p.source === 'claude');
    page(`${back('#/home', L('Today', '今日'))}
      <div class="page-title-row"><div><span class="page-title">${L('Read and quiz', '読解とクイズ')}</span></div>
        <div class="page-subtitle">${L('A short passage at your level, then four questions', 'レベルに合った短い文章と4つの質問')}</div></div>
      ${error ? `<p class="card vb-block rd-error" role="alert">${escapeHtml(error)}</p>` : ''}
      <a class="btn btn-primary td-start" href="#/read/next">${unread ? L('Read the next passage', '次の文章を読む') : L('Write me a passage', '文章を作ってもらう')}</a>
      ${unread ? `<a class="btn td-start" href="#/read/new">${L('Write a new one instead', '新しい文章を作ってもらう')}</a>` : ''}
      <a class="btn td-start" href="#/read/own">${L('Use my own text', '自分の文章を使う')}</a>
      <a class="td-list" href="#/read/kanji"><span>${L('Mark kanji you know outside WaniKani', 'WaniKani以外で知っている漢字')}</span><span>${L('Kanji check', '漢字チェック')} →</span></a>
      ${list ? `<p class="vb-note">${list.ready ? L(`${list.left} of 10 left today`, `今日はあと${list.left}回`) : escapeHtml(passageError({ code: 'no_key' }))}</p>
        ${list.passages.length ? `<ul class="vb-steps rd-list">${list.passages.map(row).join('')}</ul>` : ''}` : ''}
      <p class="vb-note rd-sources">${L('Dictionary', '辞書')}: <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noopener">JMdict</a>, ${L('property of the', '')} <a href="https://www.edrdg.org/" target="_blank" rel="noopener">Electronic Dictionary Research and Development Group</a>${L(', used under its', '')} <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener">${L('licence', 'ライセンス')}</a>. ${L('Word splitting', '単語分割')}: <a href="/vendor/kuromoji/NOTICE.md" target="_blank" rel="noopener">kuromoji.js</a>.</p>`);
  }

  async function openList() {
    const mine = run;
    listView();
    try { list = await listPassages(); } catch (e) { error = passageError(e); }
    if (mine === run) listView();
    error = '';
  }

  // ---- One passage ----
  async function openPassage(get, waiting) {
    const mine = run;
    view = () => page(`${back('#/read', L('All passages', '文章一覧'))}${passageLoading(waiting())}`);
    view();
    try {
      const passage = await get();
      if (mine !== run) return;
      page(`${back('#/read', L('All passages', '文章一覧'))}<div id="rdHere"></div>`);
      reader = mountReader($('#rdHere'), passage, { onDone: () => { location.hash = '#/read'; }, doneLabel: () => L('Back to all passages', '文章一覧へ') });
      view = reader.repaint;
    } catch (e) {
      if (mine !== run) return;
      error = passageError(e);
      location.hash = '#/read';
    }
  }
  const writing = () => L('Claude is writing. This can take up to a minute.', 'Claudeが文章を書いています。1分ほどかかることがあります。');

  // ---- Own text ----
  let ownText = '', ownError = '';
  function ownView() {
    ownText = $('#rdOwn')?.value ?? ownText;
    page(`${back('#/read', L('All passages', '文章一覧'))}<h2 class="ss-title">${L('Your own text', '自分の文章')}</h2>
      <p class="vb-why">${L('Paste 20 to 800 characters of Japanese. It is sent to Claude, which writes the questions.', '20〜800字の日本語を貼り付けてください。Claudeに送られ、質問が作られます。')}</p>
      ${ownError ? `<p class="card vb-block rd-error" role="alert">${escapeHtml(ownError)}</p>` : ''}
      <form id="rdOwnForm"><textarea class="vb-input rd-recall" id="rdOwn" lang="ja" rows="9" maxlength="800" required minlength="20" aria-label="${L('Your own text', '自分の文章')}"></textarea>
      <button class="btn btn-primary td-start">${L('Make the questions', '質問を作る')}</button></form>`);
    $('#rdOwn').value = ownText;
    $('#rdOwnForm').addEventListener('submit', async e => {
      e.preventDefault();
      ownText = $('#rdOwn').value;
      const mine = run;
      view = () => page(passageLoading(writing()));
      view();
      try {
        const { id } = await passageFrom(ownText);
        ownText = ownError = '';
        if (mine === run) location.hash = `#/read/${id}`;
      } catch (err) {
        ownError = passageError(err);
        if (mine === run) { view = ownView; ownView(); }
      }
    });
  }

  // ---- Kanji check ----
  async function openCheck() {
    const mine = run;
    if (!check) {
      try {
        const levels = await (await fetch('data/jlpt-kanji.json')).json();
        const stages = kanjiStages();
        check = { kanji: [...levels.n5, ...levels.n4].filter(k => !(stages.get(k) >= 5)), page: 0 };
      } catch { error = passageError({}); location.hash = '#/read'; return; }
    }
    if (mine === run) { view = checkView; checkView(); }
  }

  function checkView() {
    const pages = Math.ceil(check.kanji.length / PER_SCREEN), shown = check.kanji.slice(check.page * PER_SCREEN, (check.page + 1) * PER_SCREEN);
    const { known } = getState().manual;
    if (check.page >= pages) {
      const count = check.kanji.filter(k => isKnown(known, k)).length;
      check = null;
      view = () => page(`${back('#/read', L('All passages', '文章一覧'))}<div class="card vb-block ss-done"><div class="card-title">${L('Kanji check done', '漢字チェック終了')}</div>
        <p>${L(`${count} kanji marked as known. Smart furigana hides their readings now; a tap still shows them.`, `${count}字を「知っている」にしました。自動ふりがなでは読みが隠れますが、タップすれば出ます。`)}</p></div>`);
      return view();
    }
    page(`${back('#/read', L('All passages', '文章一覧'))}<h2 class="ss-title">${L('Which can you read?', '読める漢字はどれですか')}</h2>
      <p class="vb-why">${L('Tap each kanji you can read in common words without help. If unsure, leave it. You can stop any time.', 'よく使う言葉で、助けなしに読める漢字をタップしてください。迷ったらそのままに。いつでもやめられます。')}</p>
      <div class="progress-bar-track rd-check-bar"><div class="progress-bar-fill" style="width:${Math.round(check.page / pages * 100)}%"></div></div>
      <div class="rd-kanji" lang="ja">${shown.map(k => `<button class="btn${isKnown(known, k) ? ' on' : ''}" data-kanji="${escapeHtml(k)}" aria-pressed="${isKnown(known, k)}">${escapeHtml(k)}</button>`).join('')}</div>
      <div class="vb-actions">${check.page ? `<button class="btn vb-btn" id="rdPrev">${L('Back', '戻る')}</button>` : ''}<button class="btn btn-primary vb-btn" id="rdMore">${check.page + 1 < pages ? L('Next', '次へ') : L('Finish', '終わる')}</button></div>
      <p class="vb-note">${check.page + 1} / ${pages}</p>`);
    outlet.querySelectorAll('[data-kanji]').forEach(b => b.addEventListener('click', () => {
      const now = getState().manual.known, yes = !isKnown(now, b.dataset.kanji);
      set('manual.known', setKnown(now, b.dataset.kanji, yes));
      b.classList.toggle('on', yes);
      b.setAttribute('aria-pressed', yes);
    }));
    const turn = by => { check.page += by; checkView(); window.scrollTo({ top: 0, behavior: 'instant' }); };
    $('#rdPrev')?.addEventListener('click', () => turn(-1));
    $('#rdMore').addEventListener('click', () => turn(1));
  }

  // ---- Which view ----
  function open() {
    if (!location.hash.startsWith('#/read')) return;
    run++;
    reader?.stop();
    reader = null;
    const [, where] = location.hash.match(/^#\/read\/(\w+)$/) || [];
    if (where === 'next') openPassage(nextPassage, writing);
    else if (where === 'new') openPassage(newPassage, writing);
    else if (where === 'own') { view = ownView; ownView(); }
    else if (where === 'kanji') openCheck();
    else if (/^\d+$/.test(where)) openPassage(() => getPassage(where), () => L('Opening', '開いています'));
    else { view = listView; openList(); }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const onLang = () => view?.();
  window.addEventListener('hashchange', open);
  window.addEventListener('langchange', onLang);
  open();
  return () => {
    run++;
    reader?.stop();
    window.removeEventListener('hashchange', open);
    window.removeEventListener('langchange', onLang);
  };
}
