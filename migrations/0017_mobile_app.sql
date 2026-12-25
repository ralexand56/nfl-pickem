-- The iOS/Android app (mobile/). Each device that allowed notifications
-- registers its Expo push token here; reminders go to these as well as by
-- email. A token belongs to whoever last signed in on that device.
CREATE TABLE IF NOT EXISTS push_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens (user_id);
--> statement-breakpoint
-- One-time codes that hand a sign-in from the system browser (Google) or
-- Sign in with Apple over to the app's web view. Only a hash of the code is
-- stored, with the hash of the app's secret (PKCE-style) it must be redeemed
-- with. Single use, a couple of minutes long.
CREATE TABLE IF NOT EXISTS mobile_login_codes (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
