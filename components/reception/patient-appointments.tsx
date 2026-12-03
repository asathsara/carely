"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { bookingStatus } from "@/components/reception/booking-details";
import { CancelAppointmentDialog } from "@/components/reception/cancel-appointment-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Panel } from "@/components/workspace/workspace-ui";
import { formatPatientDate } from "@/lib/patient-appointments";
import {
  receptionPatientNoSchema,
  type ReceptionAppointment,
  type ReceptionPatientAppointmentsResponse,
} from "@/lib/schemas/reception";

function AppointmentTable({
  appointments,
  label,
  onCancelled,
}: {
  appointments: ReceptionAppointment[];
  label: string;
  onCancelled?: (appointment: ReceptionAppointment) => void;
}) {
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Date</TableHead>
          <TableHead scope="col">Doctor</TableHead>
          <TableHead scope="col">Token</TableHead>
          <TableHead scope="col">Status</TableHead>
          {onCancelled && <TableHead scope="col">Actions</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {appointments.map((appointment) => (
          <TableRow key={appointment.id}>
            <TableCell>{formatPatientDate(appointment.date)}</TableCell>
            <TableCell>{appointment.doctorName}</TableCell>
            <TableCell>#{appointment.appointmentNo}</TableCell>
            <TableCell>{bookingStatus(appointment)}</TableCell>
            {onCancelled && (
              <TableCell>
                {appointment.canCancel && (
                  <CancelAppointmentDialog
                    booking={appointment}
                    onCancelled={() => onCancelled(appointment)}
                  />
                )}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function PatientAppointments({
  patientNo,
  lookupUrl = "/api/reception/patients/appointments",
  refreshKey,
  onCancelled,
}: {
  patientNo: string;
  lookupUrl?: string;
  refreshKey?: string;
  onCancelled?: (id: string) => void;
}) {
  const [result, setResult] = useState<ReceptionPatientAppointmentsResponse | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadAppointments() {
      try {
        const response = await fetch(
          `${lookupUrl}?${new URLSearchParams({ patientNo })}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );
        const data: ReceptionPatientAppointmentsResponse & { error?: string } =
          await response.json();
        if (!controller.signal.aborted) {
          if (!response.ok)
            setError(data.error ?? "Unable to load patient appointments.");
          else {
            setResult(data);
            setError("");
          }
        }
      } catch {
        if (!controller.signal.aborted) setError("Unable to load patient appointments.");
      }
    }
    void loadAppointments();
    return () => controller.abort();
  }, [patientNo, lookupUrl, refreshKey, attempt]);

  function appointmentCancelled(appointment: ReceptionAppointment) {
    setNotice(`Appointment #${appointment.appointmentNo} cancelled.`);
    setResult(
      (current) =>
        current && {
          ...current,
          appointments: current.appointments.map((row) =>
            row.id === appointment.id
              ? { ...row, status: "cancelled", isUpcoming: false, canCancel: false }
              : row
          ),
        }
    );
    setAttempt((count) => count + 1);
    onCancelled?.(appointment.id);
  }

  if (error) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setError("");
            setAttempt((count) => count + 1);
          }}
        >
          Retry
        </Button>
      </div>
    );
  }
  if (!result) return <LoadingRows label="Loading patient appointments…" count={1} />;

  const active = result.appointments
    .filter((row) => row.isUpcoming)
    .sort((a, b) => a.date.localeCompare(b.date));
  const history = result.appointments.filter((row) => !row.isUpcoming);

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold">
        {result.patient.fullName} · {result.patient.patientNo}
      </p>
      <div role="status" className="text-primary text-sm empty:absolute">
        {notice}
      </div>
      {active.length > 0 ? (
        <AppointmentTable
          label="Active appointments"
          appointments={active}
          onCancelled={appointmentCancelled}
        />
      ) : (
        <EmptyState compact title="No active appointments" />
      )}
      {history.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Appointment history
          </summary>
          <AppointmentTable label="Appointment history" appointments={history} />
        </details>
      )}
    </div>
  );
}

export function PatientAppointmentLookup({ lookupUrl }: { lookupUrl?: string }) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ patientNo: string; version: number } | null>(
    null
  );
  const [error, setError] = useState("");

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = receptionPatientNoSchema.safeParse(query);
    if (!input.success) {
      setError(input.error.issues[0].message);
      setSearch(null);
      return;
    }
    setError("");
    setQuery(input.data);
    setSearch({ patientNo: input.data, version: (search?.version ?? 0) + 1 });
  }

  return (
    <Panel title="Find patient appointments">
      <form onSubmit={find} className="flex flex-wrap items-end gap-3">
        <Input
          id={inputId}
          label="Patient number"
          showLabel
          placeholder="PAT-000012"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
        <Button type="submit">Find appointments</Button>
      </form>
      {error && (
        <p role="alert" className="text-destructive mt-3 text-sm">
          {error}
        </p>
      )}
      {search && (
        <div className="mt-4">
          <PatientAppointments
            key={search.version}
            patientNo={search.patientNo}
            lookupUrl={lookupUrl}
          />
        </div>
      )}
    </Panel>
  );
}
