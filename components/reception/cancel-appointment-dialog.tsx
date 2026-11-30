"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatPatientDate } from "@/lib/patient-appointments";
import type { ReceptionAppointment } from "@/lib/schemas/reception";

type CancellationBooking = Pick<
  ReceptionAppointment,
  "id" | "patientName" | "doctorName" | "date" | "appointmentNo"
>;

export function CancelAppointmentDialog({
  booking,
  onCancelled,
}: {
  booking: CancellationBooking;
  onCancelled: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function cancelAppointment() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(booking.id)}/cancel`,
        {
          method: "POST",
        }
      );
      const result: { success?: boolean; error?: string } = await response.json();
      if (!response.ok || !result.success) {
        setError(result.error ?? "Unable to cancel this appointment.");
        return;
      }
    } catch {
      setError("Unable to cancel this appointment. Please try again.");
      return;
    } finally {
      setPending(false);
    }
    setOpen(false);
    onCancelled();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (pending) return;
        setError("");
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger render={<Button type="button" size="sm" variant="outline" />}>
        Cancel appointment
      </DialogTrigger>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Cancel appointment</DialogTitle>
          <DialogDescription>
            Cancel token #{booking.appointmentNo} for {booking.patientName} with{" "}
            {booking.doctorName} on {formatPatientDate(booking.date)}? This frees a place
            in the session.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose
            render={<Button type="button" variant="outline" disabled={pending} />}
          >
            Keep appointment
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => void cancelAppointment()}
          >
            {pending ? "Cancelling…" : "Confirm cancellation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
