-- "Week N results are in" phone notifications: one claim row per member per
-- week so overlapping scheduler runs can't double-send, and a per-member,
-- per-group opt-out set on the account page.
ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS week_results_off boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS week_result_sends (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season integer NOT NULL,
  week integer NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id, season, week)
);
