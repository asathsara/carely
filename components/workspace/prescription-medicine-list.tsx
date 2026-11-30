import type { PrescriptionItemView } from "@/lib/schemas/prescription";

export function PrescriptionMedicineList({
  items,
  showQuantity = false,
}: {
  items: PrescriptionItemView[];
  showQuantity?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="bg-carely-surface space-y-3 rounded-lg p-4">
          <div>
            <p className="font-semibold [overflow-wrap:anywhere]">
              {[item.name, item.strength].filter(Boolean).join(" ")}
            </p>
            {item.form && <p className="text-muted-foreground text-sm">{item.form}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-muted-foreground">Dose each time</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{item.dosage}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">How often</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{item.frequency}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Duration</dt>
              <dd className="font-medium">
                {item.durationDays} {item.durationDays === 1 ? "day" : "days"}
              </dd>
            </div>
          </dl>
          {item.instructions && (
            <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
              <strong>Instructions</strong> {item.instructions}
            </p>
          )}
          {showQuantity && item.medicineId !== null && (
            <p className="text-sm">Quantity to dispense {item.quantity}</p>
          )}
          {item.medicineId === null && (
            <p className="text-muted-foreground text-sm">
              Available outside the hospital pharmacy
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
