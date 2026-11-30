-- Picks that didn't save: turned down or failed on the server, or never
-- answered (reported later by the member's browser). Lets admins check a
-- "my pick didn't go through" claim after the fact.
CREATE TABLE IF NOT EXISTS pick_save_failures (
  id serial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id varchar(64) NOT NULL,
  season integer NOT NULL,
  week integer NOT NULL,
  pick text NOT NULL,
  source text NOT NULL,
  reason text NOT NULL,
  failed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pick_save_failures_group_week_idx
  ON pick_save_failures (group_id, season, week);
