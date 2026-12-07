import type { Metadata } from "next";
import { DoctorReasonConfig } from "@/components/admin/doctor-reason-config";
import { PageTitle } from "@/components/workspace/workspace-ui";

export const metadata: Metadata = { title: "Visit Reasons" };
export const instant = false;

export default function AdminVisitReasonsPage() {
  return (
    <>
      <PageTitle
        title="Visit Reasons"
        description="Map each visit reason to a specialty so patients can book with a doctor in that specialty."
      />
      <DoctorReasonConfig />
    </>
  );
}
