-- An admin-written note shown under a squares board's title (e.g. how to pay
-- for squares, or house rules). Null = no note.
ALTER TABLE super_bowl_squares_config ADD COLUMN IF NOT EXISTS note text;
