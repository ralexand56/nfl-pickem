"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { postToApp } from "@/lib/app-bridge";

// Only rendered inside the phone app (see app/layout.tsx). On each page,
// tells the app whether someone is signed in, so it can register the
// device for notifications.
export default function AppBridge({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    postToApp({ type: "ready", signedIn });
  }, [signedIn, pathname]);
  return null;
}
