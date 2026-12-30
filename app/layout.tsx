import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import SessionProvider from "./providers";
import { getUserGroups, getViewerId } from "@/lib/group";
import { APP_STORE_ID, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";
import SiteAnalytics from "@/components/SiteAnalytics";
import SiteFooter from "@/components/SiteFooter";
import AppBridge from "@/components/AppBridge";
import { getAppPlatform, isInApp } from "@/lib/in-app";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Display face: round, geometric, thin-to-bold. Headings, brand, big numbers.
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} · ${SITE_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Safari on iPhone shows its "get the app" banner.
  itunes: { appId: APP_STORE_ID },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME} · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_US",
    images: [
      {
        url: `${SITE_URL}/og`,
        width: 1200,
        height: 630,
        alt: `${SITE_NAME}: NFL pick’em for family & friends`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: [`${SITE_URL}/og`],
  },
};

// In the phone app the page runs edge to edge, so ask iOS for the real side
// insets: iPhone Duo keeps the clock and battery in a strip down one side.
// Without viewport-fit=cover, env(safe-area-inset-*) is always 0.
export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    ...((await isInApp()) && { viewportFit: "cover" as const }),
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewerId = await getViewerId();
  const groups = viewerId ? await getUserGroups(viewerId) : [];
  const inApp = (await getAppPlatform()) !== null;

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable}`}>
      <body className="font-sans min-h-screen">
        <SessionProvider>
          <Nav groups={groups} inApp={inApp} />
          <main
            className={
              inApp
                ? "pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
                : undefined
            }
          >
            {children}
          </main>
          {inApp ? <AppBridge signedIn={!!viewerId} /> : <SiteFooter signedIn={!!viewerId} />}
          <SiteAnalytics />
        </SessionProvider>
      </body>
    </html>
  );
}
