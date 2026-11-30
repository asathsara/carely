"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DoctorFinder } from "@/components/patient/doctor-finder";
import { AppointmentBooking } from "@/components/patient/appointment-booking";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import type {
  PatientDoctorOption,
  PatientDoctorSearchOption,
  PatientVisitReason,
} from "@/lib/schemas/booking";

function VisitReasonSelect({
  id,
  reasons,
  value,
  onChange,
}: {
  id: string;
  reasons: PatientVisitReason[];
  value: string;
  onChange: (value: string) => void;
}) {
  const items = reasons.map((reason) => ({
    value: reason.id,
    label: `${reason.name} — ${reason.specialtyName}`,
  }));
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold" htmlFor={id}>
        Reason for visit
      </label>
      <Select
        items={items}
        value={value || null}
        onValueChange={(next) => onChange(next ?? "")}
        disabled={!items.length}
      >
        <SelectTrigger id={id}>
          <SelectValue
            placeholder={items.length ? "Choose a reason" : "No visit reasons available"}
          />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function BookingBrowser({
  doctors,
  reasons,
}: {
  doctors: PatientDoctorSearchOption[];
  reasons: PatientVisitReason[];
}) {
  const [mode, setMode] = useState<"search" | "browse">("search");
  const [doctorId, setDoctorId] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [response, setResult] = useState<{
    reasonId: string;
    doctors: PatientDoctorOption[];
    message?: string;
    error?: string;
  } | null>(null);
  const browseReasonId = mode === "browse" ? reasonId : "";
  const result = response?.reasonId === browseReasonId ? response : null;
  const searchDoctor =
    mode === "search" ? doctors.find((item) => item.id === doctorId) : undefined;
  const compatibleReasons = searchDoctor
    ? reasons.filter((reason) => reason.specialtyId === searchDoctor.specialtyId)
    : [];
  const doctor = searchDoctor ?? result?.doctors.find((item) => item.id === doctorId);
  const reason = (mode === "search" ? compatibleReasons : reasons).find(
    (item) => item.id === reasonId
  );
  const booking = useRef<HTMLElement>(null);
  const bookingTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!browseReasonId) return;
    const controller = new AbortController();
    async function loadDoctors() {
      try {
        const response = await fetch(
          `/api/patient/doctor-finder?reasonId=${encodeURIComponent(browseReasonId)}`,
          { cache: "no-store", signal: controller.signal }
        );
        const data: {
          doctors?: PatientDoctorOption[];
          message?: string;
          error?: string;
        } = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to find doctors.");
        if (!controller.signal.aborted)
          setResult({
            reasonId: browseReasonId,
            doctors: data.doctors ?? [],
            message: data.message,
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            reasonId: browseReasonId,
            doctors: [],
            error: error instanceof Error ? error.message : "Unable to find doctors.",
          });
      }
    }
    void loadDoctors();
    return () => controller.abort();
  }, [browseReasonId]);

  function changeMode(next: "search" | "browse") {
    if (next === mode) return;
    setMode(next);
    setDoctorId("");
    setReasonId("");
    setResult(null);
  }

  function chooseDoctor(selected: PatientDoctorOption) {
    if (mode === "search" && selected.id !== doctorId) setReasonId("");
    setDoctorId(selected.id);
    requestAnimationFrame(() => {
      bookingTitle.current?.focus({ preventScroll: true });
      booking.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Card className="min-w-0 space-y-5 p-5 sm:p-6">
        <div role="group" aria-label="Find a doctor by" className="flex flex-wrap gap-2">
          <Button
            variant={mode === "search" ? "default" : "outline"}
            aria-pressed={mode === "search"}
            onClick={() => changeMode("search")}
          >
            Search by name
          </Button>
          <Button
            variant={mode === "browse" ? "default" : "outline"}
            aria-pressed={mode === "browse"}
            onClick={() => changeMode("browse")}
          >
            Browse by visit reason
          </Button>
        </div>
        {mode === "search" ? (
          <DoctorFinder doctors={doctors} selectedId={doctorId} onSelect={chooseDoctor} />
        ) : (
          <VisitReasonSelect
            id="visit-reason"
            reasons={reasons}
            value={reasonId}
            onChange={(next) => {
              if (next === reasonId) return;
              setReasonId(next);
              setDoctorId("");
              setResult(null);
            }}
          />
        )}
        {browseReasonId && !result && <LoadingRows label="Finding doctors…" />}
        {result?.error && (
          <p role="alert" className="text-destructive text-sm">
            {result.error}
          </p>
        )}
        {result && !result.error && result.message && (
          <p role="status" className="text-muted-foreground mb-4 text-sm">
            {result.message}
          </p>
        )}
        {result && !result.error && result.doctors.length > 0 && (
          <DoctorFinder
            key={browseReasonId}
            doctors={result.doctors}
            selectedId={doctorId}
            onSelect={chooseDoctor}
          />
        )}
      </Card>
      <Card ref={booking} className="min-w-0 scroll-mt-5 space-y-5 p-5 sm:p-6">
        <div>
          <h2 ref={bookingTitle} tabIndex={-1} className="font-semibold">
            Book appointment
          </h2>
          {doctor ? (
            <>
              <p className="mt-2 font-medium">{doctor.name}</p>
              <p className="text-muted-foreground text-sm">
                {doctor.specialtyName ?? "General clinic"}
              </p>
            </>
          ) : (
            <p className="text-muted-foreground mt-2 text-sm">
              Choose a doctor to start booking.
            </p>
          )}
        </div>
        {searchDoctor &&
          (compatibleReasons.length ? (
            <VisitReasonSelect
              id="booking-visit-reason"
              reasons={compatibleReasons}
              value={reasonId}
              onChange={setReasonId}
            />
          ) : (
            <p role="status" className="text-muted-foreground text-sm">
              No visit reasons are available for this doctor. Contact reception to book.
            </p>
          ))}
        {doctor && reason && (
          <AppointmentBooking
            key={`${doctor.id}-${reason.id}`}
            doctor={doctor}
            visitReasonId={reason.id}
          />
        )}
      </Card>
    </div>
  );
}
