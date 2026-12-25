import { NextResponse } from "next/server";
import { ANDROID_PACKAGE } from "@/lib/app-links";

// Android App Links: lets the phone app open thepickemclub.com links.
// ANDROID_CERT_SHA256 is the app signing certificate's SHA-256 fingerprint
// (Play Console > App integrity), comma-separated if there's more than one.
export function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (fingerprints.length === 0) return NextResponse.json([]);
  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: ANDROID_PACKAGE,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    { headers: { "cache-control": "public, max-age=3600" } }
  );
}
