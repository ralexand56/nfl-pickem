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

// The periods that pay, with their share of the pot in dollars.
export function payouts(split: number[], pot: number) {
  return PAYOUT_PERIODS.map((period, i) => ({
    period,
    percent: split[i],
    amount: Math.round((pot * split[i]) / 100),
  })).filter((p) => p.percent > 0);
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
