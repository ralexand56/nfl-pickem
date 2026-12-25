// Push notifications to the phone app (mobile/) through Expo's push service.
// Reminders go out by email as before; this adds a push to every device the
// person signed in to the app on. Never throws: a failed push only logs.
import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { pushTokens } from "@/db/schema";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const BATCH = 100; // Expo's limit per request

export type PushMessage = {
  title: string;
  body: string;
  // Site path the app opens when the notification is tapped.
  path: string;
};

// Sends one message to each user's devices. Returns the users with at least
// one device that Expo accepted the push for.
export async function sendPush(userIds: string[], message: PushMessage): Promise<Set<string>> {
  return sendPushEach(userIds.map((userId) => ({ userId, message })));
}

export async function sendPushEach(
  items: { userId: string; message: PushMessage }[]
): Promise<Set<string>> {
  const reached = new Set<string>();
  if (items.length === 0) return reached;
  try {
    const tokens = await db
      .select({ token: pushTokens.token, userId: pushTokens.userId })
      .from(pushTokens)
      .where(inArray(pushTokens.userId, Array.from(new Set(items.map((i) => i.userId)))));
    const byUser = new Map(items.map((i) => [i.userId, i.message]));
    const sends = tokens.map((t) => ({ ...t, message: byUser.get(t.userId)! }));

    const dead: string[] = [];
    for (let i = 0; i < sends.length; i += BATCH) {
      const batch = sends.slice(i, i + BATCH);
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(process.env.EXPO_ACCESS_TOKEN
            ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(
          batch.map((s) => ({
            to: s.token,
            title: s.message.title,
            body: s.message.body,
            data: { path: s.message.path },
            sound: "default",
          }))
        ),
      });
      if (!res.ok) {
        console.error("Expo push failed:", res.status, await res.text().catch(() => ""));
        continue;
      }
      const json = (await res.json()) as {
        data?: { status: "ok" | "error"; details?: { error?: string }; message?: string }[];
      };
      json.data?.forEach((ticket, n) => {
        const s = batch[n];
        if (!s) return;
        if (ticket.status === "ok") reached.add(s.userId);
        else if (ticket.details?.error === "DeviceNotRegistered") dead.push(s.token);
        else console.error("Expo push rejected:", s.userId, ticket.message);
      });
    }
    // Uninstalled, or notifications turned off for good.
    if (dead.length > 0) await db.delete(pushTokens).where(inArray(pushTokens.token, dead));
  } catch (error) {
    console.error("Push notifications failed:", error);
  }
  return reached;
}
