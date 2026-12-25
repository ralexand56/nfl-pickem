import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { SESSION_MAX_AGE_S, sessionCookieName, sessionCookieValue } from "@/lib/mobile-auth";

// App Store and Play reviewers can't receive a sign-in email or use our
// Google account, so they get one demo account that signs in with a code.
// Off unless APP_REVIEW_EMAIL and APP_REVIEW_CODE (16+ characters) are set;
// works for that one existing user only.
function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  const reviewEmail = process.env.APP_REVIEW_EMAIL?.toLowerCase();
  const reviewCode = process.env.APP_REVIEW_CODE;
  const body = (await req.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const fail = () =>
    NextResponse.json({ error: "That email and code don't match." }, { status: 401 });

  if (!reviewEmail || !reviewCode || reviewCode.length < 16) return fail();
  if (!same(email, reviewEmail) || !same(code, reviewCode)) return fail();
  const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${reviewEmail}`);
  if (!user) return fail();

  const res = NextResponse.json({ ok: true });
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
