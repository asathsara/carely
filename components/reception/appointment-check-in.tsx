"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { BookingDetails, bookingStatus } from "@/components/reception/booking-details";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageTitle, Panel } from "@/components/workspace/workspace-ui";
import { LoadingRows, SkeletonRows } from "@/components/workspace/loading-skeleton";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import { cancelAppointmentSchema } from "@/lib/schemas/booking";
import type {
  ReceptionAppointmentDoctor,
  ReceptionAppointmentSearchResponse,
} from "@/lib/schemas/reception";
import { cn } from "@/lib/utils";

export function AppointmentCheckIn() {
  const bookingReference = useSearchParams().get("booking")?.slice(0, 120) ?? "";
  const isBookingId = cancelAppointmentSchema.safeParse({
    appointmentId: bookingReference,
  }).success;
  const [query, setQuery] = useState(isBookingId ? "" : bookingReference);
  const [search, setSearch] = useState(bookingReference);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshingSearch, setRefreshingSearch] = useState(false);
  const [doctor, setDoctor] = useState<ReceptionAppointmentDoctor | null>(null);
  const {
    data: doctorData,
    error: doctorError,
    loading: loadingDoctors,
    refresh: refreshDoctors,
  } = useVisiblePolling<{ doctors: ReceptionAppointmentDoctor[] }>(
    "/api/reception/appointments/doctors"
  );
  const doctors = doctorData?.doctors ?? [];
  const doctorOptions = [
    { value: "all", label: "All doctors" },
    ...doctors.map(({ id, name }) => ({ value: id, label: name })),
  ];
  // Keep the doctor's name visible if today's appointments change.
  if (doctor && !doctors.some(({ id }) => id === doctor.id)) {
    doctorOptions.push({ value: doctor.id, label: doctor.name });
  }

  const params = new URLSearchParams({ q: search, page: String(page) });
  if (doctor) params.set("doctorId", doctor.id);
  const { data, error, loading, refresh } =
    useVisiblePolling<ReceptionAppointmentSearchResponse>(
      `/api/reception/appointments?${params}`
    );
  const appointments = data?.appointments ?? [];
  const selected = appointments.find((item) => item.id === selectedId) ?? appointments[0];
  const filtered = Boolean(search.trim() || doctor);
  const searchLoading = loading || refreshingSearch;

  async function refreshSearch() {
    setRefreshingSearch(true);
    try {
      await refresh();
    } finally {
      setRefreshingSearch(false);
    }
  }

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim() === search && page === 1) {
      void refreshSearch();
    }
    setSearch(query.trim());
    setPage(1);
    setSelectedId(null);
  }

  function clearFilters() {
    setQuery("");
    setSearch("");
    setDoctor(null);
    setPage(1);
    setSelectedId(null);
  }

  return (
    <>
      <PageTitle
        title="Appointments & Check-in"
        description="Find today's booking and check the patient in."
        action={
          data && (
            <time dateTime={data.date} className="text-muted-foreground shrink-0 text-sm">
              {formatPatientDate(data.date)}
            </time>
          )
        }
      />
      <form
        onSubmit={find}
        className="bg-card mb-5 grid items-end gap-3 rounded-xl border p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]"
      >
        <div className="min-w-0">
          <label htmlFor="booking-doctor" className="mb-1.5 block text-xs font-semibold">
            Doctor
          </label>
          <Select
            value={doctor?.id ?? "all"}
            items={doctorOptions}
            disabled={loadingDoctors}
            onValueChange={(value) => {
              setDoctor(doctors.find(({ id }) => id === value) ?? null);
              setPage(1);
              setSelectedId(null);
            }}
          >
            <SelectTrigger
              id="booking-doctor"
              aria-busy={loadingDoctors}
              className="min-h-11 sm:min-h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {doctorOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Input
            id="booking-search"
            label="Find booking"
            showLabel
            placeholder="Patient name, patient number, or appointment number"
            value={query}
            maxLength={120}
            onChange={(event) => setQuery(event.target.value)}
            controlSize="compact"
          />
        </div>
        <Button type="submit" disabled={searchLoading}>
          {searchLoading ? "Finding bookings…" : "Find booking"}
        </Button>
        {doctorError && (
          <div className="flex items-center gap-2 sm:col-span-3">
            <p role="status" className="text-muted-foreground text-sm">
              Unable to load the doctor list.
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void refreshDoctors()}
            >
              Retry
            </Button>
          </div>
        )}
      </form>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Panel title="Today's appointments" className="min-w-0">
          {searchLoading && (
            <LoadingRows
              label="Loading appointments…"
              rowClassName="bg-carely-surface border-0"
            />
          )}
          {error && !searchLoading && (
            <div className="space-y-2">
              <p role="alert" className="text-destructive text-sm">
                Unable to load appointments for today.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refreshSearch()}
              >
                Retry
              </Button>
            </div>
          )}
          {data && !error && !searchLoading && appointments.length === 0 && (
            <EmptyState
              compact
              title={
                page > 1
                  ? "No appointments on this page"
                  : filtered
                    ? "No appointments match your filters"
                    : "No appointments today"
              }
              action={
                filtered && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </Button>
                )
              }
            />
          )}
          <div className="space-y-2">
            {appointments.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected?.id === item.id}
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  "focus-visible:ring-ring/40 w-full rounded-xl p-3 text-left outline-none focus-visible:ring-2",
                  selected?.id === item.id
                    ? "bg-secondary"
                    : "bg-carely-surface hover:bg-secondary/60"
                )}
              >
                <span className="block text-sm font-semibold">
                  #{item.appointmentNo} · {item.patientName}
                </span>
                <span className="text-muted-foreground mt-1 block text-xs">
                  {item.patientNo} · {item.doctorName} · {bookingStatus(item)}
                  {item.startTime && item.endTime
                    ? ` · ${formatSession(item.startTime, item.endTime)}`
                    : ""}
                </span>
              </button>
            ))}
          </div>
          {(page > 1 || data?.hasMore) && (
            <div className="mt-4 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span className="text-muted-foreground text-xs">Page {page}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!data?.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </Panel>
        <Panel title="Booking details" className="min-w-0 lg:col-span-2">
          {selected ? (
            <BookingDetails key={selected.id} booking={selected} onUpdated={refresh} />
          ) : searchLoading ? (
            <div aria-hidden="true">
              <SkeletonRows count={1} />
            </div>
          ) : !error ? (
            <p className="text-muted-foreground text-sm">
              Select a booking to check in the patient or cancel the appointment.
            </p>
          ) : null}
        </Panel>
      </div>
    </>
  );
}
