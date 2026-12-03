"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FactCard } from "@/components/patient/patient-shared";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { queueDirections, queueStatusLabels } from "@/lib/constants/ui";
import { formatPatientDate } from "@/lib/patient-appointments";
import type { PatientAppointmentView } from "@/lib/schemas/booking";
import type { PatientQueueStatusResponse } from "@/lib/schemas/queue";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";

export function QueueStatus({ appointment }: { appointment?: PatientAppointmentView }) {
  const { data, error, loading, refresh } =
    useVisiblePolling<PatientQueueStatusResponse>("/api/patient/queue");
  // The queued visit can differ from the next appointment initially rendered by the server.
  const visit = data?.entry ?? appointment;
  const emptyQueue = data && !data.entry && !loading && !error;
  const directions = data?.entry && queueDirections[data.entry.status];
  return (
    <div className="space-y-5">
      {(!emptyQueue || visit) && (
        <h2 className="font-semibold">
          {data?.entry
            ? "Your checked-in visit"
            : visit
              ? "Your next visit"
              : "Queue status"}
        </h2>
      )}
      {visit && (
        <>
          <p className="font-semibold">{visit.doctorName}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FactCard label="Date" value={formatPatientDate(visit.date)} />
            <FactCard label="Appointment number" value={`#${visit.appointmentNo}`} />
          </div>
        </>
      )}
      {data?.entry ? (
        <div role="status" className="bg-carely-surface rounded-xl p-4 text-sm">
          <p className="font-semibold">{queueStatusLabels[data.entry.status]}</p>
          {directions && <p className="mt-1">{directions}</p>}
          {data.entry.position !== null && (
            <p className="mt-1">
              Your position in the doctor’s queue: {data.entry.position}
            </p>
          )}
        </div>
      ) : loading ? (
        <LoadingRows
          label="Checking your queue status…"
          count={1}
          rowClassName="bg-carely-surface border-0"
        />
      ) : emptyQueue ? (
        <EmptyState
          compact
          title={visit ? "No queue entry yet" : "No visits in the queue"}
          description={
            visit
              ? "Check in at reception when you arrive. Your queue status will appear here."
              : "Book an appointment or check in at reception if you are visiting today."
          }
          action={
            !visit && (
              <Link href="/patient/book" className={buttonVariants({ size: "sm" })}>
                Book an appointment
              </Link>
            )
          }
        />
      ) : null}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void refresh()}>
          Refresh now
        </Button>
        {visit && (
          <Link
            href="/patient/appointments"
            className={buttonVariants({ variant: "outline" })}
          >
            View appointments
          </Link>
        )}
      </div>
    </div>
  );
}
