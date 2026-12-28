import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, count, desc, eq, gt, isNotNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { games, superBowlSquares, superBowlSquaresConfig } from "@/db/schema";
import { requireGroupAdmin } from "@/lib/group";
import {
  boardLocked,
  boardTitle,
  parseSplit,
  payouts,
} from "@/lib/squares";
import CreateGameForm from "./create-game-form";
import { isInApp } from "@/lib/in-app";

export const dynamic = "force-dynamic";

async function getBoards(groupId: string) {
  const [boards, claimed] = await Promise.all([
    db
      .select({ config: superBowlSquaresConfig, kickoff: games.date })
      .from(superBowlSquaresConfig)
      .leftJoin(games, eq(games.id, superBowlSquaresConfig.nflGameId))
      .where(eq(superBowlSquaresConfig.groupId, groupId))
      .orderBy(desc(superBowlSquaresConfig.createdAt)),
    db
      .select({ boardId: superBowlSquares.gameId, n: count() })
      .from(superBowlSquares)
      .where(and(eq(superBowlSquares.groupId, groupId), isNotNull(superBowlSquares.userId)))
      .groupBy(superBowlSquares.gameId),
  ]);
  const claimedBy = new Map(claimed.map((c) => [c.boardId, c.n]));
  const now = Date.now();
  return boards.map(({ config, kickoff }) => ({
    config,
    kickoff,
    locked: boardLocked(config, kickoff?.getTime() ?? null, now),
    claimedCount: claimedBy.get(config.gameId) ?? 0,
  }));
}

export default async function SquaresGamesAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { group } = await requireGroupAdmin(slug).catch(() => notFound());
  // Store rules: no prices or payouts inside the phone app.
  const money = !(await isInApp());
  const [boards, upcoming] = await Promise.all([
    getBoards(group.id),
    db
      .select({
        id: games.id,
        week: games.week,
        season: games.season,
        date: games.date,
        awayTeam: games.awayTeam,
        homeTeam: games.homeTeam,
      })
      .from(games)
      .where(and(gt(games.date, new Date()), ne(games.status, "final")))
      .orderBy(asc(games.date))
      .limit(300),
  ]);
  const scheduleGames = upcoming.map((g) => ({ ...g, date: g.date.toISOString() }));

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-6 text-text">Squares boards</h1>

      <div className="mb-8 rounded-card border border-border p-6 bg-surface-muted">
        <h2 className="text-xl font-semibold mb-1 text-text">Create a board</h2>
        <p className="text-sm text-text-muted mb-4">
          For any game: a holiday game, a rivalry, the Super Bowl, or a matchup
          you type in yourself.
        </p>
        <CreateGameForm
          scheduleGames={scheduleGames}
          defaultSeason={scheduleGames[0]?.season ?? new Date().getFullYear()}
        />
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-text">Your boards ({boards.length})</h2>

        {boards.length === 0 ? (
          <p className="text-text-muted">No boards yet. Create one above.</p>
        ) : (
          <div className="grid gap-4">
            {boards.map(({ config, kickoff, locked, claimedCount }) => (
              <div key={config.id} className="rounded-card border border-border p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-start">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <h3 className="text-lg font-semibold text-text">{boardTitle(config)}</h3>
                      {locked ? (
                        <span className="px-2 py-1 bg-danger-muted text-danger text-xs rounded-full">
                          Locked
                        </span>
                      ) : claimedCount === 100 ? (
                        <span className="px-2 py-1 bg-warning-muted text-warning text-xs rounded-full">
                          Full
                        </span>
                      ) : null}
                    </div>
                    <div className="text-sm text-text-muted space-y-1">
                      {config.name && (
                        <p>
                          {config.awayTeam} @ {config.homeTeam}
                        </p>
                      )}
                      <p>
                        {money
                          ? `$${config.pricePerSquare} per square · ${claimedCount}/100 claimed · $${claimedCount * config.pricePerSquare} collected`
                          : `${claimedCount}/100 claimed`}
                      </p>
                      <p>
                        {money && (
                          <>
                            Payouts:{" "}
                            {payouts(parseSplit(config.payoutSplit), claimedCount * config.pricePerSquare)
                              .map((p) => `${p.period} ${p.percent}% ($${p.amount})`)
                              .join(" · ")}
                            {" · "}
                          </>
                        )}
                        {"Empty winning square: "}
                        {config.emptySquareRule === "split" ? "shared" : "rolls over"}
                      </p>
                      <p>
                        {config.lockAtKickoff && kickoff
                          ? `Closes at kickoff (${kickoff.toLocaleString("en-US", {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                              timeZone: "America/New_York",
                            })} ET)`
                          : "Closes when you lock it"}
                      </p>
                      {config.homeNumbers && config.awayNumbers && (
                        <p className="text-success">✓ Numbers drawn</p>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 sm:flex-col">
                    <Link
                      href={`/g/${slug}/squares/${config.gameId}`}
                      className="px-4 py-2 bg-brand-600 text-white rounded-control hover:bg-brand-700 text-center text-sm"
                    >
                      View board
                    </Link>
                    <Link
                      href={`/g/${slug}/admin/squares/${config.gameId}`}
                      className="px-4 py-2 border border-border text-text rounded-control hover:bg-surface-muted text-center text-sm"
                    >
                      Manage
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
