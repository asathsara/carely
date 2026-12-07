"use client";
import { CalendarDays, ClipboardList, IdCard, Wallet } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/patient/patient-shared";
import {
  AppointmentFact,
  AppointmentNumber,
  VisitCard,
} from "@/components/patient/visit-card";
import {
  appointmentStatus,
  formatPatientDate,
  formatSession,
  visitSummaryHref,
} from "@/lib/patient-appointments";
import type { PatientAppointmentView } from "@/lib/schemas/booking";

export function AppointmentCard({
  appointment,
  onUpdated,
}: {
  appointment: PatientAppointmentView;
  onUpdated: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const canCancel = appointment.canCancel && !appointment.isCheckedIn;

  async function cancel() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/cancel`,
        { method: "POST" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (response.status === 409) void onUpdated();
        throw new Error(result.error ?? "Unable to cancel appointment.");
      }
      setOpen(false);
      await onUpdated();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to cancel. Please try again."
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return (
    <VisitCard
      doctorName={appointment.doctorName}
      subtitle={appointment.specialtyName ?? "General clinic"}
      status={
        <StatusBadge tone={appointment.isUpcoming ? "green" : "blue"}>
          {appointment.status === "booked" && appointment.isCheckedIn
            ? "Checked in"
            : appointmentStatus(appointment.status)}
        </StatusBadge>
      }
      footer={
        (appointment.hasVisitSummary || canCancel) && (
          <>
            {appointment.hasVisitSummary && (
              <Link
                href={visitSummaryHref(appointment.id)}
                className={buttonVariants({ variant: "outline" })}
              >
                <ClipboardList aria-hidden="true" />
                View visit summary
              </Link>
            )}
            {canCancel && (
              <Dialog
                open={open}
                onOpenChange={(value) => {
                  if (!pending) setOpen(value);
                }}
              >
                <DialogTrigger render={<Button variant="destructive" />}>
                  Cancel appointment
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Cancel appointment?</DialogTitle>
                    <DialogDescription>
                      Cancel appointment #{appointment.appointmentNo} with{" "}
                      {appointment.doctorName} on {formatPatientDate(appointment.date)}?
                    </DialogDescription>
                  </DialogHeader>
                  {error && (
                    <p role="alert" className="text-destructive text-sm">
                      {error}
                    </p>
                  )}
                  <DialogFooter>
                    <Button
                      variant="outline"
                      disabled={pending}
                      onClick={() => setOpen(false)}
                    >
                      Keep appointment
                    </Button>
                    <Button variant="destructive" disabled={pending} onClick={cancel}>
                      {pending ? "Cancelling..." : "Cancel appointment"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </>
        )
      }
    >
      <dl className="bg-carely-surface grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg p-3 sm:p-4">
        <AppointmentFact icon={CalendarDays} label="Clinic date">
          <time dateTime={appointment.date}>{formatPatientDate(appointment.date)}</time>
          {appointment.isUpcoming && (
            <span className="text-muted-foreground mt-1 block text-sm font-normal">
              {formatSession(appointment.startTime, appointment.endTime)}
            </span>
          )}
        </AppointmentFact>
        <AppointmentNumber number={appointment.appointmentNo} />
        {appointment.isUpcoming && (
          <AppointmentFact icon={IdCard} label="Patient number">
            {appointment.patientNo}
          </AppointmentFact>
        )}
        {appointment.isUpcoming && appointment.feeAmount && (
          <AppointmentFact icon={Wallet} label="Consultation fee">
            LKR {appointment.feeAmount}
          </AppointmentFact>
        )}
      </dl>
    </VisitCard>
  );
}
