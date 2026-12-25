"use client";
import { useState, useTransition } from "react";
import { signOut } from "next-auth/react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { appPlatform, forgetPushToken } from "@/lib/app-bridge";
import { deleteAccountAction } from "./actions";

export default function DeleteAccount() {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await deleteAccountAction(confirm);
      if (result.error) {
        setError(result.error);
        return;
      }
      await forgetPushToken();
      await signOut({ callbackUrl: appPlatform() ? "/app" : "/" });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm text-text">
        Type <span className="font-mono font-semibold">DELETE</span> to confirm
        <Input
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoCapitalize="characters"
          autoCorrect="off"
          className="w-full mt-1"
        />
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button
        type="submit"
        variant="danger"
        disabled={pending || confirm.trim().toUpperCase() !== "DELETE"}
        className="w-full py-3"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
