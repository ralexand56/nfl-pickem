import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, superBowlSquaresConfig } from "@/db/schema";
import { boardLocked } from "@/lib/squares";
import { refreshBoardScores } from "@/lib/server/squares-scores";

// One board of a group, with its schedule game's kickoff (if it's tied to
// one) and whether claiming is closed right now. With withScores, finished
// periods are filled in from live scores first.
export async function getBoard(
  groupId: string,
  boardId: string,
  opts?: { withScores?: boolean }
) {
  const [row] = await db
    .select({ config: superBowlSquaresConfig, game: games })
    .from(superBowlSquaresConfig)
    .leftJoin(games, eq(games.id, superBowlSquaresConfig.nflGameId))
    .where(
      and(eq(superBowlSquaresConfig.groupId, groupId), eq(superBowlSquaresConfig.gameId, boardId))
    )
    .limit(1);
  if (!row) return null;
  const kickoffMs = row.game ? row.game.date.getTime() : null;
  const config = opts?.withScores ? await refreshBoardScores(row.config, row.game) : row.config;
  return {
    config,
    kickoffMs,
    locked: boardLocked(row.config, kickoffMs, Date.now()),
  };
}
