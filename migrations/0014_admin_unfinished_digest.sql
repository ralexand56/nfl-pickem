-- Group admins get one email about an hour before a week's picks first
-- lock, listing members who started their picks but haven't finished. On by
-- default; each admin can turn it off for themselves. One claim row per admin
-- per lock so overlapping scheduler runs can't double-send.
ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS unfinished_digest_off boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS admin_digest_sends (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lock_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id, lock_at)
);
