"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

// Accepts a full invite link (https://…/join/<token>?next=…) or just the
// token, and opens the join page for it.
export default function JoinLinkForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = value.trim();
    const match = text.match(/\/join\/([A-Za-z0-9_-]+)(\?[^\s#]*)?/);
    const token = match?.[1] ?? (/^[A-Za-z0-9_-]{6,}$/.test(text) ? text : null);
    if (!token) {
      setError("That doesn't look like an invite link.");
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
        placeholder="https://thepickemclub.com/join/…"
        autoCapitalize="off"
        autoCorrect="off"
        className="w-full"
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full py-3">
        Open invite
      </Button>
    </form>
  );
}
