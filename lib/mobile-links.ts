// Shared by the sign-in handoff routes (app/api/mobile/*).

// The app's URL scheme (mobile/app.json "scheme"). The system browser hands
// sign-ins back to the app at APP_SCHEME://auth.
export const APP_SCHEME = "pickemclub";
export const APP_AUTH_RETURN = `${APP_SCHEME}://auth`;

// Holds the app's challenge in the system browser between /api/mobile/start
// and /api/mobile/handoff.
export const CHALLENGE_COOKIE = "pickem-mobile-challenge";

// Where to land after signing in: a path on this site, never another site.
export function safeNext(next: string | null | undefined, fallback = "/app") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next.slice(0, 500);
}
