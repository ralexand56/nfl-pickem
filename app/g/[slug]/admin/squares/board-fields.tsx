"use client";

// Form pieces shared by "create a board" and a board's own admin page.
import { useState } from "react";
import {
  EMPTY_SQUARE_RULES,
  type EmptySquareRule,
  PAYOUT_PERIODS,
  PAYOUT_PRESETS,
  presetFor,
  validSplit,
  type PayoutPreset,
} from "@/lib/squares";

export const inputClass =
  "w-full rounded-control border border-border bg-surface px-3 py-2 text-text disabled:opacity-60";

export function EmptySquareField({
  value,
  onChange,
}: {
  value: EmptySquareRule;
  onChange: (v: EmptySquareRule) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="block text-sm text-text-muted mb-1">
        If nobody has the winning square
      </legend>
      {(Object.keys(EMPTY_SQUARE_RULES) as EmptySquareRule[]).map((key) => (
        <label key={key} className="flex items-start gap-2 text-sm text-text cursor-pointer">
          <input
            type="radio"
            name="empty-square-rule"
            className="mt-1"
            checked={value === key}
            onChange={() => onChange(key)}
          />
          <span>
            {EMPTY_SQUARE_RULES[key].label}
            <span className="block text-text-muted">{EMPTY_SQUARE_RULES[key].rule}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function PayoutFields({
  split,
  onChange,
  disabled,
}: {
  split: number[];
  onChange: (split: number[]) => void;
  disabled?: boolean;
}) {
  // Custom stays chosen even when the numbers happen to match a preset.
  const [custom, setCustom] = useState(() => presetFor(split) === "custom");
  const preset = custom ? "custom" : presetFor(split);
  const total = split.reduce((a, b) => a + b, 0);
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="block text-sm text-text-muted mb-1">Payout split</legend>
      {(Object.keys(PAYOUT_PRESETS) as PayoutPreset[]).map((key) => {
        const p = PAYOUT_PRESETS[key];
        return (
          <label key={key} className="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              type="radio"
              name="payout-preset"
              checked={preset === key}
              onChange={() => {
                setCustom(false);
                onChange([...p.split]);
              }}
            />
            <span>
              {p.label}{" "}
              <span className="text-text-muted">
                ({PAYOUT_PERIODS.map((period, i) => [period, p.split[i]] as const)
                  .filter(([, n]) => n > 0)
                  .map(([period, n]) => `${period} ${n}%`)
                  .join(" · ")})
              </span>
            </span>
          </label>
        );
      })}
      <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
        <input
          type="radio"
          name="payout-preset"
          checked={preset === "custom"}
          onChange={() => setCustom(true)}
        />
        Custom
      </label>
      {(custom || !validSplit(split)) && (
        <div className="grid grid-cols-4 gap-2 pl-6">
          {PAYOUT_PERIODS.map((period, i) => (
            <label key={period} className="text-sm text-text-muted">
              {period} %
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={split[i]}
                onChange={(e) => {
                  const next = [...split];
                  next[i] = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                  onChange(next);
                }}
                className={inputClass}
              />
            </label>
          ))}
          <p className={`col-span-4 text-sm ${total === 100 && split[3] > 0 ? "text-text-muted" : "text-danger"}`}>
            {total !== 100
              ? `Adds up to ${total}%; needs to be 100%.`
              : split[3] === 0
                ? "The final needs a share."
                : "Adds up to 100%."}
          </p>
        </div>
      )}
    </fieldset>
  );
}
