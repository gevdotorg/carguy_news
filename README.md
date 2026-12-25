# The Car Guy — motorsport news site

> How the whole system works, with diagrams: [docs/SYSTEM.md](docs/SYSTEM.md)

Next.js 16 (App Router). Drifting, rally, F1 and WEC news and race calendar in Armenian, English and Russian, with the interactive 3D Lancia Delta on the home page.

## Run locally
```
npm install
npm run dev        # http://localhost:3000  (admin: http://localhost:3000/admin)
```

## Structure
- `src/app/[lang]/…` — pages, one URL per language: `/hy/…` and `/en/…` (`src/proxy.ts` redirects `/` by saved choice or browser language)
- `src/app/[lang]/news/[slug]` — one page per story, with share previews (Open Graph)
- `src/app/admin` — admin page (calendar events, news, sources). Saving works in local development only until the production database and login are set up.
- `src/app/api/…` — admin API
- `src/components/viewer` — 3D car (three.js); lights follow dark mode
- `src/lib/i18n.ts` — all English / Armenian text
- `src/data/*.json` — current data (sample news, calendar, Armenian events, news sources)
- `scripts/build-calendar.mjs` — refreshes F1 sessions from OpenF1 into `src/data/calendar.json` (`npm run calendar`)

## Settings (`.env.local`)
- `NEXT_PUBLIC_SITE_URL` — public address, used in share previews and the sitemap
- `NEXT_PUBLIC_TELEGRAM_BOT` — bot username without @ (empty = "coming soon")

3D model: “FREE Lancia Delta HF Integrale evo 2” by TARANTULA, CC BY 4.0 (credited in the footer).

## Production (Cloudflare)

- **Database (D1 `carguy-news`)**: schema in `migrations/`. Local: `npx wrangler d1 migrations apply carguy-news --local`; production: same with `--remote`.
- **News job**: `worker.ts` ticks every 5 minutes (`triggers.crons` in `wrangler.jsonc`); every 3 hours `src/server/pipeline.ts` starts a check that runs in steps (read sources in groups → Claude writes the stories in `src/server/summarize.ts` → notify Telegram and browser subscribers), one step per tick, because the free plan allows 50 requests per run. AI spending limits: `NEWS_DAILY_BUDGET_USD` ($1) and `NEWS_MONTHLY_BUDGET_USD` ($14).
- **Secrets** (never in git): `npx wrangler secret put ANTHROPIC_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and `node scripts/vapid-keys.mjs --private | npx wrangler secret put VAPID_PRIVATE_KEY`. Locally they live in `.dev.vars`.
- **Telegram**: after deploying, press "Connect Telegram bot" in the admin News tab.
- **Admin login**: username and password from the secrets `ADMIN_USERNAME` / `ADMIN_PASSWORD` (put them in `.dev.vars`, then run the setup script). 10 wrong tries lock that address for 15 minutes.
- **Deploy**: `npm run deploy`, or `node scripts/setup-production.mjs` to also apply database changes and upload the secrets from `.dev.vars`.
