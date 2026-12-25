"use client";
// The browser side of the phone app (mobile/). Inside the app's web view,
// window.ReactNativeWebView carries messages to the app; on the website
// these are no-ops. Message types are mirrored in mobile/src/bridge.ts.
import { useSyncExternalStore } from "react";

const APP_UA_MARKER = "PickemClubApp/";

export type AppPlatform = "ios" | "android";

export type ToApp =
  // Sign in natively: Google opens the system browser, Apple uses the
  // system sheet. The app comes back to `next` once signed in.
  | { type: "signin"; provider: "google" | "apple"; next: string }
  // Sent on every page load. When signed in, the app answers by saving its
  // push token in localStorage (PUSH_TOKEN_KEY) and registering it with
  // /api/mobile/push-token from this page, so the request carries the
  // session cookie.
  | { type: "ready"; signedIn: boolean }
  // Feeds the app's tab bar. `tabs` is empty outside a group.
  | { type: "tabs"; tabs: AppTab[] };

export type AppTab = {
  key: "weeks" | "picks" | "leaderboard" | "squares" | "admin";
  label: string;
  href: string;
};

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

export function appPlatform(): AppPlatform | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (!ua.includes(APP_UA_MARKER)) return null;
  return /\(ios\)/i.test(ua) ? "ios" : "android";
}

export function postToApp(message: ToApp) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

const noSubscribe = () => () => {};

// null on the website and while server rendering.
export function useAppPlatform(): AppPlatform | null {
  return useSyncExternalStore(noSubscribe, appPlatform, () => null);
}

export const PUSH_TOKEN_KEY = "pickem:push-token";

// Signing out in the app: stop this device's notifications first, while the
// session that registered the token still exists.
export async function forgetPushToken() {
  let token: string | null = null;
  try {
    token = localStorage.getItem(PUSH_TOKEN_KEY);
  } catch {}
  if (!token) return;
  try {
    await fetch("/api/mobile/push-token", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch {}
  try {
    localStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {}
}
