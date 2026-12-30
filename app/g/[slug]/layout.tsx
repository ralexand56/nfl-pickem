import type { ReactNode } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { safeGroupPath } from "@/lib/return-path";
import { GroupProvider } from "@/components/GroupProvider";
import GroupNote from "@/components/GroupNote";
import GetAppPrompt from "@/components/GetAppPrompt";
import { getGroupContext, getViewerId, isSeasonActive } from "@/lib/group";
import { getCurrentNfl } from "@/lib/server";
import { isInApp } from "@/lib/in-app";

// Private to members; keep out of search results.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function GroupLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!(await getViewerId())) {
    // Back to the exact page they opened (set by middleware.ts), e.g. a
    // squares board, not just the group's home.
    const requested = safeGroupPath(slug, (await headers()).get("x-request-path"));
    redirect(`/signin?callbackUrl=${encodeURIComponent(requested ?? `/g/${slug}`)}`);
  }
  // Non-members get the same 404 as a group that doesn't exist, so group
  // slugs can't be probed.
  const ctx = await getGroupContext(slug);
  if (!ctx) notFound();

  const { season } = await getCurrentNfl();
  const inactiveSeason =
    season != null && !(await isSeasonActive(ctx.group.id, season)) ? season : null;
  const inApp = await isInApp();

  return (
    <GroupProvider
      group={{
        slug: ctx.group.slug,
        name: ctx.group.name,
        isAdmin: ctx.viewer.isAdmin,
        settings: ctx.settings,
      }}
    >
      {inactiveSeason && (
        <div className="bg-warning-muted text-text text-sm text-center px-4 py-2">
          {ctx.viewer.isAdmin && inApp ? (
            <>
              {ctx.group.name} isn&apos;t active for the {inactiveSeason} season, so
              members can&apos;t make picks yet.
            </>
          ) : ctx.viewer.isAdmin ? (
            <>
              {ctx.group.name} isn&apos;t active for the {inactiveSeason} season.{" "}
              <a href={`/g/${slug}/admin`} className="underline font-medium">
                Renew for $10
              </a>{" "}
              so everyone can make picks.
            </>
          ) : (
            <>
              {ctx.group.name} isn&apos;t active for the {inactiveSeason} season yet.
              You can look around, but picks open once your admin renews.
            </>
          )}
        </div>
      )}
      {!inApp && <GetAppPrompt />}
      <GroupNote
        slug={ctx.group.slug}
        note={ctx.settings.groupNote}
        rulesHref={`/g/${slug}/rules`}
      />
      {children}
    </GroupProvider>
  );
}
