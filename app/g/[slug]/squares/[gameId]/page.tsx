import type { Metadata } from "next";
import { db } from "@/db";
import { superBowlSquares } from "@/db/schema";
import { getBoard } from "@/lib/squares-server";
import { boardTitle, parseSplit, payouts } from "@/lib/squares";
import { and, eq } from "drizzle-orm";
import { getGroupContext } from "@/lib/group";
import { notFound } from "next/navigation";
import SquaresGrid from "../squares-grid";
import { getUserMap } from "@/lib/users";
import Card from "@/components/ui/Card";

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

  const board = await getBoard(groupId, gameId);
  if (!board) notFound();
  const { config, locked, kickoffMs } = board;
  const pot = config.pricePerSquare * 100;
  const prizes = payouts(parseSplit(config.payoutSplit), pot);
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

  return (
    <main className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-2 text-text">{boardTitle(config)}</h1>
      <p className="text-text-muted mb-6">
        ${config.pricePerSquare} per square · {config.awayTeam} @ {config.homeTeam}
        {kickoffLabel && ` · ${kickoffLabel}`}
        {locked && <span className="ml-2 font-semibold">• LOCKED</span>}
        {isBoardFull && (
          <span className="ml-2 text-warning font-semibold">
            • BOARD FULL
          </span>
        )}
      </p>

      <Card className="mb-6 bg-brand-50 border-transparent">
        <h2 className="font-semibold mb-2 text-text">How It Works:</h2>
        <ul className="text-sm text-text-muted space-y-1">
          <li>• Click any available square to claim it for ${config.pricePerSquare}</li>
          <li>• Click your own square again to unclaim it (green squares)</li>
          <li>
            •{" "}
            {config.lockAtKickoff && kickoffLabel
              ? `Claiming closes at kickoff (${kickoffLabel})`
              : "Claiming closes when the admin locks the board"}
          </li>
          <li>
            • After all squares are filled, random numbers (0-9) will be assigned
            to each row and column
          </li>
          <li>
            • A square wins when its numbers match the last digit of each
            team&apos;s score at: {prizes.map((p) => PERIOD_MOMENT[p.period]).join(", ")}
          </li>
          <li>
            • Prize pool (${pot} when full):{" "}
            {prizes.map((p) => `${p.period} ${p.percent}% ($${p.amount})`).join(" · ")}
          </li>
        </ul>
      </Card>

      <SquaresGrid
        squares={squares}
        config={config}
        userMap={userMap}
        gameId={gameId}
        isBoardFull={isBoardFull}
        locked={locked}
      />

      <div className="mt-6 text-sm text-text-muted">
        <p>Total pot: ${pot}</p>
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
                    <div className="font-semibold text-lg text-text">${totalOwed}</div>
                    {isPaid && (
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
