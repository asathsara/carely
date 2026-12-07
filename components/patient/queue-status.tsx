"use client";

import {
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  IdCard,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/patient/patient-shared";
import {
  AppointmentFact,
  AppointmentNumber,
  VisitCard,
} from "@/components/patient/visit-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { queueDirections, queueStatusLabels } from "@/lib/constants/ui";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import {
  formatPatientDate,
  formatSession,
  visitSummaryHref,
} from "@/lib/patient-appointments";
import type { PatientAppointmentView } from "@/lib/schemas/booking";
import type { PatientQueueStatusResponse } from "@/lib/schemas/queue";

export function QueueStatus({ appointment }: { appointment?: PatientAppointmentView }) {
  const { data, error, loading, refreshing, refresh } =
    useVisiblePolling<PatientQueueStatusResponse>("/api/patient/queue");
  const entry = data?.entry;
  const visit = entry ?? appointment;

  // The live queue can point to a different appointment from the upcoming one.
  const details =
    entry && entry.appointmentId !== appointment?.id ? undefined : appointment;
  const awaitingCheckIn = !entry && !loading && !error;
  const position = entry?.status === "with_doctor" ? null : (entry?.position ?? null);

  const status = entry
    ? queueStatusLabels[entry.status]
    : loading
      ? "Checking queue"
      : error
        ? "Status unavailable"
        : "Awaiting check-in";
  const tone =
    entry?.status === "completed"
      ? "green"
      : awaitingCheckIn || entry?.status === "waiting"
        ? "amber"
        : "blue";
  const directions = entry
    ? queueDirections[entry.status]
    : awaitingCheckIn
      ? "Check in at reception when you arrive. Have your patient number ready."
      : undefined;

  return (
    <div className="space-y-4">
      {visit && (
        <VisitCard
          doctorName={visit.doctorName}
          subtitle={
            details?.specialtyName ?? (entry ? undefined : "Upcoming appointment")
          }
          status={
            <div role="status">
              <StatusBadge tone={tone}>{status}</StatusBadge>
            </div>
          }
          footer={
            entry?.status === "completed" && (
              <Link
                href={visitSummaryHref(entry.appointmentId)}
                className={buttonVariants({ variant: "outline" })}
              >
                <ClipboardList aria-hidden="true" />
                View visit summary
              </Link>
            )
          }
        >
          {(position !== null || directions) && (
            <div
              aria-live="polite"
              className="bg-carely-info border-primary/15 flex flex-wrap items-center gap-4 rounded-lg border p-3 sm:p-4"
            >
              {position !== null && (
                <dl className="bg-card min-w-28 rounded-lg border px-3 py-2 text-center">
                  <dt className="text-muted-foreground text-sm font-medium">
                    Queue position
                  </dt>
                  <dd className="text-primary mt-1 text-3xl leading-none font-bold tabular-nums">
                    #{position}
                  </dd>
                </dl>
              )}
              {directions && (
                <div className="min-w-0 flex-[1_1_12rem]">
                  <p className="font-semibold">Next step</p>
                  <p className="text-muted-foreground mt-1 text-sm">{directions}</p>
                </div>
              )}
            </div>
          )}
          <dl className="bg-carely-surface grid grid-cols-2 items-start gap-x-4 gap-y-3 rounded-lg p-3 sm:p-4">
            <AppointmentFact icon={CalendarDays} label="Clinic date">
              <time dateTime={visit.date}>{formatPatientDate(visit.date)}</time>
              {details && (
                <span className="text-muted-foreground mt-1 block text-sm font-normal">
                  {formatSession(details.startTime, details.endTime)}
                </span>
              )}
            </AppointmentFact>
            <AppointmentNumber number={visit.appointmentNo} />
            {awaitingCheckIn && details && (
              <AppointmentFact icon={IdCard} label="Patient number">
                {details.patientNo}
              </AppointmentFact>
            )}
          </dl>
        </VisitCard>
      )}
      {!visit && loading && <LoadingRows label="Checking your queue status…" count={1} />}
      {!visit && awaitingCheckIn && (
        <EmptyState
          title="No visits in the queue"
          description="Check in at reception when you arrive for a booked appointment."
          action={
            <Link href="/patient/book" className={buttonVariants()}>
              <CalendarPlus aria-hidden="true" />
              Book an appointment
            </Link>
          }
        />
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          Unable to refresh the queue. Try again in a moment.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Updates every 30 seconds while this page is visible.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw aria-hidden="true" className={refreshing ? "animate-spin" : undefined} />
          {refreshing ? "Refreshing…" : "Refresh now"}
        </Button>
      </div>
    </div>
  );
}
