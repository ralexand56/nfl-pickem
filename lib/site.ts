// Canonical public address, used for SEO metadata, the sitemap and
// structured data. Override per environment with NEXT_PUBLIC_SITE_URL.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://thepickemclub.com"
).replace(/\/$/, "");

export const SITE_NAME = "The Pick’em Club";
export const SITE_TAGLINE = "NFL Pick’em for Family & Friends";
export const SITE_DESCRIPTION =
  "Run a private NFL pick’em with your family and friends: pick every NFL game, automatic scoring, a live leaderboard and Super Bowl squares. $10 per NFL season.";

// The iPhone app's App Store listing.
export const APP_STORE_ID = "6852855942";
export const APP_STORE_URL = `https://apps.apple.com/us/app/pickem-club/id${APP_STORE_ID}`;
