"use client";

import { useRouter } from "next/navigation";
import { CancelAppointmentDialog } from "@/components/reception/cancel-appointment-dialog";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/workspace/workspace-ui";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import type { BookAppointmentResult, PatientDoctorOption } from "@/lib/schemas/booking";
import type { ReceptionPatientDetails } from "@/lib/schemas/reception";

export type BookingReceipt = NonNullable<BookAppointmentResult["appointment"]> & {
  appointmentNo: number;
};

/**
 * Confirmation receipt for a newly saved on-site booking, with direct check-in handoff.
 */
export function ChannelingReceipt({
  receipt,
  patient,
  doctor,
  onCancelled,
}: {
  receipt: BookingReceipt;
  patient: ReceptionPatientDetails;
  doctor?: PatientDoctorOption;
  onCancelled: (id: string) => void;
}) {
  const router = useRouter();

  return (
    <Panel
      title={receipt.status === "cancelled" ? "Appointment cancelled" : "Booking saved"}
    >
      <p className="text-sm font-semibold">
        Token #{receipt.appointmentNo} · {patient.fullName}
      </p>
      <p className="text-muted-foreground mt-2 text-sm">
        {doctor?.name ?? "Doctor"} · {formatPatientDate(receipt.appointmentDate)}
        {receipt.sessionStartTime && receipt.sessionEndTime
          ? ` · ${formatSession(receipt.sessionStartTime, receipt.sessionEndTime)}`
          : ""}
      </p>
      <p className="text-muted-foreground mt-3 text-sm">
        {receipt.status === "cancelled"
          ? "This appointment is cancelled and its token will not be reused."
          : "The appointment is saved. Check the patient in now if they are at the desk, or later from Appointments & Check-in."}
      </p>
      {receipt.status === "booked" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            onClick={() =>
              router.push(
                `/reception/appointments?booking=${encodeURIComponent(receipt.id)}`
              )
            }
          >
            Check in now
          </Button>
          <CancelAppointmentDialog
            key={receipt.id}
            booking={{
              id: receipt.id,
              patientName: patient.fullName,
              doctorName: doctor?.name ?? "the doctor",
              date: receipt.appointmentDate,
              appointmentNo: receipt.appointmentNo,
            }}
            onCancelled={() => onCancelled(receipt.id)}
          />
        </div>
      )}
    </Panel>
  );
}
