// Asks for a passphrase without showing it, then prints the salted hash for the
// PASSPHRASE_HASH secret. Prompts go to stderr so the output can be piped:
//   node scripts/hash-passphrase.mjs | npx wrangler secret put PASSPHRASE_HASH

import { hashPassphrase } from '../worker/passphrase.js';

function ask(label) {
  return new Promise(resolve => {
    const { stdin, stderr } = process;
    if (!stdin.isTTY) { stderr.write('Run this in a terminal.\n'); process.exit(1); }
    stdin.setRawMode(true); // hide typing before the prompt appears
    stdin.setEncoding('utf8');
    stderr.write(label);
    stdin.resume();
    let value = '';
    const onData = chunk => {
      for (const c of chunk) {
        if (c === '\u0003') { stderr.write('\n'); process.exit(1); }
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData);
          stderr.write('\n');
          return resolve(value);
        }
        if (c === '\u007f' || c === '\b') value = [...value].slice(0, -1).join('');
        else if (c >= ' ') value += c;
      }
    };
    stdin.on('data', onData);
  });
}

const first = await ask('Passphrase (at least 12 characters): ');
if ([...first].length < 12) { process.stderr.write('Too short.\n'); process.exit(1); }
if (await ask('Type it again: ') !== first) { process.stderr.write("They don't match.\n"); process.exit(1); }
process.stdout.write(await hashPassphrase(first));
