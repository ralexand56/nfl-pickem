// Records picks that didn't save (see pickSaveFailures in db/schema.ts).
import "server-only";
import { db } from "@/db";
import { pickSaveFailures } from "@/db/schema";

export type PickFailure = {
  groupId: string;
  userId: string;
  gameId: string;
  season: number;
  week: number;
  pick: string;
  source: "server" | "device";
  reason: string;
  failedAt?: Date;
};

// Never throws: failing to log a failure mustn't change what the member sees.
export async function recordPickFailures(rows: PickFailure[]) {
  if (rows.length === 0) return;
  try {
    await db.insert(pickSaveFailures).values(
      rows.map((r) => ({ ...r, reason: r.reason.slice(0, 300), pick: r.pick.slice(0, 20) }))
    );
  } catch (error) {
    console.error("Failed to record pick save failure:", error);
  }
}
