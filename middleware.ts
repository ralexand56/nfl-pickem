import { NextResponse, type NextRequest } from "next/server";

// Group pages are private. When a signed-out visitor opens one, the group
// layout sends them to sign in; this passes along the exact page they asked
// for (a layout can't see the URL), so they come back to it afterwards.
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-request-path", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/g/:path*"],
};
