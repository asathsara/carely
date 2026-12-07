"use client";

import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/workspace/workspace-ui";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { queueStatusLabels } from "@/lib/constants/ui";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import type {
  DoctorConsultationEntry,
  DoctorConsultationQueueResponse,
} from "@/lib/schemas/consultation";
import { isConsultationReady } from "@/lib/schemas/queue";

export function ConsultationQueue() {
  const { data, error, loading, refreshing, refresh } =
    useVisiblePolling<DoctorConsultationQueueResponse>("/api/doctor/queue");
  const [pending, setPending] = useState<string | null>(null);
  const [confirmOpenEntry, setConfirmOpenEntry] =
    useState<DoctorConsultationEntry | null>(null);
  const busy = useRef(false);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(
    null
  );

  async function act(entry: DoctorConsultationEntry, action: "open" | "complete") {
    if (busy.current) return;
    busy.current = true;
    setPending(entry.queueEntryId);
    setFeedback(null);
    try {
      const url =
        action === "open"
          ? `/api/doctor/queue/${encodeURIComponent(entry.queueEntryId)}/open`
          : `/api/encounters/${encodeURIComponent(entry.encounterId)}/complete`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update this visit.");
      setFeedback({
        error: false,
        message: action === "open" ? "Consultation opened." : "Consultation completed.",
      });
    } catch (cause) {
      setFeedback({
        error: true,
        message: cause instanceof Error ? cause.message : "Unable to update this visit.",
      });
    } finally {
      await refresh();
      setPending(null);
      busy.current = false;
    }
  }

  return (
    <Panel
      title="Today’s consultation queue"
      action={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {data && (
            <time
              dateTime={data.date}
              className="text-muted-foreground text-sm whitespace-nowrap"
            >
              {formatPatientDate(data.date)}
            </time>
          )}
          <Button
            variant="outline"
            onClick={() => void refresh()}
            disabled={pending !== null || refreshing}
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      }
    >
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={`mb-4 text-sm ${feedback.error ? "text-destructive" : "text-primary"}`}
        >
          {feedback.message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive mb-4 text-sm">
          Unable to refresh your queue. Refresh before taking an action.
        </p>
      )}
      {loading && <LoadingRows label="Loading your queue…" />}
      {data && !loading && !error && !data.entries.length && (
        <EmptyState
          compact
          title="No checked-in patients today"
          description="Patients assigned to you will appear here after reception checks them in."
        />
      )}
      <div className="space-y-4">
        {data?.entries.map((entry) => (
          <article
            key={entry.queueEntryId}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
          >
            <div>
              <p className="font-semibold">
                #{entry.appointmentNo} · {entry.patient.fullName}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {entry.patient.patientNo}
                {entry.sessionStartTime && entry.sessionEndTime
                  ? ` · ${formatSession(entry.sessionStartTime, entry.sessionEndTime)}`
                  : ""}
              </p>
              <Badge className="mt-2">{queueStatusLabels[entry.status]}</Badge>
              {entry.status === "with_doctor" && !entry.hasClinicalNote && (
                <p className="text-muted-foreground mt-2 text-sm">
                  Record a clinical note before completing this visit.
                </p>
              )}
            </div>
            {isConsultationReady(entry.status) && (
              <Button
                disabled={pending !== null || !!error}
                onClick={() => setConfirmOpenEntry(entry)}
              >
                {pending === entry.queueEntryId ? "Opening…" : "Open consultation"}
              </Button>
            )}
            {entry.status === "with_doctor" && (
              <Button
                disabled={pending !== null || !!error || !entry.hasClinicalNote}
                onClick={() => void act(entry, "complete")}
              >
                {pending === entry.queueEntryId ? "Completing…" : "Complete consultation"}
              </Button>
            )}
          </article>
        ))}
      </div>
      <AlertDialog
        open={confirmOpenEntry !== null}
        onOpenChange={(open) => {
          if (!open && pending === null) setConfirmOpenEntry(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Open consultation?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmOpenEntry
                ? `Start consultation for #${confirmOpenEntry.appointmentNo} · ${confirmOpenEntry.patient.fullName} (${confirmOpenEntry.patient.patientNo})? Once opened, the visit moves to With doctor and cannot be returned to the waiting queue.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending !== null}>Cancel</AlertDialogCancel>
            <Button
              disabled={pending !== null || !confirmOpenEntry}
              onClick={async () => {
                if (!confirmOpenEntry) return;
                const target = confirmOpenEntry;
                await act(target, "open");
                setConfirmOpenEntry(null);
              }}
            >
              {pending ? "Opening…" : "Confirm & open"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}
