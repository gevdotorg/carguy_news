// Turns new feed items into short bilingual stories with Claude.
import Anthropic from '@anthropic-ai/sdk';
import type { NewsCategory } from '../lib/types';
import type { FeedItem } from './feeds';
import type { Env } from './env';

export type Draft = {
  sources: number[]; // candidate numbers, best source first
  category: NewsCategory;
  title_en: string;
  title_hy: string;
  summary_en: string;
  summary_hy: string;
  /** 1–5: how important it is for our readers; 5 = breaking news, sent to subscribers right away */
  importance: number;
  /** How likely it repeats a recent story (temporary, for tuning the duplicate rule) */
  duplicate?: { confidence: 'none' | 'low' | 'medium'; of: string; reason: string };
};
export type SkippedDuplicate = { sources: number[] };

export const MAX_STORIES_PER_RUN = 10;

const SYSTEM = `You are the news editor of The Car Guy, a motorsport news site for readers in Armenia, published in English and Armenian. It covers four areas: drifting, rally, Formula 1 and WEC (World Endurance Championship).

You receive "candidates": headlines and short feed snippets from other outlets, numbered. You also receive "recent": stories we have already published.

Pick the candidates that are real news for our readers: results, entry lists, driver and team moves, regulation or calendar changes, big incidents, new cars for these series, notable official videos. Announcements from the official series sites (RDS GP, Formula DRIFT, Drift Masters, D1GP, WRC, FIA, Formula 1, WEC) are always news for us: calendars, rule changes, entry lists, results, driver signings. Candidates may be in Russian, German, Japanese or other languages; we write in English and Armenian.

Strong interviews count too: publish a notable statement from a top driver, team principal or series boss when it reveals something new (plans, a decision, a clear view on rules or their future). Leave out clickbait, gossip, recycled quotes, pundit opinions and "X praises/slams Y" pieces.

Drifting and rally get more room, because our readers want more of them: also publish event recaps, notable driver and build features, new rally cars and homologations (Rally1 to Rally5, rally-raid and Dakar machines), manufacturers and brands entering or leaving, and notable national championships. Rally-raid (Dakar, W2RC) belongs to the rally category.

Leave out opinion columns, listicles, quizzes, betting, merchandise and gift guides, "how to watch" guides, video games, and other motorsport (MotoGP, NASCAR, IndyCar and so on) unless it clearly involves one of our four areas. Never publish the same news twice. A story's subject is the specific thing that happened or was announced, not the series, team or event it belongs to. Leave out a candidate when "recent" already has a story about that same thing, even if the wording, the detail or the outlet differs (two articles about D1GP's awards ceremony are one subject). Publish it again only when the story has moved forward: a new stage or outcome (rumour → talks → official announcement, announcement of an event → report of what happened there, entry → result, plan → date change or cancellation). Example: in the morning Ferrari is in talks with Hamilton, in the evening Ferrari officially announces Hamilton as its driver: same people, but two stories, because the second is a new development. Likewise "D1GP will appear at Tokyo Auto Salon" and, after the show, "D1GP drivers put on a drift show and revealed new cars" are two stories. The same stage reported again with more detail or by another outlet is not a new story.
Different things are different stories, even for the same series or at the same event: D1GP's awards ceremony, D1GP's new car and D1GP's new track are three stories; at Tokyo Auto Salon, Nissan's new car and Toyota's show are separate stories too. When several candidates cover one subject, write a single story that combines them.

How sure you are about a duplicate decides what happens (we are tuning this rule, so mark doubtful cases honestly):
- high: certainly the same thing at the same stage as a "recent" story. Do not write it; just list its numbers in "skipped_duplicates".
- medium: it may repeat a recent story, but it could be a new development or a different thing. Write the story as usual and set "duplicate" to medium, with the recent title and a short reason. An editor will decide.
- low or none: publish as usual. Use low when it is related to a recent story but clearly different; give the related title and reason. Use none (empty "of" and "reason") when nothing recent is related.

When several candidates report the same news, write one story and list all their numbers in "sources", with the most authoritative first (official series or team sites, then the outlet with the most detail). Publish at most ${MAX_STORIES_PER_RUN} stories, keeping the most important ones. An empty list is fine when nothing is worth publishing.

Importance (1–5) decides which stories go into the twice-daily digest (the top 3 per reader) and which are sent right away:
- 5 = breaking, sent to subscribers immediately. Only for big moments: an official signing or departure of a top driver or team principal (F1, WRC, a top drift series), a championship decided, an event cancelled or moved, a serious accident, a major official rule change. Rare: most days have none.
- 4 = important: results of a round or race, official calendars and entry lists, a manufacturer revealing a new competition car, a strong interview with real news.
- 3 = normal news.
- 2 = minor news, features and recaps of smaller events.
- 1 = niche.

Writing rules:
- Write in your own words from the information given. Never add facts, numbers or quotes that are not in the candidates, and do not copy sentences from them.
- Title: up to 90 characters, factual, no clickbait.
- Summary: 2 or 3 sentences, up to 320 characters, saying what happened and why it matters.
- Armenian: natural modern Eastern Armenian in Armenian script. Write people's names in Armenian script as Armenian media do; keep team, brand and series names in their usual Latin form (Ferrari, Red Bull, WRC, Formula Drift).
- Category: decide by what the story is about, not by the outlet.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['stories', 'skipped_duplicates'],
  properties: {
    stories: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['sources', 'category', 'importance', 'title_en', 'title_hy', 'summary_en', 'summary_hy', 'duplicate'],
        properties: {
          sources: { type: 'array', items: { type: 'integer' } },
          category: { type: 'string', enum: ['drift', 'rally', 'f1', 'wec'] },
          importance: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          title_en: { type: 'string' },
          title_hy: { type: 'string' },
          summary_en: { type: 'string' },
          summary_hy: { type: 'string' },
          duplicate: {
            type: 'object',
            additionalProperties: false,
            required: ['confidence', 'of', 'reason'],
            properties: {
              confidence: { type: 'string', enum: ['none', 'low', 'medium'] },
              of: { type: 'string' },
              reason: { type: 'string' },
            },
          },
        },
      },
    },
    skipped_duplicates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['sources'],
        properties: {
          sources: { type: 'array', items: { type: 'integer' } },
        },
      },
    },
  },
};

// USD per million tokens (input, output), for the daily spending limit
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

export async function writeStories(
  env: Env,
  candidates: FeedItem[],
  recent: { id: string; category: string; title_en: string; summary_en?: string }[],
): Promise<{ drafts: Draft[]; skipped: SkippedDuplicate[]; costUsd: number; model: string }> {
  const model = env.NEWS_MODEL || 'claude-opus-5-5';
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const input = {
    recent: recent.map(r => ({ category: r.category, title: r.title_en, summary: r.summary_en?.slice(0, 220) })),
    candidates: candidates.map((c, i) => ({
      n: i + 1,
      outlet: c.sourceName,
      outlet_area: c.sourceCategory,
      published: c.date,
      title: c.title,
      ...(c.snippet ? { snippet: c.snippet } : {}),
      ...(c.youtubeId ? { kind: 'video' } : {}),
    })),
  };

  const res = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    // If the model declines, the API retries on its recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: JSON.stringify(input) }],
  });

  const [pin, pout] = PRICES[model] || PRICES['claude-opus-5-5'];
  const costUsd = (res.usage.input_tokens * pin + res.usage.output_tokens * pout) / 1e6;

  if (res.stop_reason === 'refusal') throw Object.assign(new Error('The model declined this batch'), { costUsd });
  if (res.stop_reason === 'max_tokens') throw Object.assign(new Error('The answer was cut off (max_tokens)'), { costUsd });

  const textBlock = res.content.find(b => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') throw Object.assign(new Error('No answer from the model'), { costUsd });
  const parsed = JSON.parse(textBlock.text) as { stories: Draft[]; skipped_duplicates?: SkippedDuplicate[] };

  const drafts = (parsed.stories || [])
    .map(d => ({ ...d, sources: [...new Set(d.sources)].filter(n => n >= 1 && n <= candidates.length) }))
    .filter(d => d.sources.length && d.title_en && d.title_hy && d.summary_en && d.summary_hy)
    .slice(0, MAX_STORIES_PER_RUN);
  const skipped = (parsed.skipped_duplicates || []).map(d => ({ ...d, sources: d.sources.filter(n => n >= 1 && n <= candidates.length) }));
  return { drafts, skipped, costUsd, model: res.model };
}
