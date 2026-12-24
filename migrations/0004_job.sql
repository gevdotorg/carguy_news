-- The news job runs in steps, each in its own worker run (the free plan allows 50 requests per run).
-- "job" holds the one job in progress; "pending_items" the feed items collected for it.
CREATE TABLE job (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL,
  lock_until TEXT
);
CREATE TABLE pending_items (
  url TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
