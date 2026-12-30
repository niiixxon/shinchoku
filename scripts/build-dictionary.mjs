// build-dictionary.mjs — makes public/data/words.json from JMdict's common words.
//
// Download jmdict-eng-common-*.json from https://github.com/scriptin/jmdict-simplified/releases,
// then: node scripts/build-dictionary.mjs <that file>
//
// JMdict is the property of the Electronic Dictionary Research and Development Group,
// and is used in conformance with the Group's licence: https://www.edrdg.org/edrdg/licence.html

import { readFileSync, writeFileSync } from 'node:fs';

const source = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const KIND = [[/^v1/, 'ichidan'], [/^v5/, 'godan'], [/^vs-i/, 'suru'], [/^vk/, 'kuru'], [/^adj-(i|ix)$/, 'i'], [/^adj-na/, 'na'], [/^vs$/, 'noun-suru'], [/^prt/, 'particle']];

const rows = source.words.map(w => {
  const usable = list => list.filter(x => !x.tags.some(t => /^(sK|sk|rK|rk|oK|ok|iK|ik)$/.test(t))).map(x => x.text);
  const senses = w.sense.filter(s => !s.misc.some(m => /^(arch|obs|vulg|X)$/.test(m)));
  const pos = senses.flatMap(s => s.partOfSpeech);
  const kind = KIND.find(([re]) => pos.some(p => re.test(p)))?.[1] || '';
  const usuallyKana = senses[0]?.misc.includes('uk') ? 1 : 0;
  // Up to three meanings with three translations each
  return [usable(w.kanji), usable(w.kana), kind, usuallyKana, senses.slice(0, 3).map(s => s.gloss.slice(0, 3).map(g => g.text))];
}).filter(r => r[1].length && r[4].length);

writeFileSync(new URL('../public/data/words.json', import.meta.url),
  `{"source":"JMdict (EDRDG), ${source.dictDate}","words":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]}\n`);
console.log(`${rows.length} words, ${source.dictDate}`);
