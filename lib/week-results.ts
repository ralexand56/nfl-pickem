// Weekly standings and the "results are in" phone notification. Pure, so it
// can be checked without a database.

type Score = { correct: number; tieDistance: number | null };

const byRank = (a: Score, b: Score) =>
  b.correct - a.correct || (a.tieDistance ?? 9999) - (b.tieDistance ?? 9999);

// Most correct first, then closest tiebreaker guess. Players level on both
// share a place: 1, 2, 2, 4.
export function rankPlayers<T extends Score>(players: T[]): (T & { place: number })[] {
  const sorted = [...players].sort(byRank);
  let place = 1;
  return sorted.map((p, i) => {
    if (i > 0 && byRank(sorted[i - 1], p) !== 0) place = i + 1;
    return { ...p, place };
  });
}

const HOUR = 60 * 60 * 1000;
// Weeks whose last kickoff was longer ago than this are old news.
export const RESULTS_MAX_AGE_MS = 48 * HOUR;
// No game is over sooner than this after kickoff.
export const RESULTS_MIN_AGE_MS = 2 * HOUR;

// Monday games end near midnight Eastern, so results wait for the morning:
// 11am to 10pm Eastern is 8am to 7pm Pacific.
export function isResultsHour(nowMs: number) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date(nowMs))
  );
  return hour >= 11 && hour < 22;
}

export function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

type Ranked = Score & { uid: string; name: string; place: number };

// What one player's notification says. `ranked` comes from rankPlayers.
export function weekResultMessage({
  ranked,
  uid,
  groupName,
  weekLabel,
}: {
  ranked: Ranked[];
  uid: string;
  groupName: string;
  weekLabel: string;
}): { title: string; body: string } | null {
  const me = ranked.find((r) => r.uid === uid);
  if (!me) return null;
  const winners = ranked.filter((r) => r.place === 1);
  const top = winners[0];
  const onTiebreaker =
    winners.length === 1 && ranked.some((r) => r.place > 1 && r.correct === top.correct);
  const how = `${onTiebreaker ? "on the tiebreaker " : ""}with ${top.correct} correct`;

  if (me.place === 1) {
    if (winners.length === 1) {
      return { title: `You won ${weekLabel}! 🏆`, body: `${groupName}: you finished 1st of ${ranked.length} ${how}.` };
    }
    const others = winners.filter((w) => w.uid !== uid);
    const withWhom = others.length === 1 ? others[0].name : `${others.length} others`;
    return {
      title: `You tied for first in ${weekLabel}! 🏆`,
      body: `${groupName}: you and ${withWhom} each got ${top.correct} correct.`,
    };
  }

  const headline =
    winners.length === 1
      ? `${top.name} won ${how}`
      : winners.length === 2
        ? `${top.name} and ${winners[1].name} tied for first ${how}`
        : `${winners.length} players tied for first ${how}`;
  const tied = ranked.filter((r) => r.place === me.place).length > 1;
  return {
    title: `${weekLabel} results are in`,
    body: `${groupName}: ${headline}. You ${tied ? "tied for" : "finished"} ${ordinal(me.place)} of ${ranked.length} with ${me.correct}.`,
  };
}
