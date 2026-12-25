import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { groupMembers, groups } from "@/db/schema";
import { getViewerId } from "@/lib/group";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { joinGroupAction } from "./actions";
import Link from "next/link";
import { safeGroupPath } from "@/lib/return-path";
import { isInApp } from "@/lib/in-app";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Join a group",
  robots: { index: false, follow: false },
};

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ agree?: string; next?: string }>;
}) {
  const { token } = await params;
  const { agree, next } = await searchParams;
  const inApp = await isInApp();

  const [group] = await db
    .select({ id: groups.id, slug: groups.slug, name: groups.name })
    .from(groups)
    .where(eq(groups.inviteToken, token));

  if (!group) {
    return (
      <main className="max-w-md mx-auto p-6">
        <Card>
          <h1 className="text-xl font-semibold text-text mb-2">Invite link expired</h1>
          <p className="text-text-muted">
            This invite link isn&apos;t valid anymore. Ask your group&apos;s admin
            for a new one.
          </p>
        </Card>
      </main>
    );
  }

  // An invite can open a page of the group after joining, e.g. a squares
  // board ("/join/<token>?next=/g/<slug>/squares/<board>").
  const after = safeGroupPath(group.slug, next);
  const here = `/join/${token}${after ? `?next=${encodeURIComponent(after)}` : ""}`;

  const viewerId = await getViewerId();
  if (!viewerId) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);

  const [already] = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, viewerId))
    );
  if (already) redirect(after ?? `/g/${group.slug}`);

  const [{ members }] = await db
    .select({ members: count() })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, group.id));

  return (
    <main className="max-w-md mx-auto p-6">
      <Card className="p-6 text-center">
        <p className="text-sm text-text-muted mb-1">You&apos;re invited to</p>
        <h1 className="text-2xl font-bold text-text mb-1">{group.name}</h1>
        <p className="text-sm text-text-muted mb-6">
          {members} {members === 1 ? "member" : "members"} · NFL pick&apos;em on The
          Pick&apos;em Club
        </p>
        <form action={joinGroupAction.bind(null, token)} className="space-y-4 text-left">
          {after && <input type="hidden" name="next" value={after} />}
          <label className="flex items-start gap-2 text-sm text-text cursor-pointer">
            <input type="checkbox" name="agree" className="mt-1" required />
            <span>
              I&apos;m 18 or older (or joining with a parent or guardian&apos;s
              permission) and I agree to the{" "}
              <a href="/terms" target="_blank" className="text-link underline">
                Terms of Service
              </a>
              .
            </span>
          </label>
          {agree === "required" && (
            <p className="text-sm text-danger">Please check the box to continue.</p>
          )}
          <Button variant="primary" className="w-full py-3" type="submit">
            Join group
          </Button>
        </form>
      </Card>
      <div className="mt-6 text-center text-sm text-text-muted space-y-1">
        <p>
          The Pick’em Club runs private NFL pick’em groups for family and
          friends: weekly picks, automatic scoring and a live leaderboard.
        </p>
        {!inApp && <p>
          Want one for your office or friends?{" "}
          <Link
            href="/start?utm_source=invite_page&utm_medium=in_app"
            className="font-semibold text-text underline decoration-accent-500 underline-offset-4"
          >
            Start your own group
          </Link>
        </p>}
      </div>
    </main>
  );
}
