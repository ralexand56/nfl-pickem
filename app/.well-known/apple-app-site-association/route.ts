import { NextResponse } from "next/server";
import { APP_LINK_PATHS, IOS_BUNDLE_ID } from "@/lib/app-links";

// iOS Universal Links: lets the phone app open thepickemclub.com links.
// Needs APPLE_TEAM_ID (Apple Developer > Membership).
export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new NextResponse("Not found", { status: 404 });
  const appID = `${team}.${IOS_BUNDLE_ID}`;
  return NextResponse.json(
    {
      applinks: {
        details: [
          {
            appIDs: [appID],
            // "/g/" covers everything under it; "/app" matches only itself.
            components: APP_LINK_PATHS.map((p) => ({ "/": p.endsWith("/") ? `${p}*` : p })),
          },
        ],
      },
      webcredentials: { apps: [appID] },
    },
    { headers: { "cache-control": "public, max-age=3600" } }
  );
}
