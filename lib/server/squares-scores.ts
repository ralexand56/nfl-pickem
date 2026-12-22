import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { superBowlSquaresConfig, type SelectSuperBowlSquaresConfig } from "@/db/schema";
import { fetchWeekEvents, mapEspnStatus, type EspnEvent } from "@/lib/espn";
import { parsePeriodScores, type PeriodScore } from "@/lib/squares";

// Score at the end of Q1, halftime, Q3 and the final (overtime included),
// for each one that has finished.
export function periodScoresFromEvent(event: EspnEvent): (PeriodScore | null)[] {
  const competitors = event.competitions?.[0]?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home");
  const away = competitors.find((c) => c.homeAway === "away");
  if (!home || !away) return [null, null, null, null];
  const status = mapEspnStatus(event);
  const name = event.status?.type?.name;
  const period = event.status?.period ?? 0;
  const through = (n: number, team: typeof home) =>
    (team.linescores ?? []).slice(0, n).reduce((sum, l) => sum + (Number(l.value) || 0), 0);
  const done = (quarters: number) =>
    status === "final" ||
    period > quarters ||
    (name === "STATUS_HALFTIME" && quarters <= 2) ||
    (name === "STATUS_END_PERIOD" && period === quarters);
  const at = (quarters: number): PeriodScore | null =>
    done(quarters) && (home.linescores?.length ?? 0) >= quarters
      ? { away: through(quarters, away), home: through(quarters, home) }
      : null;
  const final =
    status === "final" ? { away: Number(away.score) || 0, home: Number(home.score) || 0 } : null;
  return [at(1), at(2), at(3), final];
}

// For a board tied to a schedule game, fills in finished periods from live
// scores and saves them. Leaves boards with hand-entered scores alone. Never
// throws: the board still shows if the scores feed is down.
export async function refreshBoardScores(
  config: SelectSuperBowlSquaresConfig,
  game: { season: number; week: number; date: Date } | null
): Promise<SelectSuperBowlSquaresConfig> {
  if (!config.nflGameId || !game || config.scoresManual) return config;
  const current = parsePeriodScores(config.periodScores);
  if (current.every(Boolean)) return config;
  if (game.date.getTime() > Date.now()) return config;
  try {
    const events = await fetchWeekEvents(game.season, game.week, { revalidate: 30 });
    const event = events.find((e) => e.id === config.nflGameId);
    if (!event) return config;
    const fresh = periodScoresFromEvent(event);
    const merged = current.map((s, i) => s ?? fresh[i]);
    if (JSON.stringify(merged) === JSON.stringify(current)) return config;
    await db
      .update(superBowlSquaresConfig)
      .set({ periodScores: merged })
      .where(
        and(
          eq(superBowlSquaresConfig.id, config.id),
          eq(superBowlSquaresConfig.scoresManual, false)
        )
      );
    return { ...config, periodScores: merged };
  } catch (error) {
    console.error("Couldn't refresh squares scores:", config.id, error);
    return config;
  }
}
