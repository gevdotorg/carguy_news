-- Possible duplicates held for review (temporary, see docs/SYSTEM.md → "Duplicate review").
-- review: JSON { confidence, of, reason, decision?, decided_at? }; status 'review' = waiting, 'rejected' = confirmed duplicate.
ALTER TABLE news ADD COLUMN review TEXT;
