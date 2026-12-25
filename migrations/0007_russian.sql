-- Russian as a third language (title and summary; empty for stories not yet translated)
ALTER TABLE news ADD COLUMN title_ru TEXT;
ALTER TABLE news ADD COLUMN summary_ru TEXT;
