-- A short code admins can read out ("join with code K7QMXP") as well as the
-- invite link. Made the first time an admin opens the admin page; reset with
-- the invite link.
ALTER TABLE groups ADD COLUMN IF NOT EXISTS join_code text UNIQUE;
--> statement-breakpoint
-- Wrong codes entered, so guessing codes gets cut off (lib/join-code.ts).
CREATE TABLE IF NOT EXISTS join_code_attempts (
  id serial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS join_code_attempts_user_idx ON join_code_attempts (user_id, attempted_at);
