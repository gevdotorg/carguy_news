-- How important a story is (1–5, from Claude; 5 = breaking news sent immediately). Used to pick the top stories of each digest.
ALTER TABLE news ADD COLUMN importance INTEGER NOT NULL DEFAULT 3;
