"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppointmentCard } from "@/components/patient/appointment-card";
import { EmptyAppointments } from "@/components/patient/empty-appointments";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import type { PatientAppointmentView } from "@/lib/schemas/booking";

export function AppointmentsList({
  appointments,
  hospitalPhone,
  initialHistory,
}: {
  appointments: PatientAppointmentView[];
  hospitalPhone: string | null;
  initialHistory: boolean;
}) {
  const [history, setHistory] = useState(initialHistory);
  const { data, refresh } = useVisiblePolling<{ appointments: PatientAppointmentView[] }>(
    "/api/patient/appointments",
    10_000
  );
  const latest = data?.appointments ?? appointments;
  const upcoming = latest.filter((item) => item.isUpcoming);
  const visible = history
    ? latest.filter((item) => !item.isUpcoming).toReversed()
    : upcoming;
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2" aria-label="Appointment filters">
        <Button
          variant={!history ? "default" : "outline"}
          aria-pressed={!history}
          onClick={() => setHistory(false)}
        >
          Upcoming ({upcoming.length})
        </Button>
        <Button
          variant={history ? "default" : "outline"}
          aria-pressed={history}
          onClick={() => setHistory(true)}
        >
          Past
        </Button>
      </div>
      <Card className="space-y-4 p-5 sm:p-6">
        {visible.length ? (
          <>
            <h2 className="font-semibold">
              {history ? "Past appointments" : "Upcoming appointments"}
            </h2>
            {visible.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                onUpdated={refresh}
              />
            ))}
            {!history && (
              <p className="text-muted-foreground text-sm">
                Give reception your patient number when you check in.
              </p>
            )}
            <Link href="/patient/book" className={buttonVariants({ variant: "outline" })}>
              Book an appointment
            </Link>
          </>
        ) : (
          <EmptyAppointments history={history} hospitalPhone={hospitalPhone} />
        )}
      </Card>
    </>
  );
}
