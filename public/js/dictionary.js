// dictionary.js — looks words up in the JMdict common words (public/data/words.json)

const KATAKANA = /[ァ-ヶ]/g;
export const toHiragana = s => s.replace(KATAKANA, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function createDictionary(rows) {
  const index = new Map();
  const add = (key, i) => { const at = index.get(key); if (!at) index.set(key, [i]); else if (at.at(-1) !== i) at.push(i); };
  rows.forEach(([kanji, kana], i) => { kanji.forEach(k => add(k, i)); kana.forEach(r => add(r, i)); });

  // The best entry for a word, or null. `reading` and `type` settle words that are written alike.
  return function lookup(word, reading = '', type = '') {
    const wanted = toHiragana(reading), isKana = !/[一-龯々]/.test(word);
    let best = null, bestScore = -Infinity;
    for (const i of index.get(word) || []) {
      const [kanji, kana, kind, usuallyKana, senses] = rows[i];
      const score = (wanted && kana.some(r => toHiragana(r) === wanted) ? 4 : 0) + (type && kind === type ? 8 : 0)
        + (isKana && (usuallyKana || !kanji.length) ? 2 : 0) + (kana[0] === word || kanji[0] === word ? 1 : 0);
      if (score > bestScore) { best = { k: kanji[0] || kana[0], r: kana, kind, senses }; bestScore = score; }
    }
    return best;
  };
}

let loading = null;
export function loadDictionary() {
  loading ??= fetch('data/words.json')
    .then(res => { if (!res.ok) throw new Error(`Dictionary: ${res.status}`); return res.json(); })
    .then(data => createDictionary(data.words))
    .catch(e => { loading = null; throw e; });
  return loading;
}
