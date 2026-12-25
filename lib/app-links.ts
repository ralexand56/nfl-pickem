// Links that open in the phone app (mobile/) when it's installed: group
// pages, invites, and email sign-in links (so the sign-in happens in the
// app). Mirrored by mobile/app.json (ios.associatedDomains and
// android.intentFilters); the sign-in handoff under /mobile and /api/mobile
// must stay in the browser.
export const APP_LINK_PATHS = ["/app", "/g/", "/join/", "/api/auth/callback/email"];

export const IOS_BUNDLE_ID = process.env.APPLE_BUNDLE_IDS?.split(",")[0]?.trim() || "com.thepickemclub.app";
export const ANDROID_PACKAGE = process.env.ANDROID_PACKAGE || "com.thepickemclub.app";
