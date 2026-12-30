// passages.js — gets passages from the Worker, and what a page needs to show one

import { getState, set } from './state.js';
import { api } from './server.js';
import { loadDictionary } from './dictionary.js';
import { joinTokens, isKnown } from './japanese.js';
import { stepToDrill } from './plan.js';
import { L, progress } from './question.js';

// ---- Tokenizer ----
let worker = null, nextId = 0;
const waiting = new Map();

function tokenize(texts) {
  if (!worker) {
    worker = new Worker('/js/tokenizer-worker.js');
    const stop = message => {
      waiting.forEach(({ fail }) => fail(new Error(message)));
      waiting.clear();
      worker?.terminate();
      worker = null; // try again next time
    };
    worker.onerror = e => { e.preventDefault(); stop(e.message || 'Tokenizer failed'); };
    worker.onmessage = ({ data }) => {
      if (data.error) return stop(data.error);
      waiting.get(data.id)?.done(data.tokens);
      waiting.delete(data.id);
    };
  }
  return new Promise((done, fail) => {
    const id = ++nextId;
    waiting.set(id, { done, fail });
    worker.postMessage({ id, texts });
  });
}

// Loads the dictionary and splits every Japanese text of a passage into words.
// Returns { lookup, words(text) }; words() applies the reader's corrections each time.
export async function prepare(passage) {
  const texts = [...new Set([passage.text, passage.title, ...passage.questions.flatMap(q => [q.question[1], ...q.options.map(o => o[1])])])];
  const [lookup, tokens] = await Promise.all([loadDictionary(), tokenize(texts)]);
  const byText = new Map(texts.map((text, i) => [text, tokens[i]]));
  return { lookup, words: text => joinTokens(byText.get(text) || [], getState().manual.fixes) };
}

// ---- WaniKani ----
export function kanjiStages(cache = getState().cache) {
  const character = new Map((cache?.kanjiSubjects || []).map(s => [s.id, s.characters]));
  return new Map((cache?.assignments || []).filter(a => a.subject_type === 'kanji' && character.has(a.subject_id)).map(a => [character.get(a.subject_id), a.srs_stage]));
}

// The conjugation step, this week's kanji and the known ones: all that Claude is told
export function readerLevel() {
  const stages = kanjiStages(), { known } = getState().manual;
  const learning = [...stages].filter(([k, s]) => s < 5 && !isKnown(known, k)).sort((a, b) => (a[1] === 0) - (b[1] === 0) || a[1] - b[1]).map(([k]) => k);
  const learned = new Set([...[...stages].filter(([, s]) => s >= 5).map(([k]) => k), ...Object.keys(known).filter(k => isKnown(known, k))]);
  return { forms: stepToDrill(progress()).forms, kanji: learning.slice(0, 12), known: [...learned].slice(0, 400) };
}

// ---- Passages ----
export async function listPassages() {
  await sendResults();
  return (await api('GET', '/api/passages')).data;
}
export const getPassage = async id => (await api('GET', `/api/passages/${id}`)).data;

let making = null; // one request at a time, however often a page asks
export function newPassage() {
  making ??= api('POST', '/api/passages', readerLevel()).then(r => r.data).finally(() => { making = null; });
  return making;
}
export const passageFrom = async text => (await api('POST', '/api/passages', { ...readerLevel(), text })).data;

// The one being read, else the oldest unread one, else a new one
let upcoming = null;
export function nextPassage() {
  upcoming ??= (async () => {
    const open = getState().reading;
    const { passages } = await listPassages();
    const unread = passages.filter(p => !p.result);
    const next = unread.find(p => p.id === open?.id) || unread.filter(p => p.source === 'claude').at(-1);
    return next ? getPassage(next.id) : newPassage();
  })().finally(() => { upcoming = null; });
  return upcoming;
}

// Results wait on this device until the server has them
export function saveResult(id, result) {
  set('unsentResults', { ...getState().unsentResults, [id]: result });
  return sendResults();
}
async function sendResults() {
  for (const [id, result] of Object.entries(getState().unsentResults)) {
    try { await api('POST', `/api/passages/${id}/result`, result); } catch { return; }
    const { [id]: sent, ...rest } = getState().unsentResults;
    set('unsentResults', rest);
  }
}

export function passageError(e) {
  const messages = {
    no_key: L("Claude isn't set up yet. Save your API key as the ANTHROPIC_API_KEY secret first (see README).", 'Claudeの設定がまだです。APIキーをANTHROPIC_API_KEYとして保存してください（README参照）。'),
    daily_limit: L("That's all 10 for today. You can still read the ones you have.", '今日の10回分を使いました。前の文章は読めます。'),
    bad_text: L('Paste Japanese text of 20 to 800 characters.', '20〜800字の日本語を貼り付けてください。'),
    bad_quiz: L("Claude's questions didn't pass the checks this time. Try again.", '今回の問題は確認を通りませんでした。もう一度お試しください。'),
    refused: L("Claude couldn't write about this. Try a different text.", 'この文章では問題を作れませんでした。別の文章をお試しください。'),
    unreachable: L("Couldn't reach Claude. Try again in a minute.", 'Claudeに接続できませんでした。少し待ってからお試しください。'),
    key_rejected: L('Claude rejected the API key. Save a new one as ANTHROPIC_API_KEY.', 'APIキーが無効です。新しいキーをANTHROPIC_API_KEYとして保存してください。'),
    model_not_found: L("Claude doesn't know the model set as CLAUDE_MODEL.", 'CLAUDE_MODELのモデルが見つかりません。'),
    request_refused: L('Claude turned the request down', 'Claudeがリクエストを受け付けませんでした') + (e.detail ? `: ${e.detail}` : '')
  };
  return messages[e.code] || (navigator.onLine === false ? L("You're offline.", 'オフラインです。') : L('Something went wrong. Try again.', '問題が発生しました。もう一度お試しください。'));
}
