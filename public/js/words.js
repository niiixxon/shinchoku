// words.js — N5-N4 words and sentences for the conjugation trainer

// Forms that are unusual or don't exist for verbs of state or change
const STATE = ['potential', 'volitional', 'passive', 'causative', 'causpass'];
const verb = (type, k, r, en, skip = []) => ({ k, r, type, en, skip });
const list = (type, rows) => rows.map(([k, r, en, skip]) => verb(type, k, r, en, skip));

export const VERBS = [
  ...list('godan', [
    ['買う', 'かう', 'to buy'], ['会う', 'あう', 'to meet', ['passive', 'causpass']], ['使う', 'つかう', 'to use'],
    ['洗う', 'あらう', 'to wash'], ['歌う', 'うたう', 'to sing'], ['手伝う', 'てつだう', 'to help'],
    ['習う', 'ならう', 'to learn'], ['払う', 'はらう', 'to pay'], ['言う', 'いう', 'to say'],
    ['書く', 'かく', 'to write'], ['聞く', 'きく', 'to listen, to ask'], ['歩く', 'あるく', 'to walk'],
    ['働く', 'はたらく', 'to work'], ['置く', 'おく', 'to put'], ['行く', 'いく', 'to go'],
    ['着く', 'つく', 'to arrive', STATE],
    ['泳ぐ', 'およぐ', 'to swim'], ['急ぐ', 'いそぐ', 'to hurry'], ['脱ぐ', 'ぬぐ', 'to take off (clothes)'],
    ['話す', 'はなす', 'to speak'], ['出す', 'だす', 'to take out, to hand in'], ['返す', 'かえす', 'to return (a thing)'],
    ['貸す', 'かす', 'to lend'], ['消す', 'けす', 'to turn off, to erase'], ['探す', 'さがす', 'to look for'],
    ['待つ', 'まつ', 'to wait'], ['持つ', 'もつ', 'to hold, to have'], ['立つ', 'たつ', 'to stand'],
    ['死ぬ', 'しぬ', 'to die'],
    ['遊ぶ', 'あそぶ', 'to play, to hang out'], ['呼ぶ', 'よぶ', 'to call'], ['飛ぶ', 'とぶ', 'to fly'],
    ['選ぶ', 'えらぶ', 'to choose'], ['運ぶ', 'はこぶ', 'to carry'],
    ['飲む', 'のむ', 'to drink'], ['読む', 'よむ', 'to read'], ['休む', 'やすむ', 'to rest, to take off work'],
    ['住む', 'すむ', 'to live (somewhere)', ['passive']], ['頼む', 'たのむ', 'to ask a favor, to order'],
    ['ある', 'ある', 'to exist, to have (things)', STATE], ['作る', 'つくる', 'to make'], ['乗る', 'のる', 'to ride'],
    ['取る', 'とる', 'to take'], ['撮る', 'とる', 'to take (a photo)'], ['送る', 'おくる', 'to send'],
    ['座る', 'すわる', 'to sit'], ['分かる', 'わかる', 'to understand', STATE], ['終わる', 'おわる', 'to end', STATE],
    ['帰る', 'かえる', 'to go home'], ['入る', 'はいる', 'to enter'], ['走る', 'はしる', 'to run'],
    ['知る', 'しる', 'to get to know', ['potential', 'volitional', 'causative', 'causpass']],
    ['切る', 'きる', 'to cut'], ['要る', 'いる', 'to need', STATE]
  ]),
  ...list('ichidan', [
    ['食べる', 'たべる', 'to eat'], ['見る', 'みる', 'to see, to watch'], ['起きる', 'おきる', 'to get up'],
    ['寝る', 'ねる', 'to sleep'], ['出る', 'でる', 'to go out, to leave'], ['開ける', 'あける', 'to open'],
    ['閉める', 'しめる', 'to close'], ['教える', 'おしえる', 'to teach, to tell'], ['覚える', 'おぼえる', 'to memorize'],
    ['忘れる', 'わすれる', 'to forget'], ['借りる', 'かりる', 'to borrow'], ['着る', 'きる', 'to wear'],
    ['降りる', 'おりる', 'to get off'], ['考える', 'かんがえる', 'to think about'], ['答える', 'こたえる', 'to answer'],
    ['入れる', 'いれる', 'to put in'], ['捨てる', 'すてる', 'to throw away'], ['調べる', 'しらべる', 'to look up'],
    ['いる', 'いる', 'to exist, to be (people, animals)', ['passive', 'causpass']], ['できる', 'できる', 'to be able to', STATE]
  ]),
  ...list('suru', [
    ['する', 'する', 'to do'], ['勉強する', 'べんきょうする', 'to study'], ['掃除する', 'そうじする', 'to clean'],
    ['料理する', 'りょうりする', 'to cook'], ['練習する', 'れんしゅうする', 'to practice'], ['運動する', 'うんどうする', 'to exercise']
  ]),
  ...list('kuru', [['来る', 'くる', 'to come']])
];

export const ADJECTIVES = [
  ...list('i', [
    ['高い', 'たかい', 'expensive, high'], ['安い', 'やすい', 'cheap'], ['大きい', 'おおきい', 'big'], ['小さい', 'ちいさい', 'small'],
    ['新しい', 'あたらしい', 'new'], ['古い', 'ふるい', 'old'], ['暑い', 'あつい', 'hot (weather)'], ['寒い', 'さむい', 'cold (weather)'],
    ['楽しい', 'たのしい', 'fun'], ['忙しい', 'いそがしい', 'busy'], ['おいしい', 'おいしい', 'tasty'], ['難しい', 'むずかしい', 'difficult'],
    ['いい', 'いい', 'good'], ['早い', 'はやい', 'early'], ['長い', 'ながい', 'long']
  ]),
  ...list('na', [
    ['静か', 'しずか', 'quiet'], ['元気', 'げんき', 'healthy, lively'], ['便利', 'べんり', 'convenient'], ['有名', 'ゆうめい', 'famous'],
    ['大切', 'たいせつ', 'important'], ['親切', 'しんせつ', 'kind'], ['簡単', 'かんたん', 'easy'], ['暇', 'ひま', 'free (not busy)'],
    ['好き', 'すき', 'liked'], ['嫌い', 'きらい', 'disliked'], ['上手', 'じょうず', 'good at'], ['きれい', 'きれい', 'pretty, clean']
  ])
];

export const findWord = k => VERBS.find(w => w.k === k) || ADJECTIVES.find(w => w.k === k);

// sentence with ＿ for the blank and [readings] after kanji | dictionary form | meaning
export const SENTENCES = {
  masu: [
    '毎朝[まいあさ]コーヒーを＿。|飲む|I drink coffee every morning.',
    '明日[あした]友達[ともだち]に＿。|会う|I will meet a friend tomorrow.',
    'いつも七時[しちじ]に＿。|起きる|I always get up at seven.',
    '週末[しゅうまつ]に日本語[にほんご]を＿。|勉強する|I study Japanese on weekends.',
    'バスは十時[じゅうじ]に＿。|来る|The bus comes at ten.',
    '毎日[まいにち]六時[ろくじ]にうちへ＿。|帰る|I go home at six every day.'
  ],
  mashita: [
    '昨日[きのう]映画[えいが]を＿。|見る|I watched a movie yesterday.',
    '先週[せんしゅう]新[あたら]しい靴[くつ]を＿。|買う|I bought new shoes last week.',
    '昨日[きのう]、友達[ともだち]がうちに＿。|来る|A friend came to my house yesterday.',
    '今朝[けさ]、駅[えき]まで＿。|走る|I ran to the station this morning.',
    '昨日[きのう]、母[はは]と＿。|話す|I talked with my mother yesterday.',
    '昨日[きのう]、二時間[にじかん]友達[ともだち]を＿。|待つ|I waited for my friend for two hours yesterday.'
  ],
  masen: [
    '私[わたし]は肉[にく]を＿。|食べる|I don\'t eat meat.',
    'この言葉[ことば]の意味[いみ]が＿。|分かる|I don\'t understand what this word means.',
    '明日[あした]は学校[がっこう]に＿。|行く|I\'m not going to school tomorrow.',
    '今[いま]、お金[かね]が＿。|ある|I don\'t have any money right now.',
    '明日[あした]は早[はや]く＿。|起きる|I won\'t get up early tomorrow.',
    '父[ちち]はお酒[さけ]を＿。|飲む|My father doesn\'t drink alcohol.'
  ],
  masendeshita: [
    '昨日[きのう]は＿。|勉強する|I didn\'t study yesterday.',
    '昨日[きのう]の夜[よる]は＿。|寝る|I didn\'t sleep last night.',
    '先週[せんしゅう]は公園[こうえん]で＿。|遊ぶ|I didn\'t play in the park last week.',
    '今朝[けさ]は新聞[しんぶん]を＿。|読む|I didn\'t read the newspaper this morning.',
    '昨日[きのう]、田中[たなか]さんはパーティーに＿。|来る|Tanaka didn\'t come to the party yesterday.',
    '昨日[きのう]は何[なに]も＿。|買う|I didn\'t buy anything yesterday.'
  ],
  nai: [
    '朝[あさ]ごはんを＿人[ひと]が多[おお]い。|食べる|Many people don\'t eat breakfast.',
    'ここで写真[しゃしん]を＿でください。|撮る|Please don\'t take photos here.',
    '早[はや]く＿と、遅[おく]れるよ。|起きる|If you don\'t get up soon, you\'ll be late.',
    '今日[きょう]は時間[じかん]が＿。|ある|There\'s no time today.',
    'まだ＿でください。|帰る|Please don\'t go home yet.',
    '水[みず]を＿と、病気[びょうき]になりますよ。|飲む|If you don\'t drink water, you\'ll get sick.',
    'バスが＿から、歩[ある]きます。|来る|The bus isn\'t coming, so I\'ll walk.',
    'その部屋[へや]に＿でください。|入る|Please don\'t enter that room.'
  ],
  te: [
    'すみません、ちょっと＿ください。|待つ|Excuse me, please wait a moment.',
    'ここに名前[なまえ]を＿ください。|書く|Please write your name here.',
    '今[いま]、本[ほん]を＿います。|読む|I\'m reading a book now.',
    'ここで写真[しゃしん]を＿もいいですか。|撮る|May I take a photo here?',
    'うちに＿から、宿題[しゅくだい]をします。|帰る|After I go home, I\'ll do my homework.',
    '早[はや]くここに＿ください。|来る|Please come here quickly.',
    '兄[あに]は銀行[ぎんこう]で＿います。|働く|My older brother works at a bank.',
    'ここで＿はいけません。|泳ぐ|You must not swim here.',
    '子供[こども]が公園[こうえん]で＿います。|遊ぶ|Children are playing in the park.',
    '窓[まど]を＿ください。|開ける|Please open the window.',
    '電気[でんき]を＿ください。|消す|Please turn off the lights.'
  ],
  ta: [
    '日本[にほん]に＿ことがあります。|行く|I have been to Japan.',
    'すしを＿ことがありますか。|食べる|Have you ever eaten sushi?',
    '昨日[きのう]＿本[ほん]は面白[おもしろ]かった。|読む|The book I read yesterday was interesting.',
    '薬[くすり]を＿ほうがいいですよ。|飲む|You should take medicine.',
    'うちに＿後[あと]で、電話[でんわ]します。|帰る|I\'ll call after I get home.',
    '先週[せんしゅう]＿カメラはとても高[たか]かった。|買う|The camera I bought last week was very expensive.',
    '日本[にほん]に＿とき、駅[えき]で友達[ともだち]に会[あ]った。|来る|When I came to Japan, I met a friend at the station.'
  ],
  nakatta: [
    '昨日[きのう]は時間[じかん]が＿から、行[い]けなかった。|ある|There was no time yesterday, so I couldn\'t go.',
    '昨日[きのう]は疲[つか]れて、何[なに]も＿。|食べる|I was tired yesterday and didn\'t eat anything.',
    '先週[せんしゅう]は忙[いそが]しくて、全然[ぜんぜん]＿。|勉強する|I was busy last week and didn\'t study at all.',
    'パーティーに＿人[ひと]は誰[だれ]ですか。|来る|Who didn\'t come to the party?',
    '雨[あめ]だったから、昨日[きのう]は＿。|走る|It was raining, so I didn\'t run yesterday.',
    '昨日[きのう]は忙[いそが]しくて、新聞[しんぶん]を＿。|読む|I was busy yesterday and didn\'t read the newspaper.'
  ],
  neg: [
    'このかばんは＿から、買[か]います。|高い|This bag isn\'t expensive, so I\'ll buy it.',
    '今日[きょう]はあまり＿。|寒い|It isn\'t very cold today.',
    'この町[まち]はあまり＿。|有名|This town isn\'t very famous.',
    '私[わたし]の部屋[へや]は＿。|きれい|My room isn\'t clean.',
    '天気[てんき]が＿から、うちにいます。|いい|The weather isn\'t good, so I\'m staying home.',
    'この問題[もんだい]は＿。|難しい|This problem isn\'t difficult.'
  ],
  past: [
    '昨日[きのう]の旅行[りょこう]はとても＿。|楽しい|Yesterday\'s trip was a lot of fun.',
    '先週[せんしゅう]はとても＿から、休[やす]めなかった。|忙しい|I was very busy last week, so I couldn\'t rest.',
    '昨日[きのう]は天気[てんき]が＿。|いい|The weather was good yesterday.',
    '昔[むかし]、この町[まち]はとても＿。|静か|This town was very quiet long ago.',
    '子供[こども]のとき、魚[さかな]が＿。|嫌い|I disliked fish when I was a child.',
    '昨日[きのう]のテストは＿。|簡単|Yesterday\'s test was easy.'
  ],
  negpast: [
    '昨日[きのう]はあまり＿。|暑い|It wasn\'t very hot yesterday.',
    '昨日[きのう]のテストは＿。|簡単|Yesterday\'s test wasn\'t easy.',
    '昨日[きのう]の晩[ばん]ご飯[はん]はあまり＿。|おいしい|Last night\'s dinner wasn\'t very good.',
    '昨日[きのう]は天気[てんき]が＿。|いい|The weather wasn\'t good yesterday.',
    '昔[むかし]、この店[みせ]は＿。|有名|This shop wasn\'t famous long ago.',
    '子供[こども]のとき、野菜[やさい]が＿。|好き|I didn\'t like vegetables when I was a child.'
  ],
  potential: [
    '漢字[かんじ]が少[すこ]し＿。|読む|I can read a few kanji.',
    '日本語[にほんご]で手紙[てがみ]が＿。|書く|I can write a letter in Japanese.',
    '一人[ひとり]で着物[きもの]が＿。|着る|I can put on a kimono by myself.',
    '弟[おとうと]は速[はや]く＿。|走る|My little brother can run fast.',
    '安[やす]いから、私[わたし]も＿。|買う|It\'s cheap, so I can buy it too.',
    '明日[あした]九時[くじ]に＿人[ひと]はいますか。|来る|Is there anyone who can come at nine tomorrow?',
    '静[しず]かな部屋[へや]なら、よく＿。|勉強する|I can study well if the room is quiet.'
  ],
  volitional: [
    '週末[しゅうまつ]に映画[えいが]を＿と思[おも]っています。|見る|I\'m thinking of watching a movie this weekend.',
    '疲[つか]れたね。ちょっと＿。|休む|We\'re tired. Let\'s rest a little.',
    '新[あたら]しい車[くるま]を＿と思[おも]っています。|買う|I\'m thinking of buying a new car.',
    'もう遅[おそ]いから、＿。|帰る|It\'s late, so let\'s go home.',
    '来年[らいねん]、日本[にほん]に＿と思[おも]っています。|行く|I\'m thinking of going to Japan next year.',
    '一緒[いっしょ]に＿。|勉強する|Let\'s study together.',
    'また明日[あした]、ここに＿。|来る|Let\'s come here again tomorrow.'
  ],
  ba: [
    '薬[くすり]を＿、よくなりますよ。|飲む|If you take the medicine, you\'ll get better.',
    '駅[えき]まで＿、間[ま]に合[あ]いますよ。|走る|If you run to the station, you\'ll make it in time.',
    '毎日[まいにち]＿、上手[じょうず]になります。|練習する|If you practice every day, you\'ll get good at it.',
    'この本[ほん]を＿、分[わ]かります。|読む|If you read this book, you\'ll understand.',
    '時間[じかん]が＿、行[い]きます。|ある|If I have time, I\'ll go.',
    'バスが＿、すぐ行[い]けます。|来る|If the bus comes, we can go right away.',
    '早[はや]く＿、朝[あさ]ごはんが食[た]べられます。|起きる|If you get up early, you can eat breakfast.'
  ],
  tara: [
    'うちに＿、電話[でんわ]してください。|帰る|When you get home, please call me.',
    'お金[かね]が＿、車[くるま]を買[か]いたいです。|ある|If I had money, I\'d want to buy a car.',
    '駅[えき]に＿、電話[でんわ]します。|着く|I\'ll call when I arrive at the station.',
    '田中[たなか]さんが＿、始[はじ]めましょう。|来る|When Tanaka comes, let\'s start.',
    'この本[ほん]を＿、貸[か]してください。|読む|When you\'ve read this book, please lend it to me.',
    'ごはんを＿、散歩[さんぽ]しましょう。|食べる|After we eat, let\'s take a walk.'
  ],
  passive: [
    'いつも母[はは]に「早[はや]く寝[ね]なさい」と＿。|言う|I\'m always told "go to bed early" by my mother.',
    'この歌[うた]は世界中[せかいじゅう]で＿。|歌う|This song is sung all over the world.',
    'この本[ほん]は若[わか]い人[ひと]によく＿。|読む|This book is often read by young people.',
    '授業[じゅぎょう]で先生[せんせい]によく名前[なまえ]を＿。|呼ぶ|My name is often called by the teacher in class.',
    'この料理[りょうり]はお正月[しょうがつ]に＿。|食べる|This dish is eaten at New Year.',
    '日本[にほん]の車[くるま]は外国[がいこく]でも＿。|使う|Japanese cars are used abroad too.'
  ],
  causative: [
    '母[はは]は弟[おとうと]に部屋[へや]を＿。|掃除する|My mother makes my little brother clean his room.',
    '先生[せんせい]は学生[がくせい]に毎日[まいにち]漢字[かんじ]を＿。|書く|The teacher makes the students write kanji every day.',
    '母[はは]は子供[こども]に野菜[やさい]を＿。|食べる|The mother makes her child eat vegetables.',
    '父[ちち]は私[わたし]に車[くるま]を＿。|洗う|My father makes me wash the car.',
    '社長[しゃちょう]は日曜日[にちようび]も田中[たなか]さんを会社[かいしゃ]に＿。|来る|The boss makes Tanaka come to the office even on Sundays.',
    '先生[せんせい]は学生[がくせい]に本[ほん]を＿。|読む|The teacher makes the students read a book.'
  ],
  causpass: [
    '毎日[まいにち]母[はは]に野菜[やさい]を＿。|食べる|I\'m made to eat vegetables by my mother every day.',
    'いつも友達[ともだち]に一時間[いちじかん]も＿。|待つ|My friend always makes me wait a whole hour.',
    '私[わたし]はよく兄[あに]にお金[かね]を＿。|払う|I\'m often made to pay by my older brother.',
    '毎週[まいしゅう]父[ちち]に車[くるま]を＿。|洗う|I\'m made to wash the car by my father every week.',
    '私[わたし]は授業[じゅぎょう]でよく歌[うた]を＿。|歌う|I\'m often made to sing in class.',
    '日曜日[にちようび]も会社[かいしゃ]に＿。|来る|I\'m made to come to the office even on Sundays.'
  ]
};
