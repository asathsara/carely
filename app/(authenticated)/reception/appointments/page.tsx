import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { AppointmentCheckIn } from "@/components/reception/appointment-check-in";

export const metadata: Metadata = { title: "Appointments & Check-in" };
export const instant = false;

export default function AppointmentCheckInPage() {
  return (
    <Suspense fallback={<LoadingRows label="Loading appointments…" />}>
      <AppointmentCheckIn />
    </Suspense>
  );
}
