// Signing in to the phone app (mobile/). The app's web view can't show
// Google's sign-in page (Google blocks embedded web views) and Sign in with
// Apple happens in the system sheet, so both finish somewhere other than the
// web view. They end with a one-time code that the web view redeems at
// /api/mobile/redeem, which sets the same session cookie NextAuth would.
//
// PKCE-style: the app makes a random verifier and sends only its SHA-256
// (the challenge) when it starts; the code is redeemed together with the
// verifier, so a code caught by another app on the way back is useless.
import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { encode } from "next-auth/jwt";
import { db } from "@/db";
import { mobileLoginCodes, users } from "@/db/schema";

const CODE_TTL_MS = 3 * 60 * 1000;
const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // NextAuth's default

const sha256 = (s: string) => createHash("sha256").update(s).digest();
const b64url = (b: Buffer) => b.toString("base64url");

// A challenge is base64url(SHA-256(verifier)): 43 characters.
export function isChallenge(s: unknown): s is string {
  return typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);
}

export async function createLoginCode(userId: string, challenge: string) {
  const code = b64url(randomBytes(32));
  // Old codes are worthless after a few minutes; clear them as we go.
  await db.delete(mobileLoginCodes).where(lt(mobileLoginCodes.expiresAt, new Date(Date.now() - CODE_TTL_MS)));
  await db.insert(mobileLoginCodes).values({
    codeHash: sha256(code).toString("hex"),
    userId,
    challenge,
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  return code;
}

// The user the code was made for, or null if it's unknown, used, expired or
// the verifier doesn't match. Uses the code up either way.
export async function redeemLoginCode(code: string, verifier: string) {
  if (!code || !verifier || verifier.length > 200) return null;
  const [row] = await db
    .update(mobileLoginCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(mobileLoginCodes.codeHash, sha256(code).toString("hex")),
        isNull(mobileLoginCodes.usedAt),
        gt(mobileLoginCodes.expiresAt, new Date())
      )
    )
    .returning({ userId: mobileLoginCodes.userId, challenge: mobileLoginCodes.challenge });
  if (!row) return null;
  const expected = Buffer.from(row.challenge);
  const actual = Buffer.from(b64url(sha256(verifier)));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const [user] = await db.select().from(users).where(eq(users.id, row.userId));
  return user ?? null;
}

// Same cookie name and contents NextAuth uses for JWT sessions, so
// getServerSession and useSession see an ordinary signed-in user.
export function sessionCookieName() {
  const base =
    process.env.NEXTAUTH_URL ?? (process.env.VERCEL_URL ? "https://" : "http://");
  const secure = base.startsWith("https://");
  return { name: `${secure ? "__Secure-" : ""}next-auth.session-token`, secure };
}

export async function sessionCookieValue(user: typeof users.$inferSelect) {
  // Same lookup as NextAuth v4.
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET / AUTH_SECRET is not set");
  return encode({
    secret,
    maxAge: SESSION_MAX_AGE_S,
    token: { sub: user.id, name: user.name, email: user.email, picture: user.image },
  });
}

export { SESSION_MAX_AGE_S };
