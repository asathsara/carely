import type { Metadata } from "next";
import { Suspense } from "react";
import { DoctorAvailabilityForm } from "@/components/doctor/availability-form";
import { AvailabilitySkeleton } from "@/components/doctor/availability-skeleton";
import { BlockedDates } from "@/components/doctor/blocked-dates";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { requireRole } from "@/lib/auth-guard";
import type { DoctorAvailability } from "@/lib/db/schema/doctor-availability";
import { getDoctorAvailability } from "@/lib/services/availability";
import { ServiceError } from "@/lib/services/service-error";

export const metadata: Metadata = { title: "Doctor Availability" };
export const instant = false;

async function DoctorAvailability() {
  const session = await requireRole("doctor");
  let availability: DoctorAvailability[] = [];
  let loadError = "";

  try {
    availability = await getDoctorAvailability(
      { userId: session.user.id, role: "doctor" },
      session.user.id
    );
  } catch (error) {
    if (error instanceof ServiceError) {
      loadError = error.message;
    } else {
      console.error("Unable to load doctor availability:", error);
      loadError = "Unable to load your weekly schedule. Please try again.";
    }
  }

  return (
    <div className="space-y-6">
      <DoctorAvailabilityForm
        initialAvailability={availability}
        initialError={loadError}
      />
      <BlockedDates />
    </div>
  );
}

export default function DoctorAvailabilityPage() {
  return (
    <>
      <PageTitle
        title="Availability"
        description="Manage your recurring clinic hours and patient capacity."
      />
      <Suspense fallback={<AvailabilitySkeleton />}>
        <DoctorAvailability />
      </Suspense>
    </>
  );
}
