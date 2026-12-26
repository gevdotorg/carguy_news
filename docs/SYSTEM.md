# The Car Guy — how the system works

A motorsport news site (drifting, rally, F1, WEC) in Armenian, English and Russian, run by **thecarguyarm** with **dappermettuner_team**. News is found, written and sent out automatically; the admin page lets us add, edit or hide stories by hand.

- **Site:** https://thecarguyarm.com (`/hy`, `/en`, `/ru`). `www.thecarguyarm.com` and the old address `carguy.gevorggasparyan.dev` redirect to it (301, same path), except `/sw.js` and `/api/push` on the old address, which keep working for browsers that subscribed there (see `worker.ts`).
- **Code:** https://github.com/gevdotorg/carguy_news, branch `next_version`
- **Hosting:** Cloudflare Workers, free plan, one worker called `carguy-news`

---

## 1. The big picture

```mermaid
flowchart LR
  subgraph Sources["News sources (32 active)"]
    RSS["Website feeds<br/>RDS GP, D1GP, Formula DRIFT,<br/>Autosport, Motorsport.com, M-Sport…"]
    YT["YouTube channels<br/>WRC, Formula DRIFT, DirtFish…"]
    NS["News searches<br/>Bing News (+ Google News)"]
  end

  subgraph CF["Cloudflare worker: carguy-news"]
    CRON(["Cron every 5 minutes"])
    JOB["News job<br/>src/server/pipeline.ts"]
    SITE["Website (Next.js)<br/>home · news · calendar · privacy"]
    ADMIN["Admin page /admin<br/>(username + password)"]
    API["API<br/>/api/telegram · /api/push · /api/admin/*"]
    DB[("D1 database<br/>carguy-news")]
    KV[("KV page cache")]
  end

  CLAUDE["Claude API<br/>claude-opus-5-5"]
  TG["Telegram bot<br/>@thecarguy_bot"]
  PUSH["Browser push services<br/>(Chrome, Firefox, Safari)"]
  READERS(("Readers"))

  RSS & YT & NS --> JOB
  CRON --> JOB
  JOB <--> CLAUDE
  JOB <--> DB
  JOB --> TG & PUSH
  SITE <--> DB
  SITE --- KV
  ADMIN <--> DB
  API <--> DB
  READERS --> SITE
  TG --> READERS
  PUSH --> READERS
  READERS -- "/start, buttons" --> TG --> API
```

---

## 2. The news job

### When it runs

- The worker's cron fires **every 5 minutes**. Most ticks only check whether a new news check is due, which costs almost nothing.
- **A new check starts 3 hours after the previous one** (15 minutes of slack), counting manual checks from the admin page too.
- The free plan allows **50 outgoing requests per worker run** (feeds, database, Claude, Telegram…). So each check is split into **steps, one step per run**, and progress is saved in the `job` table between steps.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Idle
  Idle --> Collect1: 3 hours since the last check<br/>(or "Check now" in the admin)
  Collect1 --> Collect2: next tick
  Collect2 --> Collect3: next tick
  Collect3 --> Write: next tick
  Write --> Notify: stories published
  Write --> Done: nothing new
  Notify --> Notify: more subscribers
  Notify --> Done
  Done --> Idle: log saved in "runs"

  Collect1: Read sources, group 1
  Collect2: Read sources, group 2
  Collect3: Read sources, group 3
  Write: Claude chooses & writes
  Notify: Send notifications (35 per step)
```

A check therefore takes about 20 minutes from start to published stories. "Check now" in the admin page runs the same steps right away, one request after another.

### What each step does

| Step | What happens | Code |
|---|---|---|
| **Collect** (one per group of about 24 requests) | Reads each source in the group, saves whether it worked (`source_status`), and keeps the items from the last 36 hours that we haven't seen yet (`pending_items`). | `collect()` |
| **Write** | Removes duplicates by link and by headline, takes the 60 newest, and sends them to Claude with the titles we already published. Claude returns up to 10 stories in English, Armenian and Russian. Afterwards the same step adds Russian to up to 15 older stories that lack it (`fillRussian`). They are published, and every item Claude looked at is remembered in `seen` so it is never paid for twice. | `write()`, `summarize.ts` |
| **Notify** | Sends the new stories to Telegram and browser subscribers in batches. | `notifySlice()`, `telegram.ts`, `push.ts` |
| **Finish** | Saves the log of the whole check in `runs` (shown in the admin under "Recent checks"), including the headlines Claude skipped. | `finish()` |

If a step is cut off, the next tick continues the job. A job that hasn't finished after 5 hours is closed with its log (batch answers can take up to 3 hours).

### Claude, the editor

```mermaid
flowchart TD
  C["Up to 60 new headlines<br/>+ short snippets"] --> E{"Claude, as editor"}
  R["Stories we already published"] --> E
  E -->|"real news, strong interviews,<br/>drift/rally recaps, features, new cars"| P["Story: title + 2–3 sentences<br/>in English, Armenian, Russian<br/>+ link to the original"]
  E -->|"clickbait, gossip, opinion,<br/>betting, games, other series,<br/>already covered"| S["Skipped<br/>(listed in the check's log)"]
  P --> DB[("news table")]
```

- The rules are in `src/server/summarize.ts`. Drift and rally get more room; announcements from official series sites always count as news.
- We publish **only our own summaries plus a link** to the original, never copied text or photos. Videos only appear as official YouTube embeds.
- The model is `claude-opus-5-5`, with low effort and structured JSON output. It runs in **batch mode** (Message Batches API, half price): the write step sends one batch and the job waits across cron ticks until the answer arrives (usually minutes, at most 3 hours before it cancels and asks Claude directly at full price). If the batch can't be sent or fails, the instant request is used. Code: `submitBatch` / `collectBatch` in `summarize.ts`, `write` in `pipeline.ts`. One check costs about $0.01–0.08, and there are two spending limits: **$1 a day** (`NEWS_DAILY_BUDGET_USD`) and **$14 a month** (`NEWS_MONTHLY_BUDGET_USD`). When one is reached, Claude pauses (until the next UTC day or month); the site keeps working. Target: total project cost $10–15 a month (Cloudflare is free).

### Duplicate review (temporary, until about 24 February 2027)

Claude rates how sure it is that a new item repeats a story we already have. A story's subject is the specific thing that happened, so a new stage (talks → official, announcement → report, entry → result) is a new story.

| Claude's confidence | What happens |
|---|---|
| **High**, certainly the same thing at the same stage | Not written and not stored; the check's log only counts them |
| **Medium**, may be a repeat | Written but **not published or sent**; waits in Admin → News → **Review** with the story it may repeat and why. You choose Publish, Publish + notify, or Duplicate. Decisions are kept (`news.review`) to tune the rule. |
| **Low / none** | Published as usual (the log notes any related story) |

**To remove after the trial:** the `duplicate` / `skipped_duplicates` parts of the schema and rules in `summarize.ts`, the review branch in `pipeline.ts` (`toStory`, `write`), `reviewQueue` / `decideReview` in `db.ts`, the review action in `api/admin/news`, and the Review section in `NewsTab.tsx`. Keep the "one story per subject" rule. Before removing, look at the decisions: `SELECT title_en, review FROM news WHERE review IS NOT NULL`.

### Source types

| Type | How it's read | Notes |
|---|---|---|
| Website feed (RSS/Atom) | A fast text scanner (about 1 ms, to fit the free plan's CPU limit) | If you paste a normal page, the feed behind it is found automatically. |
| YouTube channel | YouTube's channel feed | The video becomes the story's media. |
| News search | **Bing News**, one request per `OR` term, plus one Google News try | Google News blocks cloud servers with its bot check, so it's only a bonus. Links point straight to the article. |
| Instagram / Telegram / newsletter / website | Not read automatically | Kept in the list for manual stories. |

The full source list, with the reasons for each, is in [`news-sources.md`](news-sources.md). Sources are managed in the admin **Sources** tab, where **Test** shows what the job would get.

---

## 3. Notifications

**What subscribers get** (the site itself still gets every good story):

| | When | What |
|---|---|---|
| ⚡ **Breaking news** | Immediately, 08:00–23:00 Yerevan, at most 2 a day | Stories Claude rates importance **5**: official top-level signing or departure, championship decided, event cancelled, serious accident, major rule change. At night or over the limit they wait for the next digest. |
| 🌅🌆 **Digest** | **09:00 and 19:00 Yerevan** | The **3 most important stories** in the reader's categories since the last digest: one Telegram message, plus "All drifting news →" links (`/hy/news?cat=drift`) for each category in it; one browser notification. Nothing new → nothing sent. |
| ✍️ **Manual story** with "Notify subscribers" ticked | Immediately | As before. |

Claude rates every story 1–5 (5 breaking, 4 important such as results, calendars and new cars, 3 normal, 2 minor or features, 1 niche); the digest sorts by it. Code: `src/server/digest.ts` (runs on the same 5-minute cron, before the news job), `sendDigest` in `telegram.ts`, `latestFor` in `push.ts`. Digests appear in Admin → Recent checks as "📬 digest".


```mermaid
sequenceDiagram
  participant R as Reader
  participant S as Site
  participant B as @thecarguy_bot
  participant W as Worker
  participant P as Push service

  Note over R,W: Telegram
  R->>S: Clicks "Telegram" (e.g. drift, Armenian)
  S->>B: t.me/thecarguy_bot?start=drift-hy
  B->>W: webhook /api/telegram (secret header)
  W->>W: save chat in tg_subs (categories, language)
  W-->>R: welcome + buttons to change categories/language

  Note over R,P: Browser push
  R->>S: Clicks "Notify me", allows notifications
  S->>W: POST /api/push (subscription)
  W->>W: save in push_subs

  Note over W,R: When a story is published
  W->>B: sendMessage (title, summary, link)
  B-->>R: Telegram message
  W->>P: empty push signed with our VAPID key
  P-->>R: wakes the service worker (sw.js)
  R->>W: sw.js asks /api/push for the latest story
  R-->>R: shows the notification
```

- Readers choose categories (drift, rally, F1, WEC) and a language. `/stop` or the button unsubscribes.
- Subscribers who blocked the bot, or whose browser subscription expired, are removed automatically.

---

## 4. Website

| Page | What it shows |
|---|---|
| `/hy`, `/en` (home) | 3D Lancia Delta Integrale Evo (three.js); in dark mode the car's lights switch on. Latest stories and subscribe buttons. |
| `/[lang]/news` | All stories, with a filter for drift, rally, F1 and WEC |
| `/[lang]/news/[id]` | One story: summary, video or artwork, link to the source, related stories |
| `/[lang]/calendar` | Race calendar (`src/data/calendar*.json`, built with `npm run calendar`) plus events added in the admin (Armenian, and international ones in their own category, e.g. Winter Drift Battle under Drifting) |
| `/[lang]/privacy` | What we store (subscriptions only) and how to unsubscribe |
| `/admin` | News, Events and Sources tabs (see below) |

Pages that show news are rendered on each request from the database; static parts are cached in KV.

### Admin page

- **Login:** the username and password from the secrets `ADMIN_USERNAME` / `ADMIN_PASSWORD`. The signed cookie lasts 7 days; 10 wrong tries lock that address for 15 minutes.
- **News tab:** setup status, "Check now", pause/resume, connect the Telegram bot, the logs of recent checks, the form for **manual stories** (optionally notifying subscribers), and editing, hiding or deleting any story.
- **Calendar tab:** add events the automatic calendar lacks. "Calendar section" is Armenia or a category (Drifting, Rally, F1, WEC); international events appear under that category. Stored in the `events` table.
- **Sources tab:** add, test, switch off or remove sources.

---

## 5. Database (D1 `carguy-news`)

```mermaid
erDiagram
  sources ||--o| source_status : "last check"
  sources ||--o{ seen : "items looked at"
  news ||--o{ seen : "written from"
  job ||--o{ pending_items : "collected for"

  news { text id PK  text category  text date  text title_en  text title_hy  text summary_en  text summary_hy  text source_name  text source_url  text media  text status  int notified }
  seen { text url PK  text source_id  text title  text story_id  text seen_at }
  sources { text id PK  int sort  text data }
  source_status { text id PK  text checked_at  int ok  int items  text error }
  job { int id PK  text data  text lock_until }
  pending_items { text url PK  text data }
  runs { int id PK  text started_at  text trigger  int fetched  int candidates  int published  real cost_usd  text log }
  tg_subs { int chat_id PK  text lang  text cats }
  push_subs { text endpoint PK  text lang  text cats }
  events { text id PK  text start  text data }
  settings { text key PK  text value }
  login_attempts { text ip  text at }
```

Housekeeping: `seen` keeps 14 days and `runs` 30 days. The schema is in `migrations/`, applied with `npx wrangler d1 migrations apply carguy-news --remote` (or `--local`).

---

## 6. Settings and secrets

| Name | Where | What |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_TELEGRAM_BOT` | `.env.production` (in git) | Site address and bot name, used at build time |
| `NEWS_MODEL`, `NEWS_DAILY_BUDGET_USD`, `NEWS_MONTHLY_BUDGET_USD`, `VAPID_PUBLIC_KEY` | `wrangler.jsonc` vars | Claude model, daily and monthly limits, public push key |
| `ANTHROPIC_API_KEY` | secret | Claude |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | secret | Telegram bot, and the check that webhook calls really come from Telegram |
| `VAPID_PRIVATE_KEY` | secret | Signs browser push messages |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | secret | Admin login |

Secrets are never in git. Locally they live in `.dev.vars`; `node scripts/setup-production.mjs` uploads them (without printing them), applies database changes, deploys and connects the bot.

---

## 7. Running and deploying

```mermaid
flowchart LR
  DEV["npm run dev<br/>localhost:3000"] --> PREVIEW["npm run preview<br/>(Cloudflare runtime locally)"]
  PREVIEW --> DEPLOY["npm run deploy<br/>OpenNext build → Cloudflare"]
  DEPLOY --> LIVE["thecarguyarm.com"]
  GIT["git push → GitHub<br/>branch next_version"]
```

- Domain `thecarguyarm.com` (bought at Namecheap, DNS on Cloudflare). `www.gevorggasparyan.dev` is a separate site on Vercel and is not touched; only the old `carguy.` subdomain still points to this worker, as a redirect.
- The site address is set in `wrangler.jsonc` (`NEXT_PUBLIC_SITE_URL`, `routes`) and `.env.production` (baked in at build time). After changing it, press "Connect" for Telegram in the admin so the bot's webhook follows.
- **Free plan limits to watch:** 50 requests per run (handled by the steps), 10 ms CPU per request (pages sometimes go over; Cloudflare allows short bursts, so watch for error 1102), 100,000 requests a day.

### Where to look when something is wrong

| Symptom | Look at |
|---|---|
| No new stories | Admin → News → Recent checks: open the last check's log (sources that failed, skipped headlines, Claude errors, daily limit) |
| A source shows ✗ | Admin → Sources → Test; the site may block cloud servers (try a news search instead) |
| Telegram silent | Admin → News → "Connect Telegram bot" re-registers the webhook |
| Worker errors | Cloudflare dashboard → Workers → carguy-news → Logs |

## Sources switched off (25 Dec 2026)

To save Claude tokens, these were turned off (not deleted; turn them back on in Admin → Sources): Autosport F1 and Autosport WRC (same company and stories as Motorsport.com), Motorsport.com all rally (overlaps WRC and Dakar feeds), PlanetF1 (mostly gossip, about 10% used), News search RDS GP (the official RDS GP feed covers it), Formula 1 YouTube and DirtFish YouTube (rarely used). 23 sources stay on.

## Languages (Russian added 25 Dec 2026)

- Site: `/hy`, `/en`, `/ru` (`LOCALES` in `src/lib/i18n.ts`); "/" picks the saved choice, then the browser's first of hy/ru/en, then English. The header switch shows ՀԱՅ · EN · РУ.
- Stories: `title_ru` / `summary_ru` columns (migration 0007). Claude writes Russian with every story. A story without Russian shows English on `/ru` until it is filled in.
- Manual stories: the Russian fields in the admin are optional; when empty, Claude translates on save (`translateToRussian`). If that fails, the next news check fills it in. Admin → status action `translate` adds Russian to 15 stories at a time (logged as "🇷🇺 translation").
- Telegram: 🇷🇺 Русский is one of the language buttons; `/start` deep links accept `-ru`; Telegram users with Russian app language start in Russian.
- Browser notifications use the site language the reader subscribed from.
- Calendar events: the Russian name is optional (English shown otherwise).

## Page speed (26 Dec 2026)

- The 3D car `public/model/delta-v2.glb` is 2.2 MB: textures 512 px WebP, meshopt geometry (made with `npx @gltf-transform/cli optimize … --texture-size 512 --simplify false --palette false --join false --flatten false --instance false`; the material-merging steps changed the plate lights). Give a changed model a new file name, because browsers keep `/model/*` for a year (`public/_headers`).
- The home page shows the headline and buttons at once; while the car downloads there is only a small progress bar at the bottom of the hero.
- News list pages: `/[lang]/news?cat=drift&page=2`, 12 stories a page (`NEWS_PER_PAGE` in `src/lib/data.ts`), filtered and counted in the database. The admin story list is 20 a page (`/api/admin/news?page=N`).
- Visitors: Cloudflare Web Analytics (turned on in the Cloudflare dashboard, no cookies). The admin "Visitors" card reads it through Cloudflare's GraphQL API (`src/server/visitors.ts`, `/api/admin/visitors`) using the var `CF_ACCOUNT_ID` and the secret `CF_ANALYTICS_TOKEN` (read-only, "Account Analytics: Read").
