// copy-vendor.mjs — copies kuromoji (the Japanese tokenizer) and its dictionary into the site.
// Wrangler runs this before each deploy and `npm run dev`. public/vendor is not in git.

import { cpSync, mkdirSync } from 'node:fs';

const from = new URL('../node_modules/kuromoji/', import.meta.url), to = new URL('../public/vendor/kuromoji/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const name of ['build/kuromoji.js', 'dict', 'LICENSE-2.0.txt', 'NOTICE.md']) {
  cpSync(new URL(name, from), new URL(name.replace('build/', ''), to), { recursive: true });
}
