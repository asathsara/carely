"use client";
import { CalendarDays, ClipboardList, IdCard, Ticket, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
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
  appointmentStatus,
  formatPatientDate,
  formatSession,
  visitSummaryHref,
} from "@/lib/patient-appointments";
import type { PatientAppointmentView } from "@/lib/schemas/booking";

function AppointmentFact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-muted-foreground flex items-start gap-2 text-sm">
        <Icon aria-hidden="true" className="text-primary mt-0.5 size-4 shrink-0" />
        {label}
      </dt>
      <dd className="text-base font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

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
    <article className="bg-card flex h-full flex-col gap-4 rounded-xl border p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-3">
          <Image
            src="/doctor.svg"
            alt=""
            width={42}
            height={62}
            className="bg-secondary size-14 shrink-0 rounded-xl object-contain p-1.5"
          />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-lg leading-tight font-semibold">
              {appointment.doctorName}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {appointment.specialtyName ?? "General clinic"}
            </p>
          </div>
        </div>
        <StatusBadge tone={appointment.isUpcoming ? "green" : "blue"}>
          {appointment.status === "booked" && appointment.isCheckedIn
            ? "Checked in"
            : appointmentStatus(appointment.status)}
        </StatusBadge>
      </header>
      <dl className="bg-carely-surface grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg p-3 sm:p-4">
        <AppointmentFact icon={CalendarDays} label="Clinic date">
          <time dateTime={appointment.date}>{formatPatientDate(appointment.date)}</time>
          {appointment.isUpcoming && (
            <span className="text-muted-foreground mt-1 block text-sm font-normal">
              {formatSession(appointment.startTime, appointment.endTime)}
            </span>
          )}
        </AppointmentFact>
        <div className="bg-carely-primary-soft text-secondary-foreground flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-center">
          <dt className="flex items-center justify-center gap-1.5 text-sm leading-tight font-medium">
            <Ticket aria-hidden="true" className="size-4 shrink-0" />
            Appointment number
          </dt>
          <dd className="text-3xl leading-none font-bold [overflow-wrap:anywhere] tabular-nums sm:text-4xl">
            #{appointment.appointmentNo}
          </dd>
        </div>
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
      {(appointment.hasVisitSummary || canCancel) && (
        <footer className="mt-auto flex flex-wrap gap-2 border-t pt-3">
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
              <DialogTrigger render={<Button variant="ghost" />}>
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
        </footer>
      )}
    </article>
  );
}
