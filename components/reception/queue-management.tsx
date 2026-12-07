"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { enGB } from "react-day-picker/locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel, StatCards } from "@/components/workspace/workspace-ui";
import { LoadingFields, LoadingRows } from "@/components/workspace/loading-skeleton";
import { colomboNow } from "@/lib/clinic-time";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import { formatPatientDate } from "@/lib/patient-appointments";
import type { QueueStatus } from "@/lib/schemas/queue";
import { queueStatusLabels } from "@/lib/constants/ui";

type Doctor = { id: string; name: string; specialtyName?: string | null };
type QueueEntry = {
  id: string;
  status: QueueStatus;
  appointmentNo: number;
  checkedInAt: string;
  patient: { patientNo: string; fullName: string };
};
type QueueResponse = { date: string; bookedCount: number; entries: QueueEntry[] };

const checkInTime = new Intl.DateTimeFormat("en-LK", {
  timeZone: "Asia/Colombo",
  timeStyle: "short",
});

export function QueueManagement() {

  const [doctors, setDoctors] = useState<Doctor[] | null>(null);
  const [doctorError, setDoctorError] = useState(false);
  const [doctorId, setDoctorId] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/reception/doctors", { cache: "no-store", signal: controller.signal })
      .then(async (response) => (response.ok ? response.json() : Promise.reject()))
      .then(({ doctors: records }) => {
        if (controller.signal.aborted) return;
        setDoctors(records);
        setDoctorId((current) => current || records[0]?.id || "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setDoctorError(true);
      });
    return () => controller.abort();
  }, []);

  const params = new URLSearchParams({ doctorId });
  if (selectedDate) params.set("date", selectedDate);
  const { data, error, loading, refreshing, refresh } = useVisiblePolling<QueueResponse>(
    doctorId ? `/api/queue?${params}` : null
  );
  
  const entries = data?.entries ?? [];
  const today = colomboNow().date;
  const date = selectedDate ?? data?.date ?? today;
  const calendarDate = new Date(`${date}T00:00:00Z`);

  return (
    <Panel title="Queue by doctor">
      <div className="mb-5 flex flex-wrap items-end gap-4">
        {doctorError ? (
          <p role="alert" className="text-destructive text-sm">
            Unable to load doctors.
          </p>
        ) : doctors === null ? (
          <LoadingFields label="Loading doctors…" count={1} />
        ) : doctors.length === 0 ? (
          <EmptyState compact title="No active doctors available" />
        ) : (
          <div className="w-full max-w-md sm:flex-1">
            <label htmlFor="queue-doctor" className="mb-2 block text-xs font-semibold">
              Doctor
            </label>
            <Select
              value={doctorId}
              items={doctors.map((doctor) => ({
                value: doctor.id,
                label: doctor.name,
              }))}
              onValueChange={(value) => value && setDoctorId(value)}
            >
              <SelectTrigger id="queue-doctor">
                <SelectValue placeholder="Select a doctor" />
              </SelectTrigger>
              <SelectContent>
                {doctors.map((doctor) => (
                  <SelectItem key={doctor.id} value={doctor.id}>
                    {doctor.name}
                    {doctor.specialtyName ? ` · ${doctor.specialtyName}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {doctorId && (
          <div>
            <p className="mb-2 text-xs font-semibold">Queue date (Colombo)</p>
            <div className="flex items-center gap-2">
              <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                <PopoverTrigger
                  render={<Button type="button" variant="outline" />}
                  aria-label={`Queue date, ${formatPatientDate(date)}`}
                >
                  <CalendarDays aria-hidden="true" className="size-4" />
                  {formatPatientDate(date)}
                </PopoverTrigger>
                <PopoverContent align="start">
                  <PopoverTitle className="sr-only">Choose queue date</PopoverTitle>
                  <Calendar
                    mode="single"
                    required
                    locale={enGB}
                    timeZone="UTC"
                    today={new Date(`${today}T00:00:00Z`)}
                    defaultMonth={calendarDate}
                    selected={calendarDate}
                    onSelect={(day) => {
                      const nextDate = day.toISOString().slice(0, 10);
                      setSelectedDate(nextDate === colomboNow().date ? null : nextDate);
                      setDatePickerOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
              {selectedDate && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSelectedDate(null)}
                >
                  Today
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
      {data && (
        <StatCards
          metrics={[
            {
              label: "Booked",
              value: String(data.bookedCount),
              note: "Total appointments for this date",
            },
            {
              label: "Checked in",
              value: String(entries.length),
              note: "Includes completed visits",
            },
            {
              label: "Active queue",
              value: String(
                entries.filter((entry) => entry.status !== "completed").length
              ),
              note: "Checked in and still in care",
            },
            {
              label: "Awaiting intake",
              value: String(entries.filter((entry) => entry.status === "waiting").length),
            },
          ]}
        />
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {data ? "Unable to refresh this queue." : "Unable to load this queue."}
        </p>
      )}
      {loading && <LoadingRows label="Loading the queue…" />}
      <div className="space-y-3">
        {entries.map((entry) => (
          <article
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          >
            <div>
              <p className="font-semibold">
                #{entry.appointmentNo} · {entry.patient.fullName}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {entry.patient.patientNo} · checked in{" "}
                {checkInTime.format(new Date(entry.checkedInAt))}
              </p>
            </div>
            <Badge>{queueStatusLabels[entry.status]}</Badge>
          </article>
        ))}
        {data && !loading && !error && !entries.length && (
          <EmptyState
            compact
            title="No checked-in patients"
            description={`This doctor's queue is empty for ${formatPatientDate(date)}.`}
          />
        )}
      </div>
      {doctorId && (
        <Button
          type="button"
          className="mt-4"
          variant="outline"
          disabled={loading || refreshing}
          onClick={() => void refresh()}
        >
          {refreshing ? "Refreshing…" : "Refresh now"}
        </Button>
      )}
    </Panel>
  );
}
