"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  updateConfigAction,
  generateNumbersAction,
  lockBoardAction,
  unlockBoardAction,
  updateNoteAction,
} from "./actions";
import { useGroup } from "@/components/GroupProvider";
import { useToast } from "@/components/Toast";
import type { SelectSuperBowlSquaresConfig } from "@/db/schema";
import { BOARD_NOTE_MAX, parsePeriodScores, parseSplit, payouts, validSplit } from "@/lib/squares";
import { EmptySquareField, PayoutFields, inputClass } from "../board-fields";
import ScoresCard from "./scores-card";
import { useAppPlatform } from "@/lib/app-bridge";

export default function GameAdmin({
  config,
  gameId,
  locked,
  kickoff,
}: {
  config: SelectSuperBowlSquaresConfig;
  gameId: string;
  // Locked by an admin, or past kickoff on a board that locks itself.
  locked: boolean;
  kickoff: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const { slug } = useGroup();
  const linked = !!config.nflGameId;
  const [name, setName] = useState(config.name ?? "");
  const [note, setNote] = useState(config.note ?? "");
  const [homeTeam, setHomeTeam] = useState(config.homeTeam);
  const [awayTeam, setAwayTeam] = useState(config.awayTeam);
  const [pricePerSquare, setPricePerSquare] = useState(config.pricePerSquare);
  // Store rules: price and payouts are set on the website, not in the phone app.
  const inApp = useAppPlatform() !== null;
  const [split, setSplit] = useState(() => parseSplit(config.payoutSplit));
  const [lockAtKickoff, setLockAtKickoff] = useState(config.lockAtKickoff);
  const [emptySquareRule, setEmptySquareRule] = useState(config.emptySquareRule);
  const kickoffLabel = kickoff
    ? new Date(kickoff).toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/New_York",
      }) + " ET"
    : null;
  const lockedByKickoff = locked && !config.isLocked;

  const homeNumbers = config.homeNumbers
    ? JSON.parse(config.homeNumbers)
    : null;
  const awayNumbers = config.awayNumbers
    ? JSON.parse(config.awayNumbers)
    : null;

  function handleUpdateConfig() {
    startTransition(async () => {
      try {
        await updateConfigAction(slug, gameId, {
          name,
          homeTeam,
          awayTeam,
          pricePerSquare,
          payoutSplit: split,
          lockAtKickoff,
          emptySquareRule,
        });
        toast.success("Board settings saved");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save the board");
      }
    });
  }

  function handleGenerateNumbers() {
    if (
      !confirm(
        "This will randomly assign numbers 0-9 to rows and columns. This cannot be undone. Continue?"
      )
    ) {
      return;
    }

    startTransition(async () => {
      await generateNumbersAction(slug, gameId);
      router.refresh();
    });
  }

  function handleSaveNote() {
    startTransition(async () => {
      try {
        await updateNoteAction(slug, gameId, note);
        toast.success(note.trim() ? "Note saved" : "Note removed");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save the note");
      }
    });
  }

  function handleLockBoard() {
    if (
      !confirm(
        "This will lock the board so no more squares can be claimed. Continue?"
      )
    ) {
      return;
    }

    startTransition(async () => {
      await lockBoardAction(slug, gameId);
      router.refresh();
    });
  }

  function handleUnlockBoard() {
    if (
      !confirm(
        "This will unlock the board so players can claim/unclaim squares again. Continue?"
      )
    ) {
      return;
    }

    startTransition(async () => {
      await unlockBoardAction(slug, gameId);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Config Section */}
      <div className="rounded-card border border-border p-4">
        <h2 className="text-lg font-semibold mb-1 text-text">Board settings</h2>
        {locked && (
          <p className="text-sm text-text-muted mb-3">
            The board is locked, so its settings can&apos;t change. Unlock it below to edit.
          </p>
        )}
        <fieldset disabled={locked} className="space-y-4">
          <div>
            <label htmlFor="board-name" className="block text-sm text-text-muted mb-1">
              Game name
            </label>
            <input
              id="board-name"
              type="text"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder={`${awayTeam} @ ${homeTeam}`}
            />
            <p className="mt-1 text-xs text-text-muted">
              Shown as the board&apos;s title. Leave blank to use the matchup.
            </p>
          </div>
          {linked ? (
            <p className="text-sm text-text-muted">
              Teams come from the schedule: {config.awayTeam} @ {config.homeTeam}
              {kickoffLabel && `, kickoff ${kickoffLabel}`}.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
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
                />
              </div>
            </div>
          )}
          {!inApp && <div>
            <label htmlFor="board-price" className="block text-sm text-text-muted mb-1">
              Price per square ($)
            </label>
            <input
              id="board-price"
              type="number"
              min={1}
              step={1}
              value={pricePerSquare}
              onChange={(e) => setPricePerSquare(Number(e.target.value))}
              className={inputClass}
            />
          </div>}
          {linked && (
            <fieldset className="space-y-2">
              <legend className="block text-sm text-text-muted mb-1">Close claiming</legend>
              <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
                <input
                  type="radio"
                  name="board-lock"
                  checked={lockAtKickoff}
                  onChange={() => setLockAtKickoff(true)}
                />
                At kickoff, automatically
              </label>
              <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
                <input
                  type="radio"
                  name="board-lock"
                  checked={!lockAtKickoff}
                  onChange={() => setLockAtKickoff(false)}
                />
                When I lock the board
              </label>
            </fieldset>
          )}
          {!inApp && <PayoutFields split={split} onChange={setSplit} />}
          <EmptySquareField value={emptySquareRule} onChange={setEmptySquareRule} />
          <button
            onClick={handleUpdateConfig}
            disabled={pending || pricePerSquare < 1 || !validSplit(split)}
            className="px-4 py-2 bg-brand-600 text-white rounded-control disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save settings"}
          </button>
        </fieldset>
      </div>

      <div className="rounded-card border border-border p-4">
        <h2 className="text-lg font-semibold mb-1 text-text">Note to players</h2>
        <p className="text-sm text-text-muted mb-3">
          Shown under the board&apos;s title, for example how to pay for squares or how
          prizes are handed out. You can change it any time, even after the board locks.
        </p>
        <textarea
          id="board-note"
          value={note}
          maxLength={BOARD_NOTE_MAX}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
          placeholder="e.g. Pay Rico by Sunday. Questions? Text the group."
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-text-muted tabular-nums">
            {note.length} / {BOARD_NOTE_MAX}
          </span>
          <button
            onClick={handleSaveNote}
            disabled={pending || note.trim() === (config.note ?? "")}
            className="px-4 py-2 bg-brand-600 text-white rounded-control disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save note"}
          </button>
        </div>
      </div>

      <ScoresCard
        key={JSON.stringify(config.periodScores)}
        gameId={gameId}
        scores={parsePeriodScores(config.periodScores)}
        manual={config.scoresManual}
        linked={linked}
        payingPeriods={payouts(parseSplit(config.payoutSplit), 100).map((p) => p.period)}
        awayTeam={config.awayTeam}
        homeTeam={config.homeTeam}
      />

      {/* Numbers Section */}
      <div className="border rounded-lg p-4">
        <h2 className="text-lg font-semibold mb-4">Numbers Assignment</h2>
        {homeNumbers && awayNumbers ? (
          <div className="space-y-2">
            <div>
              <strong>Home ({homeTeam}):</strong> {homeNumbers.join(", ")}
            </div>
            <div>
              <strong>Away ({awayTeam}):</strong> {awayNumbers.join(", ")}
            </div>
            <p className="text-sm text-text-muted mt-4">
              Numbers have been assigned and locked.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Generate random numbers (0-9) for rows and columns. This should be
              done after all squares are claimed or when you&apos;re ready to finalize
              the board.
            </p>
            <button
              onClick={handleGenerateNumbers}
              disabled={pending}
              className="px-4 py-2 bg-brand-600 text-white rounded-lg disabled:opacity-50"
            >
              {pending ? "Generating..." : "Generate Random Numbers"}
            </button>
          </div>
        )}
      </div>

      {/* Lock Section */}
      <div className="border rounded-lg p-4">
        <h2 className="text-lg font-semibold mb-4">Board Status</h2>
        {locked ? (
          <div className="space-y-4">
            <p className="text-success font-semibold">
              ✓ Board is locked - No more squares can be claimed
            </p>
            {lockedByKickoff && (
              <p className="text-sm text-text-muted">
                It locked itself at kickoff. Unlocking also turns off locking at kickoff.
              </p>
            )}
            <button
              onClick={handleUnlockBoard}
              disabled={pending}
              className="px-4 py-2 bg-warning text-white rounded-lg disabled:opacity-50 hover:opacity-90"
            >
              {pending ? "Unlocking..." : "Unlock Board"}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Lock the board to prevent any more squares from being claimed.
              Do this after numbers are assigned.
              {config.lockAtKickoff && kickoffLabel &&
                ` Otherwise it locks itself at kickoff (${kickoffLabel}).`}
            </p>
            <button
              onClick={handleLockBoard}
              disabled={pending}
              className="px-4 py-2 bg-danger text-white rounded-lg disabled:opacity-50"
            >
              {pending ? "Locking..." : "Lock Board"}
            </button>
          </div>
        )}
      </div>

      {/* Link to public page */}
      <div className="border rounded-lg p-4 bg-surface-muted">
        <Link
          href={`/g/${slug}/squares/${gameId}`}
          className="text-link hover:underline font-semibold"
        >
          → View the board
        </Link>
      </div>

      {/* Back to games list */}
      <div className="border rounded-lg p-4 bg-surface-muted">
        <Link
          href={`/g/${slug}/admin/squares`}
          className="text-text-muted hover:underline"
        >
          ← Back to all boards
        </Link>
      </div>
    </div>
  );
}
