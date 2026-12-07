import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatClinicTimestamp } from "@/lib/patient-appointments";
import type { PatientHistoryEncounter } from "@/lib/schemas/record-review";
import { cn } from "@/lib/utils";

type VitalFact = { label: string; shortLabel: string; value: string };

function extractVitalFacts(vitals: PatientHistoryEncounter["vitals"]): VitalFact[] {
  if (!vitals) return [];
  const candidates: Array<VitalFact | null> = [
    vitals.bpSystolic != null && vitals.bpDiastolic != null
      ? {
          label: "Blood pressure",
          shortLabel: "BP",
          value: `${vitals.bpSystolic}/${vitals.bpDiastolic} mmHg`,
        }
      : null,
    vitals.heartRate != null
      ? { label: "Heart rate", shortLabel: "HR", value: `${vitals.heartRate} bpm` }
      : null,
    vitals.spo2 != null
      ? { label: "Oxygen saturation", shortLabel: "SpO₂", value: `${vitals.spo2}%` }
      : null,
    vitals.temperatureC != null
      ? { label: "Temperature", shortLabel: "Temp", value: `${vitals.temperatureC} °C` }
      : null,
  ];
  return candidates.filter((fact): fact is VitalFact => fact !== null);
}

function pluralize(count: number, singular: string) {
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

function TimelineVisit({
  visit,
  visitNumber,
  isLatest,
}: {
  visit: PatientHistoryEncounter;
  visitNumber: number;
  isLatest: boolean;
}) {
  const vitalFacts = extractVitalFacts(visit.vitals);

  return (
    <li className="relative pl-6">
      <span
        aria-hidden="true"
        className={cn(
          "ring-background absolute top-4 -left-[7px] size-3 rounded-full ring-4",
          isLatest ? "bg-primary" : "bg-muted-foreground/40"
        )}
      />
      <details open={isLatest} className="bg-carely-surface rounded-xl border p-4">
        <summary className="cursor-pointer list-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">
                {formatClinicTimestamp(visit.startedAt)}
              </span>
              <Badge
                className={
                  isLatest ? undefined : "bg-secondary text-secondary-foreground"
                }
              >
                {isLatest ? `Latest · Visit #${visitNumber}` : `Visit #${visitNumber}`}
              </Badge>
            </div>
            <span className="text-muted-foreground text-xs">
              {pluralize(visit.notes.length, "note")} ·{" "}
              {pluralize(visit.prescriptions.length, "prescription")}
            </span>
          </div>
          {vitalFacts.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {vitalFacts.map((fact) => (
                <span
                  key={fact.label}
                  className="bg-background text-muted-foreground rounded-md border px-2 py-0.5 text-xs"
                >
                  <span className="text-foreground font-medium">{fact.shortLabel}:</span>{" "}
                  {fact.value}
                </span>
              ))}
            </div>
          )}
        </summary>
        <div className="mt-4 space-y-4 border-t pt-4">
          {vitalFacts.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Recorded vitals</h3>
              <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                {vitalFacts.map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div>
            <h3 className="text-sm font-semibold">Clinical notes</h3>
            {visit.notes.length === 0 && (
              <p className="text-muted-foreground text-sm">No notes recorded.</p>
            )}
            {visit.notes.map((note) => (
              <div key={note.id} className="mt-2 space-y-1 text-sm">
                <time className="text-muted-foreground" dateTime={note.createdAt}>
                  {formatClinicTimestamp(note.createdAt)}
                </time>
                <p className="whitespace-pre-wrap">{note.content}</p>
              </div>
            ))}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Prescriptions issued on this visit</h3>
            {visit.prescriptions.length === 0 && (
              <p className="text-muted-foreground text-sm">No prescriptions issued.</p>
            )}
            {visit.prescriptions.map((prescription) => (
              <div key={prescription.id} className="mt-2 text-sm">
                <p className="text-muted-foreground">
                  {formatClinicTimestamp(prescription.createdAt)} · {prescription.status}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {prescription.items.map((item) => (
                    <li key={item.id}>
                      {[item.name, item.strength].filter(Boolean).join(" ")} ·{" "}
                      {item.dosage} · {item.frequency}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </details>
    </li>
  );
}

export function PatientProgressTimeline({
  encounters,
}: {
  encounters: PatientHistoryEncounter[];
}) {
  if (encounters.length === 0) {
    return <EmptyState compact title="No completed visits recorded" />;
  }

  return (
    <ol className="border-border ml-2 space-y-4 border-l-2">
      {encounters.map((visit, index) => (
        <TimelineVisit
          key={visit.id}
          visit={visit}
          visitNumber={encounters.length - index}
          isLatest={index === 0}
        />
      ))}
    </ol>
  );
}
