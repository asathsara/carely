import type { Metadata } from "next";
import { PatientAppointmentLookup } from "@/components/reception/patient-appointments";
import { PageTitle } from "@/components/workspace/workspace-ui";

export const metadata: Metadata = { title: "Appointments" };
export const instant = false;

export default function AdminAppointmentsPage() {
  return (
    <>
      <PageTitle
        title="Appointments"
        description="Look up a patient’s appointments and cancel eligible bookings."
      />
      <PatientAppointmentLookup lookupUrl="/api/admin/appointments" />
    </>
  );
}
