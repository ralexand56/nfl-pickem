"use client";

import { useSyncExternalStore } from "react";
import { useToast } from "@/components/Toast";
import { inputClass } from "../board-fields";

const noopSubscribe = () => () => {};

// Links to send people to this board: one for members, and an invite that
// joins the group and then opens the board.
export default function ShareCard({ boardPath, inviteToken }: { boardPath: string; inviteToken: string }) {
  const toast = useToast();
  // The site's address is only known in the browser.
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
  const memberLink = `${origin}${boardPath}`;
  const inviteLink = `${origin}/join/${inviteToken}?next=${encodeURIComponent(boardPath)}`;

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  }

  const row = (label: string, help: string, link: string, what: string) => (
    <div>
      <label className="block text-sm text-text">{label}</label>
      <p className="text-xs text-text-muted mb-1">{help}</p>
      <div className="flex gap-2">
        <input readOnly value={link} aria-label={label} className={`${inputClass} flex-1 text-sm`} />
        <button
          type="button"
          onClick={() => copy(link, what)}
          className="px-4 py-2 bg-brand-600 text-white rounded-control text-sm"
        >
          Copy
        </button>
      </div>
    </div>
  );

  return (
    <div className="rounded-card border border-border p-4 space-y-4">
      <h2 className="text-lg font-semibold text-text">Share this board</h2>
      {row(
        "For group members",
        "Opens the board. Anyone signed out is asked to sign in first, then lands back on it.",
        memberLink,
        "Board link"
      )}
      {row(
        "For anyone, including people not in the group yet",
        "Signs them in, joins them to the group, then opens this board. It uses your group's invite link, so resetting that link stops this one too.",
        inviteLink,
        "Invite link"
      )}
    </div>
  );
}
