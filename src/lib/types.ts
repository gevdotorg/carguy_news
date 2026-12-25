// Shared data shapes (used by the site, the admin page and the news job).
export type Category = 'drift' | 'rally' | 'f1' | 'wec' | 'armenia';
export type NewsCategory = Exclude<Category, 'armenia'>;
export const NEWS_CATS: NewsCategory[] = ['drift', 'rally', 'f1', 'wec'];
/** Russian may be missing on older items; readers then see English. */
export type Localized = { en: string; hy: string; ru?: string };

export type NewsItem = {
  id: string;
  category: Category;
  insider?: boolean;
  sample?: boolean;
  hidden?: boolean;
  /** 1–5 from the editor; 5 = breaking news */
  importance?: number;
  /** Possible duplicate held for review (temporary) */
  review?: DuplicateReview;
  date: string;
  title: Localized;
  summary: Localized;
  source?: { name: string; url: string } | null;
  media?: { type: 'artwork' | 'youtube' | 'instagram'; id?: string; url?: string };
};

export type Session = { name: string; start: string; end?: string; cancelled?: boolean };
export type CalendarEvent = {
  id: string;
  category: Category;
  series?: string;
  region?: string;
  name: string | Partial<Localized>;
  venue?: string | Partial<Localized>;
  location?: string | Partial<Localized>;
  start: string;
  end?: string;
  cancelled?: boolean;
  leagues?: string[];
  sessions?: Session[];
  note?: string | Partial<Localized>;
  link?: string;
  source?: string;
};

export type DuplicateReview = { confidence: 'low' | 'medium' | 'high'; of: string; reason: string; decision?: 'published' | 'rejected'; decided_at?: string };
