"use client";

import { useState } from "react";
import type { BookingReceipt } from "@/components/reception/channeling-receipt";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/workspace/workspace-ui";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import type {
  BookAppointmentResult,
  OpenDateEntry,
  OpenDatesResponse,
  PatientDoctorOption,
} from "@/lib/schemas/booking";

function sessionKey({ date, sessionId }: OpenDateEntry) {
  return `${date}:${sessionId}`;
}

function initials(name: string) {
  return name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2);
}

/**
 * Displays active doctors and handles session selection + booking for a patient.
 */
export function ChannelingBookingPanel({
  patientId,
  doctors,
  doctorError,
  onBooked,
}: {
  patientId: string;
  doctors: PatientDoctorOption[] | null;
  doctorError: string;
  onBooked: (receipt: BookingReceipt) => void;
}) {
  const [booking, setBooking] = useState<{
    doctor: PatientDoctorOption;
    patientId: string;
  } | null>(null);
  const bookingDoctor =
    booking && booking.patientId === patientId ? booking.doctor : null;
  const [openDates, setOpenDates] = useState<OpenDateEntry[]>([]);
  const [bookedDates, setBookedDates] = useState<string[]>([]);
  const [selectedSession, setSelectedSession] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [pending, setPending] = useState(false);

  async function chooseDoctor(doctor: PatientDoctorOption, preselect = true) {
    setBooking({ doctor, patientId });
    setOpenDates([]);
    setBookedDates([]);
    setSelectedSession("");
    setBookingError("");
    setPending(true);
    try {
      const response = await fetch(
        `/api/appointments/open-dates?${new URLSearchParams({ doctorId: doctor.id, patientId })}`,
        { cache: "no-store" }
      );
      const data: OpenDatesResponse & { error?: string } = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load clinic dates.");
      setOpenDates(data.dates);
      setBookedDates(
        data.unavailableDates
          .filter(({ status }) => status === "already_booked")
          .map(({ date }) => date)
      );
      setSelectedSession(preselect && data.dates[0] ? sessionKey(data.dates[0]) : "");
    } catch (cause) {
      setBookingError(
        cause instanceof Error ? cause.message : "Unable to load clinic dates."
      );
    } finally {
      setPending(false);
    }
  }

  async function saveBooking() {
    const session = openDates.find((item) => sessionKey(item) === selectedSession);
    if (!bookingDoctor || !session) return;
    setPending(true);
    setBookingError("");
    try {
      const response = await fetch("/api/reception/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          doctorId: bookingDoctor.id,
          date: session.date,
          sessionId: session.sessionId,
          expectedSession: { startTime: session.startTime, endTime: session.endTime },
        }),
      });
      const data: BookAppointmentResult = await response.json();
      if (!response.ok || !data.success || !data.appointment) {
        if (
          [
            "APPOINTMENT_ALREADY_BOOKED",
            "SESSION_CHANGED",
            "SESSION_FULL",
            "SESSION_ENDED",
            "NO_ACTIVE_SESSION",
          ].includes(data.code ?? "")
        ) {
          await chooseDoctor(bookingDoctor, false);
        }
        throw new Error(data.error ?? "Unable to save the appointment.");
      }
      onBooked({ ...data.appointment, appointmentNo: data.appointmentNo ?? 0 });
      setBooking(null);
    } catch (cause) {
      setBookingError(
        cause instanceof Error ? cause.message : "Unable to save the appointment."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={!!bookingDoctor}
      onOpenChange={(open) => {
        if (!pending && !open) setBooking(null);
      }}
    >
      <Panel title="Available doctors">
        {doctorError ? (
          <p role="alert" className="text-destructive text-sm">
            {doctorError}
          </p>
        ) : doctors === null ? (
          <LoadingRows
            label="Loading available doctors…"
            rowClassName="bg-carely-surface border-0"
          />
        ) : doctors.length > 0 ? (
          <div className="space-y-3">
            {doctors.map((doctor) => (
              <article
                key={doctor.id}
                className="bg-carely-surface flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar alt={doctor.name} fallback={initials(doctor.name)} />
                  <div>
                    <h3 className="text-sm font-semibold">{doctor.name}</h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {doctor.specialtyName ?? "General clinic"}
                    </p>
                  </div>
                </div>
                <Button onClick={() => void chooseDoctor(doctor)} disabled={pending}>
                  Choose session
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState compact title="No active doctors available" />
        )}
      </Panel>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm appointment</DialogTitle>
          <DialogDescription>
            Choose an open clinic session. The appointment token is allocated only when
            the booking is saved.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {bookingDoctor && <p className="font-semibold">{bookingDoctor.name}</p>}
          {pending && openDates.length === 0 && (
            <LoadingRows label="Loading clinic dates…" count={2} />
          )}
          {bookedDates.map((date) => (
            <div key={date} className="bg-muted rounded-md border p-3 text-sm">
              <p className="font-medium">{formatPatientDate(date)}</p>
              <p className="text-muted-foreground text-xs">
                Patient already booked. No other sessions available.
              </p>
            </div>
          ))}
          {openDates.map((date) => (
            <Button
              key={sessionKey(date)}
              disabled={pending}
              variant={selectedSession === sessionKey(date) ? "default" : "outline"}
              aria-pressed={selectedSession === sessionKey(date)}
              className="h-auto w-full flex-col items-start gap-1 p-3 whitespace-normal"
              onClick={() => setSelectedSession(sessionKey(date))}
            >
              <span>{formatPatientDate(date.date)}</span>
              <span className="text-xs">
                {formatSession(date.startTime, date.endTime)} · {date.availableCount} places
                left
              </span>
            </Button>
          ))}
          {!pending && openDates.length === 0 && !bookingError && (
            <EmptyState
              compact
              title="No open clinic dates"
              description={
                bookedDates.length
                  ? "This doctor has no other open dates in the next 14 days."
                  : "This doctor has no available appointments in the next 14 days."
              }
            />
          )}
        </div>
        {bookingError && (
          <p role="alert" className="text-destructive text-sm">
            {bookingError}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>
            Cancel
          </DialogClose>
          <Button
            disabled={pending || !selectedSession}
            onClick={() => void saveBooking()}
          >
            {pending && selectedSession ? "Saving…" : "Save booking"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
