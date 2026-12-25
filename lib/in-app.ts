// The iOS/Android app (mobile/) shows this site in a web view and appends
// "PickemClubApp/<version> (ios|android)" to the user agent. Pages use that
// to swap web-only bits for app ones: sign-in goes through the app, billing
// stays on the website, and the app draws its own tab bar.
import "server-only";
import { headers } from "next/headers";

export const APP_UA_MARKER = "PickemClubApp/";

export type AppPlatform = "ios" | "android";

export function appPlatformFromUserAgent(ua: string | null | undefined): AppPlatform | null {
  if (!ua?.includes(APP_UA_MARKER)) return null;
  return /\(ios\)/i.test(ua) ? "ios" : "android";
}

// null on the website.
export async function getAppPlatform(): Promise<AppPlatform | null> {
  return appPlatformFromUserAgent((await headers()).get("user-agent"));
}

export async function isInApp() {
  return (await getAppPlatform()) !== null;
}
