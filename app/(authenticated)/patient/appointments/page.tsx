import { Suspense } from "react";
import { AppointmentsList } from "@/components/patient/appointments-list";
import { AppointmentsSkeleton } from "@/components/patient/appointments-skeleton";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { requireRole } from "@/lib/auth-guard";
import { getPatientAppointments } from "@/lib/services/patient-booking";
import { getHospitalContact } from "@/lib/services/settings";

type AppointmentSearchParams = Promise<{ view?: string | string[] }>;

async function PatientAppointments({
  searchParams,
}: {
  searchParams: AppointmentSearchParams;
}) {
  const session = await requireRole("patient");
  const [appointments, hospital, { view }] = await Promise.all([
    getPatientAppointments(session.user.id),
    getHospitalContact(),
    searchParams,
  ]);
  return (
    <AppointmentsList
      appointments={appointments}
      hospitalPhone={hospital.phone}
      initialHistory={view === "past"}
      key={view === "past" ? "past" : "upcoming"}
    />
  );
}

export default function PatientAppointmentsPage({
  searchParams,
}: {
  searchParams: AppointmentSearchParams;
}) {
  return (
    <>
      <PageTitle
        title="Appointments"
        description="Review your bookings, appointment numbers, and history."
      />
      <Suspense fallback={<AppointmentsSkeleton />}>
        <PatientAppointments searchParams={searchParams} />
      </Suspense>
    </>
  );
}
