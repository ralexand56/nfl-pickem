import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, count, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { games, superBowlSquares, superBowlSquaresConfig } from "@/db/schema";
import { getGroupContext } from "@/lib/group";
import { boardLocked, boardTitle } from "@/lib/squares";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { isInApp } from "@/lib/in-app";

export const dynamic = "force-dynamic";

// The group's squares boards, open ones first. With just one board, go
// straight to it.
export default async function SquaresPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getGroupContext(slug);
  // Store rules: no prices inside the phone app.
  const money = !(await isInApp());
  if (!ctx || !ctx.settings.squaresEnabled) notFound();

  const [rows, claimed] = await Promise.all([
    db
      .select({ config: superBowlSquaresConfig, kickoff: games.date })
      .from(superBowlSquaresConfig)
      .leftJoin(games, eq(games.id, superBowlSquaresConfig.nflGameId))
      .where(eq(superBowlSquaresConfig.groupId, ctx.group.id))
      .orderBy(desc(superBowlSquaresConfig.createdAt)),
    db
      .select({ boardId: superBowlSquares.gameId, n: count() })
      .from(superBowlSquares)
      .where(and(eq(superBowlSquares.groupId, ctx.group.id), isNotNull(superBowlSquares.userId)))
      .groupBy(superBowlSquares.gameId),
  ]);
  if (rows.length === 1) redirect(`/g/${slug}/squares/${rows[0].config.gameId}`);

  const claimedBy = new Map(claimed.map((c) => [c.boardId, c.n]));
  const now = Date.now();
  const boards = rows
    .map(({ config, kickoff }) => ({
      config,
      kickoff,
      locked: boardLocked(config, kickoff?.getTime() ?? null, now),
      claimedCount: claimedBy.get(config.gameId) ?? 0,
    }))
    // Stable sort keeps newest first within open and locked.
    .sort((a, b) => Number(a.locked) - Number(b.locked));

  return (
    <main className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold text-text mb-4">Squares</h1>
      {boards.length === 0 ? (
        <Card>
          <p className="text-text-muted">
            {ctx.viewer.isAdmin ? (
              <>
                No squares board yet.{" "}
                <Link href={`/g/${slug}/admin/squares`} className="text-link hover:underline">
                  Create one
                </Link>
                .
              </>
            ) : (
              "Your group admin hasn't set up a squares board yet."
            )}
          </p>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {boards.map(({ config, kickoff, locked, claimedCount }) => (
            <li key={config.id}>
              <Link href={`/g/${slug}/squares/${config.gameId}`} className="block">
                <Card className="hover:bg-surface-muted transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-text">{boardTitle(config)}</span>
                    <Badge tone={locked ? "neutral" : claimedCount === 100 ? "warning" : "success"}>
                      {locked ? "Locked" : claimedCount === 100 ? "Full" : "Open"}
                    </Badge>
                  </div>
                  <div className="mt-1 text-sm text-text-muted">
                    {config.name && `${config.awayTeam} @ ${config.homeTeam} · `}
                    {money && `$${config.pricePerSquare} per square · `}{claimedCount}/100 claimed
                    {kickoff &&
                      ` · ${kickoff.toLocaleString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: "America/New_York",
                      })} ET`}
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {ctx.viewer.isAdmin && boards.length > 0 && (
        <p className="mt-4 text-sm">
          <Link href={`/g/${slug}/admin/squares`} className="text-link hover:underline">
            Manage boards →
          </Link>
        </p>
      )}
    </main>
  );
}
