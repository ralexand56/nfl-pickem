"use server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { deleteBlockers } from "@/lib/account";
import { getViewerId } from "@/lib/group";

// Deletes the account and everything that belongs to it (picks, memberships,
// tiebreakers, payments, push tokens; claimed squares become open). Groups
// stay, for their other members.
export async function deleteAccountAction(confirm: string): Promise<{ error?: string }> {
  const userId = await getViewerId();
  if (!userId) return { error: "You're signed out." };
  if (confirm.trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  if ((await deleteBlockers(userId)).length > 0) {
    return { error: "Sort out the groups listed above first." };
  }
  await db.delete(users).where(eq(users.id, userId));
  return {};
}
