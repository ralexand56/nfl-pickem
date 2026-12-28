"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import React, { useEffect } from "react";
import Button from "@/components/ui/Button";
import LogoMark from "@/components/Logo";
import type { GroupRole } from "@/db/schema";
import { forgetPushToken, postToApp, type AppTab } from "@/lib/app-bridge";

type User = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
};

export type NavGroup = {
  slug: string;
  name: string;
  role: GroupRole;
  squaresEnabled: boolean;
};

// inApp: shown inside the phone app (mobile/), which draws these page links
// as its own tab bar instead.
export default function Nav({ groups, inApp = false }: { groups: NavGroup[]; inApp?: boolean }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [currentWeek, setCurrentWeek] = React.useState<number | null>(null);
  const [currentSeason, setCurrentSeason] = React.useState<number | null>(null);
  const user = session?.user as User;

  // The group whose pages we're on, if any; otherwise the user's first group.
  const slugInPath = pathname.match(/^\/g\/([^/]+)/)?.[1];
  const group =
    groups.find((g) => g.slug === slugInPath) ?? (slugInPath ? null : groups[0]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/current-week", { cache: "no-store" });
        const j = await r.json();
        if (!cancelled) {
          setCurrentWeek(j.week ?? null);
          setCurrentSeason(j.season ?? null);
        }
      } catch {
        if (!cancelled) {
          setCurrentWeek(null);
          setCurrentSeason(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const base = group ? `/g/${group.slug}` : null;
  const weekPath =
    base && currentWeek != null && currentSeason != null
      ? `${base}/week/${currentSeason}/${currentWeek}`
      : null;

  // Tell the app which tabs to show for this group.
  const tabsKey = JSON.stringify([base, weekPath, group?.squaresEnabled, group?.role]);
  useEffect(() => {
    if (!inApp) return;
    const tabs: AppTab[] = [];
    if (base) {
      tabs.push({ key: "weeks", label: "Weeks", href: base });
      if (weekPath) {
        tabs.push({ key: "picks", label: "My Picks", href: weekPath });
        tabs.push({ key: "leaderboard", label: "Leaderboard", href: `${weekPath}/leaderboard` });
      }
      if (group?.squaresEnabled) tabs.push({ key: "squares", label: "Squares", href: `${base}/squares` });
      if (group?.role === "admin") tabs.push({ key: "admin", label: "Admin", href: `${base}/admin` });
    }
    postToApp({ type: "tabs", tabs });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inApp, tabsKey]);

  async function handleSignOut() {
    if (inApp) await forgetPushToken();
    await signOut({ callbackUrl: inApp ? "/app" : "/" });
  }

  const links = base && !inApp && (
    <>
      <Link href={base} className="hover:underline">
        Weeks
      </Link>
      {weekPath && (
        <>
          <Link href={`${weekPath}/leaderboard`} className="hover:underline">
            Leaderboard
          </Link>
          <Link href={weekPath} className="hover:underline">
            My Picks
          </Link>
        </>
      )}
      {group?.squaresEnabled && (
        <Link href={`${base}/squares`} className="hover:underline">
          Squares
        </Link>
      )}
      {group?.role === "admin" && (
        <Link href={`${base}/admin`} className="hover:underline">
          Admin
        </Link>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 bg-surface/80 backdrop-blur border-b border-border print:hidden">
      {/* Wraps instead of overflowing: brand, group and account share the top
          row; the page links drop to their own row until there's room
          (lg+) for everything on one line. */}
      <nav className="max-w-6xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href={base ?? "/"}
          className="font-display font-semibold text-xl text-text flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <LogoMark size={34} />
          The Pick&rsquo;em Club
          <span className="rounded bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-900">
            NFL
          </span>
        </Link>
        {groups.length > 1 ? (
          <select
            title="Switch group"
            value={group?.slug ?? ""}
            onChange={(e) => router.push(`/g/${e.target.value}`)}
            className="min-w-0 max-w-full px-2 py-1 rounded-control border border-border bg-surface text-sm text-text"
          >
            {!group && <option value="">Choose a group</option>}
            {groups.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>
        ) : (
          group && (
            <span className="min-w-0 truncate text-sm text-text-muted">{group.name}</span>
          )
        )}
        {links && (
          <div className="order-last basis-full lg:order-none lg:basis-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-muted">
            {links}
          </div>
        )}
        <div className="ml-auto flex items-center gap-3 shrink-0">
          {status === "loading" && (
            <span className="text-sm text-text-muted">…</span>
          )}
          {status !== "loading" && !user && pathname !== "/signin" && (
            <Button size="sm" onClick={() => signIn(undefined, { callbackUrl: pathname })}>
              Sign in
            </Button>
          )}
          {user && (
            <>
              <span className="text-sm text-text hidden xl:inline">
                {user.name ?? user.email}
              </span>
              {user.image && (
                <Image
                  src={user.image}
                  alt="avatar"
                  width={32}
                  height={32}
                  className="rounded-full border border-border"
                />
              )}
              <Link href="/account" className="text-sm text-text-muted hover:underline">
                Account
              </Link>
              <Button size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
