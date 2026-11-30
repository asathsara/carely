import type { Metadata } from "next";
import { SpecialtyDirectory } from "@/components/admin/specialty-directory";
import { PageTitle } from "@/components/workspace/workspace-ui";

export const metadata: Metadata = { title: "Specialties" };
export const instant = false;

export default function AdminSpecialtiesPage() {
  return (
    <>
      <PageTitle
        eyebrow="Administration"
        title="Specialties"
        description="Manage the specialties used for doctors and visit reasons."
      />
      <SpecialtyDirectory />
    </>
  );
}
