"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AppStoreBadge from "@/components/AppStoreBadge";

const KEY = "pc:hide-get-app";

// Tells members on the website about the iPhone app. The app matches people
// by email, so it names the one to use: another address (or Apple's "Hide My
// Email") would open a second, group-less account. Not shown on Android,
// which has no app yet. Hidden for good once dismissed in this browser.
export default function GetAppPrompt() {
  const [hidden, setHidden] = useState(true);
  const email = useSession().data?.user?.email;

  useEffect(() => {
    if (/android/i.test(navigator.userAgent)) return;
    try {
      setHidden(localStorage.getItem(KEY) === "1");
    } catch {
      setHidden(false);
    }
  }, []);

  if (hidden) return null;

  return (
    <div className="border-b border-accent-100 bg-accent-50 text-text print:hidden">
      <div className="max-w-4xl mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm sm:flex-1">
          <span className="font-semibold">The iPhone app is here, and it&apos;s free.</span>{" "}
          Sign in with the same email you use here
          {email && (
            <>
              {" "}(<span className="font-medium break-words">{email}</span>)
            </>
          )}{" "}
          and your group will be waiting. No code needed. If you sign in with
          Apple, don&apos;t choose Hide My Email.
        </p>
        <div className="flex items-center gap-2">
          <AppStoreBadge />
          <button
            type="button"
            onClick={() => {
              setHidden(true);
              try {
                localStorage.setItem(KEY, "1");
              } catch {}
            }}
            className="rounded-control px-2 py-1.5 text-sm text-text-muted hover:bg-surface-muted"
            aria-label="Dismiss iPhone app message"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
