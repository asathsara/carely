import type { Metadata } from "next";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { PrescriptionReader } from "@/components/pharmacy/prescription-reader";

export const metadata: Metadata = { title: "Prescriptions" };
export const instant = false;

export default function PrescriptionWorkbenchPage() {
  return (
    <>
      <PageTitle
        title="Prescriptions"
        description="Find a patient’s prescription, review the medicines, and dispense it."
      />
      <PrescriptionReader />
    </>
  );
}
