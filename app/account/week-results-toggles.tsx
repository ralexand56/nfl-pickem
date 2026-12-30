"use client";
import { useState, useTransition } from "react";
import { setWeekResultsAction } from "./actions";

type GroupPref = { groupId: string; name: string; on: boolean };

// One switch per group for the "results are in" phone notification.
export default function WeekResultsToggles({ groups }: { groups: GroupPref[] }) {
  const [prefs, setPrefs] = useState(groups);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function change(groupId: string, on: boolean) {
    const set = (value: boolean) =>
      setPrefs((all) => all.map((g) => (g.groupId === groupId ? { ...g, on: value } : g)));
    setError(false);
    set(on);
    startTransition(async () => {
      try {
        await setWeekResultsAction(groupId, on);
      } catch {
        set(!on);
        setError(true);
      }
    });
  }

  return (
    <div className="space-y-2">
      {prefs.map((g) => (
        <label key={g.groupId} className="flex items-center gap-2 text-sm text-text cursor-pointer">
          <input
            type="checkbox"
            checked={g.on}
            disabled={pending}
            onChange={(e) => change(g.groupId, e.target.checked)}
          />
          {g.name}
        </label>
      ))}
      {error && <p className="text-sm text-danger">Couldn&apos;t save that. Try again.</p>}
    </div>
  );
}
