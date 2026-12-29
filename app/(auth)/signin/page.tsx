"use client";
import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { postToApp, useAppPlatform } from "@/lib/app-bridge";

// useSearchParams needs a Suspense boundary to keep this page prerenderable.
export default function SignIn() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [codeForm, setCodeForm] = useState(false);
  const params = useSearchParams();
  // Only same-site paths, so the param can't bounce people to another site.
  const requested = params.get("callbackUrl");
  const callbackUrl =
    requested?.startsWith("/") && !requested.startsWith("//") ? requested : "/";
  // In the phone app, Google and Apple sign-in happen outside the web view
  // (Google blocks embedded browsers), and the app brings us back here.
  const app = useAppPlatform();
  const appError = params.get("error") === "app";

  async function sendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    // Our own domain has no mailboxes, so a link sent there never arrives. In
    // the app that's a store reviewer with the demo account: ask for the code.
    if (app && email.trim().toLowerCase().endsWith("@thepickemclub.com")) {
      setCodeForm(true);
      return;
    }
    await signIn("email", { email, callbackUrl, redirect: false });
    setSent(true);
  }

  function google() {
    if (app) postToApp({ type: "signin", provider: "google", next: callbackUrl });
    else signIn("google", { callbackUrl });
  }

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-bg">
      <Card className="max-w-sm w-full p-8">
        <h1 className="text-2xl font-bold mb-6 text-center text-text">Sign in</h1>
        {appError && (
          <p className="text-sm text-danger text-center mb-4">
            Sign-in didn&apos;t finish. Please try again.
          </p>
        )}
        {app === "ios" && (
          <button
            type="button"
            onClick={() => postToApp({ type: "signin", provider: "apple", next: callbackUrl })}
            className="w-full py-3 mb-3 rounded-control bg-black text-white font-medium flex items-center justify-center gap-2"
          >
            <AppleLogo />
            Sign in with Apple
          </button>
        )}
        <Button variant="primary" className="w-full py-3" onClick={google}>
          Continue with Google
        </Button>

        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-text-muted">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        {codeForm ? (
          <CodeSignIn email={email} setEmail={setEmail} callbackUrl={callbackUrl} />
        ) : sent ? (
          <p className="text-sm text-text-muted text-center">
            Check <span className="text-text font-medium">{email}</span> for a
            sign-in link.
          </p>
        ) : (
          <form onSubmit={sendMagicLink} className="space-y-3">
            <Input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full"
            />
            <Button type="submit" variant="outline" className="w-full py-3">
              Continue with Email
            </Button>
          </form>
        )}

        {app && !codeForm && (
          <button
            type="button"
            onClick={() => setCodeForm(true)}
            className="block mx-auto mt-4 text-xs text-text-muted underline"
          >
            Have a sign-in code?
          </button>
        )}

        {/* Facebook login disabled - requires manually adding every user as
            a Tester or Business Verification to let the public log in.
            Re-enable in app/api/auth/[...nextauth]/route.ts if that changes.
        <Button
          className="w-full py-3 mt-3 bg-[#4267B2] text-white hover:opacity-90 border-transparent"
          onClick={() => signIn("facebook", { callbackUrl })}
        >
          Continue with Facebook
        </Button>
        */}
      </Card>
    </div>
  );
}

// The demo account for app reviewers (see app/api/mobile/review-login).
function CodeSignIn({
  email,
  setEmail,
  callbackUrl,
}: {
  email: string;
  setEmail: (v: string) => void;
  callbackUrl: string;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/mobile/review-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.href = callbackUrl === "/" ? "/app" : callbackUrl;
      return;
    }
    setBusy(false);
    setError((await res?.json().catch(() => null))?.error ?? "Couldn't sign in.");
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-text-muted text-center">
        Enter your email and the sign-in code you were given.
      </p>
      <Input
        type="email"
        required
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="w-full"
      />
      <Input
        required
        placeholder="Sign-in code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoCapitalize="off"
        autoCorrect="off"
        className="w-full"
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="outline" className="w-full py-3" disabled={busy}>
        {busy ? "Signing in…" : "Sign in with code"}
      </Button>
    </form>
  );
}

function AppleLogo() {
  return (
    <svg width="16" height="19" viewBox="0 0 16 19" aria-hidden="true" fill="currentColor">
      <path d="M13.2 10.1c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM10.8 3c.7-.8 1.1-1.9 1-3-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.2-.6 2.9-1.4z" />
    </svg>
  );
}
