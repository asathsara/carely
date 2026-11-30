"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import {
  PatientDetailsForm,
  patientGenderLabel,
} from "@/components/patient/patient-details-form";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/workspace/workspace-ui";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { colomboNow } from "@/lib/clinic-time";
import { formatPatientDate } from "@/lib/patient-appointments";
import { savePatientDetails } from "@/lib/patient-profile";
import type { PatientDetailErrors } from "@/lib/schemas/patient-update";
import type {
  ReceptionPatientDetails,
  ReceptionPatientSummary,
} from "@/lib/schemas/reception";

type RegistrationValues = {
  fullName: string;
  dateOfBirth?: string;
  phone?: string;
  address?: string;
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2);
}

function compact(values: RegistrationValues) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined && value !== "")
  );
}

export function PatientRegistration() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState<ReceptionPatientSummary[] | null>(null);
  const [selected, setSelected] = useState<ReceptionPatientDetails | null>(null);
  const [searchError, setSearchError] = useState("");
  const [registrationError, setRegistrationError] = useState("");
  const [registrationFieldErrors, setRegistrationFieldErrors] =
    useState<PatientDetailErrors>({});
  const [birthDate, setBirthDate] = useState("");
  const [editingPatient, setEditingPatient] = useState<ReceptionPatientDetails | null>(
    null
  );
  const [savingDetails, setSavingDetails] = useState(false);
  const [patientUpdated, setPatientUpdated] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<"search" | "details" | "register" | null>(null);
  const [duplicateCandidates, setDuplicateCandidates] = useState<
    ReceptionPatientSummary[]
  >([]);
  const [registrationDraft, setRegistrationDraft] = useState<RegistrationValues | null>(
    null
  );
  const [created, setCreated] = useState<ReceptionPatientSummary | null>(null);
  const isSearching = pending === "search";
  const isRegistering = pending === "register";

  function continueWith(patientId: string) {
    router.push(`/reception/channeling?patientId=${encodeURIComponent(patientId)}`);
  }

  async function loadDetails(patientId: string) {
    if (pending) return;
    setPending("details");
    setPatientUpdated(false);
    try {
      const response = await fetch(
        `/api/reception/patients/${encodeURIComponent(patientId)}`,
        {
          cache: "no-store",
        }
      );
      const data: { patient?: ReceptionPatientDetails; error?: string } =
        await response.json();
      if (!response.ok || !data.patient)
        throw new Error(data.error ?? "Unable to load patient.");
      setSelected(data.patient);
      setSearchError("");
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : "Unable to load patient.");
    } finally {
      setPending(null);
    }
  }

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term || pending) return;
    setPending("search");
    setSearchError("");
    setSelected(null);
    setPatientUpdated(false);
    try {
      const response = await fetch(
        `/api/reception/patients/search?q=${encodeURIComponent(term)}`,
        {
          cache: "no-store",
        }
      );
      const data: { patients?: ReceptionPatientSummary[]; error?: string } =
        await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to search patients.");
      setPatients(data.patients ?? []);
    } catch (cause) {
      setPatients(null);
      setSearchError(
        cause instanceof Error ? cause.message : "Unable to search patients."
      );
    } finally {
      setPending(null);
    }
  }

  function readRegistration(event: FormEvent<HTMLFormElement>): RegistrationValues {
    const data = new FormData(event.currentTarget);
    return {
      fullName: String(data.get("fullName") ?? "").trim(),
      dateOfBirth: String(data.get("dateOfBirth") ?? "") || undefined,
      phone: String(data.get("phone") ?? "").trim() || undefined,
      address: String(data.get("address") ?? "").trim() || undefined,
    };
  }

  async function register(values: RegistrationValues, confirmDuplicate = false) {
    if (pending) return;
    setPending("register");
    setRegistrationError("");
    setRegistrationFieldErrors({});
    try {
      const response = await fetch("/api/reception/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...compact(values), confirmDuplicate }),
      });
      const data: {
        patient?: ReceptionPatientSummary;
        duplicateCandidates?: ReceptionPatientSummary[];
        error?: string;
        fieldErrors?: PatientDetailErrors;
      } = await response.json();
      if (response.status === 409 && data.duplicateCandidates) {
        setRegistrationDraft(values);
        setDuplicateCandidates(data.duplicateCandidates);
        return;
      }
      if (!response.ok || !data.patient) {
        setRegistrationFieldErrors(data.fieldErrors ?? {});
        throw new Error(data.error ?? "Unable to register patient.");
      }
      setDuplicateCandidates([]);
      setRegistrationDraft(null);
      setCreated(data.patient);
      setSelected(null);
    } catch (cause) {
      setRegistrationError(
        cause instanceof Error ? cause.message : "Unable to register patient."
      );
    } finally {
      setPending(null);
    }
  }

  function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = readRegistration(event);
    if (!values.fullName) {
      setRegistrationError("Full name is required.");
      return;
    }
    void register(values);
  }

  return (
    <>
      <form
        onSubmit={find}
        className="bg-card mb-5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1">
          <Input
            id="registration-search"
            label="Find patient"
            showLabel
            placeholder="Patient number, phone number, or name"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            controlSize="compact"
            required
          />
        </div>
        <Button type="submit" disabled={pending !== null}>
          {isSearching ? "Searching…" : "Find patient"}
        </Button>
      </form>
      {searchError && (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {searchError}
        </p>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Existing patient">
          {isSearching ? (
            <LoadingRows label="Searching patient records…" count={2} />
          ) : pending === "details" ? (
            <LoadingRows label="Loading patient details…" count={1} />
          ) : selected ? (
            <Card className="bg-secondary border-0 p-4">
              <div className="flex items-start gap-3">
                <Avatar alt={selected.fullName} fallback={initials(selected.fullName)} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{selected.fullName}</p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {selected.patientNo}
                  </p>
                  <p className="text-muted-foreground mt-2 text-sm">
                    DOB:{" "}
                    {selected.dateOfBirth
                      ? formatPatientDate(selected.dateOfBirth)
                      : "Not recorded"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Gender: {patientGenderLabel(selected.gender)}
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Phone: {selected.phone ?? "Not recorded"}
                  </p>
                  {selected.address && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {selected.address}
                    </p>
                  )}
                </div>
                <Badge>{selected.hasPortalAccount ? "Portal linked" : "Walk-in"}</Badge>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => continueWith(selected.id)}>
                  Use this patient
                </Button>
                <Button
                  ref={editButton}
                  variant="outline"
                  disabled={pending !== null}
                  onClick={() => {
                    setPatientUpdated(false);
                    setEditingPatient(selected);
                  }}
                >
                  Edit patient details
                </Button>
              </div>
              {patientUpdated && (
                <p role="status" className="text-primary mt-3 text-sm">
                  Patient details saved.
                </p>
              )}
            </Card>
          ) : patients?.length ? (
            <div className="space-y-3">
              {patients.map((patient) => (
                <button
                  key={patient.id}
                  type="button"
                  onClick={() => void loadDetails(patient.id)}
                  className="bg-carely-surface hover:bg-secondary w-full rounded-lg p-4 text-left transition-colors"
                >
                  <p className="font-semibold">{patient.fullName}</p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {patient.patientNo}
                  </p>
                  <p className="text-muted-foreground mt-2 text-xs">
                    DOB: {patient.dateOfBirth ?? "Not recorded"}
                    {patient.phone ? ` · ${patient.phone}` : ""}
                  </p>
                </button>
              ))}
            </div>
          ) : patients && !searchError ? (
            <EmptyState
              compact
              title="No patient records match your search"
              description="Try another name, phone number, or patient number. You can register a new walk-in patient here."
            />
          ) : !searchError ? (
            <p className="text-muted-foreground py-6 text-sm">
              Search by patient number, phone number, or name to find an existing record.
            </p>
          ) : null}
        </Panel>
        <Panel title="New walk-in patient">
          <form onSubmit={submitRegistration} className="space-y-4">
            <Input
              id="registration-name"
              name="fullName"
              label="Full name"
              showLabel
              placeholder="Enter legal name"
              maxLength={120}
              autoComplete="name"
              required
              error={registrationFieldErrors.fullName?.[0]}
            />
            <DatePicker
              id="registration-dob"
              name="dateOfBirth"
              label="Date of birth (optional)"
              placeholder="Not recorded"
              maxDate={colomboNow().date}
              disabled={isRegistering}
              value={birthDate}
              error={registrationFieldErrors.dateOfBirth?.[0]}
              onChange={setBirthDate}
            />
            <Input
              id="registration-phone"
              name="phone"
              label="Phone number (optional)"
              showLabel
              type="tel"
              placeholder="+94"
              autoComplete="tel"
              maxLength={24}
              error={registrationFieldErrors.phone?.[0]}
            />
            <Input
              id="registration-address"
              name="address"
              label="Address (optional)"
              showLabel
              placeholder="Street, city"
              autoComplete="street-address"
              maxLength={240}
              error={registrationFieldErrors.address?.[0]}
            />
            {registrationError && (
              <p role="alert" className="text-destructive text-sm">
                {registrationError}
              </p>
            )}
            <Button
              type="submit"
              className="w-full sm:w-auto"
              disabled={pending !== null}
            >
              {isRegistering ? "Saving…" : "Register walk-in"}
            </Button>
          </form>
        </Panel>
      </div>
      <Dialog
        open={editingPatient !== null}
        onOpenChange={(open) => {
          if (!open && !savingDetails) setEditingPatient(null);
        }}
      >
        <DialogContent showCloseButton={!savingDetails} finalFocus={editButton}>
          <DialogHeader>
            <DialogTitle>Edit patient details</DialogTitle>
            <DialogDescription>
              {editingPatient?.fullName} · {editingPatient?.patientNo}
            </DialogDescription>
          </DialogHeader>
          {editingPatient && (
            <PatientDetailsForm
              key={editingPatient.id}
              details={editingPatient}
              idPrefix="reception-edit"
              saveLabel="Save patient details"
              onCancel={() => setEditingPatient(null)}
              onPendingChange={setSavingDetails}
              onSave={async (changes) => {
                const result = await savePatientDetails<
                  Omit<ReceptionPatientDetails, "hasPortalAccount">
                >(
                  `/api/reception/patients/${encodeURIComponent(editingPatient.id)}`,
                  changes
                );
                if ("error" in result) return result;
                const updated = { ...editingPatient, ...result.patient };
                setSelected(updated);
                setPatients(
                  (current) =>
                    current?.map((item) => (item.id === updated.id ? updated : item)) ??
                    null
                );
                setEditingPatient(null);
                setPatientUpdated(true);
                return { patient: updated };
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={duplicateCandidates.length > 0}
        onOpenChange={(open) => {
          if (!open && !isRegistering) setDuplicateCandidates([]);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Possible duplicate record</DialogTitle>
            <DialogDescription>
              The name, date of birth, and phone number match an existing patient. Review
              the record before creating another one.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {duplicateCandidates.map((patient) => (
              <Button
                key={patient.id}
                variant="outline"
                className="h-auto w-full justify-start py-3 text-left whitespace-normal"
                onClick={() => {
                  setDuplicateCandidates([]);
                  void loadDetails(patient.id);
                }}
              >
                {patient.fullName} · {patient.patientNo} ·{" "}
                {patient.dateOfBirth ?? "No DOB"}
              </Button>
            ))}
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={isRegistering} />}>
              Go back
            </DialogClose>
            <Button
              disabled={isRegistering || !registrationDraft}
              onClick={() => registrationDraft && void register(registrationDraft, true)}
            >
              {isRegistering ? "Saving…" : "Create new record"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!created} onOpenChange={(open) => !open && setCreated(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Patient registered</DialogTitle>
            <DialogDescription>
              A walk-in patient record has been saved.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border p-4">
            <p className="font-semibold">{created?.fullName}</p>
            <p className="text-muted-foreground mt-1 text-sm">{created?.patientNo}</p>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            <Button onClick={() => created && continueWith(created.id)}>
              Continue to channeling
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
