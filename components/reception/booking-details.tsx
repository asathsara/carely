"use client";

import { useId, useState } from "react";
import { CancelAppointmentDialog } from "@/components/reception/cancel-appointment-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { queueDirections, queueStatusLabels } from "@/lib/constants/ui";
import {
  appointmentStatus,
  formatPatientDate,
  formatSession,
} from "@/lib/patient-appointments";
import type { CheckInRequest, QueueStatus } from "@/lib/schemas/queue";
import type { ReceptionAppointment } from "@/lib/schemas/reception";

const destinations = [
  { value: "nurse", label: "Nurse first" },
  { value: "doctor", label: "Direct to doctor" },
] as const;

export function bookingStatus(
  booking: Pick<ReceptionAppointment, "status" | "queueStatus">
) {
  if (booking.status === "booked" && booking.queueStatus) return "Checked in";
  return appointmentStatus(booking.status);
}

export function BookingDetails({
  booking,
  onUpdated,
}: {
  booking: ReceptionAppointment;
  onUpdated: () => Promise<void>;
}) {
  const destinationLabel = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [destination, setDestination] = useState<NonNullable<
    CheckInRequest["destination"]
  > | null>(null);
  const [checkedInStatus, setCheckedInStatus] = useState<QueueStatus | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState("");
  const queueStatus = booking.queueStatus ?? checkedInStatus;
  const canCheckIn = booking.status === "booked" && !queueStatus && !cancelled;

  async function checkIn() {
    if (pending || !canCheckIn || !destination) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/queue/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: booking.id, destination }),
      });
      const body = (await response.json()) as {
        entry?: { status: QueueStatus };
        error?: string;
      };
      if (!response.ok || !body.entry) {
        throw new Error(body.error ?? "Unable to check in this appointment.");
      }
      setCheckedInStatus(body.entry.status);
      setOpen(false);
      await onUpdated();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to check in this appointment."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Badge>
        {bookingStatus({
          status: cancelled ? "cancelled" : booking.status,
          queueStatus,
        })}
      </Badge>
      <h3 className="mt-4 font-semibold">
        {booking.patientName} · {booking.patientNo}
      </h3>
      <p className="mt-2 text-sm">
        {booking.doctorName} · {formatPatientDate(booking.date)}
      </p>
      <p className="mt-2 text-sm">Appointment #{booking.appointmentNo}</p>
      {booking.startTime && booking.endTime && (
        <p className="text-muted-foreground mt-1 text-sm">
          {formatSession(booking.startTime, booking.endTime)}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {canCheckIn && (
          <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
              if (nextOpen) {
                setDestination(null);
                setError("");
              }
              setOpen(nextOpen);
            }}
          >
            <DialogTrigger render={<Button size="sm" disabled={pending} />}>
              Check in patient
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Check in patient</DialogTitle>
                <DialogDescription>
                  Add {booking.patientName} to {booking.doctorName}’s live queue for
                  appointment #{booking.appointmentNo}.
                </DialogDescription>
              </DialogHeader>
              <div>
                <p id={destinationLabel} className="mb-2 text-sm font-medium">
                  Send patient to
                </p>
                <RadioGroup
                  aria-labelledby={destinationLabel}
                  disabled={pending}
                  required
                  value={destination}
                  onValueChange={setDestination}
                >
                  {destinations.map(({ value, label }) => (
                    <label
                      key={value}
                      className="flex items-center gap-2 rounded-md border p-3 text-sm"
                    >
                      <RadioGroupItem value={value} />
                      {label}
                    </label>
                  ))}
                </RadioGroup>
              </div>
              {error && (
                <p role="alert" className="text-destructive text-sm">
                  {error}
                </p>
              )}
              <DialogFooter>
                <DialogClose render={<Button variant="outline" disabled={pending} />}>
                  Cancel
                </DialogClose>
                <Button disabled={pending || !destination} onClick={() => void checkIn()}>
                  {pending ? "Checking in..." : "Confirm check-in"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        {booking.canCancel && !queueStatus && !cancelled && !pending && (
          <CancelAppointmentDialog
            booking={booking}
            onCancelled={() => {
              setCancelled(true);
              void onUpdated();
            }}
          />
        )}
      </div>
      {queueStatus && !cancelled && (
        <p role="status" className="text-primary mt-4 text-sm">
          {queueDirections[queueStatus] ?? queueStatusLabels[queueStatus]}
        </p>
      )}
      {cancelled && (
        <p role="status" className="text-primary mt-4 text-sm">
          Appointment cancelled.
        </p>
      )}
    </>
  );
}
