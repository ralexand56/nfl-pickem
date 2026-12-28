import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import Card from "@/components/ui/Card";
import { db } from "@/db";
import { users } from "@/db/schema";
import { deleteBlockers } from "@/lib/account";
import { getUserGroups, getViewerId } from "@/lib/group";
import { isInApp } from "@/lib/in-app";
import DeleteAccount from "./delete-account";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const userId = await getViewerId();
  if (!userId) redirect("/signin?callbackUrl=/account");
  const [[user], groups, blockers] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)),
    getUserGroups(userId),
    deleteBlockers(userId),
  ]);
  if (!user) redirect("/signin?callbackUrl=/account");
  // The phone app has no payment tracking, so it doesn't mention those records.
  const inApp = await isInApp();

  return (
    <div className="max-w-xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold text-text">Your account</h1>
      <Card className="p-6 space-y-1">
        <p className="font-medium text-text">{user.name ?? "No name"}</p>
        <p className="text-sm text-text-muted">{user.email}</p>
        {groups.length > 0 && (
          <p className="text-sm text-text-muted pt-2">
            Member of{" "}
            {groups.map((g, i) => (
              <span key={g.slug}>
                {i > 0 && ", "}
                <Link href={`/g/${g.slug}`} className="underline">
                  {g.name}
                </Link>
              </span>
            ))}
          </p>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="font-semibold text-text">Delete your account</h2>
        <p className="text-sm text-text-muted">
          This permanently deletes your account{inApp ? "" : ","}{" "}
          {inApp
            ? "and your picks and tiebreakers in every group."
            : "your picks and tiebreakers in every group, and your payment records."}{" "}
          Squares you claimed become open again. It
          can&apos;t be undone.
        </p>
        {blockers.length > 0 ? (
          <div className="rounded-control bg-warning-muted border border-warning p-3 text-sm text-text space-y-2">
            <p className="font-medium">First, sort out these groups:</p>
            <ul className="list-disc pl-5 space-y-1">
              {blockers.map((b) => (
                <li key={b.slug}>
                  <Link href={`/g/${b.slug}/admin`} className="underline">
                    {b.name}
                  </Link>
                  :{" "}
                  {b.reason === "auto-renew"
                    ? "turn off automatic renewal."
                    : "you're the only admin. Make another member an admin, or remove the other members."}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <DeleteAccount />
        )}
      </Card>
    </div>
  );
}
