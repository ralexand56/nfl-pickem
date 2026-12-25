import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_MAX_AGE_S,
  redeemLoginCode,
  sessionCookieName,
  sessionCookieValue,
} from "@/lib/mobile-auth";
import { safeNext } from "@/lib/mobile-links";

// Loaded by the app's web view with the one-time code from a Google or
// Apple sign-in and the app's verifier: sets the session cookie in the web
// view and goes on to `next`.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const next = safeNext(p.get("next"));
  const user = await redeemLoginCode(p.get("code") ?? "", p.get("verifier") ?? "");
  if (!user) {
    return NextResponse.redirect(
      new URL(`/signin?error=app&callbackUrl=${encodeURIComponent(next)}`, req.url)
    );
  }
  const res = NextResponse.redirect(new URL(next, req.url));
  const cookie = sessionCookieName();
  res.cookies.set(cookie.name, await sessionCookieValue(user), {
    httpOnly: true,
    secure: cookie.secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  return res;
}
