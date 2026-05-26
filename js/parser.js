// parser.js — extract structured study data from pasted session text

// Common JLPT N4/N3 grammar pattern markers and keywords
const GRAMMAR_KEYWORDS = [
  // Hiragana endings that signal grammar patterns
  'て形', 'た形', 'ない形', 'ば形', 'たら', 'ても', 'ながら', 'ので', 'のに', 'から',
  'つもり', 'はず', 'わけ', 'ため', 'よう', 'まま', 'まで', 'しか', 'だけ', 'ばかり',
  'こと', 'もの', 'ところ', 'らしい', 'みたい', 'そう', 'かも', 'でしょう', 'だろう',
  'なきゃ', 'なくちゃ', 'なくては', 'なければ', 'ないで', 'なくて', 'すぎ', 'やすい',
  'にくい', 'がたい', 'がる', 'たがる', 'てある', 'ている', 'ておく', 'てしまう',
  'てみる', 'てくる', 'ていく', 'てもらう', 'てくれる', 'てあげる', 'させる', 'られる',
  'なら', 'たら', 'と思う', 'と言う', 'って', 'って言う',
  // English keywords
  'te-form', 'ta-form', 'nai-form', 'conditional', 'passive', 'causative', 'potential', 'volitional'
];

// Heuristic: a "grammar item" is either a Japanese fragment containing certain morphemes,
// or a known English label.
const TOBIRA_RE = /[Tt]obira\s*(?:[Cc]hapter|[Cc]h\.?|第)?\s*(\d{1,2})/g;
const MINUTES_RE = /(\d{1,3})\s*(?:min(?:ute)?s?|分(?!\s*の))/gi;

// "Section header" patterns
const GRAMMAR_HEADER_RE = /(?:^|\n)\s*(?:grammar|文法|grammar covered|patterns?|今日の文法)\s*[:：]?\s*([^\n]+(?:\n(?!\n)[^\n]+)*)/gi;
const VOCAB_HEADER_RE = /(?:^|\n)\s*(?:vocab(?:ulary)?|語彙|新出単語|new words?|words?)\s*[:：]?\s*([^\n]+(?:\n(?!\n)[^\n]+)*)/gi;

export function parseSessionText(text) {
  const grammar = extractGrammar(text);
  const tobira = extractTobira(text);
  const minutes = extractMinutes(text);
  const vocab = extractVocab(text);
  return {
    grammar: dedupe(grammar),
    tobira: dedupe(tobira),
    minutes,
    vocab: dedupe(vocab),
    raw: text
  };
}

function dedupe(arr) {
  return Array.from(new Set(arr.map(x => x.trim()).filter(Boolean)));
}

function extractGrammar(text) {
  const out = [];
  // 1) Section-style: after a "Grammar:" header, split by commas/semicolons/newlines/bullets
  let m;
  GRAMMAR_HEADER_RE.lastIndex = 0;
  while ((m = GRAMMAR_HEADER_RE.exec(text)) !== null) {
    const block = m[1];
    const items = block.split(/[,;、\n]|\s+\-\s+|\s+•\s+/).map(s => s.replace(/^[\s\-•·]+/, '').trim()).filter(Boolean);
    items.forEach(it => {
      // Strip surrounding quotes, parens
      const clean = it.replace(/^["「『]/, '').replace(/["」』]$/, '').replace(/\(.*?\)/g, '').trim();
      if (clean.length >= 1 && clean.length <= 50 && looksLikeGrammar(clean)) {
        out.push(clean);
      }
    });
  }

  // 2) Inline ~/〜 markers
  const tildeRe = /[〜～][^\s,;、。\.]{1,30}/g;
  let tm;
  while ((tm = tildeRe.exec(text)) !== null) {
    const item = tm[0].trim();
    if (item.length >= 2 && item.length <= 30) out.push(item);
  }

  // 3) Known keyword scan (only single-token matches)
  GRAMMAR_KEYWORDS.forEach(k => {
    const re = new RegExp(escapeRegex(k), 'gi');
    if (re.test(text)) out.push(k);
  });

  return out;
}

function looksLikeGrammar(s) {
  // Heuristic: contains at least one hiragana OR is a known English label
  return /[\u3040-\u309F]/.test(s) || /-form|-conditional|particle|passive|causative|potential|volitional/i.test(s);
}

function extractTobira(text) {
  const out = [];
  let m;
  TOBIRA_RE.lastIndex = 0;
  while ((m = TOBIRA_RE.exec(text)) !== null) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 20) out.push(String(n));
  }
  return out;
}

function extractMinutes(text) {
  let total = 0;
  let m;
  MINUTES_RE.lastIndex = 0;
  while ((m = MINUTES_RE.exec(text)) !== null) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 240) total += n; // sanity cap
  }
  return total;
}

function extractVocab(text) {
  const out = [];
  let m;
  VOCAB_HEADER_RE.lastIndex = 0;
  while ((m = VOCAB_HEADER_RE.exec(text)) !== null) {
    const block = m[1];
    const items = block.split(/[,;、\n]|\s+\-\s+|\s+•\s+/).map(s => s.replace(/^[\s\-•·]+/, '').trim());
    items.forEach(it => {
      // Vocab tokens: contain at least one kanji OR are pure kana 2+ chars
      const clean = it.replace(/^["「『]/, '').replace(/["」』]$/, '').replace(/\(.*?\)/g, '').trim();
      if (clean.length >= 1 && clean.length <= 20 && isJapaneseWord(clean)) {
        out.push(clean);
      }
    });
  }
  return out;
}

function isJapaneseWord(s) {
  // Has at least one Japanese character; not all ASCII
  return /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(s) && s.length <= 20;
}

function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
