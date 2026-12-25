import { NextResponse, type NextRequest } from "next/server";
import { isChallenge } from "@/lib/mobile-auth";
import { CHALLENGE_COOKIE } from "@/lib/mobile-links";

// The app opens this in the system browser (an auth session) to sign in
// with Google: remember the app's challenge, then run the normal NextAuth
// Google sign-in, which ends at /api/mobile/handoff.
export async function GET(req: NextRequest) {
  const challenge = req.nextUrl.searchParams.get("challenge");
  if (!isChallenge(challenge)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const res = NextResponse.redirect(new URL("/mobile/signin", req.url));
  res.cookies.set(CHALLENGE_COOKIE, challenge, {
    httpOnly: true,
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 15 * 60,
  });
  return res;
}
