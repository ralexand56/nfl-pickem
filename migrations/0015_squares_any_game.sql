-- Squares boards for any game, not just the Super Bowl. A board can be tied
-- to a game on the schedule (nfl_game_id), has a display name, can lock
-- itself at that game's kickoff, and has its own payout split: four
-- percentages for Q1, halftime, Q3 and final that add up to 100. Existing
-- boards keep manual locking and the old 20/20/20/40 split (NULL = default).
ALTER TABLE super_bowl_squares_config ADD COLUMN IF NOT EXISTS name text;
--> statement-breakpoint
ALTER TABLE super_bowl_squares_config ADD COLUMN IF NOT EXISTS nfl_game_id varchar(64);
--> statement-breakpoint
ALTER TABLE super_bowl_squares_config
  ADD COLUMN IF NOT EXISTS lock_at_kickoff boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE super_bowl_squares_config ADD COLUMN IF NOT EXISTS payout_split jsonb;
