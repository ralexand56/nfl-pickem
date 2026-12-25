// The site the app shows. Point at a local dev server with
// EXPO_PUBLIC_SITE_URL=http://<your-mac-ip>:3000 npx expo start
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? "https://thepickemclub.com").replace(/\/$/, "");
export const SITE_HOST = new URL(SITE_URL).host;

// Must match "scheme" in app.json and APP_SCHEME in the site's lib/mobile-links.ts.
export const AUTH_RETURN = "pickemclub://auth";

// Hosts that count as the site (www is redirected by the site itself).
export function isSiteUrl(url: string) {
  try {
    const u = new URL(url);
    return u.host === SITE_HOST || u.host === `www.${SITE_HOST}`;
  } catch {
    return false;
  }
}
