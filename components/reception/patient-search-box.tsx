"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { ReceptionPatientSummary } from "@/lib/schemas/reception";

/**
 * Reusable search box for finding reception patients by number, phone, or name.
 */
export function PatientSearchBox({
  inputId,
  onSelect,
}: {
  inputId: string;
  onSelect: (patient: ReceptionPatientSummary) => void;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ReceptionPatientSummary[] | null>(null);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  async function findPatients() {
    const term = query.trim();
    if (!term || searching) return;
    setMatches(null);
    setError("");
    setSearching(true);
    try {
      const response = await fetch(
        `/api/reception/patients/search?q=${encodeURIComponent(term)}`,
        { cache: "no-store" }
      );
      const data: { patients?: ReceptionPatientSummary[]; error?: string } =
        await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to search patients.");
      setMatches(data.patients ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to search patients.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          id={inputId}
          label="Search patient"
          placeholder="Patient number, phone number, or name"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void findPatients();
            }
          }}
        />
        <Button type="button" onClick={() => void findPatients()} disabled={searching}>
          {searching ? "Searching…" : "Find"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {!searching && matches?.length === 0 && (
        <EmptyState
          compact
          title="No patients match your search"
          description="Try another name, phone number, or patient number."
        />
      )}
      {matches && matches.length > 0 && (
        <div className="space-y-2">
          {matches.map((match) => (
            <Button
              key={match.id}
              type="button"
              variant="outline"
              className="h-auto w-full justify-start py-3 text-left whitespace-normal"
              onClick={() => onSelect(match)}
            >
              {match.fullName} · {match.patientNo} · {match.dateOfBirth ?? "No DOB"}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
