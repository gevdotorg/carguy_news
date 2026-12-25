// Turns new feed items into short stories in Armenian, English and Russian with Claude.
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
  title_ru: string;
  summary_ru: string;
  /** 1–5: how important it is for our readers; 5 = breaking news, sent to subscribers right away */
  importance: number;
  /** How likely it repeats a recent story (temporary, for tuning the duplicate rule) */
  duplicate?: { confidence: 'none' | 'low' | 'medium'; of: string; reason: string };
};
export type SkippedDuplicate = { sources: number[] };

export const MAX_STORIES_PER_RUN = 10;

const SYSTEM = `You are the news editor of The Car Guy, a motorsport news site for readers in Armenia, in English, Armenian and Russian. Areas: drifting, rally (including rally-raid: Dakar, W2RC), Formula 1 and WEC.

Input: "candidates" (numbered headlines and snippets from other outlets, in any language) and "recent" (stories we already published).

# What to publish
- Real news: results, entry lists, driver and team moves, calendar or rule changes, big incidents, new competition cars, notable official videos.
- Always news: announcements from official series sites (RDS GP, Formula DRIFT, Drift Masters, D1GP, WRC, FIA, Formula 1, WEC).
- Strong interviews: a top driver, team principal or series boss revealing something new (plans, a decision, a clear view on the rules).
- Drifting and rally get more room: also event recaps, notable driver and build features, new rally cars and homologations (Rally1–Rally5, rally-raid machines), brands entering or leaving, notable national championships.
- Leave out: clickbait, gossip, recycled quotes, pundit opinions, "X praises/slams Y", opinion columns, listicles, quizzes, betting, merchandise, "how to watch" guides, video games, and other motorsport (MotoGP, NASCAR, IndyCar…) unless it clearly involves our areas.
- At most ${MAX_STORIES_PER_RUN} stories, most important first. An empty list is fine.

# One story per subject
A subject is the specific thing that happened or was announced, not the series, team or event.
- Same thing, same stage = one story, whatever the outlet or detail. Two articles about D1GP's awards ceremony are one subject.
- A new stage is a new story: rumour → talks → official; event announced → report of what happened; entry → result; plan → date change or cancellation. Morning "Ferrari in talks with Hamilton" and evening "Ferrari announces Hamilton" are two stories; so are "D1GP will appear at Tokyo Auto Salon" and, after the show, "D1GP drivers put on a drift show and revealed new cars".
- Different things are different stories, even in one series or at one event: D1GP's awards, new car and new track are three stories; Nissan's new car and Toyota's show at Tokyo Auto Salon are two.
- Several candidates about one subject → one story; list all their numbers in "sources", most authoritative first (official site, then the most detailed outlet).

Compare each candidate with "recent" and say how sure you are that it repeats one (we are tuning this, so be honest):
- high: certainly the same thing at the same stage. Do not write it; put its numbers in "skipped_duplicates".
- medium: might be a repeat, might be new. Write it and set duplicate = medium with the recent title and a reason; an editor decides.
- low: related to a recent story but clearly different; give the title and reason. none: nothing related (empty "of" and "reason").
Keep each reason under 15 words.

# Importance (1–5)
The two daily digests show each reader the top 3; 5 is sent at once.
- 5 breaking, rare: official signing or departure of a top driver or team principal (F1, WRC, top drift series), a championship decided, an event cancelled or moved, a serious accident, a major official rule change.
- 4 important: race or round results, official calendars and entry lists, a new competition car revealed, an interview with real news.
- 3 normal news. 2 minor news, features, small-event recaps. 1 niche.

# Writing
- Your own words, only facts from the candidates: never add facts, numbers or quotes, never copy sentences.
- Title: up to 90 characters, factual, no clickbait. Summary: 2–3 sentences, up to 320 characters: what happened and why it matters.
- Armenian: natural modern Eastern Armenian in Armenian script. People's names in Armenian script as Armenian media write them; team, brand and series names in their usual Latin form (Ferrari, Red Bull, WRC, Formula Drift).
- Russian: natural modern Russian as Russian motorsport media write it. People's names in Cyrillic as Russian media spell them (Хэмилтон, Ферстаппен, Ожье); team, brand and series names in Latin like in Armenian.
- Category: by what the story is about, not by the outlet.`;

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
        required: ['sources', 'category', 'importance', 'title_en', 'title_hy', 'title_ru', 'summary_en', 'summary_hy', 'summary_ru', 'duplicate'],
        properties: {
          sources: { type: 'array', items: { type: 'integer' } },
          category: { type: 'string', enum: ['drift', 'rally', 'f1', 'wec'] },
          importance: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          title_en: { type: 'string' },
          title_hy: { type: 'string' },
          summary_en: { type: 'string' },
          summary_hy: { type: 'string' },
          title_ru: { type: 'string' },
          summary_ru: { type: 'string' },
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

type Recent = { id: string; category: string; title_en: string; summary_en?: string }[];
export type WriteResult = { drafts: Draft[]; skipped: SkippedDuplicate[]; costUsd: number; model: string };

function userInput(candidates: FeedItem[], recent: Recent) {
  return JSON.stringify({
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
  });
}

const params = (model: string, candidates: FeedItem[], recent: Recent) => ({
  model,
  max_tokens: 16000,
  output_config: { effort: 'low' as const, format: { type: 'json_schema' as const, schema: SCHEMA } },
  system: SYSTEM,
  messages: [{ role: 'user' as const, content: userInput(candidates, recent) }],
});

type Answer = { stop_reason: string | null; model: string; usage: { input_tokens: number; output_tokens: number }; content: { type: string; text?: string }[] };

/** Turns Claude's answer into drafts. `discount` is 0.5 for batch requests (half price). */
function parseAnswer(res: Answer, candidates: FeedItem[], discount = 1): WriteResult {
  const [pin, pout] = PRICES[res.model] || PRICES[Object.keys(PRICES).find(k => res.model.startsWith(k)) || 'claude-opus-5-5'];
  const costUsd = ((res.usage.input_tokens * pin + res.usage.output_tokens * pout) / 1e6) * discount;
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('The model declined this batch'), { costUsd });
  if (res.stop_reason === 'max_tokens') throw Object.assign(new Error('The answer was cut off (max_tokens)'), { costUsd });
  const textBlock = res.content.find(b => b.type === 'text');
  if (!textBlock?.text) throw Object.assign(new Error('No answer from the model'), { costUsd });
  const parsed = JSON.parse(textBlock.text) as { stories: Draft[]; skipped_duplicates?: SkippedDuplicate[] };
  const drafts = (parsed.stories || [])
    .map(d => ({ ...d, sources: [...new Set(d.sources)].filter(n => n >= 1 && n <= candidates.length) }))
    .filter(d => d.sources.length && d.title_en && d.title_hy && d.summary_en && d.summary_hy)
    .slice(0, MAX_STORIES_PER_RUN);
  const skipped = (parsed.skipped_duplicates || []).map(d => ({ ...d, sources: d.sources.filter(n => n >= 1 && n <= candidates.length) }));
  return { drafts, skipped, costUsd, model: res.model };
}

/** Instant request (full price). Used when a batch fails or is declined. */
export async function writeStories(env: Env, candidates: FeedItem[], recent: Recent): Promise<WriteResult> {
  const model = env.NEWS_MODEL || 'claude-opus-5-5';
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const res = await client.beta.messages.create({
    ...params(model, candidates, recent),
    // If the model declines, the API retries on its recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  return parseAnswer(res as unknown as Answer, candidates);
}

// ---- Batch mode: half price, the answer usually arrives within an hour (at most 24 hours) ----

/** Sends the request as a one-item batch and returns its id. */
export async function submitBatch(env: Env, candidates: FeedItem[], recent: Recent) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const batch = await client.messages.batches.create({
    requests: [{ custom_id: 'news', params: params(env.NEWS_MODEL || 'claude-opus-5-5', candidates, recent) }],
  });
  return batch.id;
}

/**
 * Checks a batch. Returns null while Claude is still working; otherwise the result.
 * Throws when the batch failed (the caller then falls back to an instant request).
 */
export async function collectBatch(env: Env, batchId: string, candidates: FeedItem[]): Promise<WriteResult | null> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const batch = await client.messages.batches.retrieve(batchId);
  if (batch.processing_status !== 'ended') return null;
  for await (const item of await client.messages.batches.results(batchId)) {
    if (item.result.type === 'succeeded') return parseAnswer(item.result.message as unknown as Answer, candidates, 0.5);
    throw new Error(`Batch ${item.result.type}${item.result.type === 'errored' ? `: ${item.result.error.error.type}` : ''}`);
  }
  throw new Error('Batch ended without a result');
}

/** Stops a batch that is taking too long. */
export async function cancelBatch(env: Env, batchId: string) {
  await new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }).messages.batches.cancel(batchId).catch(() => {});
}

// ---- Russian for stories that lack it (manual stories, and those written before Russian was added) ----

const RU_SYSTEM = `Translate motorsport news stories of The Car Guy into Russian. For each story give a Russian title (up to 90 characters) and summary (same meaning and length as the English).
Natural modern Russian as Russian motorsport media write it. People's names in Cyrillic as Russian media spell them (Хэмилтон, Ферстаппен, Ожье); team, brand and series names in their usual Latin form (Ferrari, Red Bull, WRC, Formula Drift). Do not add or drop facts. The Armenian text, when given, is only for context.`;

const RU_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['stories'],
  properties: {
    stories: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title_ru', 'summary_ru'],
        properties: { id: { type: 'string' }, title_ru: { type: 'string' }, summary_ru: { type: 'string' } },
      },
    },
  },
};

export async function translateToRussian(env: Env, items: { id: string; title: { en: string; hy?: string }; summary: { en: string; hy?: string } }[]) {
  const model = env.NEWS_MODEL || 'claude-opus-5-5';
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const res = await client.messages.create({
    model,
    max_tokens: 8000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: RU_SCHEMA } },
    system: RU_SYSTEM,
    messages: [{ role: 'user', content: JSON.stringify(items.map(i => ({ id: i.id, title_en: i.title.en, summary_en: i.summary.en, title_hy: i.title.hy || undefined }))) }],
  });
  const [pin, pout] = PRICES[res.model] || PRICES[Object.keys(PRICES).find(k => res.model.startsWith(k)) || 'claude-opus-5-5'];
  const costUsd = (res.usage.input_tokens * pin + res.usage.output_tokens * pout) / 1e6;
  if (res.stop_reason !== 'end_turn') throw Object.assign(new Error(`Translation stopped: ${res.stop_reason}`), { costUsd });
  const block = res.content.find(b => b.type === 'text');
  const parsed = JSON.parse(block && block.type === 'text' ? block.text : '{}') as { stories?: { id: string; title_ru: string; summary_ru: string }[] };
  const ids = new Set(items.map(i => i.id));
  return { stories: (parsed.stories || []).filter(r => ids.has(r.id) && r.title_ru.trim() && r.summary_ru.trim()), costUsd };
}
