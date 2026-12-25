import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushTokens } from "@/db/schema";
import { getViewerId } from "@/lib/group";

// The phone app registers its Expo push token from inside its web view (so
// this request has the session cookie) after each page load, and removes it
// when the person signs out.
const TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;

async function readToken(req: Request) {
  const body = (await req.json().catch(() => null)) as { token?: unknown; platform?: unknown } | null;
  const token = typeof body?.token === "string" && TOKEN.test(body.token) ? body.token : null;
  const platform: "ios" | "android" | null =
    body?.platform === "ios" || body?.platform === "android" ? body.platform : null;
  return { token, platform };
}

export async function POST(req: Request) {
  const userId = await getViewerId();
  if (!userId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { token, platform } = await readToken(req);
  if (!token || !platform) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const now = new Date();
  await db
    .insert(pushTokens)
    .values({ token, userId, platform, updatedAt: now })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId, platform, updatedAt: now } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const userId = await getViewerId();
  if (!userId) return NextResponse.json({ ok: true });
  const { token } = await readToken(req);
  if (!token) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await db.delete(pushTokens).where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId)));
  return NextResponse.json({ ok: true });
}
