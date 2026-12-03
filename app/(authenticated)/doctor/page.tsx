import type { Metadata } from "next";
import { ConsultationQueue } from "@/components/doctor/consultation-queue";
import { PageTitle } from "@/components/workspace/workspace-ui";

export const metadata: Metadata = { title: "Doctor Dashboard" };
export const instant = false;

export default function DoctorDashboardPage() {
  return (
    <>
      <PageTitle
        title="Assigned Patients"
        description="Open visits when patients are ready and complete consultations after recording a clinical note."
      />
      <ConsultationQueue />
    </>
  );
}
