"use client";
import { CalendarDays, History, IdCard } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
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
    <div className="@container space-y-4">
      <div role="group" aria-label="Appointment filters" className="flex flex-wrap gap-2">
        <Button
          variant={!history ? "default" : "outline"}
          aria-pressed={!history}
          onClick={() => setHistory(false)}
        >
          <CalendarDays aria-hidden="true" />
          Upcoming ({upcoming.length})
        </Button>
        <Button
          variant={history ? "default" : "outline"}
          aria-pressed={history}
          onClick={() => setHistory(true)}
        >
          <History aria-hidden="true" />
          Past
        </Button>
      </div>
      {!history && upcoming.length > 0 && (
        <p className="bg-carely-surface text-muted-foreground flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm">
          <IdCard aria-hidden="true" className="text-primary mt-0.5 size-4 shrink-0" />
          Have your patient number ready when you check in at reception.
        </p>
      )}
      {visible.length ? (
        <ul
          aria-label={history ? "Past appointments" : "Upcoming appointments"}
          className="grid gap-4 @min-[44rem]:grid-cols-2"
        >
          {visible.map((appointment) => (
            <li key={appointment.id} className="min-w-0">
              <AppointmentCard appointment={appointment} onUpdated={refresh} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyAppointments history={history} hospitalPhone={hospitalPhone} />
      )}
    </div>
  );
}
