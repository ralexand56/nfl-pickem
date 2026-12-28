// Squares boards for any game. Client-safe: the admin forms, the board page
// and the server actions all share these rules.

export const PAYOUT_PERIODS = ["Q1", "Halftime", "Q3", "Final"] as const;

// [Q1, halftime, Q3, final] percentages. Matches the splits in the public
// squares guide (/super-bowl-squares).
export const PAYOUT_PRESETS = {
  finalHeavy: { label: "Final-heavy", split: [20, 20, 20, 40] },
  even: { label: "Even", split: [25, 25, 25, 25] },
  halfAndFinal: { label: "Halftime & final", split: [0, 50, 0, 50] },
} as const satisfies Record<string, { label: string; split: readonly number[] }>;

export type PayoutPreset = keyof typeof PAYOUT_PRESETS;

export const DEFAULT_SPLIT: number[] = [...PAYOUT_PRESETS.finalHeavy.split];

// Stored splits are trusted only if they're four whole percentages adding up
// to 100; anything else falls back to the default.
export function parseSplit(raw: unknown): number[] {
  return validSplit(raw) ? (raw as number[]) : DEFAULT_SPLIT;
}

export function validSplit(raw: unknown): raw is number[] {
  return (
    Array.isArray(raw) &&
    raw.length === 4 &&
    raw.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) &&
    raw.reduce((a: number, b: number) => a + b, 0) === 100 &&
    raw[3] > 0
  );
}

export function presetFor(split: number[]): PayoutPreset | "custom" {
  const match = (Object.keys(PAYOUT_PRESETS) as PayoutPreset[]).find((k) =>
    PAYOUT_PRESETS[k].split.every((n, i) => n === split[i])
  );
  return match ?? "custom";
}

// The periods that pay, with their share of the pot in whole dollars. Any
// leftover dollar from rounding goes to the final, so the amounts always add
// up to the pot.
export function payouts(split: number[], pot: number) {
  const amounts = split.map((pct, i) => (i < 3 ? Math.floor((pot * pct) / 100) : 0));
  amounts[3] = pot - amounts[0] - amounts[1] - amounts[2];
  return PAYOUT_PERIODS.map((period, i) => ({
    period,
    percent: split[i],
    amount: amounts[i],
  })).filter((p) => p.percent > 0);
}

// What happens to a prize whose winning square nobody claimed.
// Longest admin note shown under a board's title.
export const BOARD_NOTE_MAX = 500;

export const EMPTY_SQUARE_RULES = {
  rollover: {
    label: "Roll it to the next prize",
    rule: "If a winning square is empty, that prize rolls over to the next one. If the final's square is empty, it's shared by everyone with squares, by how many they hold.",
  },
  split: {
    label: "Share it among everyone with squares",
    rule: "If a winning square is empty, that prize is shared by everyone with squares, by how many they hold.",
  },
} as const;

export type EmptySquareRule = keyof typeof EMPTY_SQUARE_RULES;

export function isEmptySquareRule(v: unknown): v is EmptySquareRule {
  return typeof v === "string" && v in EMPTY_SQUARE_RULES;
}

// Prizes come out of what was actually collected, so a board that doesn't
// fill pays out what it took in.
export function collectedPot(claimedCount: number, pricePerSquare: number) {
  return claimedCount * pricePerSquare;
}

export function boardTitle(config: { name: string | null; awayTeam: string; homeTeam: string }) {
  return config.name?.trim() || `${config.awayTeam} @ ${config.homeTeam}`;
}

// Claiming is closed once an admin locks the board, or at kickoff when the
// board is set to lock itself.
export function boardLocked(
  config: { isLocked: boolean | null; lockAtKickoff: boolean },
  kickoffMs: number | null,
  nowMs: number
) {
  if (config.isLocked) return true;
  return config.lockAtKickoff && kickoffMs != null && nowMs >= kickoffMs;
}

// URL-safe board id from a name, e.g. "Christmas: Packers @ Bears" ->
// "christmas-packers-at-bears".
export function boardIdFrom(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/@/g, " at ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "board"
  );
}

// --- Winners ---------------------------------------------------------------

export type PeriodScore = { away: number; home: number };

export function parsePeriodScores(raw: unknown): (PeriodScore | null)[] {
  const ok = (v: unknown): v is PeriodScore =>
    !!v &&
    typeof v === "object" &&
    Number.isInteger((v as PeriodScore).away) &&
    Number.isInteger((v as PeriodScore).home) &&
    (v as PeriodScore).away >= 0 &&
    (v as PeriodScore).home >= 0;
  const arr = Array.isArray(raw) ? raw : [];
  return [0, 1, 2, 3].map((i) => (ok(arr[i]) ? { away: arr[i].away, home: arr[i].home } : null));
}

export function parseNumbers(raw: string | null): number[] | null {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.length === 10 ? arr.map(Number) : null;
  } catch {
    return null;
  }
}

export type PeriodResult = {
  period: (typeof PAYOUT_PERIODS)[number];
  percent: number;
  score: PeriodScore | null;
  // The square whose numbers match the last digits; null until scored.
  square: { row: number; col: number } | null;
  ownerId: string | null;
  // Cents: this period's own share, plus anything rolled in from before.
  baseCents: number;
  rolledInCents: number;
  // What happened to the prize.
  outcome: "pending" | "won" | "rolled" | "shared";
  // Where an empty square's prize went, for "rolled".
  rolledTo: (typeof PAYOUT_PERIODS)[number] | null;
};

// Picks each paying period's winning square and works out who gets what.
// Rows go with the home team's numbers, columns with the away team's, the
// same as the grid. Amounts are in cents so shared prizes split fairly.
export function boardResults({
  split,
  potDollars,
  rule,
  homeNumbers,
  awayNumbers,
  scores,
  owners,
}: {
  split: number[];
  potDollars: number;
  rule: EmptySquareRule;
  homeNumbers: number[] | null;
  awayNumbers: number[] | null;
  scores: (PeriodScore | null)[];
  // "row,col" -> userId for claimed squares.
  owners: Map<string, string>;
}) {
  const prizes = payouts(split, potDollars);
  const indexOf = (period: string) => PAYOUT_PERIODS.indexOf(period as (typeof PAYOUT_PERIODS)[number]);
  const winningsCents = new Map<string, number>();
  const add = (userId: string, cents: number) =>
    winningsCents.set(userId, (winningsCents.get(userId) ?? 0) + cents);

  // Shared prizes go to everyone with squares, by how many they hold. Whole
  // cents, with any leftover cents going to the biggest holders first.
  const holdings = new Map<string, number>();
  for (const userId of owners.values()) holdings.set(userId, (holdings.get(userId) ?? 0) + 1);
  const totalHeld = owners.size;
  const shareOut = (cents: number) => {
    if (totalHeld === 0 || cents === 0) return;
    const ranked = [...holdings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    let given = 0;
    const parts = ranked.map(([userId, n]) => {
      const part = Math.floor((cents * n) / totalHeld);
      given += part;
      return [userId, part] as const;
    });
    let left = cents - given;
    for (const [userId, part] of parts) {
      add(userId, part + (left > 0 ? 1 : 0));
      if (left > 0) left--;
    }
  };

  const drawn = !!homeNumbers && !!awayNumbers;
  let carry = 0;
  const periods: PeriodResult[] = prizes.map((p, i) => {
    const score = scores[indexOf(p.period)] ?? null;
    const baseCents = p.amount * 100;
    const result: PeriodResult = {
      period: p.period,
      percent: p.percent,
      score,
      square: null,
      ownerId: null,
      baseCents,
      rolledInCents: carry,
      outcome: "pending",
      rolledTo: null,
    };
    if (!drawn || !score) return result;

    const row = homeNumbers!.indexOf(score.home % 10);
    const col = awayNumbers!.indexOf(score.away % 10);
    result.square = row >= 0 && col >= 0 ? { row, col } : null;
    const prize = baseCents + carry;
    carry = 0;
    const ownerId = result.square ? owners.get(`${row},${col}`) ?? null : null;
    result.ownerId = ownerId;
    if (ownerId) {
      add(ownerId, prize);
      result.outcome = "won";
    } else if (rule === "rollover" && i < prizes.length - 1) {
      carry = prize;
      result.outcome = "rolled";
      result.rolledTo = prizes[i + 1].period;
    } else {
      shareOut(prize);
      result.outcome = "shared";
    }
    return result;
  });

  return { periods, winningsCents, drawn };
}

export function formatCents(cents: number) {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}
