"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { createGameAction } from "./actions";
import { useGroup } from "@/components/GroupProvider";
import { BOARD_NOTE_MAX, DEFAULT_SPLIT, validSplit, type EmptySquareRule } from "@/lib/squares";
import { getWeekLabel } from "@/lib/weeks";
import { useAppPlatform } from "@/lib/app-bridge";
import { EmptySquareField, PayoutFields, inputClass } from "./board-fields";

export type ScheduleGame = {
  id: string;
  week: number;
  season: number;
  date: string;
  awayTeam: string;
  homeTeam: string;
};

const noopSubscribe = () => () => {};

export default function CreateGameForm({
  scheduleGames,
  defaultSeason,
}: {
  scheduleGames: ScheduleGame[];
  defaultSeason: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { slug } = useGroup();
  // Kickoffs show in the viewer's time zone, which only the browser knows.
  const inBrowser = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const [kind, setKind] = useState<"schedule" | "custom">(
    scheduleGames.length > 0 ? "schedule" : "custom"
  );
  const [nflGameId, setNflGameId] = useState("");
  const [awayTeam, setAwayTeam] = useState("");
  const [homeTeam, setHomeTeam] = useState("");
  const [season, setSeason] = useState(defaultSeason);
  const [name, setName] = useState("");
  const [pricePerSquare, setPricePerSquare] = useState(5);
  const [note, setNote] = useState("");
  // Store rules: price and payouts are set on the website, not in the phone app.
  const inApp = useAppPlatform() !== null;
  const [lockAtKickoff, setLockAtKickoff] = useState(true);
  const [split, setSplit] = useState<number[]>(DEFAULT_SPLIT);
  const [emptySquareRule, setEmptySquareRule] = useState<EmptySquareRule>("rollover");
  const [error, setError] = useState<string | null>(null);

  const chosen = scheduleGames.find((g) => g.id === nflGameId);
  const matchup =
    kind === "schedule"
      ? chosen && `${chosen.awayTeam} @ ${chosen.homeTeam}`
      : awayTeam.trim() && homeTeam.trim() && `${awayTeam.trim()} @ ${homeTeam.trim()}`;
  const ready =
    (kind === "schedule" ? !!chosen : !!matchup) && pricePerSquare >= 1 && validSplit(split);

  const weeks = Array.from(new Set(scheduleGames.map((g) => `${g.season}:${g.week}`)));

  function kickoff(date: string) {
    return inBrowser
      ? new Date(date).toLocaleString([], {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      : "";
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const common = { name, note, pricePerSquare, payoutSplit: split, emptySquareRule };
    startTransition(async () => {
      try {
        const boardId = await createGameAction(
          slug,
          kind === "schedule"
            ? { ...common, kind, nflGameId, lockAtKickoff }
            : { ...common, kind, awayTeam, homeTeam, season }
        );
        router.push(`/g/${slug}/admin/squares/${boardId}`);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Couldn't create the board");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="p-3 bg-danger-muted border border-danger rounded-control text-danger text-sm">
          {error}
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="block text-sm text-text-muted mb-1">Game</legend>
        <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
          <input
            type="radio"
            name="board-kind"
            checked={kind === "schedule"}
            disabled={scheduleGames.length === 0}
            onChange={() => setKind("schedule")}
          />
          A game on the schedule
          {scheduleGames.length === 0 && (
            <span className="text-text-muted">(no upcoming games)</span>
          )}
        </label>
        <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
          <input
            type="radio"
            name="board-kind"
            checked={kind === "custom"}
            onChange={() => setKind("custom")}
          />
          A custom matchup (type the teams)
        </label>
      </fieldset>

      {kind === "schedule" ? (
        <div>
          <label htmlFor="board-game" className="block text-sm text-text-muted mb-1">
            Which game
          </label>
          <select
            id="board-game"
            value={nflGameId}
            onChange={(e) => setNflGameId(e.target.value)}
            className={inputClass}
            required
          >
            <option value="">Choose a game…</option>
            {weeks.map((key) => {
              const [s, w] = key.split(":").map(Number);
              return (
                <optgroup key={key} label={`${getWeekLabel(w)} · ${s}`}>
                  {scheduleGames
                    .filter((g) => g.season === s && g.week === w)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.awayTeam} @ {g.homeTeam}
                        {inBrowser ? ` · ${kickoff(g.date)}` : ""}
                      </option>
                    ))}
                </optgroup>
              );
            })}
          </select>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="board-away" className="block text-sm text-text-muted mb-1">
              Away team
            </label>
            <input
              id="board-away"
              type="text"
              value={awayTeam}
              onChange={(e) => setAwayTeam(e.target.value)}
              className={inputClass}
              required
              placeholder="e.g. Kansas City Chiefs"
            />
          </div>
          <div>
            <label htmlFor="board-home" className="block text-sm text-text-muted mb-1">
              Home team
            </label>
            <input
              id="board-home"
              type="text"
              value={homeTeam}
              onChange={(e) => setHomeTeam(e.target.value)}
              className={inputClass}
              required
              placeholder="e.g. Philadelphia Eagles"
            />
          </div>
          <div>
            <label htmlFor="board-season" className="block text-sm text-text-muted mb-1">
              Season
            </label>
            <input
              id="board-season"
              type="number"
              value={season}
              onChange={(e) => setSeason(Number(e.target.value))}
              className={inputClass}
              required
            />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="board-name" className="block text-sm text-text-muted mb-1">
            Game name (optional)
          </label>
          <input
            id="board-name"
            type="text"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder={matchup ? `e.g. Christmas: ${matchup}` : "e.g. Christmas Day squares"}
          />
          <p className="mt-1 text-xs text-text-muted">
            Shown as the board&apos;s title. Leave blank to use the matchup.
          </p>
        </div>
        {!inApp && <div>
          <label htmlFor="board-price" className="block text-sm text-text-muted mb-1">
            Price per square ($)
          </label>
          <input
            id="board-price"
            type="number"
            value={pricePerSquare}
            onChange={(e) => setPricePerSquare(Number(e.target.value))}
            className={inputClass}
            required
            min={1}
            step={1}
          />
        </div>}
      </div>

      <fieldset className="space-y-2">
        <legend className="block text-sm text-text-muted mb-1">Close claiming</legend>
        <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
          <input
            type="radio"
            name="board-lock"
            checked={kind === "schedule" && lockAtKickoff}
            disabled={kind === "custom"}
            onChange={() => setLockAtKickoff(true)}
          />
          At kickoff, automatically
          {kind === "custom" && (
            <span className="text-text-muted">(only for games on the schedule)</span>
          )}
        </label>
        <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
          <input
            type="radio"
            name="board-lock"
            checked={kind === "custom" || !lockAtKickoff}
            onChange={() => setLockAtKickoff(false)}
          />
          When I lock the board
        </label>
      </fieldset>

      {!inApp && <PayoutFields split={split} onChange={setSplit} />}

      <div>
        <label htmlFor="board-note" className="block text-sm text-text-muted mb-1">
          Note to players (optional)
        </label>
        <textarea
          id="board-note"
          value={note}
          maxLength={BOARD_NOTE_MAX}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
          placeholder="e.g. Pay Rico by Sunday. Questions? Text the group."
        />
        <p className="mt-1 text-xs text-text-muted">
          Shown under the board&apos;s title, for example how to pay for squares. You can change it later.
        </p>
      </div>
      <EmptySquareField value={emptySquareRule} onChange={setEmptySquareRule} />

      <button
        type="submit"
        disabled={pending || !ready}
        className="px-6 py-2 bg-brand-600 text-white rounded-control hover:bg-brand-700 disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create board"}
      </button>
    </form>
  );
}
