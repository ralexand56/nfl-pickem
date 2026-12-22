-- What happens when a quarter's winning square nobody claimed: "rollover"
-- moves that prize to the next paying period (the final's goes to everyone
-- with squares), "split" shares it among everyone with squares, by squares
-- held. Existing boards get rollover.
ALTER TABLE super_bowl_squares_config
  ADD COLUMN IF NOT EXISTS empty_square_rule text NOT NULL DEFAULT 'rollover';
--> statement-breakpoint
-- Each period's score, cumulative ([Q1, halftime, Q3, final], each
-- {"away": n, "home": n} or null until that period ends), used to pick the
-- winning squares. Filled from live scores for boards tied to a schedule
-- game, unless an admin entered them by hand (scores_manual).
ALTER TABLE super_bowl_squares_config ADD COLUMN IF NOT EXISTS period_scores jsonb;
--> statement-breakpoint
ALTER TABLE super_bowl_squares_config
  ADD COLUMN IF NOT EXISTS scores_manual boolean NOT NULL DEFAULT false;
