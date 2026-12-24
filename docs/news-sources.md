# News sources — drifting, rally, F1

Checked: **24 Dec 2026**. Mark each source with ✅ keep / ❌ drop / ❓ discuss in the **Decision** column as we go through it.

**Automation** = whether the system can read the source on its own:
- 🟢 **Feed** — official RSS/Atom feed, reliable, tested today
- 🟡 **Possible** — works, but through a workaround (search feed, email inbox, public web page)
- 🔴 **Manual only** — no automatic access (Instagram accounts that aren't ours, private channels)

> Rule for every source: we publish **our own short summary in English and Armenian + a link to the original**. We never copy their article text or photos. Videos and posts appear only through official embeds (YouTube, Instagram, X).

---

## 1. Formula 1

| # | Source | Type | Feed / link | Status | Notes | Decision |
|---|---|---|---|---|---|---|
| F1 | Formula1.com (official) | Website | `https://www.formula1.com/en/latest/all.xml` | 🟢 tested, 10 items | Official news; most reliable for confirmed facts | |
| F2 | Autosport — F1 | Website | `https://www.autosport.com/rss/f1/news/` | 🟢 tested, 50 items, updated today | Big volume, fast | |
| F3 | Motorsport.com — F1 | Website | `https://www.motorsport.com/rss/f1/news/` | 🟢 tested, 50 items, updated today | Same company as Autosport, overlaps a lot | |
| F4 | The Race | Website | `https://www.the-race.com/feed/` | 🟢 tested, 15 items | Strong analysis, less volume | |
| F5 | RaceFans | Website | `https://www.racefans.net/feed/` | 🟢 tested, 20 items | Independent, good on facts | |
| F6 | PlanetF1 | Website | `https://www.planetf1.com/feed` | 🟢 tested, 9 items | More gossip/clickbait — maybe skip | |
| F7 | Formula 1 YouTube | Video | `https://www.youtube.com/feeds/videos.xml?channel_id=UCB_qr75-ydFVKSF9Dmo6izg` | 🟢 tested | Official highlights to **embed** in stories | |
| F8 | The Race newsletter | Email | [the-race.com/newsletters](https://www.the-race.com/newsletters/) | 🟡 email inbox | Mon + Fri; mostly duplicates their website feed | |
| F9 | Motor Sport Magazine F1 newsletter | Email | [motorsportmagazine.com/newsletter](https://www.motorsportmagazine.com/newsletter/) | 🟡 email inbox | Weekly; history/features angle | |
| F10 | Business of Speed | Email | via [InboxReads list](https://inboxreads.co/best-f1-newsletters) | 🟡 email inbox | Money/business side of F1 — niche | |
| F11 | Prime Tire | Email | via [InboxReads list](https://inboxreads.co/best-f1-newsletters) | 🟡 email inbox | F1 news digest | |

## 2. Rally

| # | Source | Type | Feed / link | Status | Notes | Decision |
|---|---|---|---|---|---|---|
| R1 | Autosport — WRC | Website | `https://www.autosport.com/rss/wrc/news/` | 🟢 tested, 50 items | | |
| R2 | Motorsport.com — WRC | Website | `https://www.motorsport.com/rss/wrc/news/` | 🟢 tested, 50 items | Overlaps with R1 | |
| R3 | Motorsport.com — all rally | Website | `https://www.motorsport.com/rss/category/rally/news/` | 🟢 listed (not tested yet) | Includes ERC and national rallies, not only WRC | |
| R4 | DirtFish | Website | `https://dirtfish.com/feed/` | 🟢 tested, 5 items | Rally specialists, great quality, low volume | |
| R5 | WRC YouTube (official) | Video | `https://www.youtube.com/feeds/videos.xml?channel_id=UC5G6kTnHXDz0WIBC2VGBOqg` | 🟢 tested | Stage highlights to **embed** | |
| R6 | DirtFish YouTube | Video | `https://www.youtube.com/feeds/videos.xml?channel_id=UCKwIWByGLhE8tuUIjddZt5Q` | 🟢 tested | | |
| R7 | wrc.com (official site) | Website | — | 🔴 no feed found | We cover it through R1/R2 + official YouTube | |
| R8 | eWRC-results | Results site | `ewrc-results.com` | 🔴 blocks automated access (403) | Good for results, but not usable automatically | |

## 3. Drifting  ⚠️ the hardest category

Drifting has **few official feeds** — most news lives on Instagram and YouTube. This is where your insider knowledge matters most.

| # | Source | Type | Feed / link | Status | Notes | Decision |
|---|---|---|---|---|---|---|
| D1 | Formula DRIFT news (official) | Website | `https://news.formulad.com/feed/` | 🟢 tested, 10 items | Official US series; last post 24 Nov, so not daily | |
| D2 | Formula DRIFT YouTube | Video | `https://www.youtube.com/feeds/videos.xml?channel_id=UCLqU1MEK55LYkV3M8W8DbhQ` | 🟢 tested | Battles and highlights to **embed** | |
| D3 | Google News search: "Formula Drift" OR "Drift Masters" OR D1GP | Search feed | `https://news.google.com/rss/search?q=%22Formula+Drift%22+OR+%22Drift+Masters%22+OR+D1GP&hl=en-US&gl=US&ceid=US:en` | 🟡 tested, 100 items | **Best drift coverage we found**; picks up articles from many sites. Links go to the original publisher | |
| D4 | Google News search: key drivers (e.g. "James Deane" drift) | Search feed | `https://news.google.com/rss/search?q=%22James+Deane%22+drift&hl=en-US&gl=US&ceid=US:en` | 🟡 tested, 93 items | We can add one search per driver you care about | |
| D5 | Speedhunters | Website | `https://www.speedhunters.com/feed/` | 🟡 didn't respond today | Big car-culture site with lots of drift; retry later | |
| D6 | Drift Masters (official, Europe) | Website | driftmasters.gp | 🔴 no feed found | Covered via Google News (D3) + Red Bull event pages | |
| D7 | Drift Masters / D1GP YouTube | Video | — | ❓ channel not found by handle | Need the exact channel links — **do you know them?** | |
| D8 | drift.news | Website | [drift.news](https://drift.news) | 🔴 on a break | Paused posting; skip for now | |
| D9 | driftjapan.com | Website | — | 🔴 feed empty | Japanese drift scene; no usable feed | |

### Drift Instagram accounts (for insider news)
These can be read automatically through Instagram's official API (see **section 6**), as long as the account is a business or creator account, which most series, teams and pro drivers are.

| # | Account | Why | Decision |
|---|---|---|---|
| I1 | Formula DRIFT (@formuladrift) | Official US series, 1M+ followers | |
| I2 | Drift Masters (official account) | European series — handle to confirm | |
| I3 | D1GP (official account) | Japanese series — handle to confirm | |
| I4 | James Deane | Your example; Irish champion | |
| I5 | Other top drivers you follow | **Your list** — you know the scene best | |

## 4. Telegram channels

| # | Channel | Status | Notes | Decision |
|---|---|---|---|---|
| T1 | Formula 1 Notifications ([@f1when](https://t.me/s/f1when)) | 🟡 public | Session reminders, not news — but useful idea: we can send "race starts in 1 hour" alerts ourselves | |
| T2 | Drift / rally / Russian-language F1 channels | ❓ none confirmed | Research found no reliable public ones. **Which channels do you and your followers already read?** | |

How it would work: public Telegram channels have a public web preview (`t.me/s/<channel>`) that the system can read. It works, but it's less stable than a real feed, and we'd still only summarise + link.

## 5. Email newsletters

How it would work: we create one inbox (e.g. `news@yourdomain`), subscribe it to newsletters, and the system reads each new email automatically (Cloudflare can do this for free). Newsletters listed above: **F8–F11**. No dedicated rally or drift newsletters were found — DirtFish and Formula DRIFT newsletters are worth checking on their sites.

---

## 6. Instagram and Facebook — what's allowed

**Instagram: yes, officially.** Instagram's API has a feature called *Business Discovery*: from **our own** professional account, we can read the public posts of any other **business or creator** account by its username ([Meta docs](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery), [reference](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery)).
- **How it would work:** every few hours the system checks the accounts on our list (series, teams, drivers), finds new posts, and lets the AI decide whether a post is news. If it is, we publish our own short summary in English and Armenian with the **post embedded**, so the photo or video stays on Instagram.
- **What it can't read:** personal (non-professional) accounts, Stories, and private accounts.
- **What we need:** thecarguyarm as a professional account (business or creator), linked to a Facebook Page, plus a free Meta developer app. You connect it yourself with Meta's own login screen. **Never send your Instagram password to anyone, including me.**
- **Approval:** Meta may require app review and business verification. One 2026 guide says this is needed ([influencers.club](https://influencers.club/blog/instagram-api-alternatives/)). We'll know exactly when we set up the app.

**Facebook Pages: possible, but harder.** Reading public posts from Pages we don't manage needs Meta's *Page Public Content Access* feature, which requires app review and business verification ([Meta docs](https://developers.facebook.com/docs/features-reference/page-public-content-access)). Most drift and rally news appears on Instagram first, so I suggest **skipping Facebook for now**.

**Not allowed:** automated copying ("scraping") of Instagram or Facebook pages. It breaks Meta's terms and can get accounts banned, so we only use the official API and official embeds.

## 7. Race calendar — every international event

Event dates and locations are facts, so we can show them on our own calendar. The system would refresh it automatically (weekly, and daily during the season), flag date changes, and offer:
- a calendar page on the website, filtered by Drifting / Rally / F1 / other series;
- **"Add to my calendar"** subscriptions per category (Google, Apple, Outlook);
- Telegram reminders such as "Race starts in 1 hour" for subscribers.

| # | Source | Covers | How we read it | Status | Notes | Decision |
|---|---|---|---|---|---|---|
| C1 | OpenF1 API | F1 every session (practice, qualifying, sprint, race) | API, no key needed | 🟢 tested, **2027 already listed (25 events)** | [openf1.org/docs](https://openf1.org/docs) | |
| C2 | Jolpica F1 API (successor of Ergast) | F1 races, results, standings since 1950 | API, no key needed | 🟢 works; 2027 not added yet | Good for results and standings pages ([docs](https://docs.fastf1.dev/api_reference/jolpica.html)) | |
| C3 | FIA International Sporting Calendar | All FIA championships: F1, WRC, WEC, ERC, Formula E, F2/F3, rallycross and more | Page read by AI weekly | 🟡 page works | Official source for the FIA series ([page](https://api.fia.com/international-sporting-calendar), [2026 calendars](https://api.fia.com/news/2026-fia-sporting-calendars-approved-world-motor-sport-council)) | |
| C4 | Formula DRIFT schedule | FD Pro, PROSPEC, FD Japan | Page read by AI weekly | 🟡 page works, **2027 dates already there** | [formulad.com/schedule](https://www.formulad.com/schedule) | |
| C5 | Drift Masters calendar | Drift Masters rounds | Page read by AI weekly | 🟡 | Via Red Bull's calendar page ([link](https://www.redbull.com/gb-en/drift-masters-calendar)) | |
| C6 | D1GP calendar | Japanese D1 Grand Prix | Page read by AI weekly | ❓ official page to find | | |
| C7 | WRC official calendar | WRC rounds and stages | Covered by C3 | 🟡 | FIA page also links the WRC event calendar ([link](https://api.fia.com/events/world-rally-championship/season-2025/events-calendar)) | |

**Question: what does "every racing event" include?** Our three categories (drifting, rally, F1) for sure. Should we also add other major series, such as MotoGP, WEC/Le Mans, Formula E, IndyCar, NASCAR, DTM, Dakar, F2/F3 or rallycross? More series means a bigger calendar, but no extra work for you.

> Armenian sources (FAA, STR) are left out for now because they aren't updated regularly. We can add local sources later.

## Questions for our review
1. **F1:** keep all 5 feeds (F1–F5) or drop overlaps (e.g. only one of Autosport / Motorsport.com)? PlanetF1 yes or no?
2. **Drift:** which drivers should get their own Google News search (D4)?
3. **Drift:** exact YouTube / Instagram links for Drift Masters and D1GP?
4. **Telegram:** which channels do you already follow?
5. **Newsletters:** worth the extra inbox setup, or are the website feeds enough?
6. **Instagram:** is thecarguyarm a business or creator account, and is it linked to a Facebook Page?
7. **Calendar:** which series besides drifting, rally and F1?

## Research links
- Feed directories: [Feedspot – Formula One RSS](https://rss.feedspot.com/formula_one_rss_feeds), [Feedspot – WRC RSS](https://rss.feedspot.com/wrc_rss_feeds/)
- Newsletters: [InboxReads – motorsport](https://inboxreads.co/best-motorsport-newsletters), [InboxReads – F1](https://inboxreads.co/best-f1-newsletters), [The Race newsletters](https://www.the-race.com/newsletters/), [Motor Sport Magazine newsletter](https://www.motorsportmagazine.com/newsletter/)
- Drift: [Formula DRIFT news](https://news.formulad.com/), [Formula DRIFT 1M Instagram fans](https://news.formulad.com/?p=31951), [Drift Masters (Wikipedia)](https://en.wikipedia.org/wiki/Drift_Masters), [Red Bull – Drift Masters calendar](https://www.redbull.com/gb-en/drift-masters-calendar), [drift.news](https://drift.news)
- Instagram/Facebook: [Business Discovery (Meta)](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery), [Business Discovery reference](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery), [Instagram API changelog](https://developers.secure.facebook.com/documentation/instagram-platform/changelog), [Page Public Content Access](https://developers.facebook.com/docs/features-reference/page-public-content-access), [Instagram API alternatives (influencers.club)](https://influencers.club/blog/instagram-api-alternatives/)
- Calendar: [OpenF1 docs](https://openf1.org/docs), [Jolpica via FastF1](https://docs.fastf1.dev/api_reference/jolpica.html), [FIA International Sporting Calendar](https://api.fia.com/international-sporting-calendar), [2026 FIA calendars](https://api.fia.com/news/2026-fia-sporting-calendars-approved-world-motor-sport-council), [Formula DRIFT schedule](https://www.formulad.com/schedule), [motorsport-calendar (PyPI)](https://pypi.org/project/motorsport-calendar/)
- Telegram: [Formula 1 Notifications](https://t.me/s/f1when/978)
