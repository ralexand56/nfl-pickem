"use server";

import { db } from "@/db";
import { superBowlSquaresConfig } from "@/db/schema";
import { requireGroupAdmin } from "@/lib/group";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getBoard } from "@/lib/squares-server";
import {
  BOARD_NOTE_MAX,
  isEmptySquareRule,
  parsePeriodScores,
  validSplit,
  type EmptySquareRule,
  type PeriodScore,
} from "@/lib/squares";

// Every action is limited to the admin's own group, so a board id from
// another group matches nothing.
async function updateBoard(
  slug: string,
  gameId: string,
  changes: Partial<typeof superBowlSquaresConfig.$inferInsert>
) {
  const { group } = await requireGroupAdmin(slug);
  await db
    .update(superBowlSquaresConfig)
    .set(changes)
    .where(
      and(
        eq(superBowlSquaresConfig.groupId, group.id),
        eq(superBowlSquaresConfig.gameId, gameId)
      )
    );
  revalidatePath(`/g/${slug}/squares/${gameId}`);
  revalidatePath(`/g/${slug}/admin/squares/${gameId}`);
  revalidatePath(`/g/${slug}/admin/squares`);
}

// Fisher-Yates; sort(() => Math.random() - 0.5) isn't a uniform shuffle.
function shuffledDigits() {
  const arr = Array.from({ length: 10 }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function updateConfigAction(
  slug: string,
  gameId: string,
  input: {
    name: string;
    homeTeam: string;
    awayTeam: string;
    pricePerSquare: number;
    payoutSplit: number[];
    lockAtKickoff: boolean;
    emptySquareRule: EmptySquareRule;
  }
): Promise<void> {
  const { group } = await requireGroupAdmin(slug);
  const board = await getBoard(group.id, gameId);
  if (!board) throw new Error("Board not found");
  if (board.locked) throw new Error("Unlock the board to change its settings");
  if (!Number.isInteger(input.pricePerSquare) || input.pricePerSquare < 1) {
    throw new Error("Price per square must be at least $1");
  }
  if (!validSplit(input.payoutSplit)) {
    throw new Error("Payouts must be whole percentages that add up to 100, with something for the final");
  }
  if (!isEmptySquareRule(input.emptySquareRule)) throw new Error("Choose what happens to an empty winning square");
  // A schedule game's teams come from the schedule; custom boards can rename them.
  const linked = !!board.config.nflGameId;
  const homeTeam = input.homeTeam.trim();
  const awayTeam = input.awayTeam.trim();
  if (!linked && (!homeTeam || !awayTeam)) throw new Error("Enter both teams");
  await updateBoard(slug, gameId, {
    name: input.name.trim().slice(0, 80) || null,
    pricePerSquare: input.pricePerSquare,
    payoutSplit: input.payoutSplit,
    lockAtKickoff: linked && input.lockAtKickoff,
    emptySquareRule: input.emptySquareRule,
    ...(linked ? {} : { homeTeam, awayTeam }),
  });
}

// The note can change any time, even on a locked board (e.g. payment details
// after the numbers are drawn).
export async function updateNoteAction(slug: string, gameId: string, note: string): Promise<void> {
  const { group } = await requireGroupAdmin(slug);
  if (!(await getBoard(group.id, gameId))) throw new Error("Board not found");
  await updateBoard(slug, gameId, { note: note.trim().slice(0, BOARD_NOTE_MAX) || null });
}

export async function generateNumbersAction(
  slug: string,
  gameId: string
): Promise<void> {
  await updateBoard(slug, gameId, {
    homeNumbers: JSON.stringify(shuffledDigits()),
    awayNumbers: JSON.stringify(shuffledDigits()),
  });
}

export async function lockBoardAction(slug: string, gameId: string): Promise<void> {
  await updateBoard(slug, gameId, { isLocked: true });
}

// Also turns off locking at kickoff, or a board past kickoff would stay shut.
export async function unlockBoardAction(
  slug: string,
  gameId: string
): Promise<void> {
  await updateBoard(slug, gameId, { isLocked: false, lockAtKickoff: false });
}

// Scores typed in by an admin, for custom matchups or to correct the live
// ones. Blank periods stay null. Live scores won't overwrite these.
export async function saveScoresAction(
  slug: string,
  gameId: string,
  scores: (PeriodScore | null)[]
): Promise<void> {
  const clean = parsePeriodScores(scores);
  if (scores.some((s, i) => s && !clean[i])) {
    throw new Error("Scores must be whole numbers, 0 or more");
  }
  await updateBoard(slug, gameId, { periodScores: clean, scoresManual: true });
}

// Back to live scores for a board tied to a schedule game.
export async function switchToLiveScoresAction(slug: string, gameId: string): Promise<void> {
  await updateBoard(slug, gameId, { periodScores: null, scoresManual: false });
}
