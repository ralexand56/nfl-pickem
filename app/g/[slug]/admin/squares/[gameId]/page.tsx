import { notFound } from "next/navigation";
import { requireGroupAdmin } from "@/lib/group";
import { getBoard } from "@/lib/squares-server";
import { boardTitle } from "@/lib/squares";
import GameAdmin from "./game-admin";

export const dynamic = "force-dynamic";

export default async function GameAdminPage({
  params,
}: {
  params: Promise<{ slug: string; gameId: string }>;
}) {
  const { slug, gameId } = await params;
  const { group } = await requireGroupAdmin(slug).catch(() => notFound());
  const board = await getBoard(group.id, gameId, { withScores: true });
  if (!board) notFound();
  const { config } = board;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text">Manage: {boardTitle(config)}</h1>
        {config.name && (
          <p className="text-text-muted">
            {config.awayTeam} @ {config.homeTeam}
          </p>
        )}
      </div>

      <GameAdmin
        config={config}
        gameId={gameId}
        locked={board.locked}
        kickoff={board.kickoffMs != null ? new Date(board.kickoffMs).toISOString() : null}
      />
    </div>
  );
}
