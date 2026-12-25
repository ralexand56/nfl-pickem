"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { joinCodePathAction } from "./actions";

// Accepts a group code (K7QMXP), a full invite link
// (https://…/join/<token>?next=…) or just the token, and opens the join page.
export default function JoinLinkForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = value.trim();
    // Group codes are 6 characters; dashes and spaces are fine.
    if (/^[A-Za-z0-9]{6}$/.test(text.replace(/[\s-]/g, ""))) {
      startTransition(async () => {
        const result = await joinCodePathAction(text);
        if (result.path) router.push(result.path);
        else setError(result.error ?? "Couldn't find that group.");
      });
      return;
    }
    const match = text.match(/\/join\/([A-Za-z0-9_-]+)(\?[^\s#]*)?/);
    const token = match?.[1] ?? (/^[A-Za-z0-9_-]{6,}$/.test(text) ? text : null);
    if (!token) {
      setError("Enter a 6-character group code or an invite link.");
      return;
    }
    router.push(`/join/${token}${match?.[2] ?? ""}`);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Input
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        placeholder="Group code or invite link"
        autoCapitalize="off"
        autoCorrect="off"
        className="w-full"
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full py-3" disabled={pending}>
        {pending ? "Looking…" : "Join"}
      </Button>
    </form>
  );
}
