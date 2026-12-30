// tokenizer-worker.js — runs kuromoji away from the page, so loading it doesn't freeze the screen

importScripts('/vendor/kuromoji/kuromoji.js');

const ready = new Promise((done, fail) => {
  kuromoji.builder({ dicPath: '/vendor/kuromoji/dict' }).build((error, tokenizer) => (error ? fail(error) : done(tokenizer)));
});

const FIELDS = ['surface_form', 'pos', 'pos_detail_1', 'conjugated_type', 'conjugated_form', 'basic_form', 'reading'];

onmessage = async ({ data: { id, texts } }) => {
  try {
    const tokenizer = await ready;
    postMessage({ id, tokens: texts.map(text => tokenizer.tokenize(text).map(t => Object.fromEntries(FIELDS.map(f => [f, t[f] || '*'])))) });
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
