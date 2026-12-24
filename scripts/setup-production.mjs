// One-time (and repeatable) production setup on Cloudflare:
//   1. create / update the tables in the live database
//   2. build and deploy the site to carguy.gevorggasparyan.dev
//   3. upload the secrets from .dev.vars (values are never printed)
//   4. point the Telegram bot at the site
// Run: node scripts/setup-production.mjs
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const SITE = 'https://carguy.gevorggasparyan.dev';
const SECRETS = ['ANTHROPIC_API_KEY', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET', 'VAPID_PRIVATE_KEY', 'ADMIN_USERNAME', 'ADMIN_PASSWORD', 'INTERNAL_SECRET'];

const vars = Object.fromEntries(
  readFileSync('.dev.vars', 'utf8').split('\n')
    .map(l => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map(m => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]),
);
const missing = SECRETS.filter(k => !vars[k]);
if (missing.length) {
  console.error(`Missing in .dev.vars: ${missing.join(', ')}`);
  process.exit(1);
}

function step(title, cmd, args, input) {
  console.log(`\n=== ${title}`);
  const r = spawnSync(cmd, args, { stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'], input, env: { ...process.env, CI: '1' } });
  if (r.status !== 0) {
    console.error(`\n✗ Failed: ${title}`);
    process.exit(r.status || 1);
  }
}

step('1/4 Live database tables', 'npx', ['wrangler', 'd1', 'migrations', 'apply', 'carguy-news', '--remote']);
step('2/4 Build and deploy', 'npm', ['run', 'deploy']);
step('3/4 Secrets', 'npx', ['wrangler', 'secret', 'bulk'], JSON.stringify(Object.fromEntries(SECRETS.map(k => [k, vars[k]]))));

console.log('\n=== 4/4 Telegram bot');
const tg = (method, body) =>
  fetch(`https://api.telegram.org/bot${vars.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then(r => r.json());
const me = await tg('getMe', {});
if (!me.ok) {
  console.error(`✗ Telegram did not accept the bot token: ${me.description}`);
  process.exit(1);
}
const hook = await tg('setWebhook', {
  url: `${SITE}/api/telegram`,
  secret_token: vars.TELEGRAM_WEBHOOK_SECRET,
  allowed_updates: ['message', 'callback_query'],
  drop_pending_updates: true,
});
await tg('setMyCommands', { commands: [{ command: 'start', description: 'Թեմաներ / Topics' }, { command: 'stop', description: 'Դադարեցնել / Unsubscribe' }] });
console.log(hook.ok ? `✓ @${me.result.username} now sends its messages to ${SITE}/api/telegram` : `✗ setWebhook: ${hook.description}`);
console.log('\nDone.');
