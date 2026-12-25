import { NextResponse, type NextRequest } from "next/server";
import { getViewerId } from "@/lib/group";
import { createLoginCode, isChallenge } from "@/lib/mobile-auth";
import { APP_AUTH_RETURN, CHALLENGE_COOKIE } from "@/lib/mobile-links";

// End of Google sign-in in the system browser: hand a one-time code back to
// the app, which redeems it in its web view (/api/mobile/redeem).
export async function GET(req: NextRequest) {
  const challenge = req.cookies.get(CHALLENGE_COOKIE)?.value;
  const userId = await getViewerId();
  const back = (params: Record<string, string>) => {
    const res = NextResponse.redirect(`${APP_AUTH_RETURN}?${new URLSearchParams(params)}`);
    res.cookies.delete(CHALLENGE_COOKIE);
    return res;
  };
  if (!isChallenge(challenge)) return back({ error: "expired" });
  if (!userId) return back({ error: "signin" });
  return back({ code: await createLoginCode(userId, challenge) });
}
