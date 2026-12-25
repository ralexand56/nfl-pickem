// Six-character group codes: an alternative to the invite link that's easy
// to read out or type into the phone app. A code is as good as the invite
// link, so wrong guesses are limited per person.
import "server-only";
import { randomInt } from "node:crypto";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { groups, joinCodeAttempts } from "@/db/schema";

// No 0/O, 1/I/L: nothing that reads two ways.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 6;
const MAX_WRONG_PER_HOUR = 10;

export function newJoinCode() {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// Accepts "k7q-mxp", " K7QMXP " etc. null if it can't be a code.
export function normalizeJoinCode(input: string) {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  return code.length === JOIN_CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c))
    ? code
    : null;
}

// The group's code, making one if it has none yet.
export async function ensureJoinCode(groupId: string, current: string | null) {
  if (current) return current;
  return setNewJoinCode(groupId);
}

export async function setNewJoinCode(groupId: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newJoinCode();
    try {
      await db.update(groups).set({ joinCode: code }).where(eq(groups.id, groupId));
      return code;
    } catch (error) {
      // Another group already has it: try another. Anything else is real.
      const e = error as { code?: string; cause?: { code?: string } };
      if ((e.code ?? e.cause?.code) !== "23505") throw error;
    }
  }
  throw new Error("Couldn't make a join code");
}

export type JoinCodeResult =
  | { ok: true; inviteToken: string }
  | { ok: false; error: string };

export async function lookUpJoinCode(userId: string, input: string): Promise<JoinCodeResult> {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [{ n }] = await db
    .select({ n: count() })
    .from(joinCodeAttempts)
    .where(and(eq(joinCodeAttempts.userId, userId), gte(joinCodeAttempts.attemptedAt, since)));
  if (n >= MAX_WRONG_PER_HOUR) {
    return { ok: false, error: "Too many wrong codes. Try again in an hour, or use the invite link." };
  }

  const code = normalizeJoinCode(input);
  const [group] = code
    ? await db.select({ inviteToken: groups.inviteToken }).from(groups).where(eq(groups.joinCode, code))
    : [];
  if (!group) {
    await db.insert(joinCodeAttempts).values({ userId });
    return { ok: false, error: "No group has that code. Check it with your admin." };
  }
  return { ok: true, inviteToken: group.inviteToken };
}
