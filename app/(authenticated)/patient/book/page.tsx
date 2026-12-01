import { Suspense } from "react";
import { BookingBrowser } from "@/components/patient/booking-browser";
import { LoadingFields } from "@/components/workspace/loading-skeleton";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { requireRole } from "@/lib/auth-guard";
import { getPatientDoctorSearchOptions } from "@/lib/services/patient-booking";
import { listPatientVisitReasons } from "@/lib/services/visit-reason";

async function BookingContent() {
  await requireRole("patient");
  const [doctors, reasons] = await Promise.all([
    getPatientDoctorSearchOptions(),
    listPatientVisitReasons(),
  ]);
  return <BookingBrowser doctors={doctors} reasons={reasons} />;
}

export default function PatientBookPage() {
  return (
    <>
      <PageTitle
        title="Book an appointment"
        description="Choose a doctor, pick a clinic date and time, then confirm your booking."
      />
      <Suspense
        fallback={
          <LoadingFields
            label="Loading booking options…"
            count={2}
            className="xl:grid-cols-2"
          />
        }
      >
        <BookingContent />
      </Suspense>
    </>
  );
}
