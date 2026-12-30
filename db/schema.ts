// db/schema.ts
import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  timestamp,
  boolean,
  unique,
  uuid,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// --- USERS (UUID with default + emailVerified) ---
export const users = pgTable("users", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { withTimezone: true }),
  image: text("image"),
  // Last time they agreed to the Terms and confirmed their age (start/join).
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
});

// --- Groups: each family/office pool is a group. People-generated data
// (picks, tiebreakers, payments, squares) belongs to exactly one group; the
// NFL schedule (games) is shared by everyone.
export const groups = pgTable("groups", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  inviteToken: text("invite_token").notNull().unique(),
  // Short code that works like the invite link (lib/join-code.ts, 0018).
  joinCode: text("join_code").unique(),
  settings: jsonb("settings").notNull().default({}),
  // Never needs to pay for a season. Set only by migration (see 0007).
  compedForever: boolean("comped_forever").notNull().default(false),
  // Where the buyer first came from (see lib/attribution.ts, migration 0009).
  firstTouch: jsonb("first_touch"),
  // Optional auto-renewal via a Stripe subscription (migration 0010).
  autoRenew: boolean("auto_renew").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  renewsAt: timestamp("renews_at", { withTimezone: true }),
  renewalReminderSeason: integer("renewal_reminder_season"),
  createdBy: uuid("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type GroupRole = "admin" | "member";

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<GroupRole>().notNull().default("member"),
    // Set from the "stop automatic reminders" link in a reminder email.
    autoRemindersOff: boolean("auto_reminders_off").notNull().default(false),
    // Admins only: set to stop the "who hasn't finished" email they get
    // before picks first lock each week.
    unfinishedDigestOff: boolean("unfinished_digest_off").notNull().default(false),
    // Set on the account page to stop "results are in" phone notifications.
    weekResultsOff: boolean("week_results_off").notNull().default(false),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index("group_members_user_idx").on(t.userId),
  ],
);

// A group can play a season once it has a row here: "paid" via Stripe
// Checkout, or "comped" (the original family group).
export const groupSeasons = pgTable(
  "group_seasons",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    status: text("status").$type<"paid" | "comped">().notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    // Set instead for seasons paid by an automatic renewal.
    stripeInvoiceId: text("stripe_invoice_id").unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.season] })],
);

const groupIdColumn = () =>
  uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" });

// --- Your app tables (reference users.id as UUID) ---
export const games = pgTable("games", {
  id: varchar("id", { length: 64 }).primaryKey(),
  season: integer("season").notNull(),
  week: integer("week").notNull(),
  date: timestamp("date", { withTimezone: true }).notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  status: text("status").notNull().default("scheduled"),
  homeScore: integer("home_score"),
  awayScore: integer("away_score"),
  isMondayNight: boolean("is_monday_night").default(false),
  isTiebreaker: boolean("is_tiebreaker").default(false),
});

export const picks = pgTable(
  "picks",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: varchar("game_id", { length: 64 }).notNull(),
    pick: text("pick").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    unique("picks_group_user_game_unique").on(t.groupId, t.userId, t.gameId),
  ],
);

// db/schema.ts
// One row per member per lock they got an automatic reminder for.
export const autoPickReminders = pgTable(
  "auto_pick_reminders",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lockAt: timestamp("lock_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId, t.lockAt] })]
);

// One row per admin per lock they got the "who hasn't finished" email for.
export const adminDigestSends = pgTable(
  "admin_digest_sends",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lockAt: timestamp("lock_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId, t.lockAt] })]
);

// One row per member per week they got the "results are in" notification for.
export const weekResultSends = pgTable(
  "week_result_sends",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    week: integer("week").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId, t.season, t.week] })]
);

// When an admin last reminded a member about a week's picks.
export const pickReminders = pgTable(
  "pick_reminders",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    week: integer("week").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId, t.season, t.week] })]
);

// Picks that didn't save, so an admin can check a "my pick didn't go
// through" claim later. "server": the server turned it down or the database
// write failed. "device": the request never got an answer (no signal, app
// closed), reported by the member's browser once it could reach us again.
export const pickSaveFailures = pgTable(
  "pick_save_failures",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: varchar("game_id", { length: 64 }).notNull(),
    season: integer("season").notNull(),
    week: integer("week").notNull(),
    pick: text("pick").notNull(),
    source: text("source").$type<"server" | "device">().notNull(),
    reason: text("reason").notNull(),
    // When it failed. For "device" rows this comes from the browser, which
    // may report it a while later.
    failedAt: timestamp("failed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pick_save_failures_group_week_idx").on(t.groupId, t.season, t.week)]
);

export const weeklyTiebreakers = pgTable(
  "weekly_tiebreakers",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    week: integer("week").notNull(),
    mnfTotalPointsGuess: integer("mnf_total_points_guess").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    unique("weekly_tiebreakers_group_user_season_week_unique").on(
      t.groupId,
      t.userId,
      t.season,
      t.week,
    ),
  ],
);

// Weekly buy-in payments. One row per user per week; updatedBy records who
// last changed it (the player themselves or a payment admin).
export const weeklyPayments = pgTable(
  "weekly_payments",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    season: integer("season").notNull(),
    week: integer("week").notNull(),
    paid: boolean("paid").notNull().default(false),
    // "Cash App", "Zelle", or free text the player typed for "Other"
    method: text("method"),
    updatedBy: uuid("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    unique("weekly_payments_group_user_season_week_unique").on(
      t.groupId,
      t.userId,
      t.season,
      t.week,
    ),
  ],
);

// Super Bowl Squares
export const superBowlSquares = pgTable(
  "super_bowl_squares",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    gameId: text("game_id").notNull().default("default"),
    row: integer("row").notNull(), // 0-9
    col: integer("col").notNull(), // 0-9
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    season: integer("season").notNull(), // e.g., 2026
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    isPaid: boolean("is_paid").default(false),
  },
  (t) => [
    unique("squares_group_game_row_col_unique").on(
      t.groupId,
      t.gameId,
      t.row,
      t.col,
    ),
  ],
);

export const superBowlSquaresConfig = pgTable(
  "super_bowl_squares_config",
  {
    id: serial("id").primaryKey(),
    groupId: groupIdColumn(),
    gameId: text("game_id").notNull().default("default"),
    season: integer("season").notNull(),
    homeTeam: text("home_team").notNull(),
    awayTeam: text("away_team").notNull(),
    homeNumbers: text("home_numbers"), // JSON array of 10 numbers, e.g., "[3,0,7,1,9,4,2,8,5,6]"
    awayNumbers: text("away_numbers"), // JSON array of 10 numbers
    isLocked: boolean("is_locked").default(false), // Lock when numbers are assigned
    pricePerSquare: integer("price_per_square").notNull().default(5),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    // Shown as the board's title; falls back to "Away @ Home".
    name: text("name"),
    // The schedule game this board is for (games.id), or null for a custom
    // matchup typed in by hand.
    nflGameId: varchar("nfl_game_id", { length: 64 }),
    // Stop claiming at that game's kickoff without an admin locking it.
    lockAtKickoff: boolean("lock_at_kickoff").notNull().default(false),
    // [Q1, halftime, Q3, final] percentages adding to 100; null = 20/20/20/40.
    payoutSplit: jsonb("payout_split").$type<number[]>(),
    // When an unclaimed square wins: "rollover" or "split" (lib/squares.ts).
    emptySquareRule: text("empty_square_rule")
      .$type<"rollover" | "split">()
      .notNull()
      .default("rollover"),
    // Cumulative score at the end of [Q1, halftime, Q3, final]; null entries
    // until that period ends. Picks the winning squares.
    periodScores: jsonb("period_scores").$type<({ away: number; home: number } | null)[]>(),
    // Entered by an admin, so live scores don't overwrite them.
    scoresManual: boolean("scores_manual").notNull().default(false),
    // Admin-written note shown under the board's title (e.g. how to pay).
    note: text("note"),
  },
  (t) => [unique("squares_config_group_game_unique").on(t.groupId, t.gameId)],
);

// (your types can remain as-is)

export type SelectGroup = typeof groups.$inferSelect;
export type SelectGroupMember = typeof groupMembers.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type SelectUser = typeof users.$inferSelect;
export type InsertGame = typeof games.$inferInsert;
export type SelectGame = typeof games.$inferSelect;
export type InsertPick = typeof picks.$inferInsert;
export type SelectPick = typeof picks.$inferSelect;
export type InsertWeeklyTiebreaker = typeof weeklyTiebreakers.$inferInsert;
export type SelectWeeklyTiebreaker = typeof weeklyTiebreakers.$inferSelect;
export type InsertWeeklyPayment = typeof weeklyPayments.$inferInsert;
export type SelectWeeklyPayment = typeof weeklyPayments.$inferSelect;
export type InsertSuperBowlSquare = typeof superBowlSquares.$inferInsert;
export type SelectSuperBowlSquare = typeof superBowlSquares.$inferSelect;
export type InsertSuperBowlSquaresConfig =
  typeof superBowlSquaresConfig.$inferInsert;
export type SelectSuperBowlSquaresConfig =
  typeof superBowlSquaresConfig.$inferSelect;

// --- Phone app (mobile/, migration 0017) ---

// Expo push tokens, one per device that allowed notifications. A token
// belongs to whoever last signed in on that device.
export const pushTokens = pgTable(
  "push_tokens",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    platform: text("platform").$type<"ios" | "android">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_tokens_user_idx").on(t.userId)]
);

// One-time codes that carry a sign-in (Google in the system browser, or Sign
// in with Apple) into the app's web view. Stores hashes only; redeemed once,
// with the verifier whose hash is `challenge` (see lib/mobile-auth.ts).
export const mobileLoginCodes = pgTable("mobile_login_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  challenge: text("challenge").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Wrong join codes entered, to stop guessing (lib/join-code.ts, 0018).
export const joinCodeAttempts = pgTable(
  "join_code_attempts",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("join_code_attempts_user_idx").on(t.userId, t.attemptedAt)]
);
