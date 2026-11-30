"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import type { NurseQueueEntry } from "@/lib/schemas/intake";

export function PatientVisitPicker({
  entries,
  selectedId,
  onSelect,
  disabled,
  unavailable,
}: {
  entries: NurseQueueEntry[];
  selectedId: string;
  onSelect: (id: string) => void;
  disabled: boolean;
  unavailable: boolean;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = entries.filter((entry) =>
    `${entry.patient.fullName} ${entry.patient.patientNo} ${entry.appointmentNo}`
      .toLowerCase()
      .includes(term)
  );
  const selected = entries.find((entry) => entry.encounterId === selectedId);
  const options =
    selected && !matches.includes(selected) ? [selected, ...matches] : matches;
  return (
    <Card className="mb-5 space-y-4 p-4 sm:p-5">
      <Input
        id="nurse-search"
        label="Find a waiting patient"
        showLabel
        placeholder="Name, patient number or appointment number"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        disabled={disabled}
      />
      <SelectField
        id="nurse-visit"
        label="Visit awaiting intake"
        items={[
          { value: "", label: "Choose a patient" },
          ...options.map((entry) => ({
            value: entry.encounterId,
            label: `#${entry.appointmentNo} · ${entry.patient.fullName} · ${entry.patient.patientNo} · ${entry.doctorName}`,
          })),
        ]}
        value={selected?.encounterId ?? ""}
        disabled={disabled}
        onValueChange={(value) => {
          if (value !== null && value !== (selected?.encounterId ?? "")) onSelect(value);
        }}
      />
      {!unavailable && !matches.length && (
        <EmptyState
          compact
          title={
            entries.length
              ? "No waiting visits match your search"
              : "No patients waiting for intake"
          }
          description={
            !entries.length
              ? "Patients will appear here after reception checks them in."
              : undefined
          }
          action={
            entries.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuery("")}
              >
                Clear search
              </Button>
            )
          }
        />
      )}
    </Card>
  );
}
