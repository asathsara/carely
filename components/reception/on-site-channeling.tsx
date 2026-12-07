"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChannelingBookingPanel } from "@/components/reception/channeling-booking-panel";
import {
  ChannelingReceipt,
  type BookingReceipt,
} from "@/components/reception/channeling-receipt";
import { PatientAppointments } from "@/components/reception/patient-appointments";
import { PatientSearchBox } from "@/components/reception/patient-search-box";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Panel } from "@/components/workspace/workspace-ui";
import type { PatientDoctorOption } from "@/lib/schemas/booking";
import type {
  ReceptionPatientDetails,
  ReceptionPatientSummary,
} from "@/lib/schemas/reception";

export function OnSiteChanneling() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const patientId = searchParams.get("patientId");
  const [patient, setPatient] = useState<ReceptionPatientDetails | null>(null);
  const [doctors, setDoctors] = useState<PatientDoctorOption[] | null>(null);
  const [doctorError, setDoctorError] = useState("");
  const [patientError, setPatientError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [patientPickerOpen, setPatientPickerOpen] = useState(false);
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDoctors() {
      try {
        const response = await fetch("/api/reception/doctors", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: { doctors?: PatientDoctorOption[]; error?: string } =
          await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load doctors.");
        if (!controller.signal.aborted) setDoctors(data.doctors ?? []);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setDoctorError(
            cause instanceof Error ? cause.message : "Unable to load doctors."
          );
        }
      }
    }
    void loadDoctors();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!patientId) return;
    const requestedPatientId = patientId;
    const controller = new AbortController();
    const patientUrl = `/api/reception/patients/${encodeURIComponent(requestedPatientId)}`;
    async function loadPatient() {
      try {
        const response = await fetch(patientUrl, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: { patient?: ReceptionPatientDetails; error?: string } =
          await response.json();
        if (!response.ok || !data.patient)
          throw new Error(data.error ?? "Unable to load patient.");
        if (!controller.signal.aborted) {
          setPatient(data.patient);
          setPatientError(null);
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setPatientError({
            id: requestedPatientId,
            message: cause instanceof Error ? cause.message : "Unable to load patient.",
          });
        }
      }
    }
    void loadPatient();
    return () => controller.abort();
  }, [patientId]);

  function selectPatient(match: ReceptionPatientSummary) {
    setPatientPickerOpen(false);
    setReceipt(null);
    router.replace(`/reception/channeling?patientId=${encodeURIComponent(match.id)}`);
  }

  function markReceiptCancelled(id: string) {
    setReceipt((current) =>
      current?.id === id ? { ...current, status: "cancelled" } : current
    );
  }

  const receiptDoctor = doctors?.find((doctor) => doctor.id === receipt?.doctorId);
  const selectedPatient = patient?.id === patientId ? patient : null;
  const selectedPatientError =
    patientError?.id === patientId ? patientError?.message : undefined;

  return (
    <div className="space-y-5">
      {(!patientId || selectedPatientError) && (
        <Panel title="Select a patient">
          <p className="text-muted-foreground mb-4 text-sm">
            Search by patient number, phone number, or name to start channeling.
          </p>
          <PatientSearchBox
            inputId="channeling-inline-patient-search"
            onSelect={selectPatient}
          />
          <div className="mt-4 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/reception/register")}
            >
              Register new walk-in
            </Button>
          </div>
        </Panel>
      )}
      {selectedPatientError && (
        <p role="alert" className="text-destructive text-sm">
          {selectedPatientError}
        </p>
      )}
      {patientId && !selectedPatient && !selectedPatientError && (
        <LoadingRows label="Loading patient details…" count={1} />
      )}
      {selectedPatient && (
        <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-muted-foreground text-xs">Selected patient</p>
            <p className="mt-1 text-sm font-semibold">
              {selectedPatient.fullName} · {selectedPatient.patientNo}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              DOB: {selectedPatient.dateOfBirth ?? "Not recorded"}
            </p>
          </div>
          <Dialog open={patientPickerOpen} onOpenChange={setPatientPickerOpen}>
            <DialogTrigger render={<Button variant="outline" />}>
              Change patient
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Change patient</DialogTitle>
                <DialogDescription>
                  Search patient number, phone number, or name.
                </DialogDescription>
              </DialogHeader>
              <PatientSearchBox
                inputId="channeling-patient-search"
                onSelect={selectPatient}
              />
            </DialogContent>
          </Dialog>
        </Card>
      )}
      {receipt && selectedPatient && receipt.patientId === selectedPatient.id && (
        <ChannelingReceipt
          receipt={receipt}
          patient={selectedPatient}
          doctor={receiptDoctor}
          onCancelled={markReceiptCancelled}
        />
      )}
      {selectedPatient && (
        <Panel title="Patient appointments">
          <PatientAppointments
            key={selectedPatient.patientNo}
            patientNo={selectedPatient.patientNo}
            refreshKey={receipt ? `${receipt.id}:${receipt.status}` : undefined}
            onCancelled={markReceiptCancelled}
          />
        </Panel>
      )}
      {selectedPatient && (
        <ChannelingBookingPanel
          patientId={selectedPatient.id}
          doctors={doctors}
          doctorError={doctorError}
          onBooked={setReceipt}
        />
      )}
    </div>
  );
}
