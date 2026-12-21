import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, superBowlSquaresConfig } from "@/db/schema";
import { boardLocked } from "@/lib/squares";

// One board of a group, with its schedule game's kickoff (if it's tied to
// one) and whether claiming is closed right now.
export async function getBoard(groupId: string, boardId: string) {
  const [row] = await db
    .select({ config: superBowlSquaresConfig, kickoff: games.date })
    .from(superBowlSquaresConfig)
    .leftJoin(games, eq(games.id, superBowlSquaresConfig.nflGameId))
    .where(
      and(eq(superBowlSquaresConfig.groupId, groupId), eq(superBowlSquaresConfig.gameId, boardId))
    )
    .limit(1);
  if (!row) return null;
  const kickoffMs = row.kickoff ? row.kickoff.getTime() : null;
  return {
    config: row.config,
    kickoffMs,
    locked: boardLocked(row.config, kickoffMs, Date.now()),
  };
}
