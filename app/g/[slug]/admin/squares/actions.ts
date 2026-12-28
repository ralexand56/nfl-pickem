"use server";

import { and, eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { games, superBowlSquaresConfig } from "@/db/schema";
import { requireGroupAdmin } from "@/lib/group";
import { BOARD_NOTE_MAX, boardIdFrom, isEmptySquareRule, validSplit, type EmptySquareRule } from "@/lib/squares";

export type NewBoard = {
  name: string;
  note: string;
  pricePerSquare: number;
  payoutSplit: number[];
  emptySquareRule: EmptySquareRule;
} & (
  | { kind: "schedule"; nflGameId: string; lockAtKickoff: boolean }
  | { kind: "custom"; awayTeam: string; homeTeam: string; season: number }
);

// Creates a board and returns its id (used in its URL).
export async function createGameAction(slug: string, input: NewBoard): Promise<string> {
  const { group } = await requireGroupAdmin(slug);

  if (!Number.isInteger(input.pricePerSquare) || input.pricePerSquare < 1) {
    throw new Error("Price per square must be at least $1");
  }
  if (!validSplit(input.payoutSplit)) {
    throw new Error("Payouts must be whole percentages that add up to 100, with something for the final");
  }

  if (!isEmptySquareRule(input.emptySquareRule)) throw new Error("Choose what happens to an empty winning square");

  let teams: { awayTeam: string; homeTeam: string; season: number };
  let nflGameId: string | null = null;
  let lockAtKickoff = false;
  if (input.kind === "schedule") {
    const [game] = await db.select().from(games).where(eq(games.id, input.nflGameId));
    if (!game) throw new Error("That game isn't on the schedule");
    if (game.status === "final" || game.date.getTime() <= Date.now()) {
      throw new Error("That game has already started");
    }
    teams = { awayTeam: game.awayTeam, homeTeam: game.homeTeam, season: game.season };
    nflGameId = game.id;
    lockAtKickoff = !!input.lockAtKickoff;
  } else {
    const awayTeam = input.awayTeam.trim();
    const homeTeam = input.homeTeam.trim();
    if (!awayTeam || !homeTeam) throw new Error("Enter both teams");
    if (!Number.isInteger(input.season) || input.season < 2000 || input.season > 2100) {
      throw new Error("Enter a valid season");
    }
    teams = { awayTeam, homeTeam, season: input.season };
  }

  const name = input.name.trim().slice(0, 80) || null;
  const note = (input.note ?? "").trim().slice(0, BOARD_NOTE_MAX) || null;

  // A readable id that's unique within the group: "packers-at-bears",
  // then "packers-at-bears-2", ...
  const base = boardIdFrom(name ?? `${teams.awayTeam} @ ${teams.homeTeam}`);
  const taken = new Set(
    (
      await db
        .select({ id: superBowlSquaresConfig.gameId })
        .from(superBowlSquaresConfig)
        .where(
          and(eq(superBowlSquaresConfig.groupId, group.id), like(superBowlSquaresConfig.gameId, `${base}%`))
        )
    ).map((r) => r.id)
  );
  let boardId = base;
  for (let n = 2; taken.has(boardId); n++) boardId = `${base}-${n}`;

  await db.insert(superBowlSquaresConfig).values({
    groupId: group.id,
    gameId: boardId,
    ...teams,
    name,
    note,
    nflGameId,
    lockAtKickoff,
    payoutSplit: input.payoutSplit,
    emptySquareRule: input.emptySquareRule,
    pricePerSquare: input.pricePerSquare,
    isLocked: false,
    homeNumbers: null,
    awayNumbers: null,
  });

  revalidatePath(`/g/${slug}/admin/squares`);
  revalidatePath(`/g/${slug}/squares`);
  return boardId;
}
