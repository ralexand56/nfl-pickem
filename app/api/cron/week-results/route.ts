import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  games,
  groupMembers,
  groups,
  picks,
  pushTokens,
  users,
  weekResultSends,
  weeklyTiebreakers,
} from "@/db/schema";
import { isSeasonActive } from "@/lib/group";
import { parseGroupSettings } from "@/lib/group-settings";
import { sendPushEach, type PushMessage } from "@/lib/push";
import { scoreUser } from "@/lib/scoring";
import { syncScoresMinimal } from "@/lib/server/syncScoresMinimal";
import {
  RESULTS_MAX_AGE_MS,
  RESULTS_MIN_AGE_MS,
  isResultsHour,
  rankPlayers,
  weekResultMessage,
} from "@/lib/week-results";
import { getWeekLabel } from "@/lib/weeks";

// Called every 15 minutes by the same GitHub Actions schedule, with the same
// secret, as pick-reminders. Once every game of a week is final, sends each
// player who has the phone app one notification with who won and where they
// finished. Phone only, no email.
export async function GET(req: Request) {
  const secret = process.env.PICK_REMINDER_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  if (!isResultsHour(now)) return NextResponse.json({ sent: 0, weeks: 0 });

  const lastKickoff = sql<Date>`max(${games.date})`;
  const recent = await db
    .select({ season: games.season, week: games.week })
    .from(games)
    .groupBy(games.season, games.week)
    .having(
      and(
        sql`${lastKickoff} >= ${new Date(now - RESULTS_MAX_AGE_MS).toISOString()}::timestamptz`,
        sql`${lastKickoff} <= ${new Date(now - RESULTS_MIN_AGE_MS).toISOString()}::timestamptz`
      )
    );

  let sent = 0;
  let failed = 0;
  let weeks = 0;
  for (const { season, week } of recent) {
    const loadGames = () =>
      db.select().from(games).where(and(eq(games.season, season), eq(games.week, week)));
    let gs = await loadGames();
    if (gs.some((g) => g.status !== "final")) {
      // Scores otherwise only sync when someone opens a leaderboard.
      try {
        await syncScoresMinimal({ seasonYear: season, week, force: true });
      } catch (error) {
        console.error("Score sync before week results failed:", season, week, error);
      }
      gs = await loadGames();
    }
    if (gs.some((g) => g.status !== "final" || g.homeScore == null || g.awayScore == null)) continue;
    weeks++;

    const allGroups = await db
      .select({ id: groups.id, slug: groups.slug, name: groups.name, settings: groups.settings })
      .from(groups);
    for (const group of allGroups) {
      const settings = parseGroupSettings(group.settings);
      if (week > 18 && !settings.includePlayoffs) continue;

      const [members, withApp, already] = await Promise.all([
        db
          .select({ id: users.id, name: users.name, off: groupMembers.weekResultsOff })
          .from(groupMembers)
          .innerJoin(users, eq(users.id, groupMembers.userId))
          .where(eq(groupMembers.groupId, group.id)),
        db
          .selectDistinct({ userId: pushTokens.userId })
          .from(pushTokens)
          .innerJoin(groupMembers, eq(groupMembers.userId, pushTokens.userId))
          .where(eq(groupMembers.groupId, group.id)),
        db
          .select({ userId: weekResultSends.userId })
          .from(weekResultSends)
          .where(
            and(
              eq(weekResultSends.groupId, group.id),
              eq(weekResultSends.season, season),
              eq(weekResultSends.week, week)
            )
          ),
      ]);
      const reachable = new Set(withApp.map((r) => r.userId));
      const done = new Set(already.map((r) => r.userId));
      const waiting = members.filter((m) => reachable.has(m.id) && !m.off && !done.has(m.id));
      if (waiting.length === 0) continue;
      if (!(await isSeasonActive(group.id, season))) continue;

      const [ps, tbs] = await Promise.all([
        db
          .select()
          .from(picks)
          .where(and(eq(picks.groupId, group.id), inArray(picks.gameId, gs.map((g) => g.id)))),
        settings.tiebreakerEnabled
          ? db
              .select()
              .from(weeklyTiebreakers)
              .where(
                and(
                  eq(weeklyTiebreakers.groupId, group.id),
                  eq(weeklyTiebreakers.season, season),
                  eq(weeklyTiebreakers.week, week)
                )
              )
          : [],
      ]);
      // Same players and order as the leaderboard page: current members who
      // picked at least one game.
      const played = new Set(ps.map((p) => p.userId));
      const ranked = rankPlayers(
        members
          .filter((m) => played.has(m.id))
          .map((m) => ({
            uid: m.id,
            name: m.name || "Member",
            ...scoreUser(m.id, gs, ps, tbs.find((t) => t.userId === m.id) ?? null),
          }))
      );

      const items = waiting.flatMap((m): { userId: string; message: PushMessage }[] => {
        const text = weekResultMessage({
          ranked,
          uid: m.id,
          groupName: group.name,
          weekLabel: getWeekLabel(week),
        });
        return text
          ? [{ userId: m.id, message: { ...text, path: `/g/${group.slug}/week/${season}/${week}/leaderboard` } }]
          : [];
      });
      if (items.length === 0) continue;

      // Claim first so overlapping runs can't double-send.
      const claimed = await db
        .insert(weekResultSends)
        .values(items.map((i) => ({ groupId: group.id, userId: i.userId, season, week })))
        .onConflictDoNothing()
        .returning({ userId: weekResultSends.userId });
      const mine = new Set(claimed.map((c) => c.userId));
      const reached = await sendPushEach(items.filter((i) => mine.has(i.userId)));
      sent += reached.size;

      // Release the ones that didn't go out so the next run can retry.
      const missed = [...mine].filter((id) => !reached.has(id));
      if (missed.length > 0) {
        failed += missed.length;
        await db
          .delete(weekResultSends)
          .where(
            and(
              eq(weekResultSends.groupId, group.id),
              eq(weekResultSends.season, season),
              eq(weekResultSends.week, week),
              inArray(weekResultSends.userId, missed)
            )
          );
      }
    }
  }
  return NextResponse.json({ sent, failed, weeks });
}
