"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useGroup } from "@/components/GroupProvider";
import { useToast } from "@/components/Toast";
import { PAYOUT_PERIODS, type PeriodScore } from "@/lib/squares";
import { inputClass } from "../board-fields";
import { saveScoresAction, switchToLiveScoresAction } from "./actions";

// Scores that pick the winners. Boards tied to a schedule game fill these in
// from live scores; an admin can type them in instead (custom matchups, or
// to fix a live score).
export default function ScoresCard({
  gameId,
  scores,
  manual,
  linked,
  payingPeriods,
  awayTeam,
  homeTeam,
}: {
  gameId: string;
  scores: (PeriodScore | null)[];
  manual: boolean;
  linked: boolean;
  payingPeriods: string[];
  awayTeam: string;
  homeTeam: string;
}) {
  const { slug } = useGroup();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState(() =>
    scores.map((s) => ({ away: s ? String(s.away) : "", home: s ? String(s.home) : "" }))
  );

  function set(i: number, side: "away" | "home", value: string) {
    setDraft((d) => d.map((row, j) => (j === i ? { ...row, [side]: value.replace(/\D/g, "") } : row)));
  }

  function save() {
    const parsed = draft.map((row) =>
      row.away !== "" && row.home !== "" ? { away: Number(row.away), home: Number(row.home) } : null
    );
    start(async () => {
      try {
        await saveScoresAction(slug, gameId, parsed);
        toast.success("Scores saved");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save the scores");
      }
    });
  }

  function useLive() {
    start(async () => {
      try {
        await switchToLiveScoresAction(slug, gameId);
        toast.success("Using live scores");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't switch to live scores");
      }
    });
  }

  return (
    <div className="rounded-card border border-border p-4">
      <h2 className="text-lg font-semibold mb-1 text-text">Scores and winners</h2>
      <p className="text-sm text-text-muted mb-3">
        {linked && !manual
          ? "Filled in from live scores as each period ends. Winners show on the board page. Type scores here only to correct them."
          : linked
            ? "You entered these by hand, so live scores won't change them."
            : "Enter the score at the end of each period (totals so far, not points in that quarter). Winners show on the board page."}
      </p>
      <fieldset disabled={pending} className="space-y-2">
        <div className="grid grid-cols-[6rem_1fr_1fr] gap-2 text-xs text-text-muted">
          <span />
          <span className="truncate">{awayTeam}</span>
          <span className="truncate">{homeTeam}</span>
        </div>
        {PAYOUT_PERIODS.map((period, i) =>
          payingPeriods.includes(period) ? (
            <div key={period} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2">
              <span className="text-sm text-text">
                {period === "Final" ? "Final (incl. OT)" : period}
              </span>
              <input
                inputMode="numeric"
                aria-label={`${awayTeam} at ${period}`}
                value={draft[i].away}
                onChange={(e) => set(i, "away", e.target.value)}
                className={inputClass}
              />
              <input
                inputMode="numeric"
                aria-label={`${homeTeam} at ${period}`}
                value={draft[i].home}
                onChange={(e) => set(i, "home", e.target.value)}
                className={inputClass}
              />
            </div>
          ) : null
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            onClick={save}
            className="px-4 py-2 bg-brand-600 text-white rounded-control disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save scores"}
          </button>
          {linked && manual && (
            <button
              onClick={useLive}
              className="px-4 py-2 border border-border text-text rounded-control disabled:opacity-50"
            >
              Use live scores instead
            </button>
          )}
        </div>
      </fieldset>
    </div>
  );
}
