import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Card from "@/components/ui/Card";
import { getUserGroups, getViewerId } from "@/lib/group";
import JoinLinkForm from "./join-link-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false, follow: false },
};

// Where the phone app (mobile/) starts: straight to your group, to sign-in,
// or, for someone in no group yet, a place to open their invite link.
export default async function AppHome() {
  const viewerId = await getViewerId();
  if (!viewerId) redirect("/signin?callbackUrl=/app");
  const groups = await getUserGroups(viewerId);
  if (groups.length > 0) redirect(`/g/${groups[0].slug}`);

  return (
    <div className="max-w-md mx-auto p-6">
      <Card className="p-6 space-y-4">
        <h1 className="text-2xl font-bold text-text">You&apos;re not in a group yet</h1>
        <p className="text-text-muted">
          Groups are invite-only. Open the invite link your group&apos;s admin sent you,
          or paste it here.
        </p>
        <JoinLinkForm />
      </Card>
    </div>
  );
}
