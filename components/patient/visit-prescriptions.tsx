import { PrescriptionMedicineList } from "@/components/workspace/prescription-medicine-list";
import { formatClinicTimestamp } from "@/lib/patient-appointments";
import type { PrescriptionView } from "@/lib/schemas/prescription";

export function VisitPrescriptions({
  prescriptions,
}: {
  prescriptions: PrescriptionView[];
}) {
  return (
    <div className="space-y-5">
      {prescriptions.map(({ id, createdAt, items }) => (
        <div key={id} className="space-y-2">
          <p className="text-muted-foreground text-sm">
            Issued <time dateTime={createdAt}>{formatClinicTimestamp(createdAt)}</time>
          </p>
          <PrescriptionMedicineList items={items} />
        </div>
      ))}
    </div>
  );
}
