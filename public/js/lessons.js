// lessons.js — the eight steps, their one-screen explanations, and the rule behind any answer

import { ROWS, looksIchidan, conjugate } from './conjugate.js';

export const FORM_NAMES = {
  group: ['verb group', '動詞のグループ'],
  masu: ['ます (polite)', 'ます形'], mashita: ['ました (polite past)', 'ました'],
  masen: ['ません (polite negative)', 'ません'], masendeshita: ['ませんでした (polite past negative)', 'ませんでした'],
  nai: ['ない form', 'ない形'], te: ['て form', 'て形'], ta: ['た form', 'た形'], nakatta: ['なかった (past negative)', 'なかった'],
  neg: ['negative (〜ない)', '否定形'], past: ['past', '過去形'], negpast: ['past negative', '過去否定形'],
  potential: ['potential (can do)', '可能形'], volitional: ["volitional (let's)", '意向形'], ba: ['ば form', 'ば形'], tara: ['たら form', 'たら形'],
  passive: ['passive (is done)', '受身形'], causative: ['causative (make do)', '使役形'], causpass: ['causative-passive (be made to do)', '使役受身形']
};

const GROUP_NAMES = { ichidan: ['ichidan', '一段'], godan: ['godan', '五段'], irregular: ['irregular', '不規則'] };
export const groupOf = word => (word.type === 'suru' || word.type === 'kuru' ? 'irregular' : word.type);
export const groupName = (group, lang) => GROUP_NAMES[group][lang === 'ja' ? 1 : 0];

// points: [English, Japanese]. examples: [dictionary form, form].
export const STEPS = [
  { id: 1, title: ['Verb groups', '動詞のグループ'], forms: ['group'], words: 'verbs',
    points: [
      ['Every verb belongs to one of three groups. The group decides how it conjugates, so this comes first.', '動詞は三つのグループに分かれます。活用はグループで決まります。'],
      ['Ichidan verbs end in る with an い or え sound before it: 食べる, 見る.', '一段動詞は「る」で終わり、その前が「い」か「え」の音です。例：食べる、見る。'],
      ['Godan verbs are the rest: 飲む, 書く, 作る. If there is no る, it is godan.', '五段動詞はそれ以外です。例：飲む、書く、作る。「る」で終わらない動詞は五段です。'],
      ['Some godan verbs look ichidan. Learn these: 帰る, 入る, 走る, 知る, 切る, 要る.', '一段に見える五段動詞があります。覚えましょう：帰る、入る、走る、知る、切る、要る。'],
      ['Only する and 来る are irregular, plus verbs built on する such as 勉強する.', '不規則動詞は「する」と「来る」だけです（「勉強する」なども含む）。'],
      ['Answer with a word: ichidan, godan or irregular. 一段, 五段 and 不規則 work too.', '「一段」「五段」「不規則」と入力してください。ichidan、godan、irregular でも正解です。']],
    examples: [['食べる', 'group'], ['飲む', 'group'], ['作る', 'group'], ['帰る', 'group'], ['来る', 'group']] },
  { id: 2, title: ['Polite forms', 'ます形'], forms: ['masu', 'mashita', 'masen', 'masendeshita'], words: 'verbs',
    points: [
      ['Ichidan: drop る and add ます. 食べる → 食べます.', '一段：「る」を取って「ます」。食べる → 食べます。'],
      ['Godan: change the last sound to its い sound, then add ます. 飲む → 飲みます.', '五段：最後の音を「い」段に変えて「ます」。飲む → 飲みます。'],
      ['Irregular: する → します, 来る → 来ます (きます).', '不規則：する → します、来る → 来ます（きます）。'],
      ['Then swap the ending: ます, ました (past), ません (negative), ませんでした (past negative).', '最後を変えるだけです：ます、ました（過去）、ません（否定）、ませんでした（過去否定）。']],
    examples: [['食べる', 'masu'], ['飲む', 'mashita'], ['帰る', 'masen'], ['買う', 'masendeshita'], ['来る', 'masu']] },
  { id: 3, title: ['ない form', 'ない形'], forms: ['nai'], words: 'verbs',
    points: [
      ['This is the plain negative: "don\'t" or "won\'t".', '普通体の否定です。'],
      ['Ichidan: drop る and add ない. 食べる → 食べない.', '一段：「る」を取って「ない」。食べる → 食べない。'],
      ['Godan: change the last sound to its あ sound, then add ない. 飲む → 飲まない.', '五段：最後の音を「あ」段に変えて「ない」。飲む → 飲まない。'],
      ['Verbs in う use わ, not あ: 買う → 買わない.', '「う」で終わる動詞は「わ」になります：買う → 買わない。'],
      ['Irregular: する → しない, 来る → 来ない (こない). And ある → ない.', '不規則：する → しない、来る → 来ない（こない）。ある → ない。']],
    examples: [['食べる', 'nai'], ['飲む', 'nai'], ['買う', 'nai'], ['来る', 'nai'], ['ある', 'nai']] },
  { id: 4, title: ['て form', 'て形'], forms: ['te'], words: 'verbs',
    points: [
      ['It joins actions and makes requests (〜てください) and "is doing" (〜ている).', '動作をつなぐ形です。「〜てください」「〜ている」にも使います。'],
      ['Ichidan: drop る and add て. 食べる → 食べて.', '一段：「る」を取って「て」。食べる → 食べて。'],
      ['Godan う, つ, る → って: 買って, 待って, 作って.', '五段「う・つ・る」→「って」：買って、待って、作って。'],
      ['Godan む, ぶ, ぬ → んで: 飲んで, 遊んで, 死んで.', '五段「む・ぶ・ぬ」→「んで」：飲んで、遊んで、死んで。'],
      ['Godan く → いて, ぐ → いで, す → して: 書いて, 泳いで, 話して.', '五段「く」→「いて」、「ぐ」→「いで」、「す」→「して」：書いて、泳いで、話して。'],
      ['Exception: 行く → 行って. Irregular: する → して, 来る → 来て (きて).', '例外：行く → 行って。不規則：する → して、来る → 来て（きて）。']],
    examples: [['食べる', 'te'], ['待つ', 'te'], ['飲む', 'te'], ['書く', 'te'], ['行く', 'te']] },
  { id: 5, title: ['た form and なかった', 'た形・なかった'], forms: ['ta', 'nakatta'], words: 'verbs',
    points: [
      ['た is the plain past. Make the て form, then change て to た and で to だ.', '「た」は普通体の過去です。て形の「て」を「た」に、「で」を「だ」に変えます。'],
      ['飲んで → 飲んだ, 書いて → 書いた, 行って → 行った.', '飲んで → 飲んだ、書いて → 書いた、行って → 行った。'],
      ['なかった is the plain past negative. Make the ない form, then change ない to なかった.', '「なかった」は過去の否定です。ない形の「ない」を「なかった」に変えます。'],
      ['飲まない → 飲まなかった, 来ない → 来なかった (こなかった).', '飲まない → 飲まなかった、来ない → 来なかった（こなかった）。']],
    examples: [['飲む', 'ta'], ['見る', 'ta'], ['行く', 'ta'], ['買う', 'nakatta'], ['来る', 'nakatta']] },
  { id: 6, title: ['Adjectives', '形容詞'], forms: ['neg', 'past', 'negpast'], words: 'adjectives',
    points: [
      ['い-adjectives drop い: 高くない (negative), 高かった (past), 高くなかった (past negative).', 'い形容詞は「い」を取ります：高くない、高かった、高くなかった。'],
      ['いい is special: よくない, よかった, よくなかった.', '「いい」は特別です：よくない、よかった、よくなかった。'],
      ['な-adjectives add a form of だ: 静かじゃない, 静かだった, 静かじゃなかった.', 'な形容詞は「だ」の形をつけます：静かじゃない、静かだった、静かじゃなかった。'],
      ['ではない and ではなかった are the more formal versions. Both are accepted.', '「ではない」「ではなかった」でも正解です。'],
      ['きれい and 嫌い end in い but are な-adjectives.', '「きれい」と「嫌い」は「い」で終わりますが、な形容詞です。']],
    examples: [['高い', 'neg'], ['楽しい', 'past'], ['いい', 'negpast'], ['静か', 'neg'], ['きれい', 'past']] },
  { id: 7, title: ['Can, let\'s, if', '可能・意向・条件'], forms: ['potential', 'volitional', 'ba', 'tara'], words: 'verbs',
    points: [
      ['Potential (can): ichidan + られる; godan え sound + る. 食べられる, 飲める.', '可能形：一段は「られる」、五段は「え」段＋「る」。食べられる、飲める。'],
      ['Volitional (let\'s): ichidan + よう; godan お sound + う. 食べよう, 飲もう.', '意向形：一段は「よう」、五段は「お」段＋「う」。食べよう、飲もう。'],
      ['ば (if): change the last う sound to え, then add ば. 食べれば, 飲めば.', 'ば形：最後の音を「え」段に変えて「ば」。食べれば、飲めば。'],
      ['たら (if, when): た form + ら. 食べたら, 飲んだら.', 'たら形：た形＋「ら」。食べたら、飲んだら。'],
      ['する: できる, しよう, すれば, したら. 来る: 来られる (こられる), 来よう (こよう), 来れば (くれば), 来たら (きたら).', 'する：できる、しよう、すれば、したら。来る：こられる、こよう、くれば、きたら。']],
    examples: [['飲む', 'potential'], ['食べる', 'potential'], ['行く', 'volitional'], ['読む', 'ba'], ['帰る', 'tara']] },
  { id: 8, title: ['Passive and causative', '受身・使役'], forms: ['passive', 'causative', 'causpass'], words: 'verbs',
    points: [
      ['Passive (is done): ichidan + られる; godan あ sound + れる. 食べられる, 飲まれる.', '受身形：一段は「られる」、五段は「あ」段＋「れる」。食べられる、飲まれる。'],
      ['Causative (make or let do): ichidan + させる; godan あ sound + せる. 食べさせる, 飲ませる.', '使役形：一段は「させる」、五段は「あ」段＋「せる」。食べさせる、飲ませる。'],
      ['Causative-passive (be made to do): ichidan + させられる; godan あ sound + される. 食べさせられる, 飲まされる.', '使役受身形：一段は「させられる」、五段は「あ」段＋「される」。食べさせられる、飲まされる。'],
      ['Godan also has the longer 飲ませられる. す verbs only have the long one: 話させられる.', '五段は「飲ませられる」も正解です。「す」の動詞は長い形だけです：話させられる。'],
      ['する: される, させる, させられる. 来る: 来られる (こられる), 来させる (こさせる), 来させられる (こさせられる).', 'する：される、させる、させられる。来る：こられる、こさせる、こさせられる。']],
    examples: [['読む', 'passive'], ['食べる', 'passive'], ['書く', 'causative'], ['待つ', 'causpass'], ['する', 'causpass']] }
];

const TE_GROUPS = { う: ['う/つ/る', 'って'], つ: ['う/つ/る', 'って'], る: ['う/つ/る', 'って'], む: ['む/ぶ/ぬ', 'んで'], ぶ: ['む/ぶ/ぬ', 'んで'], ぬ: ['む/ぶ/ぬ', 'んで'], く: ['く', 'いて'], ぐ: ['ぐ', 'いで'], す: ['す', 'して'] };

// Endings that follow the same rule in this form, so weak spots can name them together
export function endingGroup(form, ending) {
  return ['te', 'ta', 'tara'].includes(form) && TE_GROUPS[ending] ? TE_GROUPS[ending][0] : ending;
}

export function endingName(group, lang) {
  const names = { ichidan: ['ichidan verbs', '一段動詞'], suru: ['する verbs', 'する動詞'], kuru: ['来る', '来る'], i: ['い-adjectives', 'い形容詞'], na: ['な-adjectives', 'な形容詞'] };
  const ja = lang === 'ja';
  return names[group]?.[ja ? 1 : 0] || (ja ? `「${group}」の動詞` : `${group} verbs`);
}

// Godan rules that use a row of the sound table: column in ROWS, what is added, name of the sound
const ROW_RULES = {
  masu: [1, 'ます', 'い'], mashita: [1, 'ました', 'い'], masen: [1, 'ません', 'い'], masendeshita: [1, 'ませんでした', 'い'],
  nai: [0, 'ない', 'あ'], nakatta: [0, 'なかった', 'あ'], potential: [3, 'る', 'え'], volitional: [4, 'う', 'お'], ba: [3, 'ば', 'え'],
  passive: [0, 'れる', 'あ'], causative: [0, 'せる', 'あ'], causpass: [0, 'される', 'あ']
};

// Why this word takes this form, as [English, Japanese]
export function ruleFor(word, form) {
  const looks = looksIchidan(word) ? [` ${word.k} looks ichidan, but it is godan.`, `${word.k}は一段に見えますが、五段です。`] : ['', ''];
  const say = (en, ja) => [en + looks[0], ja + looks[1]];

  if (form === 'group') {
    const group = groupOf(word);
    if (group === 'irregular') return say('Only する and 来る are irregular, plus verbs built on する.', '「する」と「来る」（と「〜する」）だけが不規則です。');
    if (group === 'ichidan') return say('It ends in る with an い or え sound before it, and it is not one of the exceptions.', '「る」で終わり、前が「い」か「え」の音です。例外ではありません。');
    if (looks[0]) return [`${looks[0].trim()} Learn it as an exception.`, `${looks[1]}例外として覚えましょう。`];
    return word.r.endsWith('る') ? say('The sound before る is not い or え, so it is godan.', '「る」の前が「い」「え」の音ではないので、五段です。')
      : say('It does not end in る, so it is godan.', '「る」で終わらないので、五段です。');
  }

  const [answer] = conjugate(word, form);
  if (word.r === 'いく' && ['te', 'ta', 'tara'].includes(form)) return say(`Exception: 行く does not follow the く rule. It becomes ${answer.k}.`, `例外：「行く」は「く」の規則と違い、「${answer.k}」になります。`);
  if (word.r === 'ある' && ['nai', 'nakatta'].includes(form)) return say(`Exception: the negative of ある is just ${answer.k}.`, `例外：「ある」の否定は「${answer.k}」だけです。`);
  if (word.type === 'suru') return say(`する is irregular: here it becomes ${conjugate({ k: 'する', r: 'する', type: 'suru' }, form)[0].k}.`, `「する」は不規則で、「${conjugate({ k: 'する', r: 'する', type: 'suru' }, form)[0].k}」になります。`);
  if (word.type === 'kuru') return say(`来る is irregular: ${answer.k} is read ${answer.r}.`, `「来る」は不規則です。「${answer.k}」は「${answer.r}」と読みます。`);

  const added = answer.r.slice(word.r.length - (word.type === 'na' ? 0 : 1));
  if (word.r === 'いい') return say(`いい is special: it uses よ, so it becomes ${answer.k}.`, `「いい」は「よ」に変わり、「${answer.k}」になります。`);
  if (word.type === 'i') return say(`い-adjective: drop い and add ${added}.`, `い形容詞：「い」を取って「${added}」をつけます。`);
  if (word.type === 'na') {
    return word.r.endsWith('い')
      ? say(`It ends in い, but it is a な-adjective: add ${added}.`, `「い」で終わりますが、な形容詞です。「${added}」をつけます。`)
      : say(`な-adjective: add ${added}.`, `な形容詞：「${added}」をつけます。`);
  }
  if (word.type === 'ichidan') return say(`Ichidan: drop る and add ${added}.`, `一段：「る」を取って「${added}」をつけます。`);

  const last = word.r.at(-1);
  if (form === 'te' || form === 'ta' || form === 'tara') {
    return say(`Godan ${TE_GROUPS[last][0]} → ${added}.`, `五段「${TE_GROUPS[last][0]}」→「${added}」。`);
  }
  const [column, suffix, vowel] = ROW_RULES[form];
  const moved = ROWS[last][column];
  if (form === 'causpass' && last === 'す') return say('Godan す verbs only have the long form: す → さ, then add せられる.', '五段「す」の動詞は長い形だけです：「す」→「さ」＋「せられる」。');
  const wa = last === 'う' && column === 0 ? ['(う becomes わ, not あ)', '（「う」は「あ」ではなく「わ」）'] : ['', ''];
  return say(`Godan: move ${last} to its ${vowel} sound, ${moved}${wa[0] && ' ' + wa[0]}, then add ${suffix}.`, `五段：「${last}」を「${vowel}」段の「${moved}」に変えて${wa[1]}「${suffix}」をつけます。`);
}
