import { NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { requireGroupMember, type GroupContext } from "@/lib/group";
import { groupErrorResponse } from "@/lib/api";
import { recordPickFailures } from "@/lib/pick-failures";

const MAX_REPORTS = 20;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

type Report = { gameId?: unknown; pick?: unknown; reason?: unknown; failedAt?: unknown };

// The member's browser reports pick saves that never got an answer from the
// server (no signal, app closed mid-save), once it can reach us again. Saves
// the server answered are already recorded by /api/picks.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const slug = body?.group;
  const reports: Report[] = Array.isArray(body?.failures)
    ? body.failures.slice(0, MAX_REPORTS)
    : [];

  let ctx: GroupContext;
  try {
    ctx = await requireGroupMember(slug);
  } catch (error) {
    return groupErrorResponse(error);
  }

  const gameIds = reports
    .map((r) => r.gameId)
    .filter((id): id is string => typeof id === "string");
  if (gameIds.length === 0) return NextResponse.json({ ok: true, recorded: 0 });
  const known = await db
    .select({ id: games.id, season: games.season, week: games.week })
    .from(games)
    .where(inArray(games.id, gameIds));
  const gameById = new Map(known.map((g) => [g.id, g]));

  const now = Date.now();
  const rows = reports.flatMap((r) => {
    const game = typeof r.gameId === "string" ? gameById.get(r.gameId) : undefined;
    if (!game || (r.pick !== "HOME" && r.pick !== "AWAY")) return [];
    // The browser's clock: trust it only if it's plausible.
    const t = typeof r.failedAt === "number" ? r.failedAt : NaN;
    const failedAt = new Date(t <= now && t >= now - MAX_AGE_MS ? t : now);
    return [
      {
        groupId: ctx.group.id,
        userId: ctx.viewer.id,
        gameId: game.id,
        season: game.season,
        week: game.week,
        pick: r.pick,
        source: "device" as const,
        reason: typeof r.reason === "string" && r.reason ? r.reason : "No response from the server",
        failedAt,
      },
    ];
  });
  await recordPickFailures(rows);
  return NextResponse.json({ ok: true, recorded: rows.length });
}
