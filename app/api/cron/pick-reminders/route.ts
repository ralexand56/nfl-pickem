import { NextResponse } from "next/server";
import { and, eq, gte, inArray, lte, or } from "drizzle-orm";
import { db } from "@/db";
import {
  adminDigestSends,
  autoPickReminders,
  games,
  groupMembers,
  groups,
  pickReminders,
  picks,
  pushTokens,
  users,
  weeklyTiebreakers,
} from "@/db/schema";
import { isSeasonActive } from "@/lib/group";
import { parseGroupSettings } from "@/lib/group-settings";
import {
  RECENT_MANUAL_MS,
  dueAtLock,
  isDigestDue,
  isReminderDue,
  reminderLocks,
} from "@/lib/auto-reminders";
import { getPickStatus, pickStatusSummary } from "@/lib/pick-status";
import { kickoffLabel } from "@/lib/pick-sheets";
import { getWeekLabel } from "@/lib/weeks";
import { sendPickReminder, sendUnfinishedDigest } from "@/lib/email";
import { sendPush } from "@/lib/push";
import { reminderOneClickUrl, reminderStopUrl } from "@/lib/reminder-links";

// Called about every 15 minutes on game days by a GitHub Actions schedule
// (.github/workflows/pick-reminders.yml), which sends
// "Authorization: Bearer $PICK_REMINDER_SECRET". Emails members who started
// a week's picks but still have something that locks within about an hour,
// sends a phone notification (no email) to members with the app who haven't
// started, about an hour before the week's first lock, and, 15 to 30
// minutes before a week's first lock, tells each admin who still hasn't
// finished.
export async function GET(req: Request) {
  const secret = process.env.PICK_REMINDER_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  // Weeks with a kickoff in the next two hours are the only ones that can
  // have a lock in the reminder window.
  const soon = await db
    .selectDistinct({ season: games.season, week: games.week })
    .from(games)
    .where(and(gte(games.date, new Date(now)), lte(games.date, new Date(now + 2 * 60 * 60 * 1000))));
  if (soon.length === 0) return NextResponse.json({ sent: 0, weeks: 0 });

  const weekGames = await db
    .select()
    .from(games)
    .where(or(...soon.map((w) => and(eq(games.season, w.season), eq(games.week, w.week)))));
  const allGroups = await db.select({ id: groups.id, slug: groups.slug, name: groups.name, settings: groups.settings }).from(groups);

  let sent = 0;
  let failed = 0;
  let digests = 0;
  for (const group of allGroups) {
    const settings = parseGroupSettings(group.settings);

    for (const { season, week } of soon) {
      const gs = weekGames.filter((g) => g.season === season && g.week === week);
      const locks = reminderLocks(gs, settings);
      const dueLocks = locks.filter((l) => isReminderDue(l, now));
      const digestDue = locks[0] !== undefined && isDigestDue(locks[0], now);
      if (dueLocks.length === 0 && !digestDue) continue;
      if (!(await isSeasonActive(group.id, season))) continue;

      const [allMembers, weekPicks, tiebreakers, recentManual] = await Promise.all([
        db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: groupMembers.role,
            autoRemindersOff: groupMembers.autoRemindersOff,
            unfinishedDigestOff: groupMembers.unfinishedDigestOff,
          })
          .from(groupMembers)
          .innerJoin(users, eq(users.id, groupMembers.userId))
          .where(eq(groupMembers.groupId, group.id)),
        db
          .select({ userId: picks.userId, gameId: picks.gameId })
          .from(picks)
          .where(and(eq(picks.groupId, group.id), inArray(picks.gameId, gs.map((g) => g.id)))),
        db
          .select({ userId: weeklyTiebreakers.userId })
          .from(weeklyTiebreakers)
          .where(
            and(
              eq(weeklyTiebreakers.groupId, group.id),
              eq(weeklyTiebreakers.season, season),
              eq(weeklyTiebreakers.week, week)
            )
          ),
        db
          .select({ userId: pickReminders.userId })
          .from(pickReminders)
          .where(
            and(
              eq(pickReminders.groupId, group.id),
              eq(pickReminders.season, season),
              eq(pickReminders.week, week),
              gte(pickReminders.sentAt, new Date(now - RECENT_MANUAL_MS))
            )
          ),
      ]);
      const skipRecent = new Set(recentManual.map((r) => r.userId));
      const members = settings.autoRemindersEnabled
        ? allMembers.filter((m) => !m.autoRemindersOff)
        : [];

      // Admins hear who hasn't finished once a week, just before the first lock.
      if (digestDue) {
        const result = await sendDigests({
          group,
          season,
          week,
          lockAt: locks[0],
          gs,
          settings,
          allMembers,
          weekPicks,
          tiebreakers,
          now,
        });
        digests += result.sent;
        failed += result.failed;
      }

      // Members who haven't started hear only by phone, and only before the
      // week's first lock, so look up who has the app signed in.
      const firstLockDue = locks[0] !== undefined && dueLocks.includes(locks[0]);
      const withApp =
        firstLockDue && members.length > 0
          ? new Set(
              (
                await db
                  .selectDistinct({ userId: pushTokens.userId })
                  .from(pushTokens)
                  .where(inArray(pushTokens.userId, members.map((m) => m.id)))
              ).map((r) => r.userId)
            )
          : new Set<string>();

      for (const lockAt of dueLocks) {
        for (const m of members) {
          if (skipRecent.has(m.id)) continue;
          const pickedGameIds = new Set(
            weekPicks.filter((p) => p.userId === m.id).map((p) => p.gameId)
          );
          const hasTiebreaker = tiebreakers.some((t) => t.userId === m.id);
          const started = pickedGameIds.size > 0 || hasTiebreaker;
          // Started: email plus push. Not started: a push before the first
          // lock only, to people with the app.
          if (started ? !m.email : lockAt !== locks[0] || !withApp.has(m.id)) continue;
          if (!dueAtLock({ lockAt, games: gs, settings, pickedGameIds, hasTiebreaker }).any) continue;

          // Claim first so overlapping runs can't double-send.
          const claimed = await db
            .insert(autoPickReminders)
            .values({ groupId: group.id, userId: m.id, lockAt: new Date(lockAt) })
            .onConflictDoNothing()
            .returning({ userId: autoPickReminders.userId });
          if (claimed.length === 0) continue;

          const status = getPickStatus({ games: gs, pickedGameIds, hasTiebreaker, settings, nowMs: now });
          const deadline = kickoffLabel(new Date(lockAt));
          const path = `/g/${group.slug}/week/${season}/${week}`;
          try {
            // Email, plus a push to any phone they use the app on. Either
            // one getting through counts as reminded.
            const weekLabel = getWeekLabel(week);
            const emailing = started
              ? sendPickReminder({
                    to: m.email!,
                    groupName: group.name,
                    weekLabel: getWeekLabel(week),
                    summary: pickStatusSummary(status),
                    deadline: `${deadline.day}, ${deadline.time}`,
                    path,
                    automatic: {
                      stopUrl: reminderStopUrl(group.id, m.id),
                      oneClickUrl: reminderOneClickUrl(group.id, m.id),
                    },
                  }).then(
                    () => true,
                    (error) => {
                      console.error("Automatic pick reminder email failed:", m.id, error);
                      return false;
                    }
                  )
              : Promise.resolve(false);
            const [emailed, pushed] = await Promise.all([
              emailing,
              sendPush([m.id], {
                title: `${weekLabel} picks lock soon`,
                body: started
                  ? `${group.name}: ${pickStatusSummary(status)}. Locks ${deadline.day}, ${deadline.time}.`
                  : `${group.name}: you haven't made your ${weekLabel} picks yet. The first game locks ${deadline.day}, ${deadline.time}.`,
                path,
              }),
            ]);
            if (!emailed && pushed.size === 0) throw new Error("Neither email nor push went out");
            sent++;
            // Shows as "reminded recently" in the admin's Remind panel.
            const sentAt = new Date();
            await db
              .insert(pickReminders)
              .values({ groupId: group.id, userId: m.id, season, week, sentAt })
              .onConflictDoUpdate({
                target: [pickReminders.groupId, pickReminders.userId, pickReminders.season, pickReminders.week],
                set: { sentAt },
              });
          } catch (error) {
            failed++;
            console.error("Automatic pick reminder failed:", m.id, error);
            // Release the claim so the next run can retry.
            await db
              .delete(autoPickReminders)
              .where(
                and(
                  eq(autoPickReminders.groupId, group.id),
                  eq(autoPickReminders.userId, m.id),
                  eq(autoPickReminders.lockAt, new Date(lockAt))
                )
              );
          }
        }
      }
    }
  }
  return NextResponse.json({ sent, digests, failed, weeks: soon.length });
}

async function sendDigests({
  group,
  season,
  week,
  lockAt,
  gs,
  settings,
  allMembers,
  weekPicks,
  tiebreakers,
  now,
}: {
  group: { id: string; slug: string; name: string };
  season: number;
  week: number;
  lockAt: number;
  gs: (typeof games.$inferSelect)[];
  settings: ReturnType<typeof parseGroupSettings>;
  allMembers: {
    id: string;
    name: string | null;
    email: string | null;
    role: string;
    unfinishedDigestOff: boolean;
  }[];
  weekPicks: { userId: string; gameId: string }[];
  tiebreakers: { userId: string }[];
  now: number;
}) {
  // Started (a pick or a guess) but not finished, and still able to finish.
  const unfinished = allMembers
    .map((m) => {
      const pickedGameIds = new Set(
        weekPicks.filter((p) => p.userId === m.id).map((p) => p.gameId)
      );
      const hasTiebreaker = tiebreakers.some((t) => t.userId === m.id);
      const status = getPickStatus({ games: gs, pickedGameIds, hasTiebreaker, settings, nowMs: now });
      const started = pickedGameIds.size > 0 || hasTiebreaker;
      return { m, status, started };
    })
    .filter(({ status, started }) => started && !status.complete && status.canStillFinish)
    .map(({ m, status }) => ({ name: m.name || "Member", summary: pickStatusSummary(status) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (unfinished.length === 0) return { sent: 0, failed: 0 };

  const admins = allMembers.filter((m) => m.role === "admin" && m.email && !m.unfinishedDigestOff);
  let sent = 0;
  let failed = 0;
  for (const admin of admins) {
    const claimed = await db
      .insert(adminDigestSends)
      .values({ groupId: group.id, userId: admin.id, lockAt: new Date(lockAt) })
      .onConflictDoNothing()
      .returning({ userId: adminDigestSends.userId });
    if (claimed.length === 0) continue;

    const deadline = kickoffLabel(new Date(lockAt));
    const path = `/g/${group.slug}/week/${season}/${week}`;
    const n = unfinished.length;
    try {
      const [emailed, pushed] = await Promise.all([
        sendUnfinishedDigest({
          to: admin.email!,
          groupName: group.name,
          weekLabel: getWeekLabel(week),
          deadline: `${deadline.day}, ${deadline.time}`,
          members: unfinished,
          remindersOn: settings.autoRemindersEnabled,
          path,
          settingsPath: `/g/${group.slug}/admin`,
        }).then(
          () => true,
          (error) => {
            console.error("Unfinished-picks email to admin failed:", admin.id, error);
            return false;
          }
        ),
        sendPush([admin.id], {
          title: `${n} ${n === 1 ? "member hasn't" : "members haven't"} finished`,
          body: `${group.name}, ${getWeekLabel(week)}: ${unfinished
            .slice(0, 5)
            .map((u) => u.name)
            .join(", ")}${n > 5 ? ` and ${n - 5} more` : ""}. Picks lock ${deadline.time}.`,
          path,
        }),
      ]);
      if (!emailed && pushed.size === 0) throw new Error("Neither email nor push went out");
      sent++;
    } catch (error) {
      failed++;
      console.error("Unfinished-picks email to admin failed:", admin.id, error);
      // Release the claim so the next run can retry.
      await db
        .delete(adminDigestSends)
        .where(
          and(
            eq(adminDigestSends.groupId, group.id),
            eq(adminDigestSends.userId, admin.id),
            eq(adminDigestSends.lockAt, new Date(lockAt))
          )
        );
    }
  }
  return { sent, failed };
}
