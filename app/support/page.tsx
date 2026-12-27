import type { Metadata } from "next";
import Card from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Support",
  description: "Help with The Pick'em Club website and iPhone and Android apps.",
  alternates: { canonical: "/support" },
};

const EMAIL = "ralexand56@gmail.com";

function Question({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-semibold text-text mb-1">{q}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export default function Support() {
  return (
    <main className="max-w-2xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6 text-text">Support</h1>
      <Card className="space-y-5 text-text-muted">
        <p>
          Need help with The Pick&apos;em Club on the web or in the app? Email{" "}
          <a href={`mailto:${EMAIL}`} className="text-link hover:underline">
            {EMAIL}
          </a>{" "}
          and you&apos;ll usually hear back within a day.
        </p>

        <Question q="How do I join a group?">
          <p>
            Groups are invite-only. Ask your group&apos;s admin for their invite
            link or their 6-character group code. In the app, sign in and enter
            the code or paste the link.
          </p>
        </Question>

        <Question q="How do I start a new group?">
          <p>
            New groups are started on the website at thepickemclub.com. Once
            your group exists, everyone can play in the app.
          </p>
        </Question>

        <Question q="I'm not getting pick reminders">
          <p>
            In the app, make sure notifications are allowed for Pick&apos;em Club
            in your phone&apos;s Settings. If you stopped reminder emails, open the
            &quot;stop automatic reminders&quot; link from any reminder email and
            choose Turn them back on.
          </p>
        </Question>

        <Question q="My pick didn't save">
          <p>
            Picks lock when each game starts. If a pick you made before kickoff
            is missing, email us with your group name and the game, and we&apos;ll
            look into it.
          </p>
        </Question>

        <Question q="How do I delete my account?">
          <p>
            Open Account (from the menu), then Delete your account. This removes
            your account and your picks. If you&apos;re the only admin of a group
            with other members, make someone else an admin first.
          </p>
        </Question>

        <p>
          See also the{" "}
          <a href="/privacy" className="text-link hover:underline">
            Privacy Policy
          </a>{" "}
          and{" "}
          <a href="/terms" className="text-link hover:underline">
            Terms of Service
          </a>
          .
        </p>
      </Card>
    </main>
  );
}
