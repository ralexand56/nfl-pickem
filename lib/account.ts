// What stops someone deleting their account (app/account).
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { groupMembers, groups } from "@/db/schema";

export type DeleteBlocker = { slug: string; name: string; reason: "only-admin" | "auto-renew" };

// Groups that would be left stranded: ones where the viewer is the only
// admin but there are other members, or ones still set to renew (and
// charge their card) automatically.
export async function deleteBlockers(userId: string): Promise<DeleteBlocker[]> {
  const adminOf = await db
    .select({
      id: groups.id,
      slug: groups.slug,
      name: groups.name,
      autoRenew: groups.autoRenew,
      otherAdmins: sql<number>`(select count(*) from ${groupMembers} m where m.group_id = ${groups.id} and m.role = 'admin' and m.user_id <> ${userId})`.mapWith(Number),
      otherMembers: sql<number>`(select count(*) from ${groupMembers} m where m.group_id = ${groups.id} and m.user_id <> ${userId})`.mapWith(Number),
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(and(eq(groupMembers.userId, userId), eq(groupMembers.role, "admin")));
  return adminOf.flatMap((g): DeleteBlocker[] => {
    if (g.autoRenew) return [{ slug: g.slug, name: g.name, reason: "auto-renew" }];
    if (g.otherAdmins === 0 && g.otherMembers > 0) {
      return [{ slug: g.slug, name: g.name, reason: "only-admin" }];
    }
    return [];
  });
}
