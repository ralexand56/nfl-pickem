import type { Metadata } from "next";
import { db } from "@/db";
import { superBowlSquares } from "@/db/schema";
import { getBoard } from "@/lib/squares-server";
import {
  EMPTY_SQUARE_RULES,
  boardResults,
  boardTitle,
  collectedPot,
  formatCents,
  parseNumbers,
  parsePeriodScores,
  parseSplit,
  payouts,
} from "@/lib/squares";
import { and, eq } from "drizzle-orm";
import { getGroupContext } from "@/lib/group";
import { notFound } from "next/navigation";
import SquaresGrid from "../squares-grid";
import { getUserMap } from "@/lib/users";
import Card from "@/components/ui/Card";
import LinkifiedText from "@/components/LinkifiedText";
import { isInApp } from "@/lib/in-app";

export const dynamic = "force-dynamic";

// The browser tab shows the game's name too, e.g. "Christmas: Packers @ Bears".
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; gameId: string }>;
}): Promise<Metadata> {
  const { slug, gameId } = await params;
  const ctx = await getGroupContext(slug);
  const board = ctx ? await getBoard(ctx.group.id, gameId) : null;
  return { title: board ? `${boardTitle(board.config)} · Squares` : "Squares" };
}

const PERIOD_MOMENT: Record<string, string> = {
  Q1: "the end of Q1",
  Halftime: "halftime",
  Q3: "the end of Q3",
  Final: "the final score",
};

export default async function SquaresPage({
  params,
}: {
  params: Promise<{ slug: string; gameId: string }>;
}) {
  const { slug, gameId } = await params;
  const ctx = await getGroupContext(slug);
  if (!ctx || !ctx.settings.squaresEnabled) notFound();
  const groupId = ctx.group.id;

  const board = await getBoard(groupId, gameId, { withScores: true });
  if (!board) notFound();
  const { config, locked, kickoffMs } = board;
  // Store rules: the phone app shows no prices, pot or payouts (members settle
  // up outside the app). The website still shows them.
  const money = !(await isInApp());
  const kickoffLabel =
    kickoffMs != null
      ? new Date(kickoffMs).toLocaleString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "America/New_York",
        }) + " ET"
      : null;

  // Get all squares for this game
  const squares = await db
    .select()
    .from(superBowlSquares)
    .where(
      and(
        eq(superBowlSquares.groupId, groupId),
        eq(superBowlSquares.gameId, gameId)
      )
    );

  // Get user map for display names
  const userMap = await getUserMap(groupId);

  // Check if board is full
  const filledCount = squares.filter((s) => s.userId).length;
  const isBoardFull = filledCount >= 100;
  // Prizes are paid from what's been collected, so they grow as squares fill.
  const split = parseSplit(config.payoutSplit);
  const pot = collectedPot(filledCount, config.pricePerSquare);
  const prizes = payouts(split, pot);
  const fullPrizes = payouts(split, config.pricePerSquare * 100);

  const owners = new Map(
    squares.filter((s) => s.userId).map((s) => [`${s.row},${s.col}`, s.userId!])
  );
  const results = boardResults({
    split,
    potDollars: pot,
    rule: config.emptySquareRule,
    homeNumbers: parseNumbers(config.homeNumbers),
    awayNumbers: parseNumbers(config.awayNumbers),
    scores: parsePeriodScores(config.periodScores),
    owners,
  });
  const nameOf = (userId: string) => {
    const u = userMap[userId];
    return u?.name || u?.email?.split("@")[0] || "Member";
  };
  const anyScored = results.periods.some((p) => p.outcome !== "pending");
  const winningSquares = results.periods
    .filter((p) => p.square)
    .map((p) => ({ ...p.square!, period: p.period }));

  return (
    <main className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-2 text-text">{boardTitle(config)}</h1>
      <p className="text-text-muted mb-6">
        {money && `$${config.pricePerSquare} per square · `}{config.awayTeam} @ {config.homeTeam}
        {kickoffLabel && ` · ${kickoffLabel}`}
        {locked && <span className="ml-2 font-semibold">• LOCKED</span>}
        {isBoardFull && (
          <span className="ml-2 text-warning font-semibold">
            • BOARD FULL
          </span>
        )}
      </p>
      {config.note && (
        <p className="-mt-3 mb-6 whitespace-pre-line text-text">
          <LinkifiedText text={config.note} />
        </p>
      )}

      <Card className="mb-6 bg-brand-50 border-transparent">
        <h2 className="font-semibold mb-2 text-text">How It Works:</h2>
        <ul className="text-sm text-text-muted space-y-1">
          <li>• Click any available square to claim it{money && ` for $${config.pricePerSquare}`}</li>
          <li>• Click your own square again to unclaim it (green squares)</li>
          <li>
            •{" "}
            {config.lockAtKickoff && kickoffLabel
              ? `Claiming closes at kickoff (${kickoffLabel})`
              : "Claiming closes when the admin locks the board"}
          </li>
          <li>
            • Once claiming closes, random numbers (0-9) are assigned to each
            row and column, whether or not every square is taken
          </li>
          <li>
            • A square wins when its numbers match the last digit of each
            team&apos;s score at: {prizes.map((p) => PERIOD_MOMENT[p.period]).join(", ")}
          </li>
          {money && <li>
            • Prizes come from what&apos;s collected: ${config.pricePerSquare} × {filledCount}{" "}
            {filledCount === 1 ? "square" : "squares"} = ${pot} so far.{" "}
            {prizes.map((p) => `${p.period} ${p.percent}% ($${p.amount})`).join(" · ")}
            {!isBoardFull &&
              ` (if the board fills: ${fullPrizes.map((p) => `$${p.amount}`).join(" · ")})`}
          </li>}
          <li>• {EMPTY_SQUARE_RULES[config.emptySquareRule].rule}</li>
        </ul>
      </Card>

      {(anyScored || locked) && (
        <Card className="mb-6">
          <h2 className="font-semibold mb-3 text-text">Winners</h2>
          {!results.drawn ? (
            <p className="text-sm text-text-muted">
              Winners are picked once the numbers are drawn.
            </p>
          ) : (
            <>
              <ul className="grid gap-2 text-sm">
                {results.periods.map((p) => (
                  <li
                    key={p.period}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
                  >
                    <span className="text-text">
                      <span className="font-semibold">{p.period}</span>
                      {p.score && (
                        <span className="text-text-muted">
                          {" "}
                          · {config.awayTeam} {p.score.away}, {config.homeTeam} {p.score.home}
                        </span>
                      )}
                    </span>
                    <span className="text-text">
                      {p.outcome === "pending" && (
                        <span className="text-text-muted">
                          {money ? `${formatCents(p.baseCents + p.rolledInCents)} · w` : "W"}aiting for the score
                        </span>
                      )}
                      {p.outcome === "won" && (
                        <>
                          <span className="font-semibold">{nameOf(p.ownerId!)}</span> wins
                          {money && ` ${formatCents(p.baseCents + p.rolledInCents)}`}
                          {money && p.rolledInCents > 0 && (
                            <span className="text-text-muted">
                              {" "}
                              (incl. {formatCents(p.rolledInCents)} rolled over)
                            </span>
                          )}
                        </>
                      )}
                      {p.outcome === "rolled" && (
                        <span className="text-text-muted">
                          Empty square · {money ? `${formatCents(p.baseCents + p.rolledInCents)} rolls` : "rolls over"} to{" "}
                          {p.rolledTo}
                        </span>
                      )}
                      {p.outcome === "shared" && (
                        <span className="text-text-muted">
                          Empty square · {money ? `${formatCents(p.baseCents + p.rolledInCents)} shared` : "shared"} by
                          everyone with squares
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {money && results.winningsCents.size > 0 && (
                <div className="mt-4 border-t border-border pt-3">
                  <h3 className="text-sm font-semibold text-text mb-1">Payouts so far</h3>
                  <ul className="grid gap-1 text-sm sm:grid-cols-2">
                    {[...results.winningsCents.entries()]
                      .sort((a, b) => b[1] - a[1])
                      .map(([userId, cents]) => (
                        <li key={userId} className="flex justify-between gap-3 text-text">
                          <span className="truncate">{nameOf(userId)}</span>
                          <span className="font-semibold">{formatCents(cents)}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      <SquaresGrid
        squares={squares}
        config={config}
        userMap={userMap}
        gameId={gameId}
        isBoardFull={isBoardFull}
        locked={locked}
        winningSquares={winningSquares}
      />

      <div className="mt-6 text-sm text-text-muted">
        {money && <p>Pot so far: ${pot}</p>}
        <p>
          Claimed squares: {squares.filter((s) => s.userId).length} / 100
        </p>
      </div>

      {/* Player List */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4 text-text">Players</h2>
        <div className="grid gap-3">
          {Object.entries(
            squares
              .filter((s) => s.userId)
              .reduce((acc, square) => {
                const userId = square.userId!;
                if (!acc[userId]) {
                  acc[userId] = 0;
                }
                acc[userId]++;
                return acc;
              }, {} as Record<string, number>)
          )
            .sort(([, a], [, b]) => b - a) // Sort by number of squares, descending
            .map(([userId, count]) => {
              const user = userMap[userId];
              const totalOwed = count * config.pricePerSquare;
              const isPaid =
                squares.find((s) => s.userId === userId)?.isPaid ?? false;

              return (
                <Card
                  key={userId}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    {user?.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.image}
                        alt={user.name || user.email || "User"}
                        className="w-10 h-10 rounded-lg"
                      />
                    )}
                    <div>
                      <div className="font-semibold text-text">
                        {user?.name || user?.email || "Unknown"}
                      </div>
                      <div className="text-sm text-text-muted">
                        {count} {count === 1 ? "square" : "squares"}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    {money && <div className="font-semibold text-lg text-text">${totalOwed}</div>}
                    {money && isPaid && (
                      <div className="text-xs text-success">Paid ✓</div>
                    )}
                  </div>
                </Card>
              );
            })}
        </div>

        {squares.filter((s) => s.userId).length === 0 && (
          <p className="text-text-muted text-center py-8">
            No squares claimed yet
          </p>
        )}
      </div>
    </main>
  );
}
