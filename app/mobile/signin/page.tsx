"use client";
import { useEffect } from "react";
import { signIn } from "next-auth/react";

// Opened by /api/mobile/start in the system browser, never in the app's web
// view: starts Google sign-in right away and comes back through
// /api/mobile/handoff, which returns to the app.
export default function MobileSignIn() {
  useEffect(() => {
    signIn("google", { callbackUrl: "/api/mobile/handoff" });
  }, []);
  return (
    <div className="min-h-screen grid place-items-center p-6 text-text-muted">
      Opening Google…
    </div>
  );
}
