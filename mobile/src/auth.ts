// Google and Apple sign-in for the web view. Both end with a one-time code
// from the site, redeemed in the web view at /api/mobile/redeem with our
// verifier (the site only ever saw its SHA-256, the challenge).
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { AUTH_RETURN, SITE_URL } from "./config";

const toBase64Url = (b64: string) => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function makePkce() {
  const bytes = Crypto.getRandomBytes(32);
  const verifier = toBase64Url(btoa(String.fromCharCode(...bytes)));
  const challenge = toBase64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    })
  );
  return { verifier, challenge };
}

function redeemUrl(code: string, verifier: string, next: string) {
  const q = new URLSearchParams({ code, verifier, next });
  return `${SITE_URL}/api/mobile/redeem?${q}`;
}

export type SignInResult =
  | { ok: true; url: string }
  | { ok: false; cancelled: boolean; message?: string };

// Google in the system browser (Google blocks sign-in inside web views).
export async function signInWithGoogle(next: string): Promise<SignInResult> {
  const { verifier, challenge } = await makePkce();
  const result = await WebBrowser.openAuthSessionAsync(
    `${SITE_URL}/api/mobile/start?challenge=${challenge}`,
    AUTH_RETURN,
    { preferEphemeralSession: true }
  );
  if (result.type !== "success") return { ok: false, cancelled: true };
  const params = new URL(result.url).searchParams;
  const code = params.get("code");
  if (!code) return { ok: false, cancelled: false, message: "Google sign-in didn't finish." };
  return { ok: true, url: redeemUrl(code, verifier, next) };
}

// Sign in with Apple: the system sheet, then the site checks Apple's token.
export async function signInWithApple(next: string): Promise<SignInResult> {
  const { verifier, challenge } = await makePkce();
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
  } catch (e) {
    const code = (e as { code?: string }).code;
    return { ok: false, cancelled: code === "ERR_REQUEST_CANCELED" };
  }
  if (!credential.identityToken) {
    return { ok: false, cancelled: false, message: "Apple didn't return a sign-in token." };
  }
  try {
    const res = await fetch(`${SITE_URL}/api/mobile/apple`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identityToken: credential.identityToken,
        challenge,
        fullName: credential.fullName
          ? { givenName: credential.fullName.givenName, familyName: credential.fullName.familyName }
          : null,
      }),
    });
    const body = (await res.json().catch(() => null)) as { code?: string; error?: string } | null;
    if (!res.ok || !body?.code) {
      return { ok: false, cancelled: false, message: body?.error ?? "Apple sign-in didn't finish." };
    }
    return { ok: true, url: redeemUrl(body.code, verifier, next) };
  } catch {
    return { ok: false, cancelled: false, message: "Couldn't reach The Pick'em Club. Check your connection." };
  }
}
