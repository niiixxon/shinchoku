// conjugate.js — Japanese conjugation in plain code. No AI, no network.
//
// A word is { k: '飲む', r: 'のむ', type, en, skip? }. `k` is how it is written and
// `r` its reading. type: 'godan' | 'ichidan' | 'suru' | 'kuru' | 'i' | 'na'.

export const VERB_FORMS = ['masu', 'mashita', 'masen', 'masendeshita', 'nai', 'te', 'ta', 'nakatta',
  'potential', 'volitional', 'ba', 'tara', 'passive', 'causative', 'causpass'];
export const ADJ_FORMS = ['neg', 'past', 'negpast'];

// Godan verbs move their last sound along its row: む → ま み む め も
export const ROWS = {
  う: 'わいうえお', く: 'かきくけこ', ぐ: 'がぎぐげご', す: 'さしすせそ', つ: 'たちつてと',
  ぬ: 'なにぬねの', ぶ: 'ばびぶべぼ', む: 'まみむめも', る: 'らりるれろ'
};
const TE = { う: 'って', つ: 'って', る: 'って', む: 'んで', ぶ: 'んで', ぬ: 'んで', く: 'いて', ぐ: 'いで', す: 'して' };
const teToTa = te => te.replace(/て$/, 'た').replace(/で$/, 'だ');

export const isVerb = word => word.type !== 'i' && word.type !== 'na';

function godanEndings(word, form) {
  const last = word.r.at(-1);
  const [a, i, , e, o] = ROWS[last];
  const te = word.r === 'いく' ? 'って' : TE[last]; // 行く is the one exception
  switch (form) {
    case 'masu': return [i + 'ます'];
    case 'mashita': return [i + 'ました'];
    case 'masen': return [i + 'ません'];
    case 'masendeshita': return [i + 'ませんでした'];
    case 'nai': return [a + 'ない'];
    case 'nakatta': return [a + 'なかった'];
    case 'te': return [te];
    case 'ta': return [teToTa(te)];
    case 'tara': return [teToTa(te) + 'ら'];
    case 'potential': return [e + 'る'];
    case 'volitional': return [o + 'う'];
    case 'ba': return [e + 'ば'];
    case 'passive': return [a + 'れる'];
    case 'causative': return [a + 'せる'];
    // 飲まされる and 飲ませられる are both right, but 話す only has 話させられる
    case 'causpass': return last === 'す' ? [a + 'せられる'] : [a + 'される', a + 'せられる'];
  }
}

const ICHIDAN = {
  masu: 'ます', mashita: 'ました', masen: 'ません', masendeshita: 'ませんでした', nai: 'ない', nakatta: 'なかった',
  te: 'て', ta: 'た', tara: 'たら', potential: 'られる', volitional: 'よう', ba: 'れば',
  passive: 'られる', causative: 'させる', causpass: 'させられる'
};
const SURU = {
  masu: 'します', mashita: 'しました', masen: 'しません', masendeshita: 'しませんでした', nai: 'しない', nakatta: 'しなかった',
  te: 'して', ta: 'した', tara: 'したら', potential: 'できる', volitional: 'しよう', ba: 'すれば',
  passive: 'される', causative: 'させる', causpass: 'させられる'
};
// 来る keeps its kanji while the reading changes: 来ます きます, 来ない こない, 来れば くれば
const KURU_SOUND = { nai: 'こ', nakatta: 'こ', potential: 'こ', volitional: 'こ', passive: 'こ', causative: 'こ', causpass: 'こ', ba: 'く' };

const I_ADJ = { neg: ['くない'], past: ['かった'], negpast: ['くなかった'] };
const NA_ADJ = { neg: ['じゃない', 'ではない'], past: ['だった'], negpast: ['じゃなかった', 'ではなかった'] };

// Every accepted answer as { k, r }, the usual one first.
export function conjugate(word, form) {
  const { k, r, type } = word;
  const build = (cut, endings) => endings.map(e => ({ k: k.slice(0, k.length - cut) + e, r: r.slice(0, r.length - cut) + e }));
  if (!(isVerb(word) ? VERB_FORMS : ADJ_FORMS).includes(form)) throw new Error(`${k} has no form "${form}"`);

  switch (type) {
    case 'godan':
      if (r === 'ある' && form === 'nai') return [{ k: 'ない', r: 'ない' }];
      if (r === 'ある' && form === 'nakatta') return [{ k: 'なかった', r: 'なかった' }];
      return build(1, godanEndings(word, form));
    case 'ichidan': return build(1, [ICHIDAN[form]]);
    case 'suru': return build(2, [SURU[form]]);
    case 'kuru': {
      const sound = KURU_SOUND[form] || 'き';
      return [{ k: k.slice(0, -1) + ICHIDAN[form], r: r.slice(0, -2) + sound + ICHIDAN[form] }];
    }
    case 'i':
      if (r.endsWith('いい')) { // いい borrows from よい
        const base = { k: k.slice(0, -2) + 'よ', r: r.slice(0, -2) + 'よ' };
        return I_ADJ[form].map(e => ({ k: base.k + e, r: base.r + e }));
      }
      return build(1, I_ADJ[form]);
    case 'na': return build(0, NA_ADJ[form]);
  }
  throw new Error(`Unknown type "${type}"`);
}

// What accuracy is tracked by: the last sound for godan verbs, the type for the rest
export const endingOf = word => (word.type === 'godan' ? word.r.at(-1) : word.type);

// Godan verbs such as 帰る and 入る that look ichidan (an い or え sound before る)
export function looksIchidan(word) {
  return word.type === 'godan' && /[いきぎしじちにひびみりえけげせぜてでねへべめれ]る$/.test(word.r);
}
