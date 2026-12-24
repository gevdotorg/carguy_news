// Creates the key pair for browser notifications (Web Push, "VAPID").
//   node scripts/vapid-keys.mjs           -> writes both halves to .dev.vars (local) and prints the PUBLIC key
//   node scripts/vapid-keys.mjs --private  -> prints the private key from .dev.vars, to pipe into:
//        node scripts/vapid-keys.mjs --private | npx wrangler secret put VAPID_PRIVATE_KEY
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const FILE = '.dev.vars';
const read = () => (existsSync(FILE) ? readFileSync(FILE, 'utf8') : '');
const get = (txt, k) => (txt.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1];

if (process.argv.includes('--private')) {
  const k = get(read(), 'VAPID_PRIVATE_KEY');
  if (!k) { console.error('No key yet: run node scripts/vapid-keys.mjs first'); process.exit(1); }
  process.stdout.write(k);
  process.exit(0);
}

let txt = read();
if (get(txt, 'VAPID_PRIVATE_KEY')) {
  console.log('Keys already exist. Public key:', get(txt, 'VAPID_PUBLIC_KEY'));
  process.exit(0);
}
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const pub = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
txt = txt.replace(/\n*$/, '\n') + `VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${jwk.d}\n`;
writeFileSync(FILE, txt.trimStart());
console.log('Public key (goes into wrangler.jsonc vars.VAPID_PUBLIC_KEY):', pub);
