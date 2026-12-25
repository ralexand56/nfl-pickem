// Messages the site posts to the app (window.ReactNativeWebView.postMessage).
// Mirrors ToApp in the site's lib/app-bridge.ts.
export type AppTab = {
  key: "weeks" | "picks" | "leaderboard" | "squares" | "admin";
  label: string;
  href: string;
};

export type FromSite =
  | { type: "signin"; provider: "google" | "apple"; next: string }
  | { type: "ready"; signedIn: boolean }
  | { type: "tabs"; tabs: AppTab[] };

// Same key as PUSH_TOKEN_KEY in the site's lib/app-bridge.ts.
export const PUSH_TOKEN_KEY = "pickem:push-token";

export function parseMessage(raw: string): FromSite | null {
  try {
    const m = JSON.parse(raw);
    if (m && typeof m.type === "string") return m as FromSite;
  } catch {}
  return null;
}
