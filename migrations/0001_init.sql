-- News stories written by the pipeline (or by hand)
CREATE TABLE news (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  insider INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  title_en TEXT NOT NULL, title_hy TEXT NOT NULL,
  summary_en TEXT NOT NULL, summary_hy TEXT NOT NULL,
  source_name TEXT, source_url TEXT,
  media TEXT,                               -- JSON: {"type":"youtube","id":"..."}
  status TEXT NOT NULL DEFAULT 'published', -- published | hidden
  created_at TEXT NOT NULL,
  notified INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX news_by_date ON news (status, date DESC);

-- Every feed item the pipeline has already looked at, so nothing is processed twice
CREATE TABLE seen (
  url TEXT PRIMARY KEY,
  source_id TEXT,
  title TEXT,
  story_id TEXT,
  seen_at TEXT NOT NULL
);
CREATE INDEX seen_by_time ON seen (seen_at);

-- News sources (edited in the admin page)
CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL                        -- JSON: name, type, address, category, lang, active, note
);
CREATE TABLE source_status (
  id TEXT PRIMARY KEY,
  checked_at TEXT, ok INTEGER, items INTEGER, error TEXT
);

-- Armenian events (edited in the admin page)
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  start TEXT NOT NULL,
  data TEXT NOT NULL
);

-- Subscribers
CREATE TABLE tg_subs (
  chat_id INTEGER PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'hy',
  cats TEXT NOT NULL DEFAULT '[]',          -- JSON list of categories
  created_at TEXT NOT NULL
);
CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'hy',
  cats TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

-- Log of news checks
CREATE TABLE runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  trigger TEXT,
  fetched INTEGER DEFAULT 0,
  candidates INTEGER DEFAULT 0,
  published INTEGER DEFAULT 0,
  cost_usd REAL DEFAULT 0,
  log TEXT
);

-- Simple settings, e.g. paused = 1
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
