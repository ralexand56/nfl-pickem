"use server";
import { getViewerId } from "@/lib/group";
import { lookUpJoinCode } from "@/lib/join-code";

// A group code typed into the app: where its join page is.
export async function joinCodePathAction(code: string): Promise<{ path?: string; error?: string }> {
  const userId = await getViewerId();
  if (!userId) return { error: "Please sign in first." };
  const result = await lookUpJoinCode(userId, String(code).slice(0, 20));
  return result.ok ? { path: `/join/${result.inviteToken}` } : { error: result.error };
}
