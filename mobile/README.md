# The Pick'em Club phone app

An Expo app that shows thepickemclub.com in a web view, adding a native tab
bar, Sign in with Apple / Google, push notifications for pick reminders, and
universal links (invites, group pages and email sign-in links open in the app).

## How it fits together

- The app appends `PickemClubApp/<version> (ios|android)` to the web view's
  user agent. The site (`lib/in-app.ts`, `lib/app-bridge.ts`) then hides the
  footer and its own page links, hides buying (store rules), routes Google and
  Apple sign-in through the app, and posts the tab bar to the app.
- Sign-in: Google runs in the system browser (`/api/mobile/start` →
  NextAuth → `/api/mobile/handoff` → `pickemclub://auth?code=…`); Apple runs
  in the system sheet (`/api/mobile/apple`). Both end in the web view at
  `/api/mobile/redeem`, PKCE-style (see `lib/mobile-auth.ts`).
- Push: once signed in, the app asks for permission and registers its Expo
  push token from inside the page (`/api/mobile/push-token`). Reminder emails
  (automatic, the admin's Remind button, and the admin "who hasn't finished"
  alert) also go out as pushes (`lib/push.ts`). Tapping one opens the week.

## Run it

```sh
cd mobile
npm install
# against production
npx expo start
# or against a local site (npm run dev in the repo root)
EXPO_PUBLIC_SITE_URL=http://localhost:3000 npx expo start
```

Expo Go runs everything except push tokens (they need a build with an EAS
project ID).

## One-time setup

1. `npx eas-cli@latest init`: links an Expo project and writes
   `extra.eas.projectId` into app.json (needed for push tokens).
2. Apple Developer: register the bundle ID `com.thepickemclub.app` with the
   Sign in with Apple, Push Notifications and Associated Domains
   capabilities (EAS does this on the first `eas build` if you let it).
   `eas credentials` creates the APNs key for push.
3. Sign in with Apple, private relay: in Apple Developer > Services > Sign in
   with Apple for Email Communication, register the EMAIL_FROM address/domain
   so reminders reach "Hide My Email" addresses.
4. Firebase (Android push): the Firebase project is `pickem-club-f9994`, and
   its `google-services.json` is already in `mobile/` and set in app.json.
   Still to do: upload the FCM V1 service account key (Firebase > Project
   settings > Service accounts > Generate new private key) to Expo, either on
   expo.dev under Credentials > Android or with `eas credentials`.
5. Vercel environment variables (production):
   - `APPLE_TEAM_ID`: Apple Developer Team ID (for
     /.well-known/apple-app-site-association).
   - `ANDROID_CERT_SHA256`: app signing key SHA-256 from Play Console >
     App integrity (for /.well-known/assetlinks.json).
   - `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE` (16+ characters): a demo
     account for App Review, signed in with "Have a sign-in code?". Make it a
     member of a group with some picks so reviewers see a real app.
   - Optional `EXPO_ACCESS_TOKEN`, if push security is turned on for the
     Expo project.

## Release

Test builds are automatic: when a change under `mobile/` merges into main,
`.eas/workflows/test-builds.yml` builds both apps on Expo and sends iOS to
TestFlight and Android to the Play internal testing track. Website changes
don't need a new build, since the app loads the live site.

Before the first automatic run (once):

1. Build and submit once from this Mac so Expo creates and stores the signing
   credentials and the App Store Connect app:
   `npx eas-cli@latest build --platform all --profile production --auto-submit`.
   Google needs the very first Android upload done by hand: create the app in
   Play Console and upload that first .aab to internal testing.
2. Play Console: make a Google service account with release access and upload
   its JSON key on expo.dev (Credentials > Android > Google Service Account
   Key), so Expo can submit later builds.
3. expo.dev > pickem-club > Project settings > GitHub: connect
   `ralexand56/nfl-pickem` with base directory `mobile`.

Run it by hand any time: `npx eas-cli@latest workflow:run test-builds.yml`.
Each run uses one iOS and one Android build from the Expo plan.

App Review notes worth including: the app organizes private, invite-only
groups; it never holds, moves or pays out money (squares prices and payouts
are bookkeeping for the group); billing happens only on the website and isn't
offered in the app; demo sign-in: "Have a sign-in code?" with the
APP_REVIEW_EMAIL / APP_REVIEW_CODE above. Accounts can be deleted at
Account > Delete your account.

Icons come from the site's logo: `npx tsx mobile/scripts/make-icons.mts`
from the repo root.
