"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

export function PatientAccountStatusButton({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const label = active ? "Disable" : "Enable";

  function updateStatus() {
    setError("");
    startTransition(async () => {
      try {
        const response = await fetch(
          `/api/admin/patient-accounts/${encodeURIComponent(id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: !active }),
          }
        );
        if (response.ok) {
          startTransition(() => router.refresh());
          return;
        }
        const body = await response.json();
        setError(body.error ?? "Unable to update account status.");
      } catch {
        setError("Unable to update account status.");
      }
    });
  }

  return (
    <div className="space-y-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`${label} account for ${name}`}
        disabled={pending}
        onClick={updateStatus}
      >
        {pending ? "Saving…" : label}
      </Button>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
