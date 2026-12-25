import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { db } from "@/db";
import { users } from "@/db/schema";
import { accounts } from "@/db/auth-schema";
import { createLoginCode, isChallenge } from "@/lib/mobile-auth";

// Sign in with Apple from the iOS app. The app gets an identity token from
// the system sheet and posts it here with its challenge; we verify it with
// Apple's keys, find or create the user, and return a one-time code for the
// web view to redeem (/api/mobile/redeem).
const APPLE_ISSUER = "https://appleid.apple.com";
const appleKeys = createRemoteJWKSet(new URL(`${APPLE_ISSUER}/auth/keys`));

function bundleIds() {
  return (process.env.APPLE_BUNDLE_IDS ?? "com.thepickemclub.app")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    identityToken?: unknown;
    challenge?: unknown;
    fullName?: { givenName?: unknown; familyName?: unknown } | null;
  } | null;
  if (typeof body?.identityToken !== "string" || !isChallenge(body.challenge)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  let claims: { sub?: string; email?: unknown; email_verified?: unknown };
  try {
    ({ payload: claims } = await jwtVerify(body.identityToken, appleKeys, {
      issuer: APPLE_ISSUER,
      audience: bundleIds(),
    }));
  } catch (error) {
    console.error("Apple identity token rejected:", error);
    return NextResponse.json({ error: "Couldn't verify Apple sign-in." }, { status: 401 });
  }
  const sub = claims.sub;
  if (!sub) return NextResponse.json({ error: "Couldn't verify Apple sign-in." }, { status: 401 });

  // Apple sends the email (possibly a private relay address) on every
  // sign-in, but the name only the first time, and only to the app.
  const email =
    typeof claims.email === "string" &&
    (claims.email_verified === true || claims.email_verified === "true")
      ? claims.email.toLowerCase()
      : null;
  const name =
    [body.fullName?.givenName, body.fullName?.familyName]
      .filter((p): p is string => typeof p === "string" && p.trim() !== "")
      .join(" ")
      .slice(0, 100) || null;

  const userId = await findOrCreateUser({ sub, email, name });
  if (!userId) {
    return NextResponse.json(
      { error: "Apple didn't share an email address. Try another way to sign in." },
      { status: 400 }
    );
  }
  return NextResponse.json({ code: await createLoginCode(userId, body.challenge) });
}

async function findOrCreateUser({
  sub,
  email,
  name,
}: {
  sub: string;
  email: string | null;
  name: string | null;
}): Promise<string | null> {
  const [linked] = await db
    .select({ userId: accounts.userId })
    .from(accounts)
    .where(and(eq(accounts.provider, "apple"), eq(accounts.providerAccountId, sub)));
  if (linked) return linked.userId;
  if (!email) return null;

  // Same person who signed in with Google or email before: one account.
  const [existing] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);
  let userId = existing?.id;
  if (existing && !existing.name && name) {
    await db.update(users).set({ name }).where(eq(users.id, existing.id));
  }
  if (!userId) {
    const [created] = await db
      .insert(users)
      .values({ email, name, emailVerified: new Date() })
      .returning({ id: users.id });
    userId = created.id;
  }
  await db
    .insert(accounts)
    .values({ userId, type: "oauth", provider: "apple", providerAccountId: sub })
    .onConflictDoNothing();
  return userId;
}
