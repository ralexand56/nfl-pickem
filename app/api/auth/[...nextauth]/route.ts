// app/api/auth/[...nextauth]/route.ts
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Email from "next-auth/providers/email";
// import Facebook from "next-auth/providers/facebook";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/db";
import { users } from "@/db/schema";
import { accounts, sessions, verificationTokens } from "@/db/auth-schema";

export const authOptions = {
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions, // optional if using JWT sessions
    verificationTokensTable: verificationTokens, // required for the Email magic-link provider
  }),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // Google verifies emails, so someone who first signed in by email
      // link or with Apple (from the phone app) can use Google later and
      // land in the same account, not "use the same account you used
      // before".
      allowDangerousEmailAccountLinking: true,
    }),
    Email({
      server: process.env.EMAIL_SERVER,
      from: process.env.EMAIL_FROM,
    }),
    // Facebook requires either manually adding every user as a Tester or
    // Business Verification to let the public log in - not worth it for
    // this app. Re-enable if that changes (credentials are already in
    // .env.local and Vercel).
    // Facebook({
    //   clientId: process.env.FACEBOOK_CLIENT_ID!,
    //   clientSecret: process.env.FACEBOOK_CLIENT_SECRET!,
    // }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async session({
      session,
      token,
    }: {
      session: import("next-auth").Session;
      token: import("next-auth/jwt").JWT;
    }) {
      if (session.user && token.sub) session.user.id = token.sub; // UUID string
      return session;
    },
  },
};

import type { NextAuthOptions } from "next-auth";

const handler = NextAuth(authOptions as NextAuthOptions);
export { handler as GET, handler as POST };
